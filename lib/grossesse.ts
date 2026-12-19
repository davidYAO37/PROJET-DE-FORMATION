// Définitions partagées du carnet de grossesse (sage-femme).
// Sans dépendance mongoose : utilisable côté client et côté serveur.

export const STATUTS_GROSSESSE = ['en_cours', 'accouchee', 'interrompue'] as const;
export type StatutGrossesse = (typeof STATUTS_GROSSESSE)[number];

export const NIVEAUX_RISQUE = ['normal', 'surveillance', 'haut_risque'] as const;
export type NiveauRisque = (typeof NIVEAUX_RISQUE)[number];

export const PRESENTATIONS_FOETALES = ['', 'cephalique', 'siege', 'transverse', 'variable'] as const;

export const MAF_VALEURS = ['', 'normal', 'diminue', 'absent'] as const;

export const MAX_VISITES_GROSSESSE = 100;
export const MAX_PREPARATIONS = 50;

export const THEMES_PREPARATION = [
  'accouchement', 'travail_douleur', 'allaitement', 'postpartum',
  'perinee', 'coparentalite', 'autre',
] as const;
export type ThemePreparation = (typeof THEMES_PREPARATION)[number];

export const THEME_PREPARATION_LABELS: Record<ThemePreparation, string> = {
  accouchement:    'Déroulement de l\'accouchement',
  travail_douleur: 'Travail et gestion de la douleur',
  allaitement:     'Allaitement et soins du nouveau-né',
  postpartum:      'Suites de couches / post-partum',
  perinee:         'Rééducation du périnée',
  coparentalite:   'Rôle du co-parent',
  autre:           'Autre',
};

export const METHODES_INTERRUPTION = ['spontanee', 'medicamenteuse', 'instrumentale'] as const;
export type MethodeInterruption = (typeof METHODES_INTERRUPTION)[number];

export const METHODE_INTERRUPTION_LABELS: Record<MethodeInterruption, string> = {
  spontanee:      'Fausse couche spontanée',
  medicamenteuse: 'IVG médicamenteuse',
  instrumentale:  'IVG instrumentale (aspiration)',
};

/** DPA usuelle : DDR + 41 semaines d'aménorrhée (287 jours). */
export function calculerDPA(ddr: Date): Date {
  const d = new Date(ddr);
  d.setDate(d.getDate() + 287);
  return d;
}

/** Terme en semaines d'aménorrhée à une date de référence (0 si DDR future). */
export function termeSA(ddr: Date, ref: Date = new Date()): number {
  const jours = Math.floor((ref.getTime() - new Date(ddr).getTime()) / 86400000);
  return Math.max(0, Math.floor(jours / 7));
}
