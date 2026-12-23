import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { refuserSiSansCaisseCompta } from "@/lib/caisseComptaAccess";
import { getTenantModel } from "@/lib/tenantModels";
import { IEncaissementCaisse } from "@/models/EncaissementCaisse";
import { IEncaissementCaisseAnnule } from "@/models/EncaissementCaisseAnnule";
import { IFacturation } from "@/models/Facturation";
import { IConsultation } from "@/models/consultation";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ISessionCaisse } from "@/models/sessionCaisse";

const READ_ROLES = ["admin", "caisse", "accueil-caisse", "comptable"];

const MODE_PAIEMENT_COLORS = ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#6c757d"];

function toDay(d: unknown): string | null {
  const date = d ? new Date(d as any) : null;
  return date && !isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function toMonth(d: unknown): string | null {
  const date = d ? new Date(d as any) : null;
  return date && !isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    : null;
}

function ageBucket(jours: number): string {
  if (jours <= 30) return "0-30 j";
  if (jours <= 60) return "31-60 j";
  if (jours <= 90) return "61-90 j";
  return "> 90 j";
}

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const refuse = await refuserSiSansCaisseCompta(context);
  if (refuse) return refuse;

  const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
  const EncaissementCaisseAnnule = getTenantModel<IEncaissementCaisseAnnule>(context.connection, "EncaissementCaisseAnnule");
  const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
  const SessionCaisse = getTenantModel<ISessionCaisse>(context.connection, "SessionCaisse");

  try {
    const { searchParams } = new URL(req.url);
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    const now = new Date();
    const debut = dateDebut ? new Date(dateDebut) : new Date(now.getFullYear(), now.getMonth(), 1);
    const fin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : now;
    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const finJour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const tenantFilter = getTenantFilter(context);

    const filtreNonAnnule = {
      $or: [{ AnnulationOrdonneLe: null }, { AnnulationOrdonneLe: { $exists: false } }],
    };

    const [
      encaissements,
      encaissementsJour,
      consultationsJour,
      facturationsJour,
      annulations,
      facturationsPeriode,
      consultationsPeriode,
      examensPeriode,
      consultationsEncaissees,
      creanceFacturations,
      creanceConsultations,
      creanceExamens,
      sessions,
    ] = await Promise.all([
      // Compléments de règlement (facture à solder, soldes partiels)
      EncaissementCaisse.find({
        ...tenantFilter,
        DateEncaissement: { $gte: debut, $lte: fin },
        ...filtreNonAnnule,
      })
        .select("Montantencaisse TotalapayerPatient REMISE Modepaiement Utilisateur Designation Patient DateEncaissement IDCONSULTATION")
        .lean<any[]>(),
      EncaissementCaisse.find({
        ...tenantFilter,
        DateEncaissement: { $gte: debutJour, $lte: finJour },
        ...filtreNonAnnule,
      })
        .select("Montantencaisse")
        .lean<any[]>(),
      Consultation.find({
        ...tenantFilter,
        Montantencaisse: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debutJour, $lte: finJour } }, { Date_consulation: { $gte: debutJour, $lte: finJour } }],
      })
        .select("Montantencaisse DateFacturation Date_consulation")
        .lean<any[]>(),
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        MontantRecu: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debutJour, $lte: finJour } }, { DatePres: { $gte: debutJour, $lte: finJour } }],
      })
        .select("MontantRecu DateFacturation DatePres")
        .lean<any[]>(),
      EncaissementCaisseAnnule.find({
        ...tenantFilter,
        $or: [{ Annulerle: { $gte: debut, $lte: fin } }, { DateEncaissement: { $gte: debut, $lte: fin } }],
      })
        .select("Montantencaisse typeAnnulation Patient Designation Annulerle AnnulerPar motifAnnulation DateEncaissement")
        .lean<any[]>(),
      // Reçus (Facturation) : un doc par versement — sert aussi pour l'encaissé.
      // Les reçus liés à un ordre d'hospitalisation (idHospitalisation) sont
      // exclus du "facturé" : la commande vit dans ExamenHospitalisation.
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        $or: [{ DateFacturation: { $gte: debut, $lte: fin } }, { DatePres: { $gte: debut, $lte: fin } }],
      })
        .select("TotalapayerPatient Montanttotal MontantRecu Restapayer reduction DateFacturation DatePres Modepaiement Designationtypeacte CodePrestation PatientP idHospitalisation SaisiPar FacturePar")
        .lean<any[]>(),
      Consultation.find({
        ...tenantFilter,
        statutPrescriptionMedecin: { $gte: 2 },
        Date_consulation: { $gte: debut, $lte: fin },
      })
        .select("montantapayer Restapayer reduction Date_consulation designationC typePassage CodePrestation PatientP")
        .lean<any[]>(),
      // Ordres d'examen / hospitalisation = la "facture" complète
      // (payée ou non) ; les reçus ne portent que les versements.
      ExamenHospitalisation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        $or: [{ DatePres: { $gte: debut, $lte: fin } }, { createdAt: { $gte: debut, $lte: fin } }],
      })
        .select("Montanttotal TotalapayerPatient Restapayer remise Designationtypeacte CodePrestation PatientP DatePres createdAt")
        .lean<any[]>(),
      // Paiements de consultations encaissés dans la période
      // (la consultation peut dater d'avant la période).
      Consultation.find({
        ...tenantFilter,
        Montantencaisse: { $gt: 0 },
        $or: [{ DateFacturation: { $gte: debut, $lte: fin } }, { Date_consulation: { $gte: debut, $lte: fin } }],
      })
        .select("Montantencaisse Modepaiement Caissiere DateFacturation Date_consulation designationC typePassage")
        .lean<any[]>(),
      Facturation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        Restapayer: { $gt: 0 },
      })
        .select("TotalapayerPatient Montanttotal Restapayer DateFacturation DatePres CodePrestation PatientP Designationtypeacte idHospitalisation")
        .sort({ DatePres: 1 })
        .lean<any[]>(),
      Consultation.find({
        ...tenantFilter,
        statutPrescriptionMedecin: { $gte: 2 },
        Restapayer: { $ne: 0 },
      })
        .select("montantapayer Restapayer Date_consulation CodePrestation PatientP designationC")
        .sort({ Date_consulation: 1 })
        .lean<any[]>(),
      ExamenHospitalisation.find({
        ...tenantFilter,
        factureannule: { $ne: true },
        Restapayer: { $gt: 0 },
      })
        .select("Restapayer DatePres createdAt CodePrestation PatientP Designationtypeacte")
        .sort({ DatePres: 1 })
        .lean<any[]>(),
      SessionCaisse.find({
        ...tenantFilter,
        dateOuverture: { $gte: debut, $lte: fin },
      })
        .select("caissiere dateOuverture dateFermeture statut ecart totaux.totalEncaisse montantCompteEspeces")
        .sort({ dateOuverture: -1 })
        .lean<any[]>(),
    ]);

    // ---------- Encaissé (3 sources disjointes, comme le point de caisse) ----------
    // 1. EncaissementCaisse : compléments de règlement (facture à solder...)
    // 2. Facturation.MontantRecu : reçus directs (pharmacie, examens/hospit, soldes)
    // 3. Consultation.Montantencaisse : consultations / examens directs réglés
    let encaisse = 0;
    let remises = 0;
    const modePaiementMap = new Map<string, number>();
    const natureEncaisseMap = new Map<string, { nb: number; montant: number }>();
    const natureFactureMap = new Map<string, { nb: number; montant: number; paye: number }>();
    const natureEntry = (map: Map<string, { nb: number; montant: number; paye: number }>, nature: string) => {
      const e = map.get(nature) || { nb: 0, montant: 0, paye: 0 };
      map.set(nature, e);
      return e;
    };
    const caissiereMap = new Map<string, { nb: number; montant: number }>();
    const jourMap = new Map<string, { encaisse: number; nb: number }>();
    const moisMap = new Map<string, { encaisse: number; facture: number }>();
    const prestationMap = new Map<string, { nb: number; montant: number }>();
    const moisEntry = (m: string) => {
      const e = moisMap.get(m) || { encaisse: 0, facture: 0 };
      moisMap.set(m, e);
      return e;
    };

    const dansPeriode = (d: any) => {
      const t = d ? new Date(d).getTime() : NaN;
      return !isNaN(t) && t >= debut.getTime() && t <= fin.getTime();
    };

    const versements: { date: any; montant: number; mode?: string; caissiere?: string; nature: string; designation: string; remise: number }[] = [];

    for (const e of encaissements) {
      versements.push({
        date: e.DateEncaissement,
        montant: e.Montantencaisse || 0,
        mode: e.Modepaiement,
        caissiere: e.Utilisateur,
        nature: (e.IDCONSULTATION ? "CONSULTATION" : (e.Designation || "AUTRES")).trim().toUpperCase() || "AUTRES",
        designation: e.Designation || "Encaissement",
        remise: e.REMISE || 0,
      });
    }
    for (const f of facturationsPeriode) {
      const d = f.DateFacturation || f.DatePres;
      if (!dansPeriode(d)) continue;
      const montant = f.MontantRecu || 0;
      if (montant <= 0) continue;
      versements.push({
        date: d,
        montant,
        mode: f.Modepaiement,
        caissiere: f.SaisiPar || f.FacturePar,
        nature: (f.Designationtypeacte || "AUTRES").trim().toUpperCase() || "AUTRES",
        designation: f.Designationtypeacte || "Facturation",
        remise: 0,
      });
    }
    for (const c of consultationsEncaissees) {
      const d = c.DateFacturation || c.Date_consulation;
      if (!dansPeriode(d)) continue;
      const montant = c.Montantencaisse || 0;
      if (montant <= 0) continue;
      versements.push({
        date: d,
        montant,
        mode: c.Modepaiement,
        caissiere: c.Caissiere,
        nature: c.typePassage === "EXAMEN_DIRECT" ? "EXAMEN DIRECT" : "CONSULTATION",
        designation: c.designationC || "Consultation",
        remise: 0,
      });
    }

    for (const v of versements) {
      encaisse += v.montant;
      remises += v.remise;
      const mode = (v.mode || "Autre").trim() || "Autre";
      modePaiementMap.set(mode, (modePaiementMap.get(mode) || 0) + v.montant);
      const caissiere = (v.caissiere || "Inconnu").trim() || "Inconnu";
      const ec = caissiereMap.get(caissiere) || { nb: 0, montant: 0 };
      ec.nb += 1;
      ec.montant += v.montant;
      caissiereMap.set(caissiere, ec);
      const j = toDay(v.date);
      if (j) {
        const ej = jourMap.get(j) || { encaisse: 0, nb: 0 };
        ej.encaisse += v.montant;
        ej.nb += 1;
        jourMap.set(j, ej);
      }
      const m = toMonth(v.date);
      if (m) moisEntry(m).encaisse += v.montant;
      const en = natureEncaisseMap.get(v.nature) || { nb: 0, montant: 0 };
      en.nb += 1;
      en.montant += v.montant;
      natureEncaisseMap.set(v.nature, en);
      const nom = v.designation.trim();
      const ep = prestationMap.get(nom) || { nb: 0, montant: 0 };
      ep.nb += 1;
      ep.montant += v.montant;
      prestationMap.set(nom, ep);
    }

    const estJour = (d: any) => {
      const t = d ? new Date(d).getTime() : NaN;
      return !isNaN(t) && t >= debutJour.getTime() && t <= finJour.getTime();
    };
    const encaisseJour =
      encaissementsJour.reduce((s, e) => s + (e.Montantencaisse || 0), 0) +
      consultationsJour.reduce((s, c) => s + (estJour(c.DateFacturation || c.Date_consulation) ? c.Montantencaisse || 0 : 0), 0) +
      facturationsJour.reduce((s, f) => s + (estJour(f.DateFacturation || f.DatePres) ? f.MontantRecu || 0 : 0), 0);
    const nbEncaissementsJour =
      encaissementsJour.length +
      consultationsJour.filter((c) => estJour(c.DateFacturation || c.Date_consulation)).length +
      facturationsJour.filter((f) => estJour(f.DateFacturation || f.DatePres)).length;

    // ---------- Facturé de la période ----------
    // Consultations + ordres ExamenHospitalisation + reçus Facturation
    // autonomes (pharmacie, prestations) — les reçus rattachés à un ordre
    // d'hospitalisation sont exclus (la commande est déjà comptée).
    let facture = 0;
    let payeSurPeriode = 0; // part déjà réglée des factures émises dans la période
    let remisesFacturees = 0;
    let nbFactures = 0;

    const ajouterFacture = (du: number, reste: number, remise: number, dateRef: any, nature: string) => {
      const paye = Math.max(0, du - Math.max(0, reste));
      facture += du;
      payeSurPeriode += paye;
      remisesFacturees += remise;
      nbFactures += 1;
      const m = toMonth(dateRef);
      if (m) moisEntry(m).facture += du;
      const en = natureEntry(natureFactureMap, nature.trim().toUpperCase() || "AUTRES");
      en.nb += 1;
      en.montant += du;
      en.paye += paye;
    };

    for (const f of facturationsPeriode) {
      if (f.idHospitalisation) continue;
      ajouterFacture(
        f.TotalapayerPatient ?? f.Montanttotal ?? 0,
        f.Restapayer || 0,
        f.reduction || 0,
        f.DateFacturation || f.DatePres,
        f.Designationtypeacte || "AUTRES"
      );
    }
    for (const c of consultationsPeriode) {
      ajouterFacture(
        c.montantapayer || 0,
        c.Restapayer || 0,
        c.reduction || 0,
        c.Date_consulation,
        c.typePassage === "EXAMEN_DIRECT" ? "EXAMEN DIRECT" : "CONSULTATION"
      );
    }
    for (const ex of examensPeriode) {
      const dEff = ex.DatePres || (ex as any).createdAt;
      if (!dansPeriode(dEff)) continue;
      ajouterFacture(
        ex.TotalapayerPatient ?? ex.Montanttotal ?? 0,
        ex.Restapayer || 0,
        (ex as any).remise || 0,
        dEff,
        ex.Designationtypeacte || "AUTRES"
      );
    }
    const tauxRecouvrement = facture > 0 ? (payeSurPeriode / facture) * 100 : 0;

    // ---------- Créances (reste à recouvrer, toutes périodes) ----------
    const bucketsMap = new Map<string, { montant: number; nb: number }>();
    for (const b of ["0-30 j", "31-60 j", "61-90 j", "> 90 j"]) bucketsMap.set(b, { montant: 0, nb: 0 });
    const creanceDetails: any[] = [];
    let resteARecouvrer = 0;

    const addCreance = (restant: number, dateRef: unknown, code: string, patient: string, designation: string, type: string) => {
      const jours = dateRef ? Math.max(0, Math.floor((now.getTime() - new Date(dateRef as any).getTime()) / 86400000)) : 0;
      const bucket = ageBucket(jours);
      const eb = bucketsMap.get(bucket)!;
      eb.montant += restant;
      eb.nb += 1;
      resteARecouvrer += restant;
      creanceDetails.push({ code, patient, designation, montant: restant, jours, type });
    };

    for (const f of creanceFacturations) {
      // Le solde d'un ordre d'hospitalisation est porté par ExamenHospitalisation,
      // pas par ses reçus : on les ignore pour éviter un double comptage.
      if (f.idHospitalisation) continue;
      const restant = Math.max(0, f.Restapayer || 0);
      if (restant <= 0) continue;
      addCreance(restant, f.DateFacturation || f.DatePres, f.CodePrestation || "N/A", f.PatientP || "Patient inconnu", f.Designationtypeacte || "Facturation", "facturation");
    }
    for (const ex of creanceExamens) {
      const restant = Math.max(0, ex.Restapayer || 0);
      if (restant <= 0) continue;
      addCreance(restant, ex.DatePres || (ex as any).createdAt, ex.CodePrestation || "N/A", ex.PatientP || "Patient inconnu", ex.Designationtypeacte || "Examen/Hospitalisation", "examen");
    }
    for (const c of creanceConsultations) {
      const restant = c.Restapayer || 0;
      if (restant <= 0) continue;
      addCreance(restant, c.Date_consulation, c.CodePrestation || "N/A", c.PatientP || "Patient inconnu", c.designationC || "Consultation", "consultation");
    }
    creanceDetails.sort((a, b) => b.montant - a.montant);

    // ---------- Annulations ----------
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
        date: a.Annulerle || a.DateEncaissement,
      });
    }

    // ---------- Sessions de caisse ----------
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
        fermeture: s.dateFermeture,
        statut: s.statut || "",
        totalEncaisse: s.totaux?.totalEncaisse || 0,
        compte: s.montantCompteEspeces ?? null,
        ecart,
      });
    }

    const parJour = [...jourMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([jour, v]) => ({ jour, ...v }));
    const parMois = [...moisMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mois, v]) => ({ mois, encaisse: Math.round(v.encaisse), facture: Math.round(v.facture) }));

    return NextResponse.json({
      periode: { debut, fin },
      totals: {
        encaisse: Math.round(encaisse),
        encaisseJour: Math.round(encaisseJour),
        nbEncaissements: versements.length,
        nbEncaissementsJour,
        panierMoyen: versements.length > 0 ? Math.round(encaisse / versements.length) : 0,
        facture: Math.round(facture),
        nbFactures,
        payeSurPeriode: Math.round(payeSurPeriode),
        tauxRecouvrement: Math.round(tauxRecouvrement * 10) / 10,
        resteARecouvrer: Math.round(resteARecouvrer),
        nbCreances: creanceDetails.length,
        remises: Math.round(remises + remisesFacturees),
        annulations: annulations.length,
        montantAnnule: Math.round(montantAnnule),
        sessions: sessions.length,
        sessionsAvecEcart,
        ecartCaisse: Math.round(ecartCaisse),
      },
      parModePaiement: [...modePaiementMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: MODE_PAIEMENT_COLORS[i % MODE_PAIEMENT_COLORS.length] }))
        .sort((a, b) => b.value - a.value),
      factureParNature: [...natureFactureMap.entries()]
        .map(([label, v], i) => ({ label, nb: v.nb, montant: Math.round(v.montant), paye: Math.round(v.paye), color: MODE_PAIEMENT_COLORS[i % MODE_PAIEMENT_COLORS.length] }))
        .sort((a, b) => b.montant - a.montant),
      encaisseParNature: [...natureEncaisseMap.entries()]
        .map(([label, v], i) => ({ label, nb: v.nb, montant: Math.round(v.montant), color: MODE_PAIEMENT_COLORS[i % MODE_PAIEMENT_COLORS.length] }))
        .sort((a, b) => b.montant - a.montant),
      parCaissiere: [...caissiereMap.entries()]
        .map(([nom, v]) => ({ nom, nb: v.nb, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant),
      parJour,
      parMois,
      topPrestations: [...prestationMap.entries()]
        .map(([nom, v]) => ({ nom, nb: v.nb, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant)
        .slice(0, 10),
      creances: {
        buckets: [...bucketsMap.entries()].map(([label, v]) => ({ label, montant: Math.round(v.montant), nb: v.nb })),
        details: creanceDetails.slice(0, 50),
      },
      annulationsParType: [...annulationParType.entries()].map(([label, value]) => ({ label, value })),
      details: {
        creances: creanceDetails.slice(0, 50),
        annulations: annulationDetails,
        sessions: sessionDetails,
      },
    });
  } catch (error) {
    console.error("Erreur statistiques caisse:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
