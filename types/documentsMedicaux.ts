/**
 * Domaine documents médicaux génériques — types, constantes et helpers
 * partagés entre l'UI, les API et l'impression.
 */

/* ── Certificats médicaux ────────────────────────────────── */

export const CERTIFICAT_TYPES = [
  'aptitude',
  'non_contagion',
  'grossesse',
  'prenuptial',
  'constatation',
  'sejour',
  'accouchement',
  'bonne_sante',
  'repos',
  'autre',
] as const;

export type TypeCertificat = (typeof CERTIFICAT_TYPES)[number];

export const CERTIFICAT_TYPE_LABELS: Record<TypeCertificat, string> = {
  aptitude: "Certificat d'aptitude",
  non_contagion: 'Certificat de non-contagion',
  grossesse: 'Certificat de grossesse',
  prenuptial: 'Certificat prénuptial',
  constatation: 'Certificat de constatation',
  sejour: "Attestation de séjour / d'hospitalisation",
  accouchement: "Certificat d'accouchement",
  bonne_sante: 'Certificat de bonne santé',
  repos: 'Certificat de repos / convalescence',
  autre: 'Certificat médical',
};

/** Corps types pré-remplis — le praticien les adapte avant validation. */
export const CERTIFICAT_CORPS_DEFAUT: Record<TypeCertificat, string> = {
  aptitude:
    "certifie avoir examiné ce jour la personne susnommée et l'avoir trouvée apte à la pratique et à l'exercice de : [préciser l'activité].",
  non_contagion:
    "certifie avoir examiné ce jour la personne susnommée et n'avoir relevé aucun signe de maladie contagieuse à la date de ce jour.",
  grossesse:
    'certifie que la personne susnommée est en état de grossesse. Date présumée de l\'accouchement (DPA) : [préciser]. Terme actuel : [préciser] SA.',
  prenuptial:
    "certifie avoir examiné ce jour la personne susnommée en vue de son mariage et n'avoir relevé aucune contre-indication médicale à celui-ci.",
  constatation:
    'certifie avoir examiné ce jour la personne susnommée et avoir relevé les constatations suivantes : [décrire objectivement les lésions / constats].',
  sejour:
    'certifie que la personne susnommée a été hospitalisée dans notre établissement du [date d\'entrée] au [date de sortie] dans le service de [service].',
  accouchement:
    'certifie que la personne susnommée a accouché dans notre établissement le [date] à [heure], par voie [basse / césarienne], d\'un(e) nouveau-né(e) de sexe [masculin / féminin], pesant [poids] g.',
  bonne_sante:
    "certifie avoir examiné ce jour la personne susnommée et l'avoir trouvée en bonne santé apparente.",
  repos:
    'certifie que l\'état de santé de la personne susnommée nécessite un repos / une convalescence de [durée] à compter de ce jour.',
  autre: 'certifie que : [rédiger l\'attestation].',
};

/* ── Courriers médicaux ──────────────────────────────────── */

export const COURRIER_TYPES = [
  'liaison',
  'lettre_sortie',
  'resume_sortie',
  'reorientation',
  'autre',
] as const;

export type TypeCourrier = (typeof COURRIER_TYPES)[number];

export const COURRIER_TYPE_LABELS: Record<TypeCourrier, string> = {
  liaison: 'Lettre de liaison au confrère',
  lettre_sortie: 'Lettre de sortie au patient / confrère',
  resume_sortie: 'Résumé de sortie',
  reorientation: "Courrier d'orientation / de référence",
  autre: 'Courrier médical',
};

export const COURRIER_CORPS_DEFAUT: Record<TypeCourrier, string> = {
  liaison:
    'Cher Confrère,\n\nJe vous adresse la patiente / le patient susnommé(e) que je vous prie de bien vouloir prendre en charge pour : [motif].\n\nAntécédents et éléments cliniques : [préciser].\n\nTraitements en cours : [préciser].\n\nEn vous remerciant de votre collaboration, je vous prie d\'agréer, Cher Confrère, l\'expression de mes sentiments confraternels.',
  lettre_sortie:
    'Madame, Monsieur,\n\nVotre patient(e) susnommé(e) a séjourné dans notre établissement du [date d\'entrée] au [date de sortie] pour : [motif].\n\nEvolution et traitement de sortie : [préciser].\n\nJe reste à votre disposition pour tout renseignement complémentaire.',
  resume_sortie:
    'Motif d\'hospitalisation : [préciser].\n\nDiagnostics retenus : [préciser].\n\nExamens et gestes réalisés : [préciser].\n\nEvolution : [préciser].\n\nTraitement et consignes de sortie : [préciser].\n\nConsultation de contrôle prévue le : [préciser].',
  reorientation:
    'Cher Confrère,\n\nJe vous adresse la patiente / le patient susnommé(e) pour avis et prise en charge spécialisée de : [motif].\n\nEléments cliniques et examens déjà réalisés : [préciser].',
  autre: '',
};

/* ── Consentements éclairés ──────────────────────────────── */

export const CONSENTEMENT_TYPES = [
  'chirurgie',
  'anesthesie',
  'transfusion',
  'geste_invasif',
  'cesarienne',
  'autre',
] as const;

export type TypeConsentement = (typeof CONSENTEMENT_TYPES)[number];

export const CONSENTEMENT_TYPE_LABELS: Record<TypeConsentement, string> = {
  chirurgie: 'Consentement chirurgical',
  anesthesie: "Consentement à l'anesthésie",
  transfusion: 'Consentement à la transfusion sanguine',
  geste_invasif: 'Consentement à un geste invasif',
  cesarienne: 'Consentement à la césarienne',
  autre: 'Consentement éclairé',
};

export const CONSENTEMENT_RISQUES_DEFAUT: Record<TypeConsentement, string> = {
  chirurgie:
    'hémorragie, infection, complications anesthésiques, lésion des organes de voisinage, échec du geste, réintervention possible',
  anesthesie:
    'allergie aux produits anesthésiques, difficultés d\'intubation, troubles cardio-respiratoires, nausées et douleurs post-opératoires',
  transfusion:
    'réaction transfusionnelle, allergie, transmission infectieuse résiduelle, surcharge volémique',
  geste_invasif:
    'douleur, saignement, infection, échec du geste, complications propres au geste décrit',
  cesarienne:
    'hémorragie, infection, lésion vésicale ou digestive, complications anesthésiques, risques pour les grossesses ultérieures',
  autre: '',
};

/* ── Fiche d'anesthésie ──────────────────────────────────── */

export const ANESTHESIE_TYPES = [
  'generale',
  'rachianesthesie',
  'peridurale',
  'locoregionale',
  'locale',
  'sedation',
] as const;

export type TypeAnesthesie = (typeof ANESTHESIE_TYPES)[number];

export const ANESTHESIE_TYPE_LABELS: Record<TypeAnesthesie, string> = {
  generale: 'Anesthésie générale',
  rachianesthesie: 'Rachianesthésie',
  peridurale: 'Péridurale',
  locoregionale: 'Locorégionale',
  locale: 'Locale',
  sedation: 'Sédation',
};

export const ANESTHESIE_CLASSES_ASA = ['ASA I', 'ASA II', 'ASA III', 'ASA IV', 'ASA V'] as const;

/* ── Commun : statuts ────────────────────────────────────── */

export const DOCUMENT_STATUTS = ['brouillon', 'valide'] as const;
export type StatutDocument = (typeof DOCUMENT_STATUTS)[number];
