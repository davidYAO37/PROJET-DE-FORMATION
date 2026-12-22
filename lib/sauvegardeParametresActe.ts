import { Types } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import { avecTenant } from "@/lib/securiteCorps";
import type { TenantContext } from "@/lib/withTenant";
import { IActeParamLabo } from "@/models/acteParamLabo";
import { IActeParamLaboSauvegarde } from "@/models/acteParamLaboSauvegarde";

/** Nombre maximal de sauvegardes conservées par acte. */
export const MAX_SAUVEGARDES_PAR_ACTE = 10;

/**
 * Snapshotte les paramètres actuels d'un acte dans `acteparamlabosauvegardes`
 * avant un remplacement (paramétrage par défaut ou restauration). Les docs
 * sont copiés tels quels (_id conservé) pour préserver les liens existants.
 * Retourne le nombre de paramètres sauvegardés (0 → aucune sauvegarde).
 */
export async function sauvegarderParametresActe(
    context: TenantContext,
    idactep: string | Types.ObjectId,
    origine: string
): Promise<number> {
    const ActeParamLabo = getTenantModel<IActeParamLabo>(context.connection, "ActeParamLabo");
    const Sauvegarde = getTenantModel<IActeParamLaboSauvegarde>(context.connection, "ActeParamLaboSauvegarde");
    const idActe = new Types.ObjectId(String(idactep));

    const parametres = await ActeParamLabo.find({ IDACTEP: idActe }).lean();
    if (!parametres.length) return 0;

    await Sauvegarde.create(avecTenant(
        { IDACTEP: idActe, origine, nombreParametres: parametres.length, parametres },
        context
    ));

    // Borne l'historique : au-delà de MAX_SAUVEGARDES_PAR_ACTE, les plus
    // anciennes sauvegardes de l'acte sont purgées.
    const excedentaires = await Sauvegarde.find({ IDACTEP: idActe })
        .sort({ createdAt: -1 })
        .skip(MAX_SAUVEGARDES_PAR_ACTE)
        .select("_id")
        .lean();
    if (excedentaires.length) {
        await Sauvegarde.deleteMany({ _id: { $in: excedentaires.map((e) => e._id) } });
    }

    return parametres.length;
}
