import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IGrossesse } from "@/models/Grossesse";
import { IAccouchement } from "@/models/Accouchement";
import { IPrescription } from "@/models/Prescription";
import { IPatient } from "@/models/patient";
import { THEMES_PREPARATION } from "@/lib/grossesse";

const READ_ROLES = ["admin", "medecin", "sagefemme", "accueil", "comptable", "infirmier"];

const MODE_LABELS: Record<string, string> = {
  eutocique: "Voie basse (eutocique)",
  cesarienne: "Césarienne",
  instrumental: "Instrumental",
  autre: "Autre",
};
const MODE_COLORS: Record<string, string> = {
  eutocique: "#20c997",
  cesarienne: "#dc3545",
  instrumental: "#fd7e14",
  autre: "#6c757d",
};
const RISQUE_LABELS: Record<string, string> = { normal: "Normal", surveillance: "Surveillance", haut_risque: "Haut risque" };
const RISQUE_COLORS: Record<string, string> = { normal: "#0d6efd", surveillance: "#ffc107", haut_risque: "#dc3545" };
const ETAT_NN_LABELS: Record<string, string> = { vivant: "Vivant", mort_ne: "Mort-né", transfere: "Transféré" };
const INTERRUPTION_LABELS: Record<string, string> = {
  spontanee: "Spontanée (fausse couche)",
  medicamenteuse: "Médicamenteuse",
  instrumentale: "Instrumentale",
};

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
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;

  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");

  try {
    const { searchParams } = new URL(req.url);
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    const now = new Date();
    const debut = dateDebut ? new Date(dateDebut) : new Date(now.getFullYear(), 0, 1);
    const fin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : now;
    const tenantFilter = getTenantFilter(context);

    const [grossesses, accouchementsPeriode, accouchementsEnTravail, ordonnances, patients] = await Promise.all([
      Grossesse.find({ ...tenantFilter }).select("statut Gestite Parite NiveauRisque visites preparations methodeInterruption termeSAInterruption dateFin Patient Code_dossier createdAt").lean<any[]>(),
      Accouchement.find({ ...tenantFilter, dateAccouchement: { $gte: debut, $lte: fin } }).lean<any[]>(),
      Accouchement.countDocuments({ ...tenantFilter, statut: "en_travail" }),
      Prescription.find({ ...tenantFilter, CodePrestation: { $regex: /^ORSF/ }, createdAt: { $gte: debut, $lte: fin } }).select("createdAt").lean<any[]>(),
      Patient.find({ ...tenantFilter }).select("Date_naisse Age_partient sexe").lean<any[]>(),
    ]);

    const patientAge = new Map<string, number>();
    for (const p of patients as any[]) {
      let age = Number(p.Age_partient);
      if (!age && p.Date_naisse) {
        age = Math.floor((now.getTime() - new Date(p.Date_naisse).getTime()) / (365.25 * 24 * 3600 * 1000));
      }
      if (age >= 0 && age < 130) patientAge.set(String(p._id), age);
    }

    // ---------- Totaux ----------
    const enCours = grossesses.filter((g) => g.statut === "en_cours");
    const creees = grossesses.filter((g) => inPeriode(g.createdAt, debut, fin));
    const accouchees = grossesses.filter((g) => g.statut === "accouchee" && inPeriode(g.dateFin || g.createdAt, debut, fin));
    const interrompues = grossesses.filter((g) => g.statut === "interrompue" && inPeriode(g.dateFin || g.createdAt, debut, fin));

    let visitesCpn = 0;
    let preparations = 0;
    const parMoisMap = new Map<string, { visites: number; accouchements: number; grossesses: number; ordonnances: number }>();
    const moisEntry = (m: string) => {
      const e = parMoisMap.get(m) || { visites: 0, accouchements: 0, grossesses: 0, ordonnances: 0 };
      parMoisMap.set(m, e);
      return e;
    };
    const trimestreMap = new Map<string, number>();
    const themeMap = new Map<string, number>();
    const risqueMap = new Map<string, number>();
    let primipares = 0;
    let multipares = 0;
    const agesMap = new Map<string, number>();

    for (const g of grossesses) {
      if (g.statut === "en_cours") {
        const risque = g.NiveauRisque || "normal";
        risqueMap.set(risque, (risqueMap.get(risque) || 0) + 1);
        if ((g.Parite ?? 0) === 0) primipares++; else multipares++;
        const age = patientAge.get(String(g.Patient));
        if (age !== undefined) {
          const tranche = age < 18 ? "< 18 ans" : age <= 25 ? "18–25 ans" : age <= 35 ? "26–35 ans" : "> 35 ans";
          agesMap.set(tranche, (agesMap.get(tranche) || 0) + 1);
        }
      }
      const m = toMonth(g.createdAt);
      if (m && inPeriode(g.createdAt, debut, fin)) moisEntry(m).grossesses++;

      let premiereVisiteComptee = false;
      for (const v of g.visites || []) {
        if (!inPeriode(v.date, debut, fin)) continue;
        visitesCpn++;
        const mv = toMonth(v.date);
        if (mv) moisEntry(mv).visites++;
        if (!premiereVisiteComptee && typeof v.termeSA === "number") {
          premiereVisiteComptee = true;
          const tr = v.termeSA < 14 ? "T1 (< 14 SA)" : v.termeSA < 28 ? "T2 (14–27 SA)" : "T3 (≥ 28 SA)";
          trimestreMap.set(tr, (trimestreMap.get(tr) || 0) + 1);
        }
      }
      for (const p of g.preparations || []) {
        if (!inPeriode(p.date, debut, fin)) continue;
        preparations++;
        const theme = p.theme || "autre";
        themeMap.set(theme, (themeMap.get(theme) || 0) + 1);
      }
    }

    for (const o of ordonnances) {
      const m = toMonth(o.createdAt);
      if (m) moisEntry(m).ordonnances++;
    }

    // ---------- Accouchements ----------
    const modeMap = new Map<string, number>();
    const etatNNMap = new Map<string, number>();
    const sexeMap = new Map<string, number>();
    const dechirureMap = new Map<string, number>();
    const sfMap = new Map<string, number>();
    let nnTotal = 0, nnPoidsSomme = 0, nnPoidsN = 0, nnApgar5Somme = 0, nnApgar5N = 0;
    let episiotomie = 0, complications = 0, allaitement = 0, gemellaires = 0, dureeSomme = 0, dureeN = 0;

    for (const a of accouchementsPeriode) {
      modeMap.set(a.mode || "autre", (modeMap.get(a.mode || "autre") || 0) + 1);
      const m = toMonth(a.dateAccouchement);
      if (m) moisEntry(m).accouchements++;
      if (a.episiotomie) episiotomie++;
      if (a.complications && String(a.complications).trim()) complications++;
      if (a.dechirure && a.dechirure !== "aucune") {
        dechirureMap.set(a.dechirure, (dechirureMap.get(a.dechirure) || 0) + 1);
      }
      if (typeof a.dureeTravailMin === "number" && a.dureeTravailMin > 0) {
        dureeSomme += a.dureeTravailMin;
        dureeN++;
      }
      const sf = (a.realisePar || "").trim();
      if (sf) sfMap.set(sf, (sfMap.get(sf) || 0) + 1);
      const nns = a.nouveauNes || [];
      nnTotal += nns.length;
      if (nns.length > 1) gemellaires++;
      for (const nn of nns) {
        etatNNMap.set(nn.etat || "vivant", (etatNNMap.get(nn.etat || "vivant") || 0) + 1);
        sexeMap.set(nn.sexe || "indetermine", (sexeMap.get(nn.sexe || "indetermine") || 0) + 1);
        if (typeof nn.poids === "number" && nn.poids > 0) { nnPoidsSomme += nn.poids; nnPoidsN++; }
        if (typeof nn.apgar5 === "number") { nnApgar5Somme += nn.apgar5; nnApgar5N++; }
        if (nn.allaitementPrecoce) allaitement++;
      }
    }

    const toPie = (map: Map<string, number>, labels: Record<string, string>, colors: Record<string, string>, fallback: string) =>
      [...map.entries()].map(([k, value]) => ({
        label: labels[k] || fallback,
        value,
        color: colors[k] || "#6c757d",
      })).sort((x, y) => y.value - x.value);

    const parMois = [...parMoisMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mois, v]) => ({ mois, ...v }));

    return NextResponse.json({
      periode: { debut, fin },
      totals: {
        grossessesEnCours: enCours.length,
        grossessesCreees: creees.length,
        grossessesAccouchees: accouchees.length,
        grossessesInterrompues: interrompues.length,
        visitesCpn,
        preparations,
        accouchements: accouchementsPeriode.length,
        accouchementsEnTravail,
        nouveauNes: nnTotal,
        ordonnances: ordonnances.length,
      },
      parModeAccouchement: toPie(modeMap, MODE_LABELS, MODE_COLORS, "Autre"),
      parNiveauRisque: ["normal", "surveillance", "haut_risque"]
        .filter((k) => risqueMap.get(k))
        .map((k) => ({ label: RISQUE_LABELS[k], value: risqueMap.get(k)!, color: RISQUE_COLORS[k] })),
      nouveauNesParSexe: toPie(
        sexeMap,
        { M: "Garçons", F: "Filles", indetermine: "Indéterminé" },
        { M: "#0d6efd", F: "#e83e8c", indetermine: "#6c757d" },
        "Indéterminé"
      ),
      nouveauNesParEtat: toPie(etatNNMap, ETAT_NN_LABELS, { vivant: "#20c997", mort_ne: "#343a40", transfere: "#fd7e14" }, "Vivant"),
      interruptionsParMethode: toPie(
        new Map([...interrompues.reduce((m, g) => {
          const k = g.methodeInterruption || "spontanee";
          m.set(k, (m.get(k) || 0) + 1);
          return m;
        }, new Map<string, number>()).entries()]),
        INTERRUPTION_LABELS,
        { spontanee: "#6c757d", medicamenteuse: "#0dcaf0", instrumentale: "#fd7e14" },
        "Non précisée"
      ),
      dechiruresParType: toPie(dechirureMap, { superficielle: "Superficielle", profonde: "Profonde" }, { superficielle: "#ffc107", profonde: "#dc3545" }, "Autre"),
      preparationsParTheme: [...themeMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([theme, value], i) => ({
          label: theme,
          value,
          color: ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#6c757d"][i % 8],
        })),
      trimestrePremiereVisite: toPie(
        trimestreMap,
        { "T1 (< 14 SA)": "T1 (< 14 SA)", "T2 (14–27 SA)": "T2 (14–27 SA)", "T3 (≥ 28 SA)": "T3 (≥ 28 SA)" },
        { "T1 (< 14 SA)": "#20c997", "T2 (14–27 SA)": "#ffc107", "T3 (≥ 28 SA)": "#dc3545" },
        "Autre"
      ),
      parMois,
      indicateurs: {
        poidsMoyenNN: nnPoidsN ? Math.round(nnPoidsSomme / nnPoidsN) : null,
        apgar5Moyen: nnApgar5N ? Math.round((nnApgar5Somme / nnApgar5N) * 10) / 10 : null,
        dureeTravailMoyenneMin: dureeN ? Math.round(dureeSomme / dureeN) : null,
        tauxEpisiotomie: accouchementsPeriode.length ? Math.round((episiotomie / accouchementsPeriode.length) * 100) : 0,
        tauxComplications: accouchementsPeriode.length ? Math.round((complications / accouchementsPeriode.length) * 100) : 0,
        tauxAllaitementPrecoce: nnTotal ? Math.round((allaitement / nnTotal) * 100) : 0,
        tauxGemellaire: accouchementsPeriode.length ? Math.round((gemellaires / accouchementsPeriode.length) * 100) : 0,
        tauxCesarienne: accouchementsPeriode.length
          ? Math.round(((modeMap.get("cesarienne") || 0) / accouchementsPeriode.length) * 100)
          : 0,
        primipares,
        multipares,
      },
      parSageFemme: [...sfMap.entries()]
        .map(([nom, accouchements]) => ({ nom, accouchements }))
        .sort((a, b) => b.accouchements - a.accouchements)
        .slice(0, 10),
      parTrancheAge: ["< 18 ans", "18–25 ans", "26–35 ans", "> 35 ans"].map((tranche) => ({
        label: tranche,
        value: agesMap.get(tranche) || 0,
      })),
    });
  } catch (error) {
    console.error("Erreur statistiques sage-femme:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
