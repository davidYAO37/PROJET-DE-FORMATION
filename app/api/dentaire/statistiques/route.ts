import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import {
  IPlanTraitementDentaire,
} from "@/models/dentaire/PlanTraitementDentaire";
import { IOdontogramme, ETATS_DENT } from "@/models/dentaire/Odontogramme";
import { ILignePrestation } from "@/models/lignePrestation";
import { accesDentaireRefuse, ROLES_DENTAIRE_LECTURE } from "@/lib/dentaire";

const STATUT_PLAN_LABELS: Record<string, string> = {
  en_cours: "En cours",
  accepte: "Accepté",
  termine: "Terminé",
  annule: "Annulé",
};
const STATUT_PLAN_COLORS: Record<string, string> = {
  en_cours: "#0d6efd",
  accepte: "#20c997",
  termine: "#6c757d",
  annule: "#dc3545",
};
const ETAT_DENT_LABELS: Record<string, string> = {
  cariee: "Cariée",
  absente: "Absente",
  traitee: "Traitée",
  couronne: "Couronne",
  implant: "Implant",
  a_extraire: "À extraire",
};
const ETAT_DENT_COLORS: Record<string, string> = {
  cariee: "#dc3545",
  absente: "#343a40",
  traitee: "#20c997",
  couronne: "#0d6efd",
  implant: "#6f42c1",
  a_extraire: "#fd7e14",
};
const ETATS_PATHO = ["cariee", "absente", "a_extraire"];

function inPeriode(d: unknown, debut: Date, fin: Date): boolean {
  const date = d ? new Date(d as any) : null;
  return !!date && !isNaN(date.getTime()) && date >= debut && date <= fin;
}

function toMonth(d: unknown): string | null {
  const date = d ? new Date(d as any) : null;
  return date && !isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    : null;
}

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_LECTURE);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );
  const Odontogramme = getTenantModel<IOdontogramme>(context.connection, "Odontogramme");
  const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");

  try {
    const { searchParams } = new URL(req.url);
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    const now = new Date();
    const debut = dateDebut ? new Date(dateDebut) : new Date(now.getFullYear(), 0, 1);
    const fin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : now;
    const tenantFilter = getTenantFilter(context);

    const [plans, odontogrammes, actesFactures] = await Promise.all([
      PlanTraitementDentaire.find({ ...tenantFilter }).lean<any[]>(),
      Odontogramme.find({ ...tenantFilter }).select("IdPatient dents createdAt").lean<any[]>(),
      LignePrestation.find({
        ...tenantFilter,
        lettreCle: "D",
        dateLignePrestation: { $gte: debut, $lte: fin },
      })
        .select("prestation qte prixTotal partAssure actePayeCaisse datePaiementCaisse acteMedecin numMedecinExecutant nomPatient dateLignePrestation")
        .lean<any[]>(),
    ]);

    // ---------- Devis (plans de traitement) ----------
    const plansPeriode = plans.filter((p) => inPeriode(p.createdAt, debut, fin));
    const statutPlanMap = new Map<string, number>();
    let montantEmis = 0, montantAccepte = 0, montantRealise = 0;
    let lignesTotales = 0, lignesAcceptees = 0;
    const topActesDevisMap = new Map<string, { actes: number; montant: number }>();

    const parMoisMap = new Map<string, { devis: number; actes: number; ca: number; encaisse: number }>();
    const moisEntry = (m: string) => {
      const e = parMoisMap.get(m) || { devis: 0, actes: 0, ca: 0, encaisse: 0 };
      parMoisMap.set(m, e);
      return e;
    };

    for (const p of plansPeriode) {
      statutPlanMap.set(p.statut || "en_cours", (statutPlanMap.get(p.statut || "en_cours") || 0) + 1);
      const m = toMonth(p.createdAt);
      if (m) moisEntry(m).devis++;
      for (const l of p.lignes || []) {
        const montant = (l.qte || 1) * (l.prix || 0);
        if (l.statut === "annule") continue;
        lignesTotales++;
        montantEmis += montant;
        if (l.statut === "accepte" || l.statut === "realise") {
          lignesAcceptees++;
          montantAccepte += montant;
        }
        if (l.statut === "realise") montantRealise += montant;
        const e = topActesDevisMap.get(l.designation) || { actes: 0, montant: 0 };
        e.actes += l.qte || 1;
        e.montant += montant;
        topActesDevisMap.set(l.designation, e);
      }
    }

    const devisFactures = plansPeriode.filter((p) => p.CodePrestation).length;

    // ---------- Odontogrammes ----------
    const etatDentMap = new Map<string, number>();
    const dentToucheeMap = new Map<number, number>();
    let carieesSomme = 0;
    let odontoAvecCarie = 0;
    let odontoCrees = 0;

    for (const o of odontogrammes) {
      if (inPeriode(o.createdAt, debut, fin)) odontoCrees++;
      let cariesPatient = 0;
      for (const d of o.dents || []) {
        etatDentMap.set(d.etat, (etatDentMap.get(d.etat) || 0) + 1);
        if (d.etat === "cariee") cariesPatient++;
        if (ETATS_PATHO.includes(d.etat)) {
          dentToucheeMap.set(d.numero, (dentToucheeMap.get(d.numero) || 0) + 1);
        }
      }
      carieesSomme += cariesPatient;
      if (cariesPatient > 0) odontoAvecCarie++;
    }

    // ---------- Actes facturés (LignePrestation lettreCle "D") ----------
    let caFacture = 0, caEncaisse = 0, actesPayes = 0;
    const topActesMap = new Map<string, { actes: number; montant: number }>();
    const medecinMap = new Map<string, { actes: number; montant: number }>();

    for (const l of actesFactures) {
      const montant = l.prixTotal ?? (l.qte || 1) * (l.prix || 0);
      caFacture += montant;
      const paye = l.actePayeCaisse === "Payé" || !!l.datePaiementCaisse;
      if (paye) {
        actesPayes++;
        caEncaisse += montant;
      }
      const m = toMonth(l.dateLignePrestation);
      if (m) {
        moisEntry(m).actes += l.qte || 1;
        moisEntry(m).ca += montant;
        if (paye) moisEntry(m).encaisse += montant;
      }
      const acte = (l.prestation || "Acte").trim();
      const ea = topActesMap.get(acte) || { actes: 0, montant: 0 };
      ea.actes += l.qte || 1;
      ea.montant += montant;
      topActesMap.set(acte, ea);
      const med = (l.acteMedecin || l.numMedecinExecutant || "").trim();
      if (med) {
        const em = medecinMap.get(med) || { actes: 0, montant: 0 };
        em.actes += l.qte || 1;
        em.montant += montant;
        medecinMap.set(med, em);
      }
    }

    const parMois = [...parMoisMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mois, v]) => ({ mois, ...v }));

    const toTop = (map: Map<string, { actes: number; montant: number }>, key: string) =>
      [...map.entries()]
        .map(([nom, v]) => ({ nom, actes: v.actes, montant: v.montant }))
        .sort((a, b) => b[key as "actes" | "montant"] - a[key as "actes" | "montant"])
        .slice(0, 10);

    return NextResponse.json({
      periode: { debut, fin },
      totals: {
        odontogrammes: odontogrammes.length,
        odontogrammesCrees: odontoCrees,
        patientsSuivis: odontogrammes.length,
        devis: plansPeriode.length,
        devisFactures,
        montantDevisEmis: Math.round(montantEmis),
        montantDevisAccepte: Math.round(montantAccepte),
        montantDevisRealise: Math.round(montantRealise),
        tauxAcceptation: lignesTotales ? Math.round((lignesAcceptees / lignesTotales) * 100) : 0,
        actesFactures: actesFactures.length,
        caFacture: Math.round(caFacture),
        actesPayes,
        caEncaisse: Math.round(caEncaisse),
      },
      indicateurs: {
        devisFactureTaux: plansPeriode.length ? Math.round((devisFactures / plansPeriode.length) * 100) : 0,
        panierMoyenActe: actesFactures.length ? Math.round(caFacture / actesFactures.length) : 0,
        cariesMoyennesParPatient: odontogrammes.length
          ? Math.round((carieesSomme / odontogrammes.length) * 10) / 10
          : 0,
        tauxOdontoAvecCarie: odontogrammes.length
          ? Math.round((odontoAvecCarie / odontogrammes.length) * 100)
          : 0,
        encaissementTaux: caFacture ? Math.round((caEncaisse / caFacture) * 100) : 0,
      },
      parStatutPlan: ["en_cours", "accepte", "termine", "annule"]
        .filter((k) => statutPlanMap.get(k))
        .map((k) => ({
          label: STATUT_PLAN_LABELS[k],
          value: statutPlanMap.get(k)!,
          color: STATUT_PLAN_COLORS[k],
        })),
      etatsDents: ETATS_DENT.filter((e) => e !== "saine")
        .filter((e) => etatDentMap.get(e))
        .map((e) => ({
          label: ETAT_DENT_LABELS[e],
          value: etatDentMap.get(e)!,
          color: ETAT_DENT_COLORS[e],
        })),
      dentsLesPlusTouchees: [...dentToucheeMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([numero, value]) => ({ label: `Dent ${numero}`, value })),
      parMois,
      topActesDevis: toTop(topActesDevisMap, "montant"),
      topActesFactures: toTop(topActesMap, "montant"),
      parMedecin: [...medecinMap.entries()]
        .map(([nom, v]) => ({ nom, actes: v.actes, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant)
        .slice(0, 10),
    });
  } catch (error) {
    console.error("Erreur statistiques dentaire:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
