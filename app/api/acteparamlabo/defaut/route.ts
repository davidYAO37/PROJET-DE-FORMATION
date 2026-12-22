import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { avecTenant } from "@/lib/securiteCorps";
import { normalizeText } from "@/lib/searchText";
import { IActeClinique } from "@/models/acteclinique";
import { IActeParamLabo } from "@/models/acteParamLabo";
import { IParamLabo } from "@/models/paramLabo";
import { IParametreNfs } from "@/models/parametreNfs";
import { sauvegarderParametresActe } from "@/lib/sauvegardeParametresActe";
import {
    PARAMETRES_BIOLOGIE_DEFAUT,
    cleParametre,
} from "@/lib/parametresBiologieDefaut";
import {
    ParametreActeDefaut,
    regleParametresPourActe,
    champsParametreActe,
} from "@/lib/parametresActesDefaut";

const WRITE_ROLES = ["admin"];
const WRITE_OPTIONS = { actions: ["parametrage_actes_biologie"] };

/**
 * POST /api/acteparamlabo/defaut — corps : { idactep: string }
 *
 * Paramétrage par défaut d'UN acte biologique : les paramètres existants de
 * l'acte (`idactep`, lettre clé "B" exigée) sont supprimés puis remplacés par
 * le gabarit correspondant à sa désignation (`regleParametresPourActe` —
 * NFS pour la numération, sérologie/biochimie/bactério… selon l'acte).
 * Les autres actes B ne sont jamais touchés.
 * Complète aussi la table ParametreNfs (mapping automate) et le catalogue
 * ParamLabo des entrées absentes.
 */
export async function POST(request: NextRequest) {
    const { context, response } = await withTenant(request, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;

    const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
    const ActeParamLabo = getTenantModel<IActeParamLabo>(context.connection, "ActeParamLabo");
    const ParamLabo = getTenantModel<IParamLabo>(context.connection, "ParamLabo");
    const ParametreNfs = getTenantModel<IParametreNfs>(context.connection, "ParametreNfs");

    try {
        const body = await request.json().catch(() => ({}));
        const idactep = typeof body?.idactep === "string" && Types.ObjectId.isValid(body.idactep)
            ? body.idactep
            : undefined;
        if (!idactep) {
            return NextResponse.json(
                { error: "idactep (acte biologique cible) requis" },
                { status: 400 }
            );
        }

        // 1) ParametreNfs : insérer les codes manquants, corriger la
        //    description des codes déjà présents.
        const nfsExistants = await ParametreNfs.find().lean();
        const nfsParCode = new Map(
            nfsExistants
                .filter((p) => normalizeText(p.PARAMETRE))
                .map((p) => [normalizeText(p.PARAMETRE), p] as const)
        );
        let nfsAjoutes = 0;
        let nfsCorriges = 0;
        for (const def of PARAMETRES_BIOLOGIE_DEFAUT) {
            const existant = nfsParCode.get(cleParametre(def.code));
            if (!existant) {
                await ParametreNfs.create(avecTenant(
                    { PARAMETRE: def.code, DESCRIPTION: def.description },
                    context
                ));
                nfsAjoutes++;
            } else if (existant.DESCRIPTION !== def.description) {
                await ParametreNfs.updateOne(
                    { _id: existant._id },
                    { $set: { DESCRIPTION: def.description } }
                );
                nfsCorriges++;
            }
        }

        // 3) Acte cible : lettre clé "B" exigée. Le gabarit de paramètres est
        //    choisi d'après la désignation de l'acte (première règle gagnante).
        const acte = await ActeClinique.findById(idactep)
            .select("_id designationacte lettreCle")
            .lean();
        if (!acte || String(acte.lettreCle || "").trim().toUpperCase() !== "B") {
            return NextResponse.json(
                { error: "Acte biologique (lettre clé B) introuvable" },
                { status: 404 }
            );
        }

        const regle = regleParametresPourActe(acte.designationacte);
        if (!regle) {
            return NextResponse.json(
                { error: `Aucun gabarit par défaut ne correspond à « ${acte.designationacte} »` },
                { status: 400 }
            );
        }

        // 2) ParamLabo : repérer ou créer l'entrée catalogue de chaque
        //    paramètre du gabarit, pour alimenter IDPARAM_LABO.
        const catalogue = await ParamLabo.find().lean();
        const correspond = (def: ParametreActeDefaut, ligne: { ParamAbrege?: string; Param_designation?: string }) =>
            (def.abrege !== undefined && cleParametre(ligne.ParamAbrege) === cleParametre(def.abrege)) ||
            cleParametre(ligne.Param_designation) === cleParametre(def.designation);
        const idParamLaboParParam = new Map<string, Types.ObjectId>();
        let paramLaboCrees = 0;
        for (const def of regle.params) {
            const existant = catalogue.find((p) => correspond(def, p));
            if (existant) {
                idParamLaboParParam.set(def.designation, existant._id as Types.ObjectId);
            } else {
                const cree = await ParamLabo.create(avecTenant(
                    { ...champsParametreActe(def), IDFAMILLE_ACTE_BIOLOGIE: undefined },
                    context
                ));
                idParamLaboParParam.set(def.designation, cree._id as Types.ObjectId);
                paramLaboCrees++;
            }
        }

        // Sauvegarde automatique de l'état actuel pour le bouton « Restaurer ».
        const parametresSauvegardes = await sauvegarderParametresActe(context, idactep, "defaut");

        const suppression = await ActeParamLabo.deleteMany({ IDACTEP: idactep });

        const documents = regle.params.map((def, index) =>
            avecTenant(
                {
                    ...champsParametreActe(def),
                    IDACTEP: idactep,
                    IDPARAM_LABO: idParamLaboParParam.get(def.designation),
                    NUM_PARAM: index + 1,
                    ORdonnancementAffichage: index + 1,
                },
                context
            ) as unknown as IActeParamLabo
        );
        await ActeParamLabo.insertMany(documents, { ordered: false });

        return NextResponse.json({
            message: "Paramétrage par défaut appliqué",
            gabarit: regle.nom,
            acte: { _id: idactep, designationacte: acte.designationacte },
            parametresSupprimes: suppression.deletedCount,
            parametresSauvegardes,
            parametresAjoutes: documents.length,
            parametreNfsAjoutes: nfsAjoutes,
            parametreNfsCorriges: nfsCorriges,
            paramLaboCrees,
        });
    } catch (error) {
        console.error("Erreur lors du paramétrage par défaut des actes biologiques:", error);
        return NextResponse.json(
            { error: "Erreur lors du paramétrage par défaut" },
            { status: 500 }
        );
    }
}
