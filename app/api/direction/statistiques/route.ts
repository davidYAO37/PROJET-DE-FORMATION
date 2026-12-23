import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IEncaissementCaisse } from "@/models/EncaissementCaisse";
import { IEncaissementCaisseAnnule } from "@/models/EncaissementCaisseAnnule";
import { IConsultation } from "@/models/consultation";
import { IFacturation } from "@/models/Facturation";
import { FILTRE_HORS_EXAMEN_DIRECT } from "@/lib/examenDirect";
import { IPatient } from "@/models/patient";
import { ILignePrestation } from "@/models/lignePrestation";
import { IRendezVous } from "@/models/RendezVous";
import { IStock } from "@/models/Stock";
import { IEntreeStock } from "@/models/EntreeStock";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ITypeActe } from "@/models/TypeActe";
import { ISessionCaisse } from "@/models/sessionCaisse";
import { ILit } from "@/models/lit";

const READ_ROLES = ["admin", "comptable"];

function toMonth(d: unknown): string | null {
  const date = d ? new Date(d as any) : null;
  return date && !isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    : null;
}

const MODE_PAIEMENT_COLORS = ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#6c757d"];
const SERVICE_COLORS = ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#e83e8c", "#198754", "#6c757d"];

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;

  const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
  const EncaissementCaisseAnnule = getTenantModel<IEncaissementCaisseAnnule>(context.connection, "EncaissementCaisseAnnule");
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
  const RendezVous = getTenantModel<IRendezVous>(context.connection, "RendezVous");
  const Stock = getTenantModel<IStock>(context.connection, "Stock");
  const EntreeStock = getTenantModel<IEntreeStock>(context.connection, "EntreeStock");
  const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
  const TypeActe = getTenantModel<ITypeActe>(context.connection, "TypeActe");
  const SessionCaisse = getTenantModel<ISessionCaisse>(context.connection, "SessionCaisse");
  const Lit = getTenantModel<ILit>(context.connection, "Lit");

  try {
    const { searchParams } = new URL(req.url);
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    const now = new Date();
    const debut = dateDebut ? new Date(dateDebut) : new Date(now.getFullYear(), 0, 1);
    const fin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : now;
    const tenantFilter = getTenantFilter(context);

    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const finJour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dateLimitePeremption = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
    // Période précédente de même durée (comparatif de croissance)
    const dureeMs = Math.max(0, fin.getTime() - debut.getTime());
    const finPrecedent = new Date(debut.getTime() - 1);
    const debutPrecedent = new Date(finPrecedent.getTime() - dureeMs);
    const filtreNonAnnule = {
      $or: [{ AnnulationOrdonneLe: null }, { AnnulationOrdonneLe: { $exists: false } }],
    };
    const dansJour = (d: any) => {
      const t = d ? new Date(d).getTime() : NaN;
      return !isNaN(t) && t >= debutJour.getTime() && t <= finJour.getTime();
    };

    const [
      encaissements,
      consultations,
      nouveauxPatients,
      totalPatients,
      lignesPeriode,
      rdvAujourdhui,
      ruptures,
      sousSeuil,
      lotsPerimes,
      lotsProchesPeremption,
      hospitalisationsEnCours,
      typesActe,
      facturationsPeriode,
      consultationsPeriode,
      examensPeriode,
      consultationsEncaissees,
      encaissementsPrecedent,
      facturationsPrecedent,
      consultationsPrecedent,
      creanceFacturations,
      creanceConsultations,
      creanceExamens,
      annulations,
      sessions,
      sortiesPeriode,
      totalLits,
      litsOccupes,
    ] = await Promise.all([
      EncaissementCaisse.find({
        ...tenantFilter,
        DateEncaissement: { $gte: debut, $lte: fin },
        ...filtreNonAnnule,
      })
        .select("Montantencaisse Modepaiement DateEncaissement Utilisateur IDCONSULTATION Designation REMISE")
        .lean<any[]>(),
      Consultation.countDocuments({ ...tenantFilter, ...FILTRE_HORS_EXAMEN_DIRECT, Date_consulation: { $gte: debut, $lte: fin } }),
      Patient.countDocuments({ ...tenantFilter, createdAt: { $gte: debut, $lte: fin } }),
      Patient.countDocuments({ ...tenantFilter }),
      LignePrestation.find({ ...tenantFilter, dateLignePrestation: { $gte: debut, $lte: fin } })
        .select("prestation lettreCle qte prixTotal actePayeCaisse datePaiementCaisse")
        .lean<any[]>(),
      RendezVous.countDocuments({ ...tenantFilter, RENDEZVOUSLE: { $gte: debutJour, $lte: finJour }, PatientR: { $nin: ["", null] } }),
      Stock.find({ ...tenantFilter, $or: [{ QteEnStock: { $lte: 0 } }, { QteEnStock: null }] })
        .select("Medicament Reference QteEnStock")
        .limit(10)
        .lean<any[]>(),
      Stock.find({
        ...tenantFilter,
        QteMinimum: { $gt: 0 },
        QteEnStock: { $gt: 0 },
        $expr: { $lte: ["$QteEnStock", "$QteMinimum"] },
      })
        .select("Medicament Reference QteEnStock QteMinimum")
        .limit(10)
        .lean<any[]>(),
      EntreeStock.countDocuments({ ...tenantFilter, DatePeremption: { $lt: now } }),
      EntreeStock.countDocuments({ ...tenantFilter, DatePeremption: { $gte: now, $lte: dateLimitePeremption } }),
      ExamenHospitalisation.countDocuments({
        ...tenantFilter,
        Entrele: { $lte: now },
        $or: [
          { statutHospitalisation: "en_cours" },
          { SortieLe: null },
          { SortieLe: { $exists: false } },
          { SortieLe: { $gte: now } },
        ],
      }),
      TypeActe.find({}).select("Designation LettresCles").lean<any[]>(),
      // Reçus (Facturation) de la période — aussi source d'encaissé (MontantRecu)
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        $or: [{ DateFacturation: { $gte: debut, $lte: fin } }, { DatePres: { $gte: debut, $lte: fin } }],
      })
        .select("TotalapayerPatient Montanttotal MontantRecu Restapayer reduction Designationtypeacte idHospitalisation DateFacturation DatePres Modepaiement SaisiPar FacturePar NomMed")
        .lean<any[]>(),
      // Consultations facturées (passées en caisse) dans la période
      Consultation.find({
        ...tenantFilter,
        statutPrescriptionMedecin: { $gte: 2 },
        Date_consulation: { $gte: debut, $lte: fin },
      })
        .select("montantapayer Restapayer reduction Date_consulation typePassage Medecin")
        .lean<any[]>(),
      // Ordres d'examen / hospitalisation = facture complète (payée ou non)
      ExamenHospitalisation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        $or: [{ DatePres: { $gte: debut, $lte: fin } }, { createdAt: { $gte: debut, $lte: fin } }],
      })
        .select("Montanttotal TotalapayerPatient Restapayer remise Designationtypeacte DatePres createdAt NomMed")
        .lean<any[]>(),
      // Paiements de consultations encaissés dans la période
      Consultation.find({
        ...tenantFilter,
        Montantencaisse: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debut, $lte: fin } }, { Date_consulation: { $gte: debut, $lte: fin } }],
      })
        .select("Montantencaisse Modepaiement Caissiere DateFacturation Date_consulation typePassage designationC")
        .lean<any[]>(),
      // Même période N-1 : 3 sources d'encaissé pour le comparatif
      EncaissementCaisse.find({
        ...tenantFilter,
        DateEncaissement: { $gte: debutPrecedent, $lte: finPrecedent },
        ...filtreNonAnnule,
      })
        .select("Montantencaisse")
        .lean<any[]>(),
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        MontantRecu: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debutPrecedent, $lte: finPrecedent } }, { DatePres: { $gte: debutPrecedent, $lte: finPrecedent } }],
      })
        .select("MontantRecu DateFacturation DatePres")
        .lean<any[]>(),
      Consultation.find({
        ...tenantFilter,
        Montantencaisse: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debutPrecedent, $lte: finPrecedent } }, { Date_consulation: { $gte: debutPrecedent, $lte: finPrecedent } }],
      })
        .select("Montantencaisse DateFacturation Date_consulation")
        .lean<any[]>(),
      // Créances (reste à recouvrer, toutes périodes)
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        Restapayer: { $gt: 0 },
      })
        .select("Restapayer DateFacturation DatePres CodePrestation PatientP Designationtypeacte idHospitalisation")
        .lean<any[]>(),
      Consultation.find({
        ...tenantFilter,
        statutPrescriptionMedecin: { $gte: 2 },
        Restapayer: { $ne: 0 },
      })
        .select("Restapayer Date_consulation CodePrestation PatientP designationC")
        .lean<any[]>(),
      ExamenHospitalisation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        Restapayer: { $gt: 0 },
      })
        .select("Restapayer DatePres createdAt CodePrestation PatientP Designationtypeacte")
        .lean<any[]>(),
      // Annulations de la période (contrôle interne)
      EncaissementCaisseAnnule.find({
        ...tenantFilter,
        $or: [{ Annulerle: { $gte: debut, $lte: fin } }, { DateEncaissement: { $gte: debut, $lte: fin } }],
      })
        .select("Montantencaisse typeAnnulation Patient Designation Annulerle AnnulerPar motifAnnulation")
        .lean<any[]>(),
      // Sessions de caisse de la période (écarts)
      SessionCaisse.find({
        ...tenantFilter,
        dateOuverture: { $gte: debut, $lte: fin },
      })
        .select("caissiere dateOuverture statut ecart totaux.totalEncaisse")
        .lean<any[]>(),
      // Sorties de la période (durée moyenne de séjour)
      ExamenHospitalisation.find({
        ...tenantFilter,
        statutHospitalisation: "sortie",
        SortieLe: { $gte: debut, $lte: fin },
      })
        .select("Entrele SortieLe")
        .lean<any[]>(),
      Lit.countDocuments({ ...tenantFilter }),
      Lit.countDocuments({ ...tenantFilter, etat: "occupe" }),
    ]);

    // ---------- CA par service (via lettreCle -> TypeActe) ----------
    const lettreCleToService = new Map<string, string>();
    for (const t of typesActe) {
      for (const cle of t.LettresCles || []) {
        if (cle) lettreCleToService.set(String(cle).toUpperCase(), t.Designation || String(cle));
      }
    }

    let caEncaisse = 0;
    let montantNonEncaisse = 0;
    let actesNonPayes = 0;
    const modePaiementMap = new Map<string, number>();
    const serviceMap = new Map<string, number>();
    const natureEncaisseMap = new Map<string, number>();
    const prestationMap = new Map<string, { actes: number; montant: number }>();
    const medecinMap = new Map<string, { nb: number; montant: number }>();
    const parMoisMap = new Map<string, { encaisse: number; actes: number; facture: number }>();
    const moisEntry = (m: string) => {
      const e = parMoisMap.get(m) || { encaisse: 0, actes: 0, facture: 0 };
      parMoisMap.set(m, e);
      return e;
    };

    const entreBornes = (d: any, d0: Date, d1: Date) => {
      const t = d ? new Date(d).getTime() : NaN;
      return !isNaN(t) && t >= d0.getTime() && t <= d1.getTime();
    };

    // ---------- Encaissé (3 sources disjointes, comme le point de caisse) ----------
    // 1. EncaissementCaisse : compléments de règlement
    // 2. Facturation.MontantRecu : reçus directs (pharmacie, examens/hospit, soldes)
    // 3. Consultation.Montantencaisse : consultations / examens directs réglés
    const versements: { date: any; montant: number; mode?: string; nature: string }[] = [];
    for (const e of encaissements) {
      versements.push({
        date: e.DateEncaissement,
        montant: e.Montantencaisse || 0,
        mode: e.Modepaiement,
        nature: (e.IDCONSULTATION ? "CONSULTATION" : (e.Designation || "AUTRES")).trim().toUpperCase() || "AUTRES",
      });
    }
    for (const f of facturationsPeriode) {
      const d = f.DateFacturation || f.DatePres;
      if (!entreBornes(d, debut, fin) || (f.MontantRecu || 0) <= 0) continue;
      versements.push({
        date: d,
        montant: f.MontantRecu || 0,
        mode: f.Modepaiement,
        nature: (f.Designationtypeacte || "AUTRES").trim().toUpperCase() || "AUTRES",
      });
    }
    for (const c of consultationsEncaissees) {
      const d = c.DateFacturation || c.Date_consulation;
      if (!entreBornes(d, debut, fin) || (c.Montantencaisse || 0) <= 0) continue;
      versements.push({
        date: d,
        montant: c.Montantencaisse || 0,
        mode: c.Modepaiement,
        nature: c.typePassage === "EXAMEN_DIRECT" ? "EXAMEN DIRECT" : "CONSULTATION",
      });
    }

    for (const v of versements) {
      caEncaisse += v.montant;
      const mode = (v.mode || "Autre").trim() || "Autre";
      modePaiementMap.set(mode, (modePaiementMap.get(mode) || 0) + v.montant);
      natureEncaisseMap.set(v.nature, (natureEncaisseMap.get(v.nature) || 0) + v.montant);
      const m = toMonth(v.date);
      if (m) moisEntry(m).encaisse += v.montant;
    }

    // ---------- Facturé de la période ----------
    // Consultations + ordres ExamenHospitalisation + reçus Facturation autonomes
    // (les reçus rattachés à un ordre d'hospitalisation sont exclus : déjà comptés).
    let caFacture = 0;
    let payeSurPeriode = 0;
    let remises = 0;
    let nbFactures = 0;
    const ajouterFacture = (du: number, reste: number, remise: number, dateRef: any, nomMedecin?: string) => {
      caFacture += du;
      payeSurPeriode += Math.max(0, du - Math.max(0, reste));
      remises += remise;
      nbFactures += 1;
      const m = toMonth(dateRef);
      if (m) moisEntry(m).facture += du;
      const med = (nomMedecin || "").trim();
      if (med) {
        const em = medecinMap.get(med) || { nb: 0, montant: 0 };
        em.nb += 1;
        em.montant += du;
        medecinMap.set(med, em);
      }
    };
    for (const f of facturationsPeriode) {
      if (f.idHospitalisation) continue;
      ajouterFacture(f.TotalapayerPatient ?? f.Montanttotal ?? 0, f.Restapayer || 0, f.reduction || 0, f.DateFacturation || f.DatePres, f.NomMed);
    }
    for (const c of consultationsPeriode) {
      ajouterFacture(c.montantapayer || 0, c.Restapayer || 0, c.reduction || 0, c.Date_consulation, c.Medecin);
    }
    for (const ex of examensPeriode) {
      const dEff = ex.DatePres || (ex as any).createdAt;
      if (!entreBornes(dEff, debut, fin)) continue;
      ajouterFacture(ex.TotalapayerPatient ?? ex.Montanttotal ?? 0, ex.Restapayer || 0, (ex as any).remise || 0, dEff, ex.NomMed);
    }
    const tauxRecouvrement = caFacture > 0 ? (payeSurPeriode / caFacture) * 100 : 0;

    // ---------- Créances (reste à recouvrer, toutes périodes) ----------
    const bucketsMap = new Map<string, { montant: number; nb: number }>();
    for (const b of ["0-30 j", "31-60 j", "61-90 j", "> 90 j"]) bucketsMap.set(b, { montant: 0, nb: 0 });
    const creanceDetails: any[] = [];
    let resteARecouvrer = 0;
    const addCreance = (restant: number, dateRef: unknown, code: string, patient: string, designation: string, type: string) => {
      const jours = dateRef ? Math.max(0, Math.floor((now.getTime() - new Date(dateRef as any).getTime()) / 86400000)) : 0;
      const bucket = jours <= 30 ? "0-30 j" : jours <= 60 ? "31-60 j" : jours <= 90 ? "61-90 j" : "> 90 j";
      const eb = bucketsMap.get(bucket)!;
      eb.montant += restant;
      eb.nb += 1;
      resteARecouvrer += restant;
      creanceDetails.push({ code, patient, designation, montant: restant, jours, type });
    };
    for (const f of creanceFacturations) {
      if (f.idHospitalisation) continue;
      const restant = Math.max(0, f.Restapayer || 0);
      if (restant > 0) addCreance(restant, f.DateFacturation || f.DatePres, f.CodePrestation || "N/A", f.PatientP || "Patient inconnu", f.Designationtypeacte || "Facturation", "facturation");
    }
    for (const ex of creanceExamens) {
      const restant = Math.max(0, ex.Restapayer || 0);
      if (restant > 0) addCreance(restant, ex.DatePres || (ex as any).createdAt, ex.CodePrestation || "N/A", ex.PatientP || "Patient inconnu", ex.Designationtypeacte || "Examen/Hospitalisation", "examen");
    }
    for (const c of creanceConsultations) {
      const restant = Math.max(0, c.Restapayer || 0);
      if (restant > 0) addCreance(restant, c.Date_consulation, c.CodePrestation || "N/A", c.PatientP || "Patient inconnu", c.designationC || "Consultation", "consultation");
    }
    creanceDetails.sort((a, b) => b.montant - a.montant);

    // ---------- Annulations (contrôle interne) ----------
    let montantAnnule = 0;
    const annulationParType = new Map<string, number>();
    const annulationDetails: any[] = [];
    for (const a of annulations) {
      montantAnnule += a.Montantencaisse || 0;
      const type = a.typeAnnulation || "Encaissement";
      annulationParType.set(type, (annulationParType.get(type) || 0) + 1);
      annulationDetails.push({
        patient: a.Patient || "",
        designation: a.Designation || "",
        montant: a.Montantencaisse || 0,
        type,
        annulePar: a.AnnulerPar || "",
        motif: a.motifAnnulation || "",
      });
    }

    // ---------- Sessions de caisse (écarts) ----------
    let ecartCaisse = 0;
    let sessionsAvecEcart = 0;
    const sessionDetails: any[] = [];
    for (const s of sessions) {
      const ecart = s.ecart || 0;
      ecartCaisse += ecart;
      if (ecart !== 0) sessionsAvecEcart += 1;
      sessionDetails.push({
        caissiere: s.caissiere || "",
        ouverture: s.dateOuverture,
        statut: s.statut || "",
        totalEncaisse: s.totaux?.totalEncaisse || 0,
        ecart,
      });
    }

    // ---------- Capacité hospitalisation ----------
    const tauxOccupation = totalLits > 0 ? (litsOccupes / totalLits) * 100 : 0;
    let alosJours = 0;
    const dureesSejour = sortiesPeriode
      .map((s) => (s.Entrele && s.SortieLe ? (new Date(s.SortieLe).getTime() - new Date(s.Entrele).getTime()) / 86400000 : null))
      .filter((d): d is number => d != null && d >= 0);
    if (dureesSejour.length > 0) alosJours = dureesSejour.reduce((a, b) => a + b, 0) / dureesSejour.length;

    // ---------- Comparatif période précédente ----------
    const caEncaissePrecedent =
      encaissementsPrecedent.reduce((s, e) => s + (e.Montantencaisse || 0), 0) +
      facturationsPrecedent.reduce((s, f) => s + (entreBornes(f.DateFacturation || f.DatePres, debutPrecedent, finPrecedent) ? f.MontantRecu || 0 : 0), 0) +
      consultationsPrecedent.reduce((s, c) => s + (entreBornes(c.DateFacturation || c.Date_consulation, debutPrecedent, finPrecedent) ? c.Montantencaisse || 0 : 0), 0);
    const variationEncaissePct = caEncaissePrecedent > 0 ? ((caEncaisse - caEncaissePrecedent) / caEncaissePrecedent) * 100 : null;

    for (const l of lignesPeriode) {
      const montant = l.prixTotal ?? (l.qte || 1) * (l.prix || 0);
      const cle = String(l.lettreCle || "").toUpperCase();
      const service = lettreCleToService.get(cle) || (cle ? `Lettre ${cle}` : "Autre");
      serviceMap.set(service, (serviceMap.get(service) || 0) + montant);
      const m = toMonth(l.dateLignePrestation);
      if (m) moisEntry(m).actes += l.qte || 1;
      const paye = l.actePayeCaisse === "Payé" || !!l.datePaiementCaisse;
      if (!paye) {
        actesNonPayes++;
        montantNonEncaisse += montant;
      }
      const nom = (l.prestation || "Acte").trim();
      const ep = prestationMap.get(nom) || { actes: 0, montant: 0 };
      ep.actes += l.qte || 1;
      ep.montant += montant;
      prestationMap.set(nom, ep);
    }

    const parMois = [...parMoisMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mois, v]) => ({ mois, encaisse: Math.round(v.encaisse), facture: Math.round(v.facture), actes: v.actes }));

    return NextResponse.json({
      periode: { debut, fin },
      totals: {
        caEncaisse: Math.round(caEncaisse),
        caFacture: Math.round(caFacture),
        nbFactures,
        payeSurPeriode: Math.round(payeSurPeriode),
        tauxRecouvrement: Math.round(tauxRecouvrement * 10) / 10,
        panierMoyen: versements.length > 0 ? Math.round(caEncaisse / versements.length) : 0,
        nbEncaissements: versements.length,
        caEncaissePrecedent: Math.round(caEncaissePrecedent),
        variationEncaissePct: variationEncaissePct != null ? Math.round(variationEncaissePct * 10) / 10 : null,
        resteARecouvrer: Math.round(resteARecouvrer),
        nbCreances: creanceDetails.length,
        remises: Math.round(remises),
        annulations: annulations.length,
        montantAnnule: Math.round(montantAnnule),
        sessions: sessions.length,
        sessionsAvecEcart,
        ecartCaisse: Math.round(ecartCaisse),
        litsTotal: totalLits,
        litsOccupes,
        tauxOccupation: Math.round(tauxOccupation * 10) / 10,
        alosJours: Math.round(alosJours * 10) / 10,
        sorties: sortiesPeriode.length,
        consultations,
        nouveauxPatients,
        totalPatients,
        rdvAujourdhui,
        hospitalisationsEnCours,
        actesNonPayes,
        montantNonEncaisse: Math.round(montantNonEncaisse),
      },
      alertesStock: {
        ruptures: ruptures.length,
        sousSeuil: sousSeuil.length,
        lotsPerimes,
        lotsProchesPeremption,
        details: [
          ...ruptures.map((s: any) => ({ nom: s.Medicament || s.Reference || "?", detail: "Rupture de stock" })),
          ...sousSeuil.map((s: any) => ({
            nom: s.Medicament || s.Reference || "?",
            detail: `${s.QteEnStock ?? 0} restant(s) (seuil ${s.QteMinimum})`,
          })),
        ],
      },
      parMois,
      parModePaiement: [...modePaiementMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: MODE_PAIEMENT_COLORS[i % MODE_PAIEMENT_COLORS.length] }))
        .sort((a, b) => b.value - a.value),
      parService: [...serviceMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: SERVICE_COLORS[i % SERVICE_COLORS.length] }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      topPrestations: [...prestationMap.entries()]
        .map(([nom, v]) => ({ nom, actes: v.actes, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant)
        .slice(0, 10),
      parMedecin: [...medecinMap.entries()]
        .map(([nom, v]) => ({ nom, nb: v.nb, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant)
        .slice(0, 10),
      encaisseParNature: [...natureEncaisseMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: SERVICE_COLORS[i % SERVICE_COLORS.length] }))
        .sort((a, b) => b.value - a.value),
      creances: {
        total: Math.round(resteARecouvrer),
        buckets: [...bucketsMap.entries()].map(([label, v]) => ({ label, montant: Math.round(v.montant), nb: v.nb })),
        details: creanceDetails.slice(0, 20),
      },
      annulationsParType: [...annulationParType.entries()].map(([label, value]) => ({ label, value })),
      details: {
        creances: creanceDetails.slice(0, 20),
        annulations: annulationDetails,
        sessions: sessionDetails,
      },
    });
  } catch (error) {
    console.error("Erreur statistiques direction:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
