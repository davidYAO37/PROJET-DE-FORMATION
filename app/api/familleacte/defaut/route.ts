import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IFamilleActe } from "@/models/familleActe";
import { IActeClinique } from "@/models/acteclinique";
import { FAMILLES_DEFAUT, planifierFamillesDefaut } from "@/lib/familleActe";

const WRITE_ROLES = ["admin"];
const WRITE_OPTIONS = { actions: ["parametrage_actes_biologie"] };

type FamilleLite = { _id: any; Description: string };

async function chargerFamilles(FamilleActe: any): Promise<FamilleLite[]> {
    return FamilleActe.find().sort({ _id: 1 }).lean();
}

// POST : paramétrage par défaut des familles d'actes biologiques. Crée les
// familles standard manquantes, renomme celles reconnues via un alias, puis
// rattache les actes de lettre clé B (aperçu possible, reclasser=true par
// défaut ; les familles personnalisées ne sont jamais touchées).
export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;
    const FamilleActe = getTenantModel<IFamilleActe>(context.connection, "FamilleActe");
    const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
    try {
        const body = await req.json().catch(() => ({}));
        const apercu = body?.apercu === true;
        const reclasser = body?.reclasser !== false;

        const familles = await chargerFamilles(FamilleActe);
        const actes = await ActeClinique.find(
            {},
            { lettreCle: 1, designationacte: 1, IDFAMILLE_ACTE_BIOLOGIE: 1, ORdonnacementAffichage: 1 }
        ).lean();

        const plan = planifierFamillesDefaut(
            familles.map((f) => ({ _id: String(f._id), Description: f.Description || "" })),
            actes.map((a: any) => ({
                _id: String(a._id),
                designationacte: a.designationacte,
                lettreCle: a.lettreCle,
                IDFAMILLE_ACTE_BIOLOGIE: a.IDFAMILLE_ACTE_BIOLOGIE ? String(a.IDFAMILLE_ACTE_BIOLOGIE) : null,
                ORdonnacementAffichage: a.ORdonnacementAffichage,
            })),
            { reclasser }
        );

        if (apercu) return NextResponse.json(plan);

        for (const description of plan.aCreer) {
            await FamilleActe.create({ Description: description });
        }
        for (const r of plan.aRenommer) {
            await FamilleActe.findByIdAndUpdate(r._id, { $set: { Description: r.apres } });
        }

        // Plan recalculé avec les familles à jour (les nouvelles ont un _id).
        let planApplique = plan;
        if (plan.aCreer.length || plan.aRenommer.length) {
            const famillesAJour = await chargerFamilles(FamilleActe);
            planApplique = planifierFamillesDefaut(
                famillesAJour.map((f) => ({ _id: String(f._id), Description: f.Description || "" })),
                actes.map((a: any) => ({
                    _id: String(a._id),
                    designationacte: a.designationacte,
                    lettreCle: a.lettreCle,
                    IDFAMILLE_ACTE_BIOLOGIE: a.IDFAMILLE_ACTE_BIOLOGIE ? String(a.IDFAMILLE_ACTE_BIOLOGIE) : null,
                    ORdonnacementAffichage: a.ORdonnacementAffichage,
                })),
                { reclasser }
            );
        }

        const famillesAJour = await chargerFamilles(FamilleActe);
        const idParDesc = new Map<string, any>();
        for (const f of famillesAJour) {
            const def = FAMILLES_DEFAUT.find(
                (d) => d.description === f.Description
            );
            if (def && !idParDesc.has(def.description)) idParDesc.set(def.description, f._id);
        }

        const operations = planApplique.affectations
            .map((a) => {
                const idFamille = idParDesc.get(a.familleCible);
                if (!idFamille) return null;
                return {
                    updateOne: {
                        filter: { _id: a.acteId },
                        update: { $set: { IDFAMILLE_ACTE_BIOLOGIE: idFamille, ORdonnacementAffichage: a.ordre } },
                    },
                };
            })
            .filter((o): o is NonNullable<typeof o> => !!o);
        if (operations.length) await ActeClinique.bulkWrite(operations);

        return NextResponse.json({
            ...planApplique,
            famillesCreees: plan.aCreer.length,
            famillesRenommees: plan.aRenommer.length,
            actesModifies: operations.length,
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
