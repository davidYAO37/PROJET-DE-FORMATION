import type { GestionModule } from "./gestionCatalogue";

export class ValidationGestionError extends Error {}
export class ConflitGestionError extends ValidationGestionError {
  constructor(message: string, public code = "CONFLIT_GESTION") { super(message); }
}

export const STATUTS_GESTION = {
  personnel: ["Actif", "En congé", "Suspendu", "Sorti"],
  parc_informatique: ["Disponible", "Affecté", "En panne", "En maintenance", "Réformé", "Perdu", "Volé"],
  consommables: ["Actif", "Inactif"],
};
const communs = ["reference", "designation", "categorie", "service", "site", "statut", "notes"];
const specifiques = {
  personnel: ["email", "telephone", "poste", "contrat", "debut", "fin"],
  parc_informatique: ["marque", "serie", "detenteur", "prochaineMaintenance"],
  consommables: ["unite", "seuil"],
};
export function validerDossier(module: GestionModule, source: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const key of [...communs, ...specifiques[module]]) {
    const value = source[key];
    if (key === "seuil") {
      const n = Number(value ?? 0);
      if (!Number.isSafeInteger(n) || n < 0) throw new ValidationGestionError("Le seuil doit être un entier positif ou nul.");
      result[key] = n;
    } else if (["debut", "fin", "prochaineMaintenance"].includes(key)) {
      if (!value) result[key] = null;
      else {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new ValidationGestionError("Date invalide.");
        result[key] = new Date(value);
      }
    } else {
      if (value != null && typeof value !== "string") throw new ValidationGestionError("Format de champ invalide.");
      result[key] = String(value ?? "").trim();
      if (String(result[key]).length > (key === "notes" ? 2000 : 200)) throw new ValidationGestionError("Champ trop long.");
    }
  }
  if (!result.reference || !result.designation) throw new ValidationGestionError("La référence et la désignation sont obligatoires.");
  if (!STATUTS_GESTION[module].includes(String(result.statut))) throw new ValidationGestionError("Statut invalide.");
  if (module === "personnel") {
    if (!["CDI", "CDD", "Stage", "Prestation"].includes(String(result.contrat))) throw new ValidationGestionError("Type de contrat invalide.");
    if (!result.debut) throw new ValidationGestionError("Date d’embauche obligatoire.");
    if (result.contrat !== "CDI" && !result.fin) throw new ValidationGestionError("La fin du contrat est obligatoire pour ce type de contrat.");
    if (result.fin && (result.fin as Date) < (result.debut as Date)) throw new ValidationGestionError("La fin doit être postérieure au début.");
    if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(result.email))) throw new ValidationGestionError("Email invalide.");
  }
  if (module === "consommables" && !result.unite) throw new ValidationGestionError("L’unité de stock est obligatoire.");
  if (module === "parc_informatique" && result.statut === "Affecté" && !result.detenteur) throw new ValidationGestionError("Le détenteur est obligatoire pour une affectation.");
  return result;
}
