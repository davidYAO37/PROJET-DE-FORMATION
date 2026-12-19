export const LICENCE_MODULES = [
  { code: "accueil", label: "Accueil / Patients", servicePath: "/pages/serviceaccueil" },
  { code: "medecin", label: "Médecin / Consultation", servicePath: "/pages/servicemedecin" },
  { code: "personnel", label: "Personnel & RH", servicePath: "/pages/gestion/personnel" },
  { code: "parc_informatique", label: "Parc informatique", servicePath: "/pages/gestion/parc_informatique" },
  { code: "consommables", label: "Consommables", servicePath: "/pages/gestion/consommables" },
  { code: "dentaire", label: "Cabinet dentaire", servicePath: "/pages/servicedentaire" },
  { code: "infirmier", label: "Infirmier / Soins", servicePath: "/pages/serviceinfirmier" },
  { code: "sagefemme", label: "Sage-Femme / Maternité", servicePath: "/pages/servicesagefemme" },
  { code: "laboratoire", label: "Laboratoire", servicePath: "/pages/servicelaboratoire" },
  { code: "biologiste", label: "Biologiste", servicePath: "/pages/servicebiologiste" },
  { code: "radio", label: "Radio / Imagerie", servicePath: "/pages/serviceradio" },
  { code: "pharmacie", label: "Pharmacie", servicePath: "/pages/servicepharmacie" },
  { code: "caisse", label: "Caisse", servicePath: "/pages/servicecaisse" },
  { code: "facturation", label: "Facturation", servicePath: "/pages/servicefacturation" },
  { code: "comptabilite", label: "Comptabilité", servicePath: "/pages/servicecomptabilite" },
  { code: "hospitalisation", label: "Hospitalisation", servicePath: "/pages/examenhospitalisation" },
  { code: "operation", label: "Paramétrage opération", servicePath: "/pages/parametrageoperation" },
  { code: "impressions", label: "Impressions", servicePath: "/pages/MesImpressions" },
  { code: "portail_patient", label: "Portail Patient", servicePath: "/portail" },
  { code: "salle_attente", label: "Salle d'attente / Appel patients", servicePath: "/pages/salle-attente" },
  { code: "fne", label: "Factures normalisées (FNE)", servicePath: "/pages/servicecomptabilite/fne" },
] as const;

export type LicenceModuleCode = (typeof LICENCE_MODULES)[number]["code"];

export const ALL_MODULE_CODES: LicenceModuleCode[] = LICENCE_MODULES.map((m) => m.code);
