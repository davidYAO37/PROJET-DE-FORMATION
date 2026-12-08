import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";

const ROLES = ["admin", "adminsuper", "biologiste", "technicienlabo"];
const LIMIT = 500;

const COLLECTIONS = {
    nfs: {
        model: "NfsTraitement",
        select: "CodePrestation NFS_idEchantillon PatientP Patient_Nom Patient_prenom Patient_numDossier NumNFs NFS_dateAnalyse NFS_service NFS_parametres NFS_resultat NFS_unite NFS_status createdAt",
        recherche: ["CodePrestation", "NFS_idEchantillon", "NumNFs", "PatientP", "Patient_Nom", "Patient_prenom", "Patient_numDossier"],
    },
    hormones: {
        model: "HormoneTraitement",
        select: "CodePrestation echantillon numPatient article resultathor unitehorm plagehormone dateHormone status createdAt",
        recherche: ["CodePrestation", "echantillon", "numPatient"],
    },
    vs: {
        model: "VitesseTraitement",
        select: "CodePrestation parametres resultat unite dateVitesse createdAt",
        recherche: ["CodePrestation"],
    },
    biochimie: {
        model: "BiochimieTraitement",
        select: "CodePrestation cdbar id_patient service chim resultat unite plage date_analyse createdAt",
        recherche: ["CodePrestation", "cdbar", "id_patient"],
    },
    labo: {
        model: "AutreExamenTraitement",
        select: "CodePrestation echantillon param resultat unite plage statut dateAnalyse createdAt",
        recherche: ["CodePrestation", "echantillon"],
    },
} as const;

type HistoriqueType = keyof typeof COLLECTIONS;

export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    try {
        const params = req.nextUrl.searchParams;
        const codePrestation = (params.get("codePrestation") || "").trim();
        const dateDebut = params.get("dateDebut") || "";
        const dateFin = params.get("dateFin") || "";
        for (const date of [dateDebut, dateFin]) {
            if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
                return NextResponse.json({ message: "Date invalide" }, { status: 400 });
            }
        }
        if (dateDebut && dateFin && dateDebut > dateFin) {
            return NextResponse.json({ message: "La date de début doit précéder la date de fin" }, { status: 400 });
        }
        const champsDate = { nfs: "NFS_dateAnalyse", hormones: "dateHormone", vs: "dateVitesse", biochimie: "date_analyse", labo: "dateAnalyse" };
        const resultat: Record<string, unknown> = {};

        for (const [key, cfg] of Object.entries(COLLECTIONS)) {
            const filter: Record<string, unknown> = { ...getTenantFilter(context) };
            if (codePrestation) {
                const recherche = { $regex: codePrestation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
                filter.$or = cfg.recherche.map((champ) => ({ [champ]: recherche }));
            }
            if (dateDebut || dateFin) {
                filter[champsDate[key as HistoriqueType]] = {
                    ...(dateDebut ? { $gte: new Date(`${dateDebut}T00:00:00.000Z`) } : {}),
                    ...(dateFin ? { $lt: new Date(Date.parse(`${dateFin}T00:00:00.000Z`) + 86400000) } : {}),
                };
            }
            const Model = getTenantModel(context.connection, cfg.model);
            const [total, items] = await Promise.all([
                Model.countDocuments(filter),
                Model.find(filter).sort({ createdAt: -1 }).limit(LIMIT).select(cfg.select).lean(),
            ]);
            resultat[key] = { total, limite: LIMIT, data: items };
        }

        return NextResponse.json({ success: true, ...resultat });
    } catch (error) {
        console.error("Erreur GET historique automates:", error);
        return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES, { actions: ["parametrage_actes_biologie"] });
    if (!context) return response;
    try {
        const type = (req.nextUrl.searchParams.get("type") || "all") as HistoriqueType | "all";
        const filter = getTenantFilter(context);

        if (type === "all") {
            let supprimes = 0;
            for (const cfg of Object.values(COLLECTIONS)) {
                const Model = getTenantModel(context.connection, cfg.model);
                supprimes += (await Model.deleteMany(filter)).deletedCount || 0;
            }
            return NextResponse.json({ success: true, supprimes, message: "Historique de tous les automates vidé" });
        }

        const cfg = COLLECTIONS[type];
        if (!cfg) return NextResponse.json({ message: "Type d'historique invalide" }, { status: 400 });
        const Model = getTenantModel(context.connection, cfg.model);
        const result = await Model.deleteMany(filter);
        return NextResponse.json({ success: true, supprimes: result.deletedCount, message: `Historique ${type} vidé` });
    } catch (error) {
        console.error("Erreur DELETE historique automates:", error);
        return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
    }
}
