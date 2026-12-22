// Définitions partagées du système d'appel en salle d'attente.
// Utilisable côté serveur et côté client : aucun import serveur ici.

export const SERVICES_FILE = [
  "accueil",
  "caisse",
  "medecin",
  "radio",
  "laboratoire",
  "biologiste",
  "infirmier",
  "sagefemme",
] as const;

export type ServiceFile = (typeof SERVICES_FILE)[number];

export const SERVICE_FILE_LABELS: Record<ServiceFile, string> = {
  accueil: "Accueil",
  caisse: "Caisse",
  medecin: "Consultation médecin",
  radio: "Imagerie",
  laboratoire: "Laboratoire",
  biologiste: "Biologiste",
  infirmier: "Infirmerie",
  sagefemme: "Sage-Femme / Maternité",
};

/**
 * Où l'annonce vocale est jouée : sur les écrans TV, sur le PC de l'agent qui
 * appelle (haut-parleurs locaux), ou les deux. Choisi par l'administrateur.
 */
export const MODES_ANNONCE = ["tv", "local", "les_deux"] as const;
export type ModeAnnonce = (typeof MODES_ANNONCE)[number];
export const MODE_ANNONCE_LABELS: Record<ModeAnnonce, string> = {
  tv: "Écrans TV",
  local: "PC de l'agent (haut-parleurs locaux)",
  les_deux: "Écrans TV et PC de l'agent",
};
export function estModeAnnonce(valeur: unknown): valeur is ModeAnnonce {
  return typeof valeur === "string" && (MODES_ANNONCE as readonly string[]).includes(valeur);
}

export const GENRES_VOIX = ["auto", "femme", "homme"] as const;
export type GenreVoix = (typeof GENRES_VOIX)[number];
export const GENRE_VOIX_LABELS: Record<GenreVoix, string> = {
  auto: "Automatique (voix par défaut de l'appareil)",
  femme: "Femme",
  homme: "Homme",
};
export function estGenreVoix(valeur: unknown): valeur is GenreVoix {
  return typeof valeur === "string" && (GENRES_VOIX as readonly string[]).includes(valeur);
}

export const ELEMENTS_ANNONCE = ["code", "nom", "poste"] as const;
export type ElementAnnonce = (typeof ELEMENTS_ANNONCE)[number];
export const ELEMENT_ANNONCE_LABELS: Record<ElementAnnonce, string> = {
  code: "Code (n° du reçu)",
  nom: "Nom complet du patient",
  poste: "Poste / service (« veuillez vous présenter à la caisse 1 »)",
};
export function estElementAnnonce(valeur: unknown): valeur is ElementAnnonce {
  return typeof valeur === "string" && (ELEMENTS_ANNONCE as readonly string[]).includes(valeur);
}

export interface ParametresVoix {
  genre: GenreVoix;
  vitesse: number;
  volume: number;
  elements: ElementAnnonce[];
  intro: string;
}

export const VOIX_DEFAUT: ParametresVoix = {
  genre: "auto",
  vitesse: 0.8,
  volume: 1,
  elements: ["code", "poste"],
  intro: "Ticket",
};

/** Normalise les paramètres de voix stockés (valeurs par défaut pour les réglages antérieurs). */
export function parametresVoix(annonce: any): ParametresVoix {
  const genre = estGenreVoix(annonce?.genre) ? annonce.genre : VOIX_DEFAUT.genre;
  const vitesse =
    typeof annonce?.vitesse === "number" && annonce.vitesse >= 0.5 && annonce.vitesse <= 1.5
      ? annonce.vitesse
      : VOIX_DEFAUT.vitesse;
  const volume =
    typeof annonce?.volume === "number" && annonce.volume >= 0 && annonce.volume <= 1
      ? annonce.volume
      : VOIX_DEFAUT.volume;
  const bruts = Array.isArray(annonce?.elements) ? annonce.elements : [];
  const elements = ELEMENTS_ANNONCE.filter((e) => bruts.includes(e));
  // intro : chaîne vide autorisée si explicitement stockée, sinon « Ticket ».
  const intro =
    typeof annonce?.intro === "string" && annonce.intro.trim().length <= 30
      ? annonce.intro.trim()
      : VOIX_DEFAUT.intro;
  return { genre, vitesse, volume, elements: elements.length ? elements : [...VOIX_DEFAUT.elements], intro };
}

/** Paramètres d'une annonce jouée sur le PC de l'agent (renvoyés par l'API après un appel). */
export interface AnnonceLocale extends ParametresVoix {
  voix: boolean;
  carillon: boolean;
  repetitions: number;
}

export function estServiceFile(valeur: unknown): valeur is ServiceFile {
  return typeof valeur === "string" && (SERVICES_FILE as readonly string[]).includes(valeur);
}

export const STATUTS_TICKET = [
  "en_attente",
  "appele",
  "en_service",
  "termine",
  "absent",
  "annule",
] as const;

export type StatutTicket = (typeof STATUTS_TICKET)[number];

export const STATUT_TICKET_LABELS: Record<StatutTicket, string> = {
  en_attente: "En attente",
  appele: "Appelé",
  en_service: "En service",
  termine: "Terminé",
  absent: "Absent",
  annule: "Annulé",
};

export const ACTIONS_TICKET = [
  "appeler",
  "rappeler",
  "present",
  "absent",
  "remettre",
  "orienter",
  "terminer",
  "annuler",
] as const;

export type ActionTicket = (typeof ACTIONS_TICKET)[number];

export function estActionTicket(valeur: unknown): valeur is ActionTicket {
  return typeof valeur === "string" && (ACTIONS_TICKET as readonly string[]).includes(valeur);
}

/** Postes d'appel proposés par défaut (ajoutés sans écraser l'existant). */
export const POSTES_DEFAUT: { libelle: string; service: ServiceFile }[] = [
  { libelle: "Accueil 1", service: "accueil" },
  { libelle: "Caisse 1", service: "caisse" },
  { libelle: "Bureau 1", service: "medecin" },
  { libelle: "Bureau 2", service: "medecin" },
  { libelle: "Salle d'imagerie", service: "radio" },
  { libelle: "Salle de prélèvement", service: "laboratoire" },
  { libelle: "Retrait des résultats", service: "biologiste" },
  { libelle: "Salle de soins", service: "infirmier" },
  { libelle: "Cabinet sage-femme", service: "sagefemme" },
];

/**
 * Écrans proposés par défaut : un écran principal actif (tous services) et
 * des écrans par zone, créés inactifs, à activer en cas de salles séparées.
 */
export const ECRANS_DEFAUT: { nom: string; services: ServiceFile[]; actif: boolean }[] = [
  { nom: "Écran principal", services: [], actif: true },
  { nom: "Accueil / Caisse", services: ["accueil", "caisse", "infirmier"], actif: false },
  { nom: "Consultations", services: ["medecin"], actif: false },
  { nom: "Laboratoire", services: ["laboratoire", "biologiste"], actif: false },
  { nom: "Imagerie", services: ["radio"], actif: false },
  { nom: "Maternité", services: ["sagefemme"], actif: false },
];

/** Types de source métier d'un ticket (référence "<type>:<id>"). */
export const TYPES_REFERENCE_TICKET = ["consultation", "examen", "prestation", "prescription"] as const;
export type TypeReferenceTicket = (typeof TYPES_REFERENCE_TICKET)[number];

export function construireReference(type: TypeReferenceTicket, id: string): string {
  return `${type}:${id}`;
}

export function estReferenceTicket(valeur: unknown): valeur is string {
  if (typeof valeur !== "string" || valeur.length > 120) return false;
  const sep = valeur.indexOf(":");
  return sep > 0 && (TYPES_REFERENCE_TICKET as readonly string[]).includes(valeur.slice(0, sep)) && sep < valeur.length - 1;
}

/** Jour civil courant (heure locale du serveur) au format "YYYY-MM-DD". */
export function jourCourant(date: Date = new Date()): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}

/** Affichage du numéro de ticket sur 3 chiffres (12 → "012"). */
export function numeroAffiche(numero: number): string {
  return String(numero).padStart(3, "0");
}

/**
 * Numéro montré aux agents et aux écrans : le code prestation de la source
 * (ex. « JK012 ») quand il existe, sinon le compteur journalier.
 */
export function numeroTicketAffiche(t: { numero: number; codePrestation?: string | null }): string {
  return t.codePrestation || numeroAffiche(t.numero);
}
