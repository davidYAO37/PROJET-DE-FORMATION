import { createHash } from "crypto";
import { Types } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import { getTenantFilter, type TenantContext } from "@/lib/withTenant";
import type { ICompteur } from "@/models/compteur";
import type { IExamenHospitalisation } from "@/models/examenHospit";

export async function attribuerNumeroAutomate(context: TenantContext, examenId: string): Promise<string> {
    const Examen = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
    const Compteur = getTenantModel<ICompteur>(context.connection, "Compteur");
    const filter = { ...getTenantFilter(context), _id: examenId };
    const examen = await Examen.findOne(filter).select("numeroAutomate").lean();
    if (!examen) throw new Error("Dossier laboratoire introuvable");
    if (examen.numeroAutomate) return examen.numeroAutomate;
    const tenantId = context.entrepriseId || context.connection.name;
    if (!tenantId || (context.isSharedConnection && !context.entrepriseId)) throw new Error("Entreprise requise pour numéroter les échantillons");
    const scope = "LABO_AUTOMATE";
    const _id = new Types.ObjectId(createHash("sha256").update(JSON.stringify([tenantId, scope])).digest("hex").slice(0, 24));
    try {
        await Compteur.updateOne({ _id }, { $setOnInsert: { tenantId, scope, seq: 100000 } }, { upsert: true });
    } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
    }
    const compteur = await Compteur.findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { new: true });
    if (!compteur || !Number.isSafeInteger(compteur.seq)) throw new Error("Compteur automate invalide");
    const numero = String(compteur.seq);
    const updated = await Examen.findOneAndUpdate(
        { ...filter, $or: [{ numeroAutomate: { $exists: false } }, { numeroAutomate: null }, { numeroAutomate: "" }] },
        { $set: { numeroAutomate: numero } },
        { new: true }
    ).select("numeroAutomate").lean();
    const resultat = updated || await Examen.findOne(filter).select("numeroAutomate").lean();
    if (!resultat?.numeroAutomate) throw new Error("Attribution du numéro automate impossible");
    return resultat.numeroAutomate;
}
