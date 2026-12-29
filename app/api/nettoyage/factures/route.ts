import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IConsultation } from "@/models/consultation";
import { IFacturation } from "@/models/Facturation";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { INettoyageFacture, TypeFactureNettoyage } from "@/models/NettoyageFacture";
import { nomCaissierServeur } from "@/lib/sessionCaisseService";

// Réservé à l'administrateur : retrait de la liste « à solder » sans toucher
// à la caisse (Restapayer -> 0), pour des factures déjà réglées autrement.
const ROLES = ["admin"];

const dateLisible = (d: unknown) => (d ? new Date(d as any).toISOString() : null);

async function chargerItems(context: any) {
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
    const ExamenHospit = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
    const filtre = { ...getTenantFilter(context), Restapayer: { $ne: 0 } };

    const [consultations, facturations, hospits] = await Promise.all([
        Consultation.find({ ...filtre, statutPrescriptionMedecin: 3 }).sort({ Date_consulation: -1 }).lean<any[]>(),
        Facturation.find(filtre).sort({ DatePres: -1 }).lean<any[]>(),
        ExamenHospit.find(filtre).sort({ DatePres: -1 }).lean<any[]>(),
    ]);

    const items = [
        ...consultations.map((c: any) => ({
            id: String(c._id),
            type: "Consultation" as const,
            date: dateLisible(c.Date_consulation),
            code: c.CodePrestation || "-",
            patient: c.PatientP || "-",
            designation: c.designationC || "Consultation",
            montantRestant: Number(c.Restapayer) || 0,
            statut: c.StatutPaiement || "-",
        })),
        ...facturations.map((f: any) => ({
            id: String(f._id),
            type: "Facturation" as const,
            date: dateLisible(f.DatePres || f.DateFacturation),
            code: f.CodePrestation || "-",
            patient: f.PatientP || "-",
            designation: f.Designationtypeacte || "Facturation",
            montantRestant: Number(f.Restapayer) || 0,
            statut: f.StatutPaiement || "-",
        })),
        ...hospits.map((h: any) => ({
            id: String(h._id),
            type: "ExamenHospitalisation" as const,
            date: dateLisible(h.DatePres),
            code: h.CodePrestation || "-",
            patient: h.PatientP || "-",
            designation: h.Designationtypeacte || "Examen hospitalisation",
            montantRestant: Number(h.Restapayer) || 0,
            statut: h.StatutPaiement || (h.Payeoupas ? "Payé" : "En attente"),
        })),
    ];
    return items.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

const collectionsParType: Record<TypeFactureNettoyage, string> = {
    Consultation: "Consultation",
    Facturation: "Facturation",
    ExamenHospitalisation: "ExamenHospitalisation",
};

// GET /api/nettoyage/factures — { items, historique }
export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const NettoyageFacture = getTenantModel<INettoyageFacture>(context.connection, "NettoyageFacture");
    try {
        const [items, historique] = await Promise.all([
            chargerItems(context),
            NettoyageFacture.find(getTenantFilter(context)).sort({ DateNettoyage: -1 }).limit(300).lean<any[]>(),
        ]);
        return NextResponse.json({ items, historique });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || "Erreur serveur" }, { status: 500 });
    }
}

// POST /api/nettoyage/factures — body: { items: [{ type, id }], motif? }
export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const NettoyageFacture = getTenantModel<INettoyageFacture>(context.connection, "NettoyageFacture");
    try {
        const { items, motif } = await req.json();
        if (!Array.isArray(items) || items.length === 0) {
            return NextResponse.json({ error: "Aucune facture sélectionnée." }, { status: 400 });
        }
        if (items.length > 500) {
            return NextResponse.json({ error: "Sélection trop volumineuse (500 max)." }, { status: 400 });
        }
        const utilisateur = await nomCaissierServeur(context);
        const now = new Date();
        const archives: any[] = [];
        let nettoyes = 0;

        for (const it of items) {
            const type = it?.type as TypeFactureNettoyage;
            const modelName = collectionsParType[type];
            if (!modelName || !Types.ObjectId.isValid(String(it?.id || ""))) continue;
            const Model = getTenantModel<any>(context.connection, modelName);

            const doc = await Model.findOne({ _id: String(it.id), Restapayer: { $ne: 0 }, ...getTenantFilter(context) });
            if (!doc) continue;

            archives.push({
                DateNettoyage: now,
                NettoyePar: utilisateur,
                Motif: String(motif || "").slice(0, 200),
                typeFacture: type,
                sourceId: String(doc._id),
                CodePrestation: doc.CodePrestation || "",
                Patient: doc.PatientP || "",
                Designation: type === "Consultation" ? (doc.designationC || "Consultation") : (doc.Designationtypeacte || ""),
                RestapayerAvant: Number(doc.Restapayer) || 0,
                StatutPaiementAvant: doc.StatutPaiement || "",
                restaure: false,
            });

            // updateOne : ne revalide pas tout le document (données héritées WinDev
            // avec champs requis absents) — seule la valeur ciblée est modifiée.
            const maj: Record<string, any> = { Restapayer: 0 };
            if (type === "Facturation") maj.StatutPaiement = "Facture Payée";
            const res = await Model.updateOne({ _id: doc._id, ...getTenantFilter(context) }, { $set: maj });
            if (res.modifiedCount > 0) nettoyes++;
        }

        if (archives.length) await NettoyageFacture.insertMany(archives);
        return NextResponse.json({ success: true, nettoyes });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || "Erreur serveur" }, { status: 500 });
    }
}

// PATCH /api/nettoyage/factures — body: { id: <nettoyageId> } — restaure le Restapayer effacé
export async function PATCH(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const NettoyageFacture = getTenantModel<INettoyageFacture>(context.connection, "NettoyageFacture");
    try {
        const { id } = await req.json();
        if (!Types.ObjectId.isValid(String(id || ""))) {
            return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
        }
        const trace = await NettoyageFacture.findOne({ _id: String(id), ...getTenantFilter(context) });
        if (!trace) return NextResponse.json({ error: "Trace introuvable." }, { status: 404 });
        if (trace.restaure) return NextResponse.json({ error: "Déjà restaurée." }, { status: 409 });

        const modelName = collectionsParType[trace.typeFacture as TypeFactureNettoyage];
        if (!modelName || !trace.sourceId) {
            return NextResponse.json({ error: "Trace invalide." }, { status: 400 });
        }
        const Model = getTenantModel<any>(context.connection, modelName);
        const doc = await Model.findOne({ _id: trace.sourceId, ...getTenantFilter(context) });
        if (!doc) {
            return NextResponse.json({ error: "Document source introuvable (supprimé ?)." }, { status: 404 });
        }

        const maj: Record<string, any> = { Restapayer: trace.RestapayerAvant };
        if (trace.typeFacture === "Facturation" && trace.StatutPaiementAvant) maj.StatutPaiement = trace.StatutPaiementAvant;
        await Model.updateOne({ _id: doc._id, ...getTenantFilter(context) }, { $set: maj });

        trace.restaure = true;
        trace.RestaureLe = new Date();
        trace.RestaurePar = await nomCaissierServeur(context);
        await trace.save();

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || "Erreur serveur" }, { status: 500 });
    }
}
