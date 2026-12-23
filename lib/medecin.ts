// Définitions partagées des praticiens répertoriés dans la collection
// Medecin : médecin, infirmier et sage-femme y figurent dans une fiche
// unique distinguée par `service`. Toute fiche peut être choisie comme
// prescripteur d'une consultation (Consultation.IDMEDECIN) et alimente la
// file d'attente du praticien (attenteMedecin).
// Utilisable côté serveur et côté client : aucun import mongoose ici.

export const SERVICES_PRATICIEN = ["medecin", "infirmier", "sagefemme"] as const;
export type ServicePraticien = (typeof SERVICES_PRATICIEN)[number];

export const SERVICE_PRATICIEN_LABELS: Record<ServicePraticien, string> = {
  medecin: "Médecin",
  infirmier: "Infirmier(ère)",
  sagefemme: "Sage-femme",
};

export function estServicePraticien(valeur: unknown): valeur is ServicePraticien {
  return typeof valeur === "string" && (SERVICES_PRATICIEN as readonly string[]).includes(valeur);
}

/** Service d'une fiche praticien ; repli "medecin" pour les données antérieures. */
export function servicePraticien(valeur: unknown): ServicePraticien {
  return estServicePraticien(valeur) ? valeur : "medecin";
}

/**
 * Type du compte utilisateur associé à une fiche praticien. Le rôle d'origine
 * est conservé (écrans infirmier / sage-femme) : l'accès à la consultation est
 * ajouté par les permissions (module "medecin"), pas par le type.
 */
export function typeUtilisateurPraticien(service: ServicePraticien, specialite?: string): string {
  if (service === "infirmier") return "infirmier";
  if (service === "sagefemme") return "sagefemme";
  return specialite?.toLowerCase().trim() === "radiologie" ? "radiologue" : "medecin";
}

/** Libellé « Nom Prénoms — Service » pour les listes de prescripteurs. */
export function libellePraticien(m: { nom?: string; prenoms?: string; service?: string }): string {
  const nom = [m.nom, m.prenoms].filter(Boolean).join(" ");
  const service = servicePraticien(m.service);
  return service === "medecin" ? nom : `${nom} — ${SERVICE_PRATICIEN_LABELS[service]}`;
}

/** Spécialités proposées selon le service de la fiche praticien. */
export const SPECIALITES_MEDECIN = [
  "Médecine Générale",
  "Anesthésiologie",
  "Cardiologie",
  "Chirurgie Générale",
  "Chirurgie Orthopédique",
  "Chirurgie Pédiatrique",
  "Chirurgie Plastique",
  "Chirurgie Thoracique",
  "Chirurgie Vasculaire",
  "Chirurgie Dentaire",
  "Dermatologie",
  "Endocrinologie",
  "Gastro-entérologie",
  "Gériatrie",
  "Gynécologie-Obstétrique",
  "Hématologie",
  "Hépato-gastroentérologie",
  "Infectiologie",
  "Médecine Interne",
  "Médecine d'Urgence",
  "Médecine du Travail",
  "Médecine Légale",
  "Médecine Nucléaire",
  "Médecine Physique et Réadaptation",
  "Néphrologie",
  "Neurochirurgie",
  "Neurologie",
  "Oncologie",
  "Ophtalmologie",
  "ORL (Oto-Rhino-Laryngologie)",
  "Orthopédie",
  "Pédiatrie",
  "Pneumologie",
  "Psychiatrie",
  "Radiologie",
  "Rhumatologie",
  "Stomatologie",
  "Urologie",
] as const;

export const SPECIALITES_INFIRMIER = [
  "Infirmier(ère) généraliste",
  "Infirmier(ère) anesthésiste (IADE)",
  "Infirmier(ère) de bloc opératoire (IBODE)",
  "Infirmier(ère) pédiatrique",
  "Infirmier(ère) de maternité",
  "Infirmier(ère) d'urgence",
  "Infirmier(ère) de soins intensifs",
  "Aide-soignant(e)",
  "Autre",
] as const;

export const SPECIALITES_SAGEFEMME = [
  "Sage-femme",
  "Maïeuticien(ne)",
  "Échographie obstétricale",
  "Suivi périnatal",
  "Réanimation néonatale",
  "Planning familial / sexologie",
  "Autre",
] as const;

export function specialitesPourService(service: ServicePraticien): readonly string[] {
  if (service === "infirmier") return SPECIALITES_INFIRMIER;
  if (service === "sagefemme") return SPECIALITES_SAGEFEMME;
  return SPECIALITES_MEDECIN;
}
