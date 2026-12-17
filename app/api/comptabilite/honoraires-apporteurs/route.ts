import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { ILignePrestation } from "@/models/lignePrestation";
import { IConsultation } from "@/models/consultation";
import { IApporteur } from "@/models/Apporteur";
import { IHonoraireApporteur } from "@/models/HonoraireApporteur";
import { ILigneHonoraireApporteur } from "@/models/LigneHonoraireApporteur";
import { IPaiementApporteur } from "@/models/PaiementApporteur";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { assurerIndexLigneHonoraireApporteur, checkApporteurActif, synchroniserApporteurPaye } from "@/lib/apporteurService";

const ROLES = ["admin", "adminsuper", "comptable", "facturation"];
// Tous les montants doivent être des entiers
const toInt = (v: any) => Math.round(Number(v) || 0);
const toEndDate = (value: string) => { const date = new Date(value); date.setHours(23, 59, 59, 999); return date; };
const patientName = (ligne: any) => {
    const patient = ligne.IdPatient || ligne.LignePrestation?.IdPatient;
    const nomComplet = patient && typeof patient === "object" ? `${patient.Nom || ""} ${patient.Prenoms || ""}`.trim() : "";
    return nomComplet || ligne.nomPatient || ligne.patient || "-";
};

const TAUX_TAXE = 7.5;

// Retourne le taux de retenue sur les honoraires apporteurs :
// appliquerTaxeHonoraireApporteur === true → 7.5, sinon 0 (historique sans retenue)
async function tauxTaxeApporteur(entrepriseId?: string) {
    if (!entrepriseId) return 0;
    const entreprise = await Entreprise.findById(entrepriseId).lean<IEntreprise | null>();
    return entreprise?.appliquerTaxeHonoraireApporteur === true ? TAUX_TAXE : 0;
}

export async function GET(request: NextRequest) {
    const { context, response } = await withTenant(request, ROLES);
    if (!context) return response;
    const apporteurActif = await checkApporteurActif(context.entrepriseId);
    if (!apporteurActif) return NextResponse.json({ success: true, data: [] }, { status: 200 });
    const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Apporteur = getTenantModel<IApporteur>(context.connection, "Apporteur");
    const Honoraire = getTenantModel<IHonoraireApporteur>(context.connection, "HonoraireApporteur");
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(context.connection, "LigneHonoraireApporteur");
    const Paiement = getTenantModel<IPaiementApporteur>(context.connection, "PaiementApporteur");
    getTenantModel(context.connection, "Patient");
    const params = new URL(request.url).searchParams;
    const apporteurId = params.get("apporteurId") || "";
    const dateDebut = params.get("dateDebut") || "";
    const dateFin = params.get("dateFin") || "";

    if (params.get("action") === "apporteurs") {
        return NextResponse.json({ success: true, data: await Apporteur.find({ actif: true }).sort({ nom: 1 }).lean() });
    }

    if (params.get("action") === "actes") {
        if (!apporteurId || !dateDebut || !dateFin || !mongoose.isValidObjectId(apporteurId)) return NextResponse.json({ success: false, message: "Apporteur et période requis" }, { status: 400 });
        const [dejaInclus, dejaInclusConsultations] = await Promise.all([
            LigneHonoraire.find({}).distinct("LignePrestation"),
            LigneHonoraire.find({}).distinct("Consultation"),
        ]);
        const [lignes, consultations] = await Promise.all([
            LignePrestation.find({
                idApporteur: apporteurId,
                acteApporteur: "OUI",
                actePayeCaisse: "Payé",
                datePaiementCaisse: { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) },
                _id: { $nin: dejaInclus },
                ...getTenantFilter(context),
            }).populate("IdPatient", "Nom Prenoms").sort({ datePaiementCaisse: 1 }).lean(),
            Consultation.find({
                idApporteur: apporteurId,
                acteApporteur: "OUI",
                StatutC: true,
                StatutAnnulation: { $ne: "validee" },
                DateFacturation: { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) },
                _id: { $nin: dejaInclusConsultations },
                ...getTenantFilter(context),
            }).sort({ DateFacturation: 1 }).lean(),
        ]);
        const tauxTaxe = await tauxTaxeApporteur(context.entrepriseId);
        const actes = lignes.map(l => {
            const brut = toInt(l.montantApporteur);
            const taxe = toInt(brut * tauxTaxe / 100);
            return {
                id: String(l._id), source: "acte", date: l.datePaiementCaisse || l.dateLignePrestation, acte: l.prestation,
                patient: patientName(l), montantActe: toInt(l.prixTotal), taux: Number(l.tauxApporteur || 0),
                taxe, netAPayer: brut - taxe,
            };
        });
        const actesConsultations = consultations.map(c => {
            const brut = toInt(c.montantApporteur);
            const taxe = toInt(brut * tauxTaxe / 100);
            return {
                id: String(c._id), source: "consultation", date: c.DateFacturation || c.Date_consulation, acte: c.designationC || "Consultation",
                patient: c.PatientP || "-", montantActe: toInt(c.PrixClinique), taux: Number(c.tauxApporteur || 0),
                taxe, netAPayer: brut - taxe,
            };
        });
        return NextResponse.json({ success: true, tauxTaxe, data: [...actes, ...actesConsultations].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()) });
    }

    // Relevé par apporteur : bordereaux de la période + commissions en attente (payées, non borderautées)
    if (params.get("action") === "releve") {
        const filtreReleve: Record<string, unknown> = { annule: { $ne: true }, ...getTenantFilter(context) };
        if (apporteurId) filtreReleve.Apporteur = apporteurId;
        if (dateDebut && dateFin) filtreReleve.date = { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) };
        const [dejaInclus, dejaInclusConsultations, honorairesReleve] = await Promise.all([
            LigneHonoraire.find({}).distinct("LignePrestation"),
            LigneHonoraire.find({}).distinct("Consultation"),
            Honoraire.find(filtreReleve).lean(),
        ]);
        const filtreAttenteLignes: Record<string, unknown> = { acteApporteur: "OUI", actePayeCaisse: "Payé", _id: { $nin: dejaInclus }, ...getTenantFilter(context) };
        const filtreAttenteConsultations: Record<string, unknown> = { acteApporteur: "OUI", StatutC: true, StatutAnnulation: { $ne: "validee" }, _id: { $nin: dejaInclusConsultations }, ...getTenantFilter(context) };
        if (apporteurId) {
            filtreAttenteLignes.idApporteur = apporteurId;
            filtreAttenteConsultations.idApporteur = apporteurId;
        }
        if (dateDebut && dateFin) {
            filtreAttenteLignes.datePaiementCaisse = { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) };
            filtreAttenteConsultations.DateFacturation = { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) };
        }
        const [attenteLignes, attenteConsultations, apporteursListe] = await Promise.all([
            LignePrestation.find(filtreAttenteLignes).select("idApporteur montantApporteur").lean(),
            Consultation.find(filtreAttenteConsultations).select("idApporteur montantApporteur").lean(),
            Apporteur.find({}).select("nom telephone taux").lean(),
        ]);
        const tauxTaxe = await tauxTaxeApporteur(context.entrepriseId);
        const noms = new Map(apporteursListe.map(a => [String(a._id), a]));
        const parApporteur = new Map<string, any>();
        const entree = (id: string) => {
            if (!parApporteur.has(id)) {
                const a = noms.get(id);
                parApporteur.set(id, { apporteurId: id, nom: a?.nom || "Apporteur inconnu", telephone: a?.telephone || "", tauxApporteur: a?.taux ?? null, nombreBordereaux: 0, nombreActes: 0, brut: 0, taxe: 0, net: 0, paye: 0, reste: 0, actesAttente: 0, brutAttente: 0, netAttente: 0, bordereaux: [] });
            }
            return parApporteur.get(id);
        };
        for (const h of honorairesReleve) {
            const e = entree(String(h.Apporteur));
            e.nombreBordereaux += 1;
            e.nombreActes += toInt(h.nombreActes);
            e.taxe += toInt(h.totalTaxe);
            e.net += toInt(h.totalNetAPayer);
            e.brut += toInt(h.totalNetAPayer) + toInt(h.totalTaxe);
            e.paye += toInt(h.montantPaye);
            e.reste += toInt(h.resteAPayer);
            e.bordereaux.push({ _id: String(h._id), date: h.date, debut: h.debut, fin: h.fin, nombreActes: toInt(h.nombreActes), totalNetAPayer: toInt(h.totalNetAPayer), montantPaye: toInt(h.montantPaye), resteAPayer: toInt(h.resteAPayer) });
        }
        for (const l of [...attenteLignes, ...attenteConsultations]) {
            const e = entree(String((l as any).idApporteur || ""));
            const brut = toInt((l as any).montantApporteur);
            e.actesAttente += 1;
            e.brutAttente += brut;
            e.netAttente += brut - toInt(brut * tauxTaxe / 100);
        }
        return NextResponse.json({ success: true, tauxTaxe, data: [...parApporteur.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr")) });
    }

    const filtre: Record<string, unknown> = { annule: { $ne: true }, ...getTenantFilter(context) };
    if (apporteurId) filtre.Apporteur = apporteurId;
    if (dateDebut && dateFin) filtre.date = { $gte: new Date(dateDebut), $lte: toEndDate(dateFin) };
    const honoraires = await Honoraire.find(filtre).populate("Apporteur", "nom telephone taux").sort({ date: -1 }).lean();
    const ids = honoraires.map(h => h._id);
    const [lignes, paiements] = await Promise.all([
        LigneHonoraire.find({ HonoraireApporteur: { $in: ids } }).populate({ path: "LignePrestation", populate: { path: "IdPatient", select: "Nom Prenoms" } }).lean(),
        Paiement.find({ HonoraireApporteur: { $in: ids } }).sort({ date: -1 }).lean(),
    ]);
    return NextResponse.json({ success: true, data: honoraires.map(h => ({
        ...h,
        montantTotalActes: toInt(h.montantTotalActes),
        totalNetAPayer: toInt(h.totalNetAPayer),
        totalTaxe: toInt(h.totalTaxe),
        montantPaye: toInt(h.montantPaye),
        resteAPayer: toInt(h.resteAPayer),
        lignes: lignes.filter(l => String(l.HonoraireApporteur) === String(h._id)).map(l => ({ ...l, montantActe: toInt(l.montantActe), taxe: toInt(l.taxe), netAPayer: toInt(l.netAPayer), patient: patientName(l) })),
        paiements: paiements.filter(p => String(p.HonoraireApporteur) === String(h._id)).map(p => ({ ...p, montant: toInt(p.montant), resteAPayer: toInt(p.resteAPayer) })),
    })) });
}

export async function POST(request: NextRequest) {
    const { context, response } = await withTenant(request, ROLES, { actions: ["export_comptable"] });
    if (!context) return response;
    const apporteurActif = await checkApporteurActif(context.entrepriseId);
    if (!apporteurActif) return NextResponse.json({ success: false, message: "L'entreprise ne travaille pas avec des apporteurs" }, { status: 403 });
    const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Apporteur = getTenantModel<IApporteur>(context.connection, "Apporteur");
    const Honoraire = getTenantModel<IHonoraireApporteur>(context.connection, "HonoraireApporteur");
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(context.connection, "LigneHonoraireApporteur");
    const { apporteurId, dateDebut, dateFin, ligneIds, consultationIds } = await request.json();
    const idsLignes = Array.isArray(ligneIds) ? ligneIds : [];
    const idsConsultations = Array.isArray(consultationIds) ? consultationIds : [];
    if (!apporteurId || !dateDebut || !dateFin || (!idsLignes.length && !idsConsultations.length)) return NextResponse.json({ success: false, message: "Données manquantes" }, { status: 400 });
    const apporteur = await Apporteur.findById(apporteurId).lean();
    if (!apporteur) return NextResponse.json({ success: false, message: "Apporteur introuvable" }, { status: 404 });
    const [dejaInclus, dejaInclusConsultations] = await Promise.all([
        LigneHonoraire.find({ LignePrestation: { $in: idsLignes } }).distinct("LignePrestation"),
        LigneHonoraire.find({ Consultation: { $in: idsConsultations } }).distinct("Consultation"),
    ]);
    const [lignes, consultations] = await Promise.all([
        LignePrestation.find({ _id: { $in: idsLignes, $nin: dejaInclus }, idApporteur: apporteurId, acteApporteur: "OUI", actePayeCaisse: "Payé" }).populate("IdPatient", "Nom Prenoms").lean(),
        Consultation.find({ _id: { $in: idsConsultations, $nin: dejaInclusConsultations }, idApporteur: apporteurId, acteApporteur: "OUI", StatutC: true, StatutAnnulation: { $ne: "validee" } }).lean(),
    ]);
    if (!lignes.length && !consultations.length) return NextResponse.json({ success: false, message: "Aucun acte disponible" }, { status: 400 });
    const tauxTaxe = await tauxTaxeApporteur(context.entrepriseId);
    const montantTotalActes = toInt(lignes.reduce((s, l) => s + Number(l.prixTotal || 0), 0) + consultations.reduce((s, c) => s + Number(c.PrixClinique || 0), 0));
    const brutTotal = (l: any) => toInt(l.montantApporteur);
    const totalTaxe = toInt([...lignes, ...consultations].reduce((s, l) => s + brutTotal(l) * tauxTaxe / 100, 0));
    const totalNetAPayer = toInt([...lignes, ...consultations].reduce((s, l) => s + (brutTotal(l) - toInt(brutTotal(l) * tauxTaxe / 100)), 0));
    // Taux commun à toutes les lignes ; non renseigné si les lignes ont des taux différents
    const tauxLignes = [...lignes, ...consultations].map(l => Number(l.tauxApporteur ?? apporteur.taux));
    const tauxBordereau = tauxLignes.every(t => t === tauxLignes[0]) ? tauxLignes[0] : undefined;
    const honoraire = await Honoraire.create({ Apporteur: apporteurId, debut: new Date(dateDebut), fin: toEndDate(dateFin), nombreActes: lignes.length + consultations.length, montantTotalActes, taux: tauxBordereau, totalTaxe, totalNetAPayer, montantPaye: 0, resteAPayer: totalNetAPayer, entrepriseId: context.entrepriseId });
    try {
        await assurerIndexLigneHonoraireApporteur(context.connection);
        await LigneHonoraire.insertMany([
            ...lignes.map(l => {
                const brut = toInt(l.montantApporteur);
                const taxe = toInt(brut * tauxTaxe / 100);
                return { HonoraireApporteur: honoraire._id, source: "LignePrestation", LignePrestation: l._id, date: l.datePaiementCaisse || l.dateLignePrestation || new Date(), prestation: l.prestation, patient: patientName(l), montantActe: toInt(l.prixTotal), taux: l.tauxApporteur || apporteur.taux, taxe, netAPayer: brut - taxe, entrepriseId: context.entrepriseId };
            }),
            ...consultations.map(c => {
                const brut = toInt(c.montantApporteur);
                const taxe = toInt(brut * tauxTaxe / 100);
                return { HonoraireApporteur: honoraire._id, source: "Consultation", Consultation: c._id, date: c.DateFacturation || c.Date_consulation || new Date(), prestation: c.designationC || "Consultation", patient: c.PatientP || "-", montantActe: toInt(c.PrixClinique), taux: c.tauxApporteur || apporteur.taux, taxe, netAPayer: brut - taxe, entrepriseId: context.entrepriseId };
            }),
        ]);
        await synchroniserApporteurPaye(context.connection, honoraire._id);
        return NextResponse.json({ success: true, id: String(honoraire._id) });
    } catch (error: any) {
        await Promise.all([
            LigneHonoraire.deleteMany({ HonoraireApporteur: honoraire._id }),
            Honoraire.findByIdAndDelete(honoraire._id),
        ]);
        if (error?.code === 11000 || (Array.isArray(error?.writeErrors) && error.writeErrors.some((e: any) => e?.code === 11000))) {
            return NextResponse.json({ success: false, message: "Certains actes ont déjà été inclus dans un autre bordereau" }, { status: 409 });
        }
        console.error("Erreur création bordereau apporteur:", error);
        return NextResponse.json({ success: false, message: "Impossible de créer le bordereau" }, { status: 500 });
    }
}
