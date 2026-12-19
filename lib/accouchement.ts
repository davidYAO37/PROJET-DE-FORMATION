// Définitions partagées du dossier d'accouchement (sage-femme).
// Sans dépendance mongoose : utilisable côté client et côté serveur.

export const MODES_ACCOUCHEMENT = ['eutocique', 'cesarienne', 'instrumental', 'autre'] as const;
export type ModeAccouchement = (typeof MODES_ACCOUCHEMENT)[number];

export const MODE_ACCOUCHEMENT_LABELS: Record<ModeAccouchement, string> = {
  eutocique:    'Voie basse (eutocique)',
  cesarienne:   'Césarienne',
  instrumental: 'Instrumentale (forceps/ventouse)',
  autre:        'Autre',
};

export const DECHIRURES = ['aucune', 'superficielle', 'profonde'] as const;
export type Dechirure = (typeof DECHIRURES)[number];

export const ETATS_NOUVEAU_NE = ['vivant', 'mort_ne', 'transfere'] as const;
export type EtatNouveauNe = (typeof ETATS_NOUVEAU_NE)[number];

export const ETAT_NOUVEAU_NE_LABELS: Record<EtatNouveauNe, string> = {
  vivant:    'Vivant',
  mort_ne:   'Mort-né',
  transfere: 'Transféré',
};

export const SEXES_NOUVEAU_NE = ['M', 'F', 'indetermine'] as const;

export const STATUTS_ACCOUCHEMENT = ['en_travail', 'termine'] as const;
export type StatutAccouchement = (typeof STATUTS_ACCOUCHEMENT)[number];

export const STATUT_ACCOUCHEMENT_LABELS: Record<StatutAccouchement, string> = {
  en_travail: 'Travail en cours',
  termine:    'Terminé',
};

// Plage normale du rythme cardiaque fœtal (bpm) — alertes visuelles du partogramme.
export const RCF_NORMAL_MIN = 110;
export const RCF_NORMAL_MAX = 160;

export const MAX_NOUVEAU_NES = 5;
export const MAX_SUIVI_TRAVAIL = 200;
