import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { sauvegarderParametresActe } from "@/lib/sauvegardeParametresActe";
import { IActeClinique } from "@/models/acteclinique";
import { IActeParamLabo } from "@/models/acteParamLabo";
import { IActeParamLaboSauvegarde } from "@/models/acteParamLaboSauvegarde";

const WRITE_ROLES = ["admin"];
const WRITE_OPTIONS = { actions: ["parametrage_actes_biologie"] };

/**
 * POST /api/acteparamlabo/restaurer — corps : { idactep: string }
 *
 * Restaure les paramètres d'un acte biologique depuis sa dernière sauvegarde
 * automatique (`acteparamlabosauvegardes`, écrite avant chaque remplacement
 * par « Paramètres par défaut » ou avant une restauration). L'état courant
 * est d'abord sauvegardé : deux restaurations successives alternent donc
 * entre les deux derniers états (annuler/rétablir).
 */
export async function POST(request: NextRequest) {
    const { context, response } = await withTenant(request, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;

    const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
    const ActeParamLabo = getTenantModel<IActeParamLabo>(context.connection, "ActeParamLabo");
    const Sauvegarde = getTenantModel<IActeParamLaboSauvegarde>(context.connection, "ActeParamLaboSauvegarde");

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

        const acte = await ActeClinique.findById(idactep)
            .select("_id designationacte lettreCle")
            .lean();
        if (!acte || String(acte.lettreCle || "").trim().toUpperCase() !== "B") {
            return NextResponse.json(
                { error: "Acte biologique (lettre clé B) introuvable" },
                { status: 404 }
            );
        }

        const sauvegarde = await Sauvegarde.findOne({ IDACTEP: idactep })
            .sort({ createdAt: -1 })
            .lean();
        if (!sauvegarde) {
            return NextResponse.json(
                { error: "Aucune sauvegarde disponible pour cet acte" },
                { status: 404 }
            );
        }

        // L'état courant est snapshoté avant remplacement : la restauration
        // est elle-même annulable.
        const parametresSauvegardes = await sauvegarderParametresActe(context, idactep, "restauration");

        const suppression = await ActeParamLabo.deleteMany({ IDACTEP: idactep });

        const parametres = (sauvegarde.parametres || []) as Record<string, unknown>[];
        if (parametres.length) {
            await ActeParamLabo.insertMany(
                parametres as unknown as IActeParamLabo[],
                { ordered: false }
            );
        }

        return NextResponse.json({
            message: "Paramètres restaurés",
            acte: { _id: idactep, designationacte: acte.designationacte },
            sauvegardeDate: sauvegarde.createdAt,
            parametresSupprimes: suppression.deletedCount,
            parametresSauvegardes,
            parametresRestaures: parametres.length,
        });
    } catch (error) {
        console.error("Erreur lors de la restauration des paramètres:", error);
        return NextResponse.json(
            { error: "Erreur lors de la restauration" },
            { status: 500 }
        );
    }
}
