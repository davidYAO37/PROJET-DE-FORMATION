export const GESTION_MODULES = {
  personnel: { label: "Personnel & contrats", description: "Vos équipes, leurs contrats et les échéances à anticiper.", color: "#2563eb", categories: ["Administration", "Médical", "Paramédical", "Technique", "Support"] },
  parc_informatique: { label: "Parc informatique", description: "Un inventaire clair, des équipements suivis et des entretiens anticipés.", color: "#7c3aed", categories: ["Ordinateur portable", "Ordinateur fixe", "Imprimante", "Serveur", "Réseau", "Onduleur", "Périphérique"] },
  consommables: { label: "Consommables", description: "Maîtrisez vos fournitures et suivez chaque entrée et chaque distribution.", color: "#059669", categories: ["Hygiène", "Bureautique", "Pause / cuisine", "Entretien"] },
} as const;

export type GestionModule = keyof typeof GESTION_MODULES;
export const estGestionModule = (value: string): value is GestionModule => Object.hasOwn(GESTION_MODULES, value);
export const PARAMETRES_GESTION = {
  pays: "CI", devise: "XOF", fuseau: "Africa/Abidjan", site: "Site principal",
  rappelsJours: [15, 7, 0], alerteContratMois: 1, paie: "mensuelle", paiements: "manuels", calculPaieActif: false,
};

export function limiteAlerteContrat(maintenant: Date): Date {
  const limite = new Date(maintenant);
  const dernierJourActuel = new Date(Date.UTC(limite.getUTCFullYear(), limite.getUTCMonth() + 1, 0)).getUTCDate();
  const jour = limite.getUTCDate();
  limite.setUTCDate(1);
  limite.setUTCMonth(limite.getUTCMonth() + 1);
  const dernierJourSuivant = new Date(Date.UTC(limite.getUTCFullYear(), limite.getUTCMonth() + 1, 0)).getUTCDate();
  limite.setUTCDate(jour === dernierJourActuel ? dernierJourSuivant : Math.min(jour, dernierJourSuivant));
  return limite;
}

export function dateAlerteContrat(dateFin: Date): Date {
  const result = new Date(dateFin);
  const jour = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - 1);
  const dernierJour = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(jour, dernierJour));
  return result;
}
