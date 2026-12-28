/**
 * Captures d'écran du guide + rapport de vérification.
 *
 * Lance le serveur de démo sur http://localhost:3100 (instance isolée,
 * mongod 127.0.0.1:27117) puis :
 *   node scripts/demo-guide/capture-guide.mjs
 *
 * Pour chaque écran visité : statut HTTP, erreurs console, requêtes
 * échouées. Résultat : public/guide/<service>/NN-slug.png +
 * scripts/demo-guide/rapport-verification.json
 *
 * Sécurité : le script REFUSE toute URL de base non locale.
 */

import puppeteer from "puppeteer";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.DEMO_BASE_URL || "http://localhost:3100";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(BASE)) {
  console.error("REFUS : DEMO_BASE_URL doit pointer sur localhost/127.0.0.1. Reçu :", BASE);
  process.exit(1);
}
const PWD = process.env.DEMO_PASSWORD || "Demo1234!";
const OUT = path.resolve("public/guide");
const RAPPORT = path.resolve("scripts/demo-guide/rapport-verification.json");

const ACCOUNT = (email) => ({ email, password: PWD });
const ACCOUNTS = {
  admin: ACCOUNT("admin@demo.local"),
  superadmin: ACCOUNT("superadmin@demo.local"),
  accueil: ACCOUNT("accueil@demo.local"),
  medecin: ACCOUNT("medecin@demo.local"),
  dentaire: ACCOUNT("dentaire@demo.local"),
  infirmier: ACCOUNT("infirmier@demo.local"),
  sagefemme: ACCOUNT("sagefemme@demo.local"),
  laboratoire: ACCOUNT("laboratoire@demo.local"),
  biologiste: ACCOUNT("biologiste@demo.local"),
  radio: ACCOUNT("radio@demo.local"),
  pharmacie: ACCOUNT("pharmacie@demo.local"),
  caisse: ACCOUNT("caisse@demo.local"),
  facturation: ACCOUNT("facturation@demo.local"),
  comptabilite: ACCOUNT("comptabilite@demo.local"),
  gestion: ACCOUNT("gestion@demo.local"),
};

// type 'page' : naviguer vers url ; type 'modal' : cliquer l'entrée du menu
// dont le texte contient `label` puis capturer la fenêtre ouverte.
const SHOTS = {
  "premiers-pas": [
    { file: "01-connexion", type: "page", url: "/connexion", noAuth: true },
    { file: "02-menu-lateral", type: "page", url: "/pages/serviceaccueil/tpatient", account: "accueil" },
    { file: "03-mot-de-passe", type: "modal", account: "accueil", url: "/pages/serviceaccueil/tpatient", label: "Mot de passe" },
    { file: "04-licence-modules", type: "page", url: "/dashboard/licence", account: "admin" },
  ],
  administration: [
    { file: "01-tableau-de-bord", type: "page", url: "/dashboard" },
    { file: "02-vue-direction", type: "page", url: "/dashboard/direction" },
    { file: "03-services", type: "page", url: "/dashboard" },
    { file: "04-salle-attente", type: "page", url: "/dashboard/salle-attente" },
    { file: "05-parametres", type: "page", url: "/dashboard/parametres/actes" },
    { file: "06-utilisateurs", type: "page", url: "/dashboard/signup" },
    { file: "07-licence", type: "page", url: "/dashboard/licence" },
    { file: "08-entreprise", type: "page", url: "/dashboard/parametres/entreprise", account: "superadmin" },
    { file: "09-licences-plans", type: "page", url: "/dashboard/parametres/licences", account: "superadmin" },
  ],
  accueil: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/serviceaccueil/tpatient" },
    { file: "02-accueil-patient", type: "page", url: "/pages/serviceaccueil/patient" },
    { file: "03-salle-attente", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Salle d'attente" },
    { file: "04-appel-patients", type: "page", url: "/pages/serviceaccueil/salle-attente" },
    { file: "05-transferer-patient", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Transférer un patient" },
    { file: "06-constantes", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Constantes" },
    { file: "07-planning-medecin", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Planning Médecin" },
    { file: "08-disponibilite-medecin", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Disponibilité Médecin" },
    { file: "09-statistiques-rdv", type: "page", url: "/pages/statistiques-rendezvous" },
    { file: "10-point-de-saisie", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Point de saisie", tolererEchecs: ["/api/utilisateurs"] },
    { file: "11-statistiques", type: "page", url: "/pages/serviceaccueil/statistiques" },
    { file: "12-guide", type: "page", url: "/pages/serviceaccueil/guide" },
    { file: "13-mot-de-passe", type: "modal", url: "/pages/serviceaccueil/tpatient", label: "Mot de passe" },
  ],
  "salle-attente": [
    { file: "01-appel-patients", type: "page", url: "/pages/serviceaccueil/salle-attente", account: "accueil" },
    { file: "02-ecran-attente", type: "page", url: "/dashboard/salle-attente", account: "admin" },
    { file: "03-reglages", type: "page", url: "/dashboard/parametres/salle-attente", account: "admin" },
  ],
  medecin: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicemedecin/tmedecin" },
    { file: "02-patient-en-attente", type: "page", url: "/pages/servicemedecin/ListePatientAttentes" },
    { file: "03-mes-rendez-vous", type: "modal", url: "/pages/servicemedecin/tmedecin", label: "Mes Rendez-Vous" },
    { file: "04-appel-patients", type: "page", url: "/pages/servicemedecin/salle-attente" },
    { file: "05-cabinet-dentaire", type: "page", url: "/pages/servicedentaire/tdentaire" },
    { file: "06-saisir-fiche-prescription", type: "page", url: "/pages/servicemedecin/FichePrescriptionMedecinAsaisie" },
    { file: "07-comptes-rendus-radio", type: "modal", url: "/pages/servicemedecin/tmedecin", label: "Comptes rendus Radio" },
    { file: "08-statistiques", type: "page", url: "/pages/servicemedecin/Statistiques" },
    { file: "09-guide", type: "page", url: "/pages/servicemedecin/guide" },
    { file: "10-mot-de-passe", type: "modal", url: "/pages/servicemedecin/tmedecin", label: "Mot de passe" },
  ],
  dentaire: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicedentaire/tdentaire" },
    { file: "02-statistiques", type: "page", url: "/pages/servicedentaire/statistiques" },
    { file: "03-guide", type: "page", url: "/pages/servicedentaire/guide" },
    { file: "04-mot-de-passe", type: "modal", url: "/pages/servicedentaire/tdentaire", label: "Mot de passe" },
  ],
  infirmier: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/serviceinfirmier/tinfirmier" },
    { file: "02-patients-en-attente", type: "page", url: "/pages/serviceinfirmier/ListePatientsAttente" },
    { file: "03-salle-attente", type: "modal", url: "/pages/serviceinfirmier/tinfirmier", label: "Salle d'attente" },
    { file: "04-appel-patients", type: "page", url: "/pages/serviceinfirmier/salle-attente" },
    { file: "05-liste-des-patients", type: "page", url: "/pages/serviceinfirmier/tinfirmier/patients" },
    { file: "06-patients-hospitalises", type: "page", url: "/pages/serviceinfirmier/tinfirmier/patientsHospitalises" },
    { file: "07-constantes", type: "modal", url: "/pages/serviceinfirmier/tinfirmier", label: "Constantes" },
    { file: "08-statistiques", type: "page", url: "/pages/serviceinfirmier/statistiques" },
    { file: "09-guide", type: "page", url: "/pages/serviceinfirmier/guide" },
    { file: "10-mot-de-passe", type: "modal", url: "/pages/serviceinfirmier/tinfirmier", label: "Mot de passe" },
  ],
  sagefemme: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicesagefemme/tsagefemme" },
    { file: "02-patients-en-attente", type: "page", url: "/pages/servicesagefemme/ListePatientsAttente" },
    { file: "03-salle-attente", type: "modal", url: "/pages/servicesagefemme/tsagefemme", label: "Salle d'attente" },
    { file: "04-appel-patients", type: "page", url: "/pages/servicesagefemme/salle-attente" },
    { file: "05-liste-des-patientes", type: "page", url: "/pages/servicesagefemme/tsagefemme/patients" },
    { file: "06-carnet-de-grossesse", type: "page", url: "/pages/servicesagefemme/tsagefemme/grossesses" },
    { file: "07-travaux-en-cours", type: "page", url: "/pages/servicesagefemme/tsagefemme/travail" },
    { file: "08-patientes-hospitalisees", type: "page", url: "/pages/servicesagefemme/tsagefemme/patientsHospitalises" },
    { file: "09-constantes", type: "modal", url: "/pages/servicesagefemme/tsagefemme", label: "Constantes" },
    { file: "10-planning-des-soins", type: "page", url: "/pages/servicesagefemme/tsagefemme/planning-soins" },
    { file: "11-prescriptions-a-executer", type: "page", url: "/pages/servicesagefemme/tsagefemme/prescriptions" },
    { file: "12-ordonnance-ambulatoire", type: "page", url: "/pages/servicesagefemme/tsagefemme/ordonnances" },
    { file: "13-documents-medicaux", type: "modal", url: "/pages/servicesagefemme/tsagefemme", label: "Documents médicaux" },
    { file: "14-statistiques", type: "page", url: "/pages/servicesagefemme/statistiques" },
    { file: "15-guide", type: "page", url: "/pages/servicesagefemme/guide" },
    { file: "16-mot-de-passe", type: "modal", url: "/pages/servicesagefemme/tsagefemme", label: "Mot de passe" },
  ],
  laboratoire: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicelaboratoire/tlaboratoire" },
    { file: "02-accueil-patient", type: "page", url: "/pages/servicelaboratoire/patientLabo" },
    { file: "03-appel-patients", type: "page", url: "/pages/servicelaboratoire/salle-attente" },
    { file: "04-liste-resultat-retour", type: "page", url: "/pages/servicelaboratoire/components/ListeResultatRetour" },
    { file: "05-resultats-valides", type: "modal", url: "/pages/servicelaboratoire/tlaboratoire", label: "Resultats Validés" },
    { file: "06-gestion-automates", type: "modal", url: "/pages/servicelaboratoire/tlaboratoire", label: "Gestion des automates" },
    { file: "07-parametres-examens", type: "modal", url: "/pages/servicelaboratoire/tlaboratoire", label: "Paramètres Examens" },
    { file: "08-parametres-biochimie", type: "modal", url: "/pages/servicelaboratoire/tlaboratoire", label: "Paramètres Biochimie" },
    { file: "09-intrants", type: "page", url: "/pages/servicelaboratoire/intrants" },
    { file: "10-statistiques", type: "page", url: "/pages/servicelaboratoire/statistiques" },
    { file: "11-guide", type: "page", url: "/pages/servicelaboratoire/guide" },
    { file: "12-mot-de-passe", type: "modal", url: "/pages/servicelaboratoire/tlaboratoire", label: "Mot de passe" },
  ],
  biologiste: [
    { file: "01-accueil-patient", type: "page", url: "/pages/servicebiologiste/patientLabo" },
    { file: "02-examens-a-valider", type: "page", url: "/pages/servicebiologiste/tbiologiste" },
    { file: "03-appel-patients", type: "page", url: "/pages/servicebiologiste/salle-attente" },
    { file: "04-liste-examens-valides", type: "modal", url: "/pages/servicebiologiste/tbiologiste", label: "Liste Examens Validés" },
    { file: "05-gestion-automates", type: "modal", url: "/pages/servicebiologiste/tbiologiste", label: "Gestion des automates" },
    { file: "06-parametres-examens", type: "modal", url: "/pages/servicebiologiste/tbiologiste", label: "Paramètres Examens" },
    { file: "07-parametres-biochimie", type: "modal", url: "/pages/servicebiologiste/tbiologiste", label: "Paramètres Biochimie" },
    { file: "08-intrants", type: "page", url: "/pages/servicebiologiste/intrants" },
    { file: "09-releve-de-compte", type: "page", url: "/pages/servicebiologiste/releveCompte" },
    { file: "10-statistiques-labo", type: "page", url: "/pages/servicebiologiste/statistiques" },
    { file: "11-guide", type: "page", url: "/pages/servicebiologiste/guide" },
    { file: "12-mot-de-passe", type: "modal", url: "/pages/servicebiologiste/tbiologiste", label: "Mot de passe" },
  ],
  radio: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/serviceradio/tradio" },
    { file: "02-mes-rendez-vous", type: "modal", url: "/pages/serviceradio/tradio", label: "Mes Rendez-Vous" },
    { file: "03-appel-patients", type: "page", url: "/pages/serviceradio/salle-attente" },
    { file: "04-statistiques", type: "page", url: "/pages/serviceradio/statistiques" },
    { file: "05-guide", type: "page", url: "/pages/serviceradio/guide" },
    { file: "06-mot-de-passe", type: "modal", url: "/pages/serviceradio/tradio", label: "Mot de passe" },
  ],
  pharmacie: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicepharmacie" },
    { file: "02-statistiques", type: "page", url: "/pages/servicepharmacie/statistiques" },
    { file: "03-gestion-du-stock", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Gestion du stock" },
    { file: "04-medicaments", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Médicaments" },
    { file: "05-historique-mouvements", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Historique mouvements" },
    { file: "06-mouvements-manuels", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Mouvements manuels" },
    { file: "07-inventaire-complet", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Inventaire complet" },
    { file: "08-approvisionnement", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Approvisionnement" },
    { file: "09-commandes-en-cours", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Commandes en cours" },
    { file: "10-fournisseurs", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Fournisseurs" },
    { file: "11-impression-rapports", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Impression / Rapports" },
    { file: "12-guide", type: "page", url: "/pages/servicepharmacie/guide" },
    { file: "13-mot-de-passe", type: "pharmaTab", url: "/pages/servicepharmacie", label: "Mot de passe" },
  ],
  caisse: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicecaisse/tcaisse" },
    { file: "02-appel-patients", type: "page", url: "/pages/servicecaisse/salle-attente" },
    { file: "03-compte-patient", type: "page", url: "/pages/servicecaisse/comptePatient" },
    { file: "04-factures-en-attente", type: "page", url: "/pages/servicecaisse/listefactures" },
    { file: "05-saisie-auto-facture", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Saisie Auto Facture" },
    { file: "06-saisie-manuelle-facture", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Saisie Manuelle Facture" },
    { file: "07-facturer-pharmacie", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Facturer une pharmacie" },
    { file: "08-imprimer-facture", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Imprimer Facture" },
    { file: "09-session-caisse", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Ma session de caisse" },
    { file: "10-facture-a-solder", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Facture à solder" },
    { file: "11-point-de-caisse", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Point de caisse" },
    { file: "12-liste-encaissement", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Liste encaissement" },
    { file: "13-liste-facture-annulee", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Liste Facture Annulée" },
    { file: "14-statistiques", type: "page", url: "/pages/servicecaisse/statistiques" },
    { file: "15-guide", type: "page", url: "/pages/servicecaisse/guide" },
    { file: "16-mot-de-passe", type: "modal", url: "/pages/servicecaisse/tcaisse", label: "Mot de passe" },
  ],
  facturation: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicefacturation/tfacturation" },
    { file: "02-honoraires-medecins", type: "page", url: "/pages/servicefacturation/honoraires" },
    { file: "03-honoraires-apporteurs", type: "page", url: "/pages/servicefacturation/honoraires-apporteurs" },
    { file: "04-facturation-assurances", type: "page", url: "/pages/servicefacturation/factureassurance" },
    { file: "05-fne", type: "page", url: "/pages/servicefacturation/fne" },
    { file: "06-guide", type: "page", url: "/pages/servicefacturation/guide" },
    { file: "07-mot-de-passe", type: "modal", url: "/pages/servicefacturation/tfacturation", label: "Mot de passe" },
  ],
  comptabilite: [
    { file: "01-tableau-de-bord", type: "page", url: "/pages/servicecomptabilite/tcompta" },
    { file: "02-caisse", type: "page", url: "/pages/servicecomptabilite/caisse" },
    { file: "03-etat-des-entrees", type: "page", url: "/pages/servicecomptabilite/etatentrees" },
    { file: "04-etat-des-sorties", type: "page", url: "/pages/servicecomptabilite/etatsorties" },
    { file: "05-budget-de-tresorerie", type: "page", url: "/pages/servicecomptabilite/budgettresorerie" },
    { file: "06-recette-depense", type: "page", url: "/pages/servicecomptabilite/recettedepense" },
    { file: "07-bilan-financier", type: "page", url: "/pages/servicecomptabilite/bilan" },
    { file: "08-honoraires-medecins", type: "page", url: "/pages/servicecomptabilite/honoraires" },
    { file: "09-honoraires-apporteurs", type: "page", url: "/pages/servicecomptabilite/honoraires-apporteurs" },
    { file: "10-debiteurs", type: "page", url: "/pages/servicecomptabilite/debiteurs" },
    { file: "11-facturation-assurances", type: "page", url: "/pages/factureassurance" },
    { file: "12-fne", type: "page", url: "/pages/servicecomptabilite/fne" },
    { file: "13-guide", type: "page", url: "/pages/servicecomptabilite/guide" },
    { file: "14-mot-de-passe", type: "modal", url: "/pages/servicecomptabilite/tcompta", label: "Mot de passe" },
  ],
  hospitalisation: [
    { file: "01-avis-et-admission", type: "page", url: "/pages/serviceinfirmier/tinfirmier", account: "infirmier" },
    { file: "02-suivi", type: "page", url: "/pages/serviceinfirmier/tinfirmier/patientsHospitalises", account: "infirmier" },
    { file: "03-facturation", type: "page", url: "/pages/examenhospitalisation", account: "admin" },
  ],
  personnel: [
    { file: "01-registre", type: "page", url: "/pages/gestion/personnel", account: "gestion" },
    { file: "02-echeances", type: "gestionTab", url: "/pages/gestion/personnel", label: "Échéances & alertes", account: "gestion" },
    { file: "03-notifications", type: "gestionTab", url: "/pages/gestion/personnel", label: "Notifications & rappels", account: "gestion" },
    { file: "04-paie", type: "gestionTab", url: "/pages/gestion/personnel", label: "Paie & bulletins", account: "gestion" },
    { file: "05-parametres", type: "gestionTab", url: "/pages/gestion/personnel", label: "Paramètres", account: "gestion" },
  ],
  "parc-informatique": [
    { file: "01-registre", type: "page", url: "/pages/gestion/parc_informatique", account: "gestion" },
    { file: "02-echeances", type: "gestionTab", url: "/pages/gestion/parc_informatique", label: "Échéances & alertes", account: "gestion" },
    { file: "03-notifications", type: "gestionTab", url: "/pages/gestion/parc_informatique", label: "Notifications & rappels", account: "gestion" },
    { file: "04-parametres", type: "gestionTab", url: "/pages/gestion/parc_informatique", label: "Paramètres", account: "gestion" },
  ],
  consommables: [
    { file: "01-registre", type: "page", url: "/pages/gestion/consommables", account: "gestion" },
    { file: "02-echeances", type: "gestionTab", url: "/pages/gestion/consommables", label: "Échéances & alertes", account: "gestion" },
    { file: "03-notifications", type: "gestionTab", url: "/pages/gestion/consommables", label: "Notifications & rappels", account: "gestion" },
    { file: "04-parametres", type: "gestionTab", url: "/pages/gestion/consommables", label: "Paramètres", account: "gestion" },
  ],
  "portail-patient": [
    { file: "01-connexion", type: "page", url: "/portail", noAuth: true },
    { file: "02-espace", type: "page", url: "/portail/dashboard", noAuth: true, portailAuth: true },
  ],
};

const rapport = { base: BASE, genereLe: new Date().toISOString(), services: {}, resume: { captures: 0, ecransOk: 0, erreurs: [] } };
const sessions = new Map(); // accountKey -> page

// Textes qui trahissent un écran « vide de sens » même sans erreur réseau.
const TEXTES_SUSPECTS = [
  "Accès refusé",
  "Module non inclus",
  "ne permet pas d'accéder",
  "Aucune fiche praticien",
  "Aucun profil trouvé",
  "Non authentifié",
  "Se connecter",
  "Erreur serveur",
  "Page non trouvée",
  "404",
];

// --only code1,code2 : ne recapture que certains services.
const onlyIdx = process.argv.indexOf("--only");
const ONLY = onlyIdx >= 0 ? new Set(process.argv[onlyIdx + 1].split(",").map((s) => s.trim()).filter(Boolean)) : null;

async function hideDevTools(page) {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} [data-nextjs-toast],next-route-announcer{display:none!important}" }).catch(() => {});
}

async function getPage(browser, accountKey) {
  if (!sessions.has(accountKey)) {
    const account = ACCOUNTS[accountKey];
    // Contexte isolé par compte : le cookie JWT ne doit pas être écrasé par
    // la connexion d'un autre compte (admin/superadmin) pendant la session.
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1366, height: 768 });
    await page.goto(`${BASE}/connexion`, { waitUntil: "networkidle2", timeout: 120000 });
    const tryLogin = async () => {
      await page.type('input[type="email"]', account.email, { delay: 10 });
      await page.type('input[type="password"]', account.password, { delay: 10 });
      await Promise.all([
        page.click('button[type="submit"]'),
        page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120000 }).catch(() => null),
      ]);
      await new Promise((r) => setTimeout(r, 1000));
    };
    await tryLogin();
    // Compilation dev lente : si on est resté sur /connexion, on retente une fois.
    if (page.url().includes("/connexion")) {
      await page.reload({ waitUntil: "networkidle2", timeout: 120000 }).catch(() => null);
      await tryLogin();
    }
    await hideDevTools(page);
    sessions.set(accountKey, page);
  }
  return sessions.get(accountKey);
}

function collect(page, ctx) {
  const errors = [];
  const failed = [];
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    // Bruit dev inoffensif : les échecs HTTP sont déjà relevés via "response",
    // et l'avertissement React « key » est un warning dev sans impact sur le rendu.
    if (t.startsWith("Failed to load resource")) return;
    if (t.includes('unique "key" prop')) return;
    errors.push(t);
  });
  page.on("requestfailed", (req) => failed.push(`${req.method()} ${req.url()} : ${req.failure()?.errorText}`));
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("favicon")) failed.push(`${res.status()} ${res.url()}`);
  });
  return { errors, failed, ctx };
}

const SELECTEUR_CLIC = 'a,button,[role="button"],.sidebar-link-medical';

async function clickSidebarLabel(page, label) {
  // Trouve l'élément cliquable (lien, bouton ou ligne de menu div) dont le
  // libellé correspond, puis effectue un vrai clic souris (le click()
  // synthétique peut être ignoré si la page n'est pas encore hydratée).
  const trouver = () => page.evaluateHandle((wanted, sel) => {
    document.querySelectorAll("[data-shot-click]").forEach((n) => n.removeAttribute("data-shot-click"));
    const els = [...document.querySelectorAll(sel)];
    const el = els.find((e) => e.textContent && e.textContent.trim() === wanted) ||
      els.find((e) => e.textContent && e.textContent.trim().startsWith(wanted));
    if (!el) return null;
    const target = el.closest(sel) || el;
    target.setAttribute("data-shot-click", wanted);
    return target;
  }, label, SELECTEUR_CLIC);
  let el = (await trouver()).asElement();
  if (!el) {
    // Sidebar repliable (ex. dentaire) : après navigation sur une page guide
    // le menu revient en mode icônes — on tente de le rouvrir puis on re-cherche.
    await page.evaluate(() => {
      const aside = document.querySelector(".sidebar-medical:not(.open), aside");
      const btn = aside && aside.querySelector('button[aria-expanded="false"], button.btn-outline-secondary');
      if (btn) btn.click();
    }).catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    el = (await trouver()).asElement();
  }
  if (!el) return false;
  try {
    await el.scrollIntoView();
    await el.click();
    return true;
  } catch {
    // Repli : clic synthétique si le clic souris échoue (élément hors viewport).
    await page.evaluate(() => {
      const el = document.querySelector("[data-shot-click]");
      el && el.click();
    });
    return true;
  }
}

// Attend qu'une modale/react-bootstrap (ou tout dialogue) devienne visible.
async function waitForOpenModal(page, timeout = 6000) {
  return page.waitForSelector(
    ".modal.show, .modal.fade.show, [role='dialog'], .offcanvas.show, .Toastify__toast-container .Toastify__toast",
    { visible: true, timeout }
  ).then(() => true).catch(() => false);
}

async function main() {
  const browser = await puppeteer.launch({ headless: "new" });
  const noAuthPage = await browser.newPage();
  await noAuthPage.setViewport({ width: 1366, height: 768 });
  await hideDevTools(noAuthPage);

  for (const [code, shots] of Object.entries(SHOTS)) {
    if (ONLY && !ONLY.has(code)) continue;
    rapport.services[code] = [];
    const dir = path.join(OUT, code);
    fs.mkdirSync(dir, { recursive: true });

    for (const shot of shots) {
      const entry = { capture: `${code}/${shot.file}.png`, type: shot.type, url: shot.url || null };
      const accountKey = shot.account || (code in ACCOUNTS ? code : "admin");
      try {
        let page = shot.noAuth ? noAuthPage : await getPage(browser, accountKey);
        const listeners = collect(page, code);

        if (shot.portailAuth) {
          // Connexion portail patient (cookie httpOnly) avec le compte de démo seedé.
          const entreprises = await page.evaluate(async () => {
            const r = await fetch("/api/portail/entreprises", { credentials: "include" });
            const d = await r.json().catch(() => ({}));
            return d.entreprises || [];
          }).catch(() => []);
          const login = await page.evaluate(async (body) => {
            const r = await fetch("/api/portail/login", {
              method: "POST", credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });
            return { status: r.status, data: await r.json().catch(() => ({})) };
          }, {
            entrepriseId: entreprises[0]?._id,
            codeDossier: "DEMO-P0001",
            password: "Demo1234!",
          }).catch((e) => ({ status: "ERR", data: { message: String(e) } }));
          entry.portailLogin = login.status;
        }

        if (shot.url) {
          let res = await page.goto(`${BASE}${shot.url}`, { waitUntil: "networkidle2", timeout: 60000 }).catch((e) => ({ status: () => `ERR ${e.message}` }));
          entry.httpStatus = res && res.status ? res.status() : "inconnu";
          await new Promise((r) => setTimeout(r, 1500));
          // Session expirée ou login tombé en timeout (compilation dev lente) :
          // on force une reconnexion puis on recharge la page une fois.
          if (!shot.noAuth && page.url().includes("/connexion")) {
            try { sessions.delete(accountKey); await page.close(); } catch {}
            page = await getPage(browser, accountKey);
            res = await page.goto(`${BASE}${shot.url}`, { waitUntil: "networkidle2", timeout: 120000 }).catch((e) => ({ status: () => `ERR ${e.message}` }));
            entry.httpStatus = res && res.status ? res.status() : "inconnu";
            entry.reconnexion = true;
            await new Promise((r) => setTimeout(r, 1500));
          }
        }
        if (shot.type === "modal" || shot.type === "pharmaTab" || shot.type === "gestionTab") {
          const clicked = await clickSidebarLabel(page, shot.label);
          if (shot.type === "modal") {
            // Une capture « modal » n'est valide que si un dialogue est réellement ouvert.
            const ouvert = clicked && (await waitForOpenModal(page));
            entry.modalOuvert = ouvert;
            if (!ouvert) entry.erreurFatale = `Modale « ${shot.label} » non ouverte${clicked ? "" : " (élément introuvable)"}`;
          } else {
            entry.modalOuvert = clicked;
          }
          await new Promise((r) => setTimeout(r, 1200));
        }
        await hideDevTools(page);
        await page.screenshot({ path: path.join(dir, `${shot.file}.png`) });

        entry.erreursConsole = listeners.errors.slice(0, 10);
        entry.requetesEchouees = [...new Set(listeners.failed)].slice(0, 10);
        // Contrôle du texte visible : un écran « Accès refusé » / « Module non
        // inclus » / page de connexion ne vaut pas une capture valide.
        const texteVisible = await page.evaluate(() => document.body?.innerText || "").catch(() => "");
        entry.textesSuspects = TEXTES_SUSPECTS.filter(
          (t) => texteVisible.includes(t) && !(shot.noAuth && t === "Se connecter")
        );
        entry.ok =
          !entry.erreurFatale &&
          entry.erreursConsole.length === 0 &&
          entry.requetesEchouees.filter(
            (u) =>
              !u.startsWith("401") &&
              !u.startsWith("404 /") &&
              // Le compte superadmin n'a pas d'entreprise → 403 attendu et géré.
              !u.includes("/api/licence/status") &&
              // Échecs explicitement tolérés pour cette capture (ex. liste des
              // utilisateurs refusée à l'accueil mais non bloquante pour l'écran).
              !(shot.tolererEchecs || []).some((frag) => u.includes(frag))
          ).length === 0 &&
          entry.textesSuspects.length === 0;

        page.removeAllListeners("console");
        page.removeAllListeners("requestfailed");
        page.removeAllListeners("response");
      } catch (e) {
        entry.erreurFatale = String(e && e.message ? e.message : e);
        entry.ok = false;
      }
      rapport.services[code].push(entry);
      rapport.resume.captures++;
      if (entry.ok) rapport.resume.ecransOk++;
      else rapport.resume.erreurs.push({ service: code, capture: entry.capture, detail: entry.erreurFatale || entry.erreursConsole?.[0] || entry.requetesEchouees?.[0] || entry.textesSuspects?.join(", ") || "?" });
      console.log(`${entry.ok ? "✅" : "❌"} ${entry.capture}${entry.textesSuspects?.length ? " — " + entry.textesSuspects.join(", ") : ""}`);
    }
  }

  // Vérif des pages guide/home
  const verifDir = path.resolve("scripts/demo-guide/verif");
  fs.mkdirSync(verifDir, { recursive: true });
  const verifs = [
    { name: "home", url: "/", noAuth: true },
    { name: "guide-public", url: "/guide", noAuth: true },
    { name: "guide-dashboard", url: "/dashboard/guide", account: "admin" },
    { name: "guide-caisse", url: "/pages/servicecaisse/guide", account: "caisse" },
    { name: "guide-dentaire", url: "/pages/servicedentaire/guide", account: "dentaire" },
  ];
  for (const v of verifs) {
    const page = v.noAuth ? noAuthPage : await getPage(browser, v.account);
    let res = await page.goto(`${BASE}${v.url}`, { waitUntil: "networkidle2", timeout: 60000 }).catch(() => null);
    // Première visite : la compilation dev peut dépasser le timeout → on retente.
    if (!res) {
      res = await page.goto(`${BASE}${v.url}`, { waitUntil: "networkidle2", timeout: 120000 }).catch(() => null);
    }
    await new Promise((r) => setTimeout(r, 2000));
    await hideDevTools(page);
    await page.screenshot({ path: path.join(verifDir, `${v.name}.png`), fullPage: v.name !== "home" });
    console.log("verif:", v.name, page.url());
  }

  fs.writeFileSync(RAPPORT, JSON.stringify(rapport, null, 2));
  console.log(`\nTerminé : ${rapport.resume.captures} captures, ${rapport.resume.ecransOk} écrans sans erreur.`);
  console.log("Rapport :", RAPPORT);
  await browser.close();
}

main().catch((e) => {
  console.error("❌ Échec captures :", e);
  process.exit(1);
});
