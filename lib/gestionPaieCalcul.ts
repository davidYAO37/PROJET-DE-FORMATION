import { ValidationGestionError as Erreur } from "./gestionValidation";

export const BAREME_CI_PROPOSE = {
  smig: 75000, plafondRetraite: 3375000, plafondAutres: 75000,
  retraiteSalarie: 6.3, retraiteEmployeur: 7.7, prestationsFamiliales: 5, maternite: 0.75,
  accidentTravail: null as number | null, cmuSalarie: null as number | null, cmuEmployeur: null as number | null,
  autresChargesEmployeur: null as number | null,
  tranches: [{ plafond: 75000, taux: 0 }, { plafond: 240000, taux: 16 }, { plafond: 800000, taux: 21 }, { plafond: 2400000, taux: 24 }, { plafond: 8000000, taux: 28 }, { plafond: null, taux: 32 }],
  ricfDemiPart: 5500, plafondParts: 5,
};
export const SOURCES_PAIE_CI = "CNPS : communiqué janvier 2023 (plancher 75 000, retraite 3 375 000, autres branches 75 000) ; DGI : réforme ITS 2024, tableau synoptique 2025. Vérifier les textes applicables à la période, le taux AT/MP notifié, la CMU et les taxes patronales propres à l’établissement avant approbation.";
export type LignePaie = { libelle: string; montant: number; nature: "gain" | "retenue"; imposable: boolean; cotisable: boolean };
function n(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Erreur(`Valeur numérique attendue entre ${min} et ${max}.`);
  return value;
}
export function validerReglesPaie(source: Record<string, any>) {
  const result: Record<string, any> = {};
  for (const key of ["smig", "plafondRetraite", "plafondAutres", "cmuSalarie", "cmuEmployeur", "ricfDemiPart"]) result[key] = n(source[key], 0, 100000000);
  for (const key of ["retraiteSalarie", "retraiteEmployeur", "prestationsFamiliales", "maternite", "accidentTravail", "autresChargesEmployeur"]) result[key] = n(source[key], 0, 100);
  result.plafondParts = n(source.plafondParts, 1, 20);
  if (result.plafondRetraite < result.smig || result.plafondAutres < result.smig) throw new Erreur("Les plafonds sociaux doivent être au moins égaux au plancher.");
  if (!Array.isArray(source.tranches) || source.tranches.length < 1 || source.tranches.length > 20) throw new Erreur("Barème ITS invalide.");
  let precedent = 0;
  result.tranches = source.tranches.map((t: any, i: number) => {
    const dernier = i === source.tranches.length - 1;
    const plafond = dernier && t.plafond === null ? null : n(t.plafond, precedent + 1, 10000000000);
    if (dernier && plafond !== null || !dernier && plafond === null) throw new Erreur("La dernière tranche doit être sans plafond.");
    if (plafond !== null) precedent = plafond;
    return { plafond, taux: n(t.taux, 0, 100) };
  });
  return result;
}
export function calculerJoursPaie(periode: string, debutContrat: Date | string, finContrat: Date | string | null, processus: any[], reference: number, heuresParJour = 8) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(periode)) throw new Erreur("Période de paie invalide.");
  n(reference, 1, 31); n(heuresParJour, 1, 24);
  const debut = new Date(`${periode}-01T00:00:00Z`);
  const fin = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + 1, 0));
  const premier = Math.max(debut.getTime(), new Date(debutContrat).getTime());
  const dernier = Math.min(fin.getTime(), finContrat ? new Date(finContrat).getTime() : fin.getTime());
  if (!Number.isFinite(premier) || !Number.isFinite(dernier) || dernier < premier) throw new Erreur("Le contrat ne couvre pas cette période.");
  const joursContrat = Math.round((dernier - premier) / 86400000) + 1;
  const absences = processus.filter(p => p.type === "absence" && p.statut === "approuve" && p.donnees.nature === "Absence non justifiée" && p.donnees.date >= new Date(premier).toISOString().slice(0, 10) && p.donnees.date <= new Date(dernier).toISOString().slice(0, 10));
  const heuresAbsence = absences.reduce((s, p) => s + Number(p.donnees.heures), 0);
  const joursEligibles = reference * joursContrat / fin.getUTCDate();
  return { joursPayes: Math.max(0, Math.round((joursEligibles - heuresAbsence / heuresParJour) * 100) / 100), joursContrat, joursCalendairesMois: fin.getUTCDate(), heuresAbsence, absences: absences.map(p => p.id), heuresParJour, methode: "Prorata calendaire du contrat, puis absences non justifiées validées" };
}
export function calculerPaie(saisie: Record<string, any>, regles: Record<string, any>) {
  const r = validerReglesPaie(regles);
  const salaireBase = n(saisie.salaireBase, 0, 1000000000);
  if (!Number.isSafeInteger(salaireBase)) throw new Erreur("Le salaire de base doit être un montant entier XOF.");
  const joursReference = n(saisie.joursReference, 1, 31);
  const joursPayes = n(saisie.joursPayes, 0, joursReference);
  const parts = n(saisie.parts, 1, r.plafondParts);
  if (!Number.isInteger(parts * 2)) throw new Erreur("Le nombre de parts doit être un multiple de 0,5.");
  const personnesCMU = n(saisie.personnesCMU, 0, 30);
  if (!Number.isInteger(personnesCMU)) throw new Erreur("Nombre de personnes CMU entier requis.");
  if (!Array.isArray(saisie.lignes) || saisie.lignes.length > 50) throw new Erreur("50 rubriques maximum par bulletin.");
  const lignes: LignePaie[] = saisie.lignes.map((l: any) => {
    if (typeof l.libelle !== "string" || !l.libelle.trim() || l.libelle.length > 150 || !["gain", "retenue"].includes(l.nature) || typeof l.imposable !== "boolean" || typeof l.cotisable !== "boolean") throw new Erreur("Rubrique de paie invalide.");
    const montant = n(l.montant, 0, 1000000000);
    if (!Number.isSafeInteger(montant)) throw new Erreur("Les rubriques doivent être en XOF entiers.");
    return { libelle: l.libelle.trim(), montant, nature: l.nature, imposable: l.imposable, cotisable: l.cotisable };
  });
  const baseProratisee = Math.round(salaireBase * joursPayes / joursReference);
  const signe = (l: LignePaie) => l.nature === "gain" ? 1 : -1;
  const gains = lignes.filter(l => l.nature === "gain").reduce((s, l) => s + l.montant, 0);
  const retenues = lignes.filter(l => l.nature === "retenue").reduce((s, l) => s + l.montant, 0);
  const brut = baseProratisee + gains;
  const imposable = baseProratisee + lignes.filter(l => l.imposable).reduce((s, l) => s + signe(l) * l.montant, 0);
  const cotisable = baseProratisee + lignes.filter(l => l.cotisable).reduce((s, l) => s + signe(l) * l.montant, 0);
  if (imposable < 0 || cotisable < 0) throw new Erreur("Une assiette de paie ne peut pas être négative.");
  const assietteRetraite = joursPayes === 0 && cotisable === 0 ? 0 : Math.min(r.plafondRetraite, Math.max(r.smig, cotisable));
  const assietteAutres = joursPayes === 0 && cotisable === 0 ? 0 : Math.min(r.plafondAutres, Math.max(r.smig, cotisable));
  const retraiteSalarie = Math.round(assietteRetraite * r.retraiteSalarie / 100);
  const retraiteEmployeur = Math.round(assietteRetraite * r.retraiteEmployeur / 100);
  const familiales = Math.round(assietteAutres * r.prestationsFamiliales / 100);
  const maternite = Math.round(assietteAutres * r.maternite / 100);
  const accidentTravail = Math.round(assietteAutres * r.accidentTravail / 100);
  let borne = 0;
  let impotsBruts = 0;
  const detailITS = r.tranches.map((t: any) => {
    const assiette = Math.max(0, Math.min(imposable, t.plafond ?? imposable) - borne);
    const montant = assiette * t.taux / 100;
    if (t.plafond !== null) borne = t.plafond;
    impotsBruts += montant;
    return { assiette, taux: t.taux, montant: Math.round(montant) };
  });
  const ricf = Math.round((parts - 1) * 2 * r.ricfDemiPart);
  const its = Math.max(0, Math.round(impotsBruts) - ricf);
  const cmuSalarie = Math.round(personnesCMU * r.cmuSalarie);
  const cmuEmployeur = Math.round(personnesCMU * r.cmuEmployeur);
  const autresChargesEmployeur = Math.round(imposable * r.autresChargesEmployeur / 100);
  const chargesSalariales = retraiteSalarie + cmuSalarie + its;
  const chargesPatronales = retraiteEmployeur + familiales + maternite + accidentTravail + cmuEmployeur + autresChargesEmployeur;
  const net = brut - retenues - chargesSalariales;
  if (!Number.isSafeInteger(net) || net < 0) throw new Erreur("Le net à payer est négatif ou hors limites. Vérifiez les retenues.");
  return { salaireBase, joursReference, joursPayes, baseProratisee, lignes, brut, retenues, imposable, cotisable, assietteRetraite, assietteAutres, retraiteSalarie, retraiteEmployeur, familiales, maternite, accidentTravail, detailITS, impotsBruts: Math.round(impotsBruts), ricf, its, cmuSalarie, cmuEmployeur, autresChargesEmployeur, chargesSalariales, chargesPatronales, net, coutEmployeur: brut + chargesPatronales };
}
