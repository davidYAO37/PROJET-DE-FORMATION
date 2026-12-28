export interface GuidePoint {
  image: string;
  title: string;
  detail: string;
  steps?: string[];
  astuce?: string;
}

export interface GuideScenario {
  title: string;
  steps: string[];
}

export interface GuideService {
  code: string;
  label: string;
  icon: string;
  color: string;
  intro: string;
  /** Qui utilise ce service / rôle requis. */
  profils: string;
  /** Comment y accéder (menu, URL après connexion). */
  acces: string;
  /** Code licence de LICENCE_MODULES si applicable. */
  module?: string;
  /** 2 à 4 scénarios pas-à-pas du quotidien. */
  priseEnMain: GuideScenario[];
  /** Un point par entrée du menu latéral du service, titre = libellé exact du menu. */
  points: GuidePoint[];
}

export const GUIDE_SERVICES: GuideService[] = [
  {
    code: "premiers-pas",
    label: "Premiers pas",
    icon: "bi-compass",
    color: "primary",
    intro:
      "Tout ce qu'il faut savoir avant de commencer : se connecter, se repérer dans l'interface, gérer son mot de passe et comprendre pourquoi certains menus peuvent être absents.",
    profils: "Tous les utilisateurs de l'établissement.",
    acces: "Page de connexion publique : /connexion",
    priseEnMain: [
      {
        title: "Se connecter pour la première fois",
        steps: [
          "Ouvrez la page de connexion de l'établissement (/connexion).",
          "Saisissez l'adresse email et le mot de passe communiqués par l'administrateur.",
          "Cliquez sur « Se connecter » : vous êtes redirigé vers le tableau de bord de votre service.",
          "En cas d'erreur, vérifiez l'orthographe de l'email ; après 4 tentatives échouées, le compte est bloqué 30 minutes.",
        ],
      },
      {
        title: "Se repérer dans l'interface",
        steps: [
          "Le menu latéral à gauche liste les écrans de votre service, regroupés par rubriques.",
          "Sur mobile ou petit écran, le menu se replie : utilisez le bouton burger en haut pour l'ouvrir.",
          "Les entrées marquées d'une puce affichent un compteur en temps réel (patients en attente, factures à traiter...).",
          "Certaines entrées ouvrent une fenêtre au-dessus de la page en cours plutôt qu'une nouvelle page.",
        ],
      },
      {
        title: "Changer son mot de passe et se déconnecter",
        steps: [
          "Dans le menu latéral de votre service, cliquez sur « Mot de passe ».",
          "Saisissez l'ancien mot de passe puis le nouveau, et confirmez.",
          "Pour quitter, utilisez le bouton de déconnexion : la session est fermée et la page de connexion s'affiche.",
        ],
      },
    ],
    points: [
      {
        image: "/guide/premiers-pas/01-connexion.png",
        title: "Page de connexion",
        detail:
          "La page /connexion demande l'email et le mot de passe du compte. Après validation, l'utilisateur est redirigé automatiquement vers l'accueil de son service (accueil, médecin, caisse, etc.).",
        astuce:
          "Après 4 tentatives échouées, le compte est verrouillé 30 minutes ; un administrateur peut aussi le débloquer.",
      },
      {
        image: "/guide/premiers-pas/02-menu-lateral.png",
        title: "Menu latéral et navigation",
        detail:
          "Chaque service possède son propre menu latéral. Les rubriques regroupent les écrans ; les entrées avec « # » ouvrent une fenêtre modale, les autres une page dédiée. Sur mobile, le menu se masque derrière le bouton burger.",
      },
      {
        image: "/guide/premiers-pas/03-mot-de-passe.png",
        title: "Mot de passe",
        detail:
          "Présent dans tous les menus de service, « Mot de passe » ouvre une fenêtre permettant de changer son mot de passe en saisissant l'ancien puis le nouveau.",
      },
      {
        image: "/guide/premiers-pas/04-licence-modules.png",
        title: "Licence et modules masqués",
        detail:
          "Les menus visibles dépendent de la licence de l'établissement : un module non inclus dans la licence (par exemple la dentaire ou le portail patient) n'apparaît ni dans les menus ni dans la navigation. Si la licence est bloquée, l'accès est refusé à la connexion.",
      },
    ],
  },
  {
    code: "administration",
    label: "Administration",
    icon: "bi-shield-lock",
    color: "dark",
    intro:
      "L'administrateur pilote l'établissement : tableau de bord global, accès à tous les services, paramétrage, utilisateurs et licence.",
    profils: "Utilisateurs de type « admin » (et « adminsuper » pour la gestion des entreprises et des plans de licence).",
    acces: "Après connexion : /dashboard. Menu latéral d'administration avec liens vers tous les services et les paramètres.",
    priseEnMain: [
      {
        title: "Créer un utilisateur et lui donner un service",
        steps: [
          "Ouvrez « Utilisateurs » dans le menu d'administration (/dashboard/signup).",
          "Renseignez nom, prénom, email, rôle (service) et mot de passe provisoire.",
          "Validez : l'utilisateur peut se connecter ; ses services et actions peuvent être personnalisés ensuite.",
        ],
      },
      {
        title: "Vérifier la licence et les modules",
        steps: [
          "Ouvrez « Licence » (/dashboard/licence).",
          "Contrôlez l'état de la licence, les modules inclus et la date de fin éventuelle.",
          "Un module absent de la licence est masqué dans tous les menus de l'établissement.",
        ],
      },
      {
        title: "Paramétrer l'établissement",
        steps: [
          "Ouvrez la rubrique « Paramètres » du menu d'administration.",
          "Renseignez les médecins, les actes et tarifs, les assurances, les chambres, les modes de paiement et les paramètres de laboratoire.",
          "Utilisez les boutons « Paramétrage par défaut » des écrans concernés pour créer les référentiels standard (types d'actes, assurances, paramètres de biologie).",
        ],
      },
    ],
    points: [
      { image: "/guide/administration/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Le tableau de bord administrateur (/dashboard) donne une vue synthétique de l'activité de l'établissement et l'accès rapide aux différents services." },
      { image: "/guide/administration/02-vue-direction.png", title: "Vue direction", detail: "La page /dashboard/direction présente les indicateurs de pilotage destinés à la direction de l'établissement." },
      { image: "/guide/administration/03-services.png", title: "Accès aux services", detail: "Le menu d'administration liste un lien direct vers le tableau de bord de chaque service activé par la licence (accueil, médecin, caisse, pharmacie, laboratoire, comptabilité, facturation, etc.)." },
      { image: "/guide/administration/04-salle-attente.png", title: "Écran de la salle d'attente", detail: "L'entrée dédiée (/dashboard/salle-attente) ouvre l'écran d'appel et de suivi de la salle d'attente, à afficher dans la zone d'attente des patients." },
      { image: "/guide/administration/05-parametres.png", title: "Paramètres", detail: "La rubrique Paramètres regroupe le paramétrage de l'établissement : actes et tarifs, médecins et prescripteurs, assurances et sociétés partenaires, chambres, modes de paiement, pharmacie et médicaments, paramètres de laboratoire et de biochimie, réglages de la salle d'attente." },
      { image: "/guide/administration/06-utilisateurs.png", title: "Utilisateurs", detail: "L'écran de gestion des utilisateurs (/dashboard/signup) permet de créer les comptes, choisir le rôle (service) et personnaliser services et actions de chaque compte." },
      { image: "/guide/administration/07-licence.png", title: "Licence", detail: "La page « Ma licence » (/dashboard/licence) affiche l'état de la licence de l'établissement : type, modules inclus, échéances et maintenance." },
      { image: "/guide/administration/08-entreprise.png", title: "Entreprises (super-admin)", detail: "Réservé au super-admin : /dashboard/parametres/entreprise liste les établissements clients, permet d'en créer, de modifier leurs informations et options métier, de se connecter à leur place et de lancer les mises à jour de base." },
      { image: "/guide/administration/09-licences-plans.png", title: "Gestion des licences (super-admin)", detail: "Réservé au super-admin : /dashboard/parametres/licences permet de gérer les entreprises clientes, leurs plans de licence, leurs modules et leur statut." },
    ],
  },
  {
    code: "accueil",
    label: "Service Accueil",
    icon: "bi-people-fill",
    color: "primary",
    module: "accueil",
    intro:
      "Le service Accueil est le point d'entrée du patient : enregistrement, salle d'attente, transfert vers un médecin et suivi des rendez-vous du jour. Voici, point par point, chaque élément de son menu latéral.",
    profils: "Agents d'accueil (type « accueil » ou « accueil-caisse »).",
    acces: "Après connexion : /pages/serviceaccueil/tpatient. Menu latéral « Accueil ».",
    priseEnMain: [
      {
        title: "Enregistrer un nouveau patient et l'orienter",
        steps: [
          "Ouvrez « Accueil Patient ».",
          "Recherchez le patient pour éviter un doublon ; s'il est inconnu, remplissez le formulaire d'enregistrement (identité, contact, assurance).",
          "Validez : le patient obtient un code dossier et un code prestation.",
          "Utilisez « Transférer un patient » ou l'orientation proposée pour l'envoyer vers le médecin ou le service demandé : il apparaît dans la salle d'attente de ce service.",
        ],
      },
      {
        title: "Gérer la salle d'attente du matin",
        steps: [
          "Ouvrez « Salle d'attente » pour voir les consultations prévues du jour.",
          "Vérifiez l'arrivée des patients et leur orientation ; « Actualiser » recharge la liste.",
          "Utilisez « Appel patients » pour appeler nominativement un patient sur l'écran de la salle d'attente.",
        ],
      },
      {
        title: "Saisir les constantes avant la consultation",
        steps: [
          "Ouvrez « Constantes ».",
          "Recherchez le patient par son code prestation.",
          "Saisissez tension, température, poids et pouls, puis validez : le médecin retrouve les constantes dans le dossier.",
        ],
      },
    ],
    points: [
      { image: "/guide/accueil/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Vue d'ensemble du service : patients reçus du jour, patients en attente, rendez-vous du jour, avis d'hospitalisation à admettre et planning des rendez-vous (filtrable par jour, semaine ou mois)." },
      { image: "/guide/accueil/02-accueil-patient.png", title: "Accueil Patient", detail: "Formulaire pour enregistrer un nouveau patient ou retrouver un patient existant à l'arrivée à la clinique, avant de l'orienter vers un service." },
      { image: "/guide/accueil/03-salle-attente.png", title: "Salle d'attente", detail: "Ouvre la fenêtre « Salle d'attente du jour » avec la liste des consultations prévues ; le bouton « Actualiser » rafraîchit la liste en temps réel." },
      { image: "/guide/accueil/04-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients (/pages/serviceaccueil/salle-attente) : sélection du patient à appeler et diffusion de l'appel sur l'écran de la salle d'attente. Module « Salle d'attente / Appel patients » requis." },
      { image: "/guide/accueil/05-transferer-patient.png", title: "Transférer un patient", detail: "Ouvre une fenêtre où vous saisissez le code prestation du patient, puis cliquez sur « Rechercher » pour le transférer vers le médecin ou un autre service." },
      { image: "/guide/accueil/06-constantes.png", title: "Constantes", detail: "Ouvre le formulaire de saisie des constantes du patient (tension, température, poids, pouls...) avant sa consultation." },
      { image: "/guide/accueil/07-planning-medecin.png", title: "Planning Médecin", detail: "Affiche la liste des plannings de consultation de chaque médecin, pour orienter le patient vers un médecin disponible." },
      { image: "/guide/accueil/08-disponibilite-medecin.png", title: "Disponibilité Médecin", detail: "Permet de vérifier les créneaux de disponibilité d'un médecin avant de programmer ou d'orienter un rendez-vous." },
      { image: "/guide/accueil/09-statistiques-rdv.png", title: "Statistiques RDV", detail: "Page de statistiques des rendez-vous (/pages/statistiques-rendezvous) : volume et suivi des rendez-vous sur la période choisie." },
      { image: "/guide/accueil/10-point-de-saisie.png", title: "Point de saisie", detail: "Récapitule les opérations saisies par l'agent d'accueil dans la journée (contrôle et suivi de l'activité)." },
      { image: "/guide/accueil/11-statistiques.png", title: "Statistiques", detail: "Page de statistiques du service accueil (/pages/serviceaccueil/statistiques) : activité de réception des patients sur la période choisie." },
      { image: "/guide/accueil/12-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide, accessible à tout moment depuis le menu." },
      { image: "/guide/accueil/13-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "salle-attente",
    label: "Salle d'attente & appel patients",
    icon: "bi-megaphone-fill",
    color: "warning",
    module: "salle_attente",
    intro:
      "Le module Salle d'attente gère les tickets d'attente et l'appel des patients sur un écran dédié, par service ou globalement.",
    profils: "Agents d'accueil et tout service qui appelle ses patients (médecin, laboratoire, caisse...).",
    acces: "Entrée « Appel patients » dans le menu de chaque service, écran global /dashboard/salle-attente, écran public d'affichage /pages/salle-attente.",
    priseEnMain: [
      {
        title: "Appeler un patient",
        steps: [
          "Ouvrez « Appel patients » dans votre service.",
          "Sélectionnez le patient ou le ticket à appeler.",
          "L'appel s'affiche immédiatement sur l'écran de la salle d'attente.",
        ],
      },
      {
        title: "Installer l'écran d'affichage",
        steps: [
          "Ouvrez la page d'écran (/pages/salle-attente) sur un poste ou une TV de la zone d'attente.",
          "L'écran affiche en continu les appels en cours et les tickets récents.",
          "Les réglages (services affichés, écrans) se font dans Paramètres > Salle d'attente côté administration.",
        ],
      },
    ],
    points: [
      { image: "/guide/salle-attente/01-appel-patients.png", title: "Appel patients (par service)", detail: "Page d'appel propre à chaque service : liste des patients en attente du service et bouton d'appel qui diffuse le nom sur l'écran de la salle d'attente." },
      { image: "/guide/salle-attente/02-ecran-attente.png", title: "Écran de la salle d'attente", detail: "Écran d'affichage continu (/pages/salle-attente et /dashboard/salle-attente) montrant les derniers appels et les tickets en cours, destiné à une TV ou un écran de la zone d'attente." },
      { image: "/guide/salle-attente/03-reglages.png", title: "Réglages de la salle d'attente", detail: "Paramétrage administrateur (/dashboard/parametres/salle-attente) : services concernés, écrans enregistrés et génération de jetons d'écran." },
    ],
  },
  {
    code: "medecin",
    label: "Service Médecin",
    icon: "bi-person-badge-fill",
    color: "success",
    module: "medecin",
    intro:
      "Le tableau de bord Médecin permet de gérer les consultations, prescriptions et rendez-vous. Détail de chaque item du menu.",
    profils: "Médecins et praticiens consultants (type « medecin »).",
    acces: "Après connexion : /pages/servicemedecin/tmedecin. Menu latéral « Médecin ».",
    priseEnMain: [
      {
        title: "Recevoir un patient en consultation",
        steps: [
          "Ouvrez « Patient en attente » : la liste affiche les patients orientés vers vous.",
          "Ouvrez le dossier du patient pour consulter ses antécédents et constantes.",
          "Saisissez la consultation (motif, diagnostic, actes) puis validez.",
        ],
      },
      {
        title: "Prescrire examens et ordonnance",
        steps: [
          "Ouvrez « Saisir fiche prescription ».",
          "Choisissez le patient et ajoutez les actes (laboratoire, radiologie) ou les médicaments.",
          "Validez : les examens partent au laboratoire/radio et les médicaments à la pharmacie et à la caisse.",
        ],
      },
    ],
    points: [
      { image: "/guide/medecin/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Affiche les patients reçus, en attente et les rendez-vous du jour, ainsi que la liste des patients avec leur dossier (nom, âge, sexe, contact, code dossier)." },
      { image: "/guide/medecin/02-patient-en-attente.png", title: "Patient en attente", detail: "Liste des patients actuellement en salle d'attente pour ce médecin, prêts à être reçus en consultation ; une puce affiche le nombre en attente." },
      { image: "/guide/medecin/03-mes-rendez-vous.png", title: "Mes Rendez-Vous", detail: "Ouvre la fenêtre de gestion des rendez-vous et de la disponibilité du médecin pour planifier ou consulter ses créneaux ; une puce signale les rendez-vous du jour." },
      { image: "/guide/medecin/04-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente du service médecin (module Salle d'attente requis)." },
      { image: "/guide/medecin/05-cabinet-dentaire.png", title: "Cabinet dentaire", detail: "Raccourci vers le tableau de bord du cabinet dentaire (/pages/servicedentaire/tdentaire), visible si le module « Cabinet dentaire » est inclus dans la licence." },
      { image: "/guide/medecin/06-saisir-fiche-prescription.png", title: "Saisir fiche prescription", detail: "Formulaire pour rédiger une ordonnance ou prescrire des examens (laboratoire, radiologie) pour un patient en consultation." },
      { image: "/guide/medecin/07-comptes-rendus-radio.png", title: "Comptes rendus Radio", detail: "Fenêtre listant les comptes rendus d'imagerie transmis par le service Radiologie pour les patients du médecin." },
      { image: "/guide/medecin/08-statistiques.png", title: "Statistiques", detail: "Page de statistiques de l'activité de consultation du médecin (nombre de patients, actes réalisés, etc.)." },
      { image: "/guide/medecin/09-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/medecin/10-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "dentaire",
    label: "Cabinet dentaire",
    icon: "bi-clipboard2-pulse",
    color: "info",
    module: "dentaire",
    intro:
      "Le cabinet dentaire gère le parcours propre à l'odontologie : consultations dentaires, odontogramme FDI, plans de traitement et devis envoyés en caisse.",
    profils: "Chirurgiens-dentistes ; accessible aussi depuis le menu Médecin (« Cabinet dentaire »).",
    acces: "Tableau de bord : /pages/servicedentaire/tdentaire.",
    priseEnMain: [
      {
        title: "Réaliser une consultation dentaire",
        steps: [
          "Ouvrez le tableau de bord dentaire et sélectionnez le patient.",
          "Renseignez l'odontogramme (dents concernées, actes par dent).",
          "Constituez le plan de traitement et envoyez la prestation en caisse pour facturation.",
        ],
      },
    ],
    points: [
      { image: "/guide/dentaire/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Tableau de bord du cabinet dentaire : patients à recevoir, consultations dentaires en cours et accès à l'odontogramme et aux plans de traitement." },
      { image: "/guide/dentaire/02-statistiques.png", title: "Statistiques", detail: "Statistiques d'activité du cabinet dentaire (/pages/servicedentaire/statistiques)." },
      { image: "/guide/dentaire/03-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/dentaire/04-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "infirmier",
    label: "Service Infirmier / Soins",
    icon: "bi-heart-pulse-fill",
    color: "info",
    module: "infirmier",
    intro:
      "Le service Infirmier suit les patients pris en charge et la gestion des patients hospitalisés.",
    profils: "Infirmiers et personnels de soins (type « infirmier »).",
    acces: "Après connexion : /pages/serviceinfirmier/tinfirmier. Menu latéral « Infirmier ».",
    priseEnMain: [
      {
        title: "Admettre un patient hospitalisé",
        steps: [
          "Sur le tableau de bord, repérez les avis d'hospitalisation à admettre.",
          "Cliquez sur « Admettre un patient » et attribuez une chambre et un lit via « Gestion Chambre ».",
          "Le patient apparaît ensuite dans « Patients hospitalisés » pour le suivi des soins.",
        ],
      },
      {
        title: "Saisir les constantes d'un patient",
        steps: [
          "Ouvrez « Constantes » et recherchez le patient.",
          "Saisissez les valeurs mesurées (tension, température, poids, pouls).",
          "Validez : la mesure est horodatée et visible dans le dossier patient.",
        ],
      },
    ],
    points: [
      { image: "/guide/infirmier/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Affiche les patients en charge, le nombre de constantes saisies aujourd'hui, le total d'observations, et les avis d'hospitalisation à admettre (avec « Admettre un patient » et « Gestion Chambre »)." },
      { image: "/guide/infirmier/02-patients-en-attente.png", title: "Patients en attente", detail: "Liste des patients orientés vers le service soins et en attente de prise en charge." },
      { image: "/guide/infirmier/03-salle-attente.png", title: "Salle d'attente", detail: "Fenêtre de la salle d'attente du jour pour suivre les passages prévus." },
      { image: "/guide/infirmier/04-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente du service soins (module Salle d'attente requis)." },
      { image: "/guide/infirmier/05-liste-des-patients.png", title: "Liste des patients", detail: "Liste complète des patients actuellement pris en charge par l'infirmier connecté, avec accès à leur dossier." },
      { image: "/guide/infirmier/06-patients-hospitalises.png", title: "Patients hospitalisés", detail: "Liste des patients hospitalisés à suivre : saisie des constantes quotidiennes et des observations de soins ; une puce indique leur nombre." },
      { image: "/guide/infirmier/07-constantes.png", title: "Constantes", detail: "Ouvre le formulaire de saisie des constantes du patient avant consultation ou pendant l'hospitalisation." },
      { image: "/guide/infirmier/08-statistiques.png", title: "Statistiques", detail: "Statistiques du service soins (constantes saisies, patients pris en charge) sur la période choisie." },
      { image: "/guide/infirmier/09-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/infirmier/10-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "sagefemme",
    label: "Service Sage-Femme / Maternité",
    icon: "bi-person-hearts",
    color: "danger",
    module: "sagefemme",
    intro:
      "Le service Sage-Femme couvre le suivi de la grossesse, l'accompagnement de l'accouchement, les suites de couches et la gynécologie de prévention.",
    profils: "Sages-femmes (type « sagefemme »).",
    acces: "Après connexion : /pages/servicesagefemme/tsagefemme. Menu latéral « Sage-Femme ».",
    priseEnMain: [
      {
        title: "Ouvrir un carnet de grossesse",
        steps: [
          "Ouvrez « Carnet de grossesse » et sélectionnez la patiente.",
          "Créez la grossesse (DDR, terme prévu, antécédents).",
          "Enregistrez ensuite chaque CPN comme une visite du carnet : constantes, examens, prochaine visite.",
        ],
      },
      {
        title: "Suivre un travail et un accouchement",
        steps: [
          "Une patiente admise en travail apparaît dans « Travaux en cours ».",
          "Saisissez les suivis de travail (dilatation, rythme cardiaque fœtal, observations) au fil de l'évolution.",
          "À l'accouchement, renseignez le dossier d'accouchement et le nouveau-né ; la patiente passe ensuite en suites de couches / hospitalisation.",
        ],
      },
    ],
    points: [
      { image: "/guide/sagefemme/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Vue d'ensemble de l'activité maternité : patientes en charge, constantes saisies aujourd'hui, observations et avis d'hospitalisation à admettre." },
      { image: "/guide/sagefemme/02-patients-en-attente.png", title: "Patients en attente", detail: "Liste des patientes orientées vers le service sage-femme et en attente de prise en charge." },
      { image: "/guide/sagefemme/03-salle-attente.png", title: "Salle d'attente", detail: "Fenêtre de la salle d'attente du jour du service maternité." },
      { image: "/guide/sagefemme/04-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patientes en salle d'attente du service (module Salle d'attente requis)." },
      { image: "/guide/sagefemme/05-liste-des-patientes.png", title: "Liste des patientes", detail: "Liste complète des patientes actuellement prises en charge par la sage-femme connectée." },
      { image: "/guide/sagefemme/06-carnet-de-grossesse.png", title: "Carnet de grossesse", detail: "Carnets de grossesse ouverts : création d'une grossesse, visites CPN, examens et suivi jusqu'au terme." },
      { image: "/guide/sagefemme/07-travaux-en-cours.png", title: "Travaux en cours", detail: "Patientes actuellement en travail : saisie des suivis de travail (dilatation, RCF, observations) puis dossier d'accouchement et nouveau-né ; une puce signale les travaux en cours." },
      { image: "/guide/sagefemme/08-patientes-hospitalisees.png", title: "Patientes hospitalisées", detail: "Patientes hospitalisées (suites de couches, observations) avec saisie des constantes et observations ; une puce indique leur nombre." },
      { image: "/guide/sagefemme/09-constantes.png", title: "Constantes", detail: "Ouvre le formulaire de saisie des constantes de la patiente." },
      { image: "/guide/sagefemme/10-planning-des-soins.png", title: "Planning des soins", detail: "Planning des soins de la maternité : actes et soins planifiés à réaliser pour chaque patiente." },
      { image: "/guide/sagefemme/11-prescriptions-a-executer.png", title: "Prescriptions à exécuter", detail: "Prescriptions médicales à exécuter par la sage-femme (administrations de médicaments, soins prescrits)." },
      { image: "/guide/sagefemme/12-ordonnance-ambulatoire.png", title: "Ordonnance ambulatoire", detail: "Rédaction d'une ordonnance ambulatoire pour une patiente, envoyée à la pharmacie et à la caisse." },
      { image: "/guide/sagefemme/13-documents-medicaux.png", title: "Documents médicaux", detail: "Fenêtre de génération des documents médicaux (certificats, courriers) pour la patiente." },
      { image: "/guide/sagefemme/14-statistiques.png", title: "Statistiques", detail: "Statistiques du service maternité sur la période choisie." },
      { image: "/guide/sagefemme/15-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/sagefemme/16-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "laboratoire",
    label: "Service Laboratoire",
    icon: "bi-eyedropper",
    color: "primary",
    module: "laboratoire",
    intro:
      "Le service Laboratoire réceptionne les examens prescrits, saisit les résultats et les transmet au biologiste ou au prescripteur.",
    profils: "Techniciens de laboratoire (type « technicienlabo »).",
    acces: "Après connexion : /pages/servicelaboratoire/tlaboratoire. Menu latéral « Laboratoire ».",
    priseEnMain: [
      {
        title: "Réceptionner un examen prescrit",
        steps: [
          "Sur le tableau de bord, la liste « à réceptionner » affiche les examens prescrits et facturés.",
          "Cliquez sur « Nouvelle Réception » ou sur l'examen du patient et confirmez la réception de l'échantillon.",
          "L'examen passe alors dans la liste « à saisir ».",
        ],
      },
      {
        title: "Saisir et transmettre un résultat",
        steps: [
          "Ouvrez l'examen à saisir : les paramètres définis dans « Paramètres Examens » / « Paramètres Biochimie » s'affichent.",
          "Saisissez chaque valeur (les plages de référence sont rappelées).",
          "Transmettez le résultat : il part en validation chez le biologiste, puis au prescripteur.",
        ],
      },
    ],
    points: [
      { image: "/guide/laboratoire/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Liste des examens à réceptionner sur la période choisie, avec les boutons « Nouvelle Réception » et « Résultats » ; une puce indique le volume à traiter." },
      { image: "/guide/laboratoire/02-accueil-patient.png", title: "Accueil Patient", detail: "Formulaire pour réceptionner un patient venant réaliser un examen prescrit par un médecin." },
      { image: "/guide/laboratoire/03-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente du laboratoire (module Salle d'attente requis)." },
      { image: "/guide/laboratoire/04-liste-resultat-retour.png", title: "Liste Resultat Retour", detail: "Suivi des résultats d'examens en attente de retour vers le service prescripteur." },
      { image: "/guide/laboratoire/05-resultats-valides.png", title: "Resultats Validés", detail: "Fenêtre listant les résultats déjà validés, avec recherche par période, numéro de prestation ou nom de patient." },
      { image: "/guide/laboratoire/06-gestion-automates.png", title: "Gestion des automates", detail: "Configuration de la connexion aux automates de laboratoire pour la récupération automatique des résultats d'examens (Easy Connect)." },
      { image: "/guide/laboratoire/07-parametres-examens.png", title: "Paramètres Examens", detail: "Définition des examens de biologie proposés par le laboratoire (libellés, tarifs, unités) ; le bouton « Paramètres par défaut » applique les gabarits standard." },
      { image: "/guide/laboratoire/08-parametres-biochimie.png", title: "Paramètres Biochimie", detail: "Définition des paramètres et valeurs de référence utilisés pour les analyses de biochimie." },
      { image: "/guide/laboratoire/09-intrants.png", title: "Intrants", detail: "Gestion des intrants du laboratoire (réactifs, consommables) : stock, alertes de péremption et mouvements. Visible si l'option « Gestion des intrants » est activée pour l'entreprise." },
      { image: "/guide/laboratoire/10-statistiques.png", title: "Statistiques", detail: "Statistiques d'activité du laboratoire sur la période choisie." },
      { image: "/guide/laboratoire/11-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/laboratoire/12-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "biologiste",
    label: "Service Biologiste",
    icon: "bi-microscope",
    color: "info",
    module: "biologiste",
    intro:
      "Le biologiste valide les résultats biologiques saisis par le laboratoire avant leur transmission au médecin prescripteur.",
    profils: "Biologistes (type « biologiste »).",
    acces: "Après connexion : /pages/servicebiologiste/tbiologiste. Menu latéral « Biologiste ».",
    priseEnMain: [
      {
        title: "Valider un résultat d'examen",
        steps: [
          "Ouvrez « Examens à valider » : les résultats saisis par le laboratoire sont listés.",
          "Ouvrez l'examen, contrôlez les valeurs saisies et les plages de référence.",
          "Validez : le résultat devient « validé » et est transmis au prescripteur ; il apparaît dans « Liste Examens Validés ».",
        ],
      },
    ],
    points: [
      { image: "/guide/biologiste/01-accueil-patient.png", title: "Accueil Patient", detail: "Réception d'un patient venant réaliser un examen biologique prescrit." },
      { image: "/guide/biologiste/02-examens-a-valider.png", title: "Examens à valider", detail: "Tableau de bord listant les résultats biologiques à valider sur la période sélectionnée ; une puce indique le nombre en attente." },
      { image: "/guide/biologiste/03-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente du service (module Salle d'attente requis)." },
      { image: "/guide/biologiste/04-liste-examens-valides.png", title: "Liste Examens Validés", detail: "Historique des examens déjà validés, consultable par période." },
      { image: "/guide/biologiste/05-gestion-automates.png", title: "Gestion des automates", detail: "Configuration des automates connectés au laboratoire (récupération automatique des résultats)." },
      { image: "/guide/biologiste/06-parametres-examens.png", title: "Paramètres Examens", detail: "Définition des examens de biologie proposés et de leurs caractéristiques." },
      { image: "/guide/biologiste/07-parametres-biochimie.png", title: "Paramètres Biochimie", detail: "Définition des paramètres et valeurs de référence en biochimie." },
      { image: "/guide/biologiste/08-intrants.png", title: "Intrants", detail: "Gestion des intrants du laboratoire côté biologiste (stock de réactifs, alertes). Visible si l'option « Gestion des intrants » est activée." },
      { image: "/guide/biologiste/09-releve-de-compte.png", title: "Relevé de Compte", detail: "Relevé de compte du service biologiste, lié à la facturation des examens réalisés." },
      { image: "/guide/biologiste/10-statistiques-labo.png", title: "Statistiques Labo", detail: "Analyse du volume d'examens traités par le laboratoire sur la période choisie." },
      { image: "/guide/biologiste/11-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/biologiste/12-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "radio",
    label: "Service Radiologie",
    icon: "bi-broadcast",
    color: "info",
    module: "radio",
    intro:
      "Le service Radiologie gère les rendez-vous d'imagerie et les comptes rendus des patients.",
    profils: "Radiologues et manipulateurs radio (type « radiologue »).",
    acces: "Après connexion : /pages/serviceradio/tradio. Menu latéral « Radiologie ».",
    priseEnMain: [
      {
        title: "Rédiger un compte rendu d'imagerie",
        steps: [
          "Sur le tableau de bord, recherchez le patient (nom, prénom ou numéro de dossier).",
          "Ouvrez l'onglet « Compte Rendu à Saisir/Valider » et rédigez le compte rendu.",
          "Validez : le compte rendu est transmis au médecin prescripteur (« Comptes rendus Radio » chez lui).",
        ],
      },
    ],
    points: [
      { image: "/guide/radio/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Liste des patients à examiner avec recherche par nom, prénom ou numéro de dossier, et accès aux onglets « Compte Rendu à Saisir/Valider » et « Compte Rendus Validés »." },
      { image: "/guide/radio/02-mes-rendez-vous.png", title: "Mes Rendez-Vous", detail: "Fenêtre de gestion des rendez-vous et de la disponibilité du médecin radiologue ; une puce signale les rendez-vous du jour." },
      { image: "/guide/radio/03-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente du service radiologie (module Salle d'attente requis)." },
      { image: "/guide/radio/04-statistiques.png", title: "Statistiques", detail: "Statistiques d'activité du service radiologie sur la période choisie." },
      { image: "/guide/radio/05-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/radio/06-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "pharmacie",
    label: "Service Pharmacie",
    icon: "bi-capsule",
    color: "danger",
    module: "pharmacie",
    intro:
      "Le service Pharmacie suit le stock de médicaments, les approvisionnements, les ordonnances et les alertes de péremption.",
    profils: "Pharmaciens et gestionnaires de stock (type « pharmacien »).",
    acces: "Après connexion : /pages/servicepharmacie. Menu latéral « Pharmacie ».",
    priseEnMain: [
      {
        title: "Traiter le stock du matin",
        steps: [
          "Le tableau de bord signale les ruptures, les articles sous le seuil et les lots bientôt périmés.",
          "Pour réapprovisionner, ouvrez « Approvisionnement » et créez une commande fournisseur.",
          "À la livraison, réceptionnez la commande dans « Commandes en cours » : le stock est mis à jour.",
        ],
      },
      {
        title: "Dispenser une ordonnance",
        steps: [
          "Sur le tableau de bord, utilisez « Ajouter une ordonnance » pour charger une prescription validée.",
          "Vérifiez les quantités disponibles ; la vente est facturée en caisse puis le stock est décrémenté.",
        ],
      },
    ],
    points: [
      { image: "/guide/pharmacie/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Visualise les ruptures de stock, les articles sous le seuil minimum, les lots bientôt/déjà périmés, et permet d'ajouter une ordonnance à dispenser via « Ajouter une ordonnance »." },
      { image: "/guide/pharmacie/02-statistiques.png", title: "Statistiques", detail: "Statistiques du service pharmacie (/pages/servicepharmacie/statistiques) : volumes de ventes et mouvements." },
      { image: "/guide/pharmacie/03-gestion-du-stock.png", title: "Gestion du stock", detail: "Consultation et gestion des quantités disponibles pour chaque médicament du stock de la pharmacie." },
      { image: "/guide/pharmacie/04-medicaments.png", title: "Médicaments", detail: "Catalogue des médicaments de l'établissement : fiches produits, conditionnements (boîte / unité) et prix de vente." },
      { image: "/guide/pharmacie/05-historique-mouvements.png", title: "Historique mouvements", detail: "Historique complet des mouvements de stock (entrées, sorties, dispensations)." },
      { image: "/guide/pharmacie/06-mouvements-manuels.png", title: "Mouvements manuels", detail: "Enregistrement d'un mouvement de stock manuel (perte, correction, don...) hors flux normal de vente." },
      { image: "/guide/pharmacie/07-inventaire-complet.png", title: "Inventaire complet", detail: "Lancement d'un inventaire complet du stock pharmacie pour vérifier les quantités réelles." },
      { image: "/guide/pharmacie/08-approvisionnement.png", title: "Approvisionnement", detail: "Création d'une commande d'approvisionnement auprès d'un fournisseur pour réapprovisionner le stock." },
      { image: "/guide/pharmacie/09-commandes-en-cours.png", title: "Commandes en cours", detail: "Suivi des commandes d'approvisionnement passées et en attente de livraison." },
      { image: "/guide/pharmacie/10-fournisseurs.png", title: "Fournisseurs", detail: "Gestion de la liste des fournisseurs de médicaments et de leurs coordonnées." },
      { image: "/guide/pharmacie/11-impression-rapports.png", title: "Impression / Rapports", detail: "Génération et impression des rapports de stock, de mouvements et de ventes de la pharmacie." },
      { image: "/guide/pharmacie/12-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/pharmacie/13-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "caisse",
    label: "Service Caisse",
    icon: "bi-cash-stack",
    color: "warning",
    module: "caisse",
    intro:
      "Le service Caisse centralise la facturation des consultations, examens et pharmacie, ainsi que les encaissements.",
    profils: "Caissiers (type « caisse » ou « accueil-caisse »).",
    acces: "Après connexion : /pages/servicecaisse/tcaisse. Menu latéral « Caisse ».",
    priseEnMain: [
      {
        title: "Encaisser une facture",
        steps: [
          "Sur le tableau de bord ou via « Factures en attente », repérez la prestation à facturer.",
          "Ouvrez le compte du patient, vérifiez les lignes et choisissez le mode de paiement.",
          "Validez l'encaissement : la facture est imprimée et le patient soldé.",
        ],
      },
      {
        title: "Faire le point de caisse",
        steps: [
          "En fin de poste, ouvrez « Point de caisse ».",
          "Contrôlez le total encaissé par mode de paiement.",
          "Clôturez la journée ou la session ; l'historique reste dans « Liste encaissement ».",
        ],
      },
    ],
    points: [
      { image: "/guide/caisse/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Affiche les consultations à facturer, les examens/pharmacie à facturer et les factures à solder, ainsi que la liste des patients avec leur compte." },
      { image: "/guide/caisse/02-appel-patients.png", title: "Appel patients", detail: "Page d'appel des patients en salle d'attente de la caisse (module Salle d'attente requis)." },
      { image: "/guide/caisse/03-compte-patient.png", title: "Compte patient", detail: "Recherche d'un patient pour consulter ou solder son compte (consultations, examens, pharmacie)." },
      { image: "/guide/caisse/04-factures-en-attente.png", title: "Factures en attente", detail: "Liste des consultations et prestations à facturer avant encaissement ; une puce indique leur nombre." },
      { image: "/guide/caisse/05-saisie-auto-facture.png", title: "Saisie Auto Facture Exam-Hospit...", detail: "Fenêtre « Fiche de saisie » pour facturer automatiquement les examens et frais d'hospitalisation d'un patient (actes, part assurance, part patient, mode de paiement)." },
      { image: "/guide/caisse/06-saisie-manuelle-facture.png", title: "Saisie Manuelle Facture Exam-Hospit...", detail: "Variante manuelle de la saisie de facture pour les examens et l'hospitalisation, en cas de besoin d'ajustement." },
      { image: "/guide/caisse/07-facturer-pharmacie.png", title: "Facturer une pharmacie", detail: "Fenêtre de facturation de la dispensation de médicaments réalisée par le service Pharmacie pour un patient." },
      { image: "/guide/caisse/08-imprimer-facture.png", title: "Imprimer Facture", detail: "Réimpression d'une facture déjà émise pour un patient." },
      { image: "/guide/caisse/09-session-caisse.png", title: "Ma session de caisse", detail: "Ouverture et suivi de la session de caisse de l'utilisateur. Visible si l'option « Sessions de caisse » est activée : les encaissements exigent alors une session ouverte." },
      { image: "/guide/caisse/10-facture-a-solder.png", title: "Facture à solder", detail: "Fenêtre listant les factures partiellement payées restant à solder ; une puce indique leur nombre." },
      { image: "/guide/caisse/11-point-de-caisse.png", title: "Point de caisse", detail: "Clôture de caisse en fin de journée ou de poste (total encaissé, répartition par moyen de paiement)." },
      { image: "/guide/caisse/12-liste-encaissement.png", title: "Liste encaissement", detail: "Historique de tous les encaissements réalisés à la caisse." },
      { image: "/guide/caisse/13-liste-facture-annulee.png", title: "Liste Facture Annulée", detail: "Liste des factures annulées, avec droit de validation par un responsable." },
      { image: "/guide/caisse/14-statistiques.png", title: "Statistiques", detail: "Statistiques de la caisse (/pages/servicecaisse/statistiques) : encaissements par période et par mode de paiement." },
      { image: "/guide/caisse/15-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/caisse/16-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "facturation",
    label: "Service Facturation",
    icon: "bi-receipt-cutoff",
    color: "primary",
    module: "facturation",
    intro:
      "Le service Facturation suit les honoraires à reverser aux médecins et la facturation des assurances/tiers-payants.",
    profils: "Agents de facturation (type « facturation »).",
    acces: "Après connexion : /pages/servicefacturation/tfacturation. Menu latéral « Facturation ».",
    priseEnMain: [
      {
        title: "Déposer un bordereau assurance",
        steps: [
          "Ouvrez « Facturation assurances ».",
          "Repérez les factures « à déposer », regroupez-les par assurance et marquez-les déposées.",
          "Suivez ensuite leur passage en « recouvrées » lors du paiement par l'assurance.",
        ],
      },
      {
        title: "Payer les honoraires des médecins",
        steps: [
          "Ouvrez « Honoraires Médecins » en choisissant le mois et l'année.",
          "Ouvrez la fiche du médecin : fiches soldées et non soldées sont détaillées.",
          "Enregistrez le paiement : le montant net est reversé et la fiche soldée.",
        ],
      },
    ],
    points: [
      { image: "/guide/facturation/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Sélection du mois et de l'année pour afficher les honoraires médecins (montant net à payer, payé, reste à payer) et la facturation assurances (à déposer, déposées, recouvrées)." },
      { image: "/guide/facturation/02-honoraires-medecins.png", title: "Honoraires Médecins", detail: "Détail des honoraires par médecin : fiches soldées et non soldées, avec possibilité d'ouvrir chaque fiche." },
      { image: "/guide/facturation/03-honoraires-apporteurs.png", title: "Honoraires Apporteurs", detail: "Honoraires à reverser aux apporteurs d'affaire de l'établissement. Visible si l'option « Travaille avec des apporteurs » est activée." },
      { image: "/guide/facturation/04-facturation-assurances.png", title: "Facturation assurances", detail: "Suivi des factures à déposer, déjà déposées et recouvrées auprès des compagnies d'assurance." },
      { image: "/guide/facturation/05-fne.png", title: "Factures normalisées (FNE)", detail: "Factures normalisées électroniques conformes DGI : certification et suivi des factures électroniques (module FNE requis)." },
      { image: "/guide/facturation/06-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/facturation/07-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "comptabilite",
    label: "Service Comptabilité",
    icon: "bi-calculator-fill",
    color: "secondary",
    module: "comptabilite",
    intro:
      "Le service Comptabilité donne une vue financière globale de la clinique : recettes, dépenses, débiteurs et bilan.",
    profils: "Comptables (type « comptable »).",
    acces: "Après connexion : /pages/servicecomptabilite/tcompta. Menu latéral « Comptabilité ».",
    priseEnMain: [
      {
        title: "Contrôler la journée",
        steps: [
          "Sur le tableau de bord, vérifiez les recettes du jour : actes, part assurance, encaissé et reste à payer.",
          "Ouvrez « État des entrées » et « État des sorties » pour le détail des mouvements.",
          "Traitez les opérations en attente : honoraires médecins à payer, factures assurances à recouvrer.",
        ],
      },
      {
        title: "Enregistrer une dépense",
        steps: [
          "Ouvrez « Recette / Dépense ».",
          "Choisissez « Dépense », renseignez le libellé, le montant et le mode de paiement.",
          "Validez : l'opération alimente l'état des sorties et le bilan.",
        ],
      },
    ],
    points: [
      { image: "/guide/comptabilite/01-tableau-de-bord.png", title: "Tableau de bord", detail: "Recettes du jour (total actes, part assurance, encaissé patients, reste à payer, remises accordées) et opérations en attente de règlement (honoraires médecins, factures assurances)." },
      { image: "/guide/comptabilite/02-caisse.png", title: "Caisse", detail: "Vue comptable des opérations de caisse de l'établissement." },
      { image: "/guide/comptabilite/03-etat-des-entrees.png", title: "État des entrées", detail: "Suivi de tous les mouvements financiers entrants de la clinique." },
      { image: "/guide/comptabilite/04-etat-des-sorties.png", title: "État des sorties", detail: "Suivi de tous les mouvements financiers sortants (dépenses, achats, charges)." },
      { image: "/guide/comptabilite/05-budget-de-tresorerie.png", title: "Budget de trésorerie", detail: "Budget de trésorerie prévisionnel pour anticiper les flux financiers à venir." },
      { image: "/guide/comptabilite/06-recette-depense.png", title: "Recette / Dépense", detail: "Enregistrement manuel d'une recette ou d'une dépense hors facturation patient." },
      { image: "/guide/comptabilite/07-bilan-financier.png", title: "Bilan financier", detail: "Bilan financier global de l'établissement sur la période choisie." },
      { image: "/guide/comptabilite/08-honoraires-medecins.png", title: "Honoraires médecins", detail: "Détail des honoraires à verser aux médecins de la clinique." },
      { image: "/guide/comptabilite/09-honoraires-apporteurs.png", title: "Honoraires apporteurs", detail: "Honoraires à reverser aux apporteurs d'affaire (si l'option « Travaille avec des apporteurs » est activée)." },
      { image: "/guide/comptabilite/10-debiteurs.png", title: "Débiteurs", detail: "Suivi des patients ou organismes débiteurs envers la clinique." },
      { image: "/guide/comptabilite/11-facturation-assurances.png", title: "Facturation assurances", detail: "État du recouvrement des factures auprès des compagnies d'assurance." },
      { image: "/guide/comptabilite/12-fne.png", title: "Factures normalisées (FNE)", detail: "Factures normalisées électroniques conformes DGI : certification et suivi (module FNE requis)." },
      { image: "/guide/comptabilite/13-guide.png", title: "Guide d'utilisation", detail: "Ouvre la présente page d'aide." },
      { image: "/guide/comptabilite/14-mot-de-passe.png", title: "Mot de passe", detail: "Ouvre la fenêtre de changement de mot de passe du compte connecté." },
    ],
  },
  {
    code: "hospitalisation",
    label: "Hospitalisation",
    icon: "bi-hospital",
    color: "warning",
    module: "hospitalisation",
    intro:
      "Le module Hospitalisation couvre l'admission en chambre, les examens et la facturation des séjours.",
    profils: "Infirmiers, sages-femmes et médecins qui gèrent les patients admis ; facturation en caisse.",
    acces: "Admissions depuis les tableaux de bord infirmier/sage-femme ; écrans de suivi /pages/examenhospitalisation.",
    priseEnMain: [
      {
        title: "Admettre puis facturer une hospitalisation",
        steps: [
          "Depuis un avis d'hospitalisation, admittez le patient et attribuez chambre et lit.",
          "Pendant le séjour, saisissez les examens et soins au dossier d'hospitalisation.",
          "À la sortie, facturez le séjour en caisse via la saisie des examens-hospitalisation.",
        ],
      },
    ],
    points: [
      { image: "/guide/hospitalisation/01-avis-et-admission.png", title: "Avis d'hospitalisation et admission", detail: "Les avis d'hospitalisation émis par le médecin apparaissent sur les tableaux de bord accueil et soins ; l'admission attribue une chambre et un lit au patient." },
      { image: "/guide/hospitalisation/02-suivi.png", title: "Suivi des patients hospitalisés", detail: "Constantes quotidiennes, observations de soins et examens d'hospitalisation saisis au dossier du patient admis." },
      { image: "/guide/hospitalisation/03-facturation.png", title: "Facturation du séjour", detail: "Les frais d'hospitalisation (chambre, actes, examens) sont facturés en caisse via les écrans « Saisie Auto/Manuelle Facture Exam-Hospit »." },
    ],
  },
  {
    code: "personnel",
    label: "Personnel & RH",
    icon: "bi-person-vcard",
    color: "secondary",
    module: "personnel",
    intro:
      "Le module Personnel gère les dossiers des employés : contrats, congés, absences, avenants, paie et documents privés.",
    profils: "Responsables RH et administrateurs (actions personnel_lecture / personnel_gestion, paie_*).",
    acces: "Menu d'administration : /pages/gestion/personnel.",
    priseEnMain: [
      {
        title: "Créer le dossier d'un employé",
        steps: [
          "Ouvrez l'onglet « Registre » et créez la fiche : matricule, nom, poste, contrat et date d'embauche.",
          "Le dossier suit ensuite congés, absences, avenants et documents privés de l'employé.",
        ],
      },
      {
        title: "Préparer la paie",
        steps: [
          "Configurez d'abord le barème de paie dans « Paramètres » (charges CI à vérifier, non approuvées automatiquement).",
          "Ouvrez l'onglet « Paie & bulletins » et préparez les bulletins du mois (primes, heures, avances saisies explicitement).",
          "Validez puis enregistrez les paiements ; le PDF du bulletin est figé à la validation.",
        ],
      },
    ],
    points: [
      { image: "/guide/personnel/01-registre.png", title: "Registre", detail: "Registre des dossiers du personnel : fiches employé (matricule, poste, contrat, embauche), recherche et filtres par catégorie et statut." },
      { image: "/guide/personnel/02-echeances.png", title: "Échéances & alertes", detail: "Vue instantanée des échéances RH : fins de contrat, congés à venir et autres alertes liées aux dossiers." },
      { image: "/guide/personnel/03-notifications.png", title: "Notifications & rappels", detail: "Suivi persistant des rappels RH, emails éventuels et état du planificateur de notifications." },
      { image: "/guide/personnel/04-paie.png", title: "Paie & bulletins", detail: "Préparation, validation et paiement des bulletins de salaire ; barèmes datés et immuables après approbation. Visible avec les droits paie." },
      { image: "/guide/personnel/05-parametres.png", title: "Paramètres", detail: "Configuration du module : catégories, sites et barèmes de paie ; l'initialisation propose des valeurs sans jamais écraser l'existant." },
    ],
  },
  {
    code: "parc-informatique",
    label: "Parc informatique",
    icon: "bi-pc-display",
    color: "secondary",
    module: "parc_informatique",
    intro:
      "Le module Parc informatique gère le matériel de l'établissement : équipements, remises aux agents, entretiens et incidents.",
    profils: "Responsables informatique et administrateurs (actions parc_informatique_lecture / parc_informatique_gestion).",
    acces: "Menu d'administration : /pages/gestion/parc_informatique.",
    priseEnMain: [
      {
        title: "Enregistrer et remettre un équipement",
        steps: [
          "Créez la fiche du matériel dans « Registre » (référence, marque, numéro de série, site).",
          "Enregistrez la remise à un détenteur depuis le parcours du dossier.",
          "Suivez entretiens et incidents ; les échéances apparaissent dans « Échéances & alertes ».",
        ],
      },
    ],
    points: [
      { image: "/guide/parc-informatique/01-registre.png", title: "Registre", detail: "Registre du matériel : fiches équipement (référence, marque/modèle, numéro de série, détenteur, prochain entretien), recherche et filtres." },
      { image: "/guide/parc-informatique/02-echeances.png", title: "Échéances & alertes", detail: "Vue instantanée des échéances du parc : entretiens à venir, incidents ouverts et restitutions attendues." },
      { image: "/guide/parc-informatique/03-notifications.png", title: "Notifications & rappels", detail: "Suivi persistant des rappels liés au parc informatique et état du planificateur." },
      { image: "/guide/parc-informatique/04-parametres.png", title: "Paramètres", detail: "Configuration du module : catégories de matériel et sites, initialisés sans écraser l'existant." },
    ],
  },
  {
    code: "consommables",
    label: "Consommables",
    icon: "bi-box-seam",
    color: "secondary",
    module: "consommables",
    intro:
      "Le module Consommables gère le stock des fournitures hors pharmacie : achats, réceptions, distributions et inventaires.",
    profils: "Magasiniers et administrateurs (actions consommables_lecture / consommables_gestion).",
    acces: "Menu d'administration : /pages/gestion/consommables.",
    priseEnMain: [
      {
        title: "Gérer le stock de consommables",
        steps: [
          "Créez les fiches articles dans « Registre » (référence, désignation, unité de stock, seuil d'alerte).",
          "Enregistrez les achats et réceptions : le stock en unités entières est mis à jour par les transitions serveur.",
          "Enregistrez les distributions aux services et lancez les inventaires ; les alertes de seuil remontent dans « Échéances & alertes ».",
        ],
      },
    ],
    points: [
      { image: "/guide/consommables/01-registre.png", title: "Registre", detail: "Registre des articles : fiches (référence, désignation, unité de stock, seuil d'alerte), recherche et filtres par catégorie et statut." },
      { image: "/guide/consommables/02-echeances.png", title: "Échéances & alertes", detail: "Vue instantanée des alertes de stock : seuils atteints, commandes en attente et inventaires à réaliser." },
      { image: "/guide/consommables/03-notifications.png", title: "Notifications & rappels", detail: "Suivi persistant des rappels liés aux consommables et état du planificateur." },
      { image: "/guide/consommables/04-parametres.png", title: "Paramètres", detail: "Configuration du module : catégories d'articles et sites, initialisés sans écraser l'existant." },
    ],
  },
  {
    code: "portail-patient",
    label: "Portail Patient",
    icon: "bi-person-circle",
    color: "primary",
    module: "portail_patient",
    intro:
      "Le portail patient permet aux patients de l'établissement d'accéder à leurs informations en ligne.",
    profils: "Patients de l'établissement (compte portail créé par l'établissement).",
    acces: "Page publique /portail, puis espace personnel /portail/dashboard après connexion.",
    priseEnMain: [
      {
        title: "Consulter son espace patient",
        steps: [
          "Ouvrez /portail et connectez-vous avec les identifiants remis par l'établissement.",
          "Le tableau de bord personnel affiche vos informations de suivi.",
        ],
      },
    ],
    points: [
      { image: "/guide/portail-patient/01-connexion.png", title: "Connexion au portail", detail: "Page de connexion du portail patient (/portail) : le patient s'identifie avec les identifiants fournis par l'établissement." },
      { image: "/guide/portail-patient/02-espace.png", title: "Espace personnel", detail: "Tableau de bord du patient (/portail/dashboard) : accès à ses informations de suivi auprès de l'établissement." },
    ],
  },
];

export function getGuideService(code: string): GuideService | undefined {
  return GUIDE_SERVICES.find((s) => s.code === code);
}
