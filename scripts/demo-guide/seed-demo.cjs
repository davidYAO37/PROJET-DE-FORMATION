/**
 * Seed de la base de démonstration du guide Easy Medical.
 *
 * NE FONCTIONNE QUE sur une instance MongoDB LOCALE jetable
 * (127.0.0.1 / localhost). Le script REFUSE toute autre URI pour
 * éviter d'écrire dans une base de production.
 *
 * Usage :
 *   set MONGO_URI=mongodb://127.0.0.1:27117
 *   node scripts/demo-guide/seed-demo.cjs
 *
 * Le script est idempotent : chaque document est inséré avec un
 * upsert sur une clé naturelle ; le relancer ne crée pas de doublon.
 */

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
if (!MONGO_URI) {
  console.error("MONGO_URI doit être défini (ex. mongodb://127.0.0.1:27117)");
  process.exit(1);
}
let parsed;
try {
  parsed = new URL(MONGO_URI);
} catch {
  console.error("MONGO_URI invalide :", MONGO_URI);
  process.exit(1);
}
if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
  console.error(
    "REFUS : ce script n'écrit que sur une instance MongoDB locale (127.0.0.1/localhost). Hôte reçu :",
    parsed.hostname
  );
  process.exit(1);
}

const MAIN_DB = "bd_esaymed";
const TENANT_DB = "bd_demo_guide";
const DEMO_PASSWORD = "Demo1234!";

const ALL_MODULE_CODES = [
  "accueil", "medecin", "personnel", "parc_informatique", "consommables",
  "dentaire", "infirmier", "sagefemme", "laboratoire", "biologiste",
  "radio", "pharmacie", "caisse", "facturation", "comptabilite",
  "hospitalisation", "operation", "impressions", "portail_patient",
  "salle_attente", "fne",
];

const log = (...a) => console.log("•", ...a);

async function upsert(col, filter, doc) {
  const res = await col.updateOne(filter, { $set: doc }, { upsert: true });
  return res.upsertedCount > 0 ? "créé" : "maj";
}

const OID = () => new mongoose.Types.ObjectId();

async function main() {
  const conn = await mongoose.connect(MONGO_URI, { dbName: MAIN_DB });
  const db = conn.connection.db;
  log("Connecté à", MONGO_URI, "base principale", MAIN_DB);

  // ---------- 1. Plans de licence ----------
  const plans = db.collection("licenceplans");
  const planDefs = [
    { code: "trial", label: "Essai", dureeJours: 30, prix: 0 },
    { code: "annual", label: "Maintenance annuelle", dureeJours: 365, prix: 0 },
    { code: "custom", label: "Personnalisé", dureeJours: 365, prix: 0 },
  ];
  for (const p of planDefs) {
    log("plan", p.code, await upsert(plans, { code: p.code }, { ...p }));
  }

  // ---------- 2. Entreprise démo ----------
  const entreprises = db.collection("entreprises");
  const entrepriseDoc = {
    NomSociete: "Clinique Démo Easy Medical",
    EnteteSociete: "Clinique Démo Easy Medical — Abidjan",
    PiedPageSociete: "Document généré par Easy Medical — données de démonstration",
    NCC: "DEMO-0001-A",
    adresse: "Cocody, Abidjan (démo)",
    contact: "+225 01 00 00 00 00",
    email: "contact@demo-easymedical.local",
    dbName: TENANT_DB,
    mongoUri: `mongodb://127.0.0.1:27117/${TENANT_DB}`,
    statut: "active",
    isActive: true,
    travailleAvecApporteur: true,
    appliquerTaxeHonoraireMedecin: true,
    appliquerTaxeHonoraireApporteur: false,
    gestionIntrants: true,
    intrantsServices: ["laboratoire", "biologiste"],
    suiviTempsReel: true,
    suiviServices: ALL_MODULE_CODES,
    suiviConsentement: { par: "seed-demo", le: new Date() },
    caisseSessions: true,
    pharmacieMode: "stock",
    licenceType: "paid",
    licencePlan: "custom",
    licenceStatus: "active",
    licenceStartDate: new Date(),
    licensePurchasedAt: new Date(),
    maintenanceAccepted: true,
    maintenanceDueDate: new Date(Date.now() + 365 * 864e5),
    modules: ALL_MODULE_CODES,
    gracePeriodDays: 15,
  };
  const ent = await entreprises.findOneAndUpdate(
    { dbName: TENANT_DB },
    { $set: entrepriseDoc },
    { upsert: true, returnDocument: "after" }
  );
  const entreprise = await entreprises.findOne({ dbName: TENANT_DB });
  const entrepriseId = entreprise._id;
  log("entreprise", entreprise.NomSociete, entrepriseId.toString());

  // ---------- 3. Super-admin + utilisateurs ----------
  const users = db.collection("users");
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const comptes = [
    { email: "superadmin@demo.local", nom: "DEMO", prenom: "Super Admin", type: "adminsuper", entrepriseId: undefined },
    { email: "admin@demo.local", nom: "KOUASSI", prenom: "Nadia", type: "admin" },
    { email: "accueil@demo.local", nom: "YAO", prenom: "Amani", type: "accueil" },
    { email: "medecin@demo.local", nom: "KONE", prenom: "Seydou", type: "medecin" },
    { email: "dentaire@demo.local", nom: "TRAORE", prenom: "Mariam", type: "medecin", permissions: { customized: true, services: ["medecin", "dentaire"], actions: ["laboratoire_reception", "laboratoire_saisie", "consultation_ajout"] } },
    { email: "infirmier@demo.local", nom: "OUATTARA", prenom: "Fatou", type: "infirmier" },
    { email: "sagefemme@demo.local", nom: "BAMBA", prenom: "Awa", type: "sagefemme", permissions: { customized: true, services: ["sagefemme", "medecin"], actions: ["laboratoire_reception", "laboratoire_saisie", "consultation_ajout"] } },
    { email: "laboratoire@demo.local", nom: "DIABATE", prenom: "Moussa", type: "technicienlabo" },
    { email: "biologiste@demo.local", nom: "SANGARE", prenom: "Aicha", type: "biologiste" },
    { email: "radio@demo.local", nom: "COULIBALY", prenom: "Ibrahim", type: "radiologue" },
    { email: "pharmacie@demo.local", nom: "KABORE", prenom: "Rasmata", type: "pharmacien" },
    { email: "caisse@demo.local", nom: "N'GUESSAN", prenom: "Adjoua", type: "caisse" },
    { email: "facturation@demo.local", nom: "DIALLO", prenom: "Ousmane", type: "facturation" },
    { email: "comptabilite@demo.local", nom: "EBROTTIE", prenom: "Serge", type: "comptable", permissions: { customized: true, services: ["comptabilite", "caisse"], actions: ["consultation_ajout", "fne_lecture", "fne_gestion", "export_comptable"] } },
    {
      email: "gestion@demo.local", nom: "KIPRE", prenom: "Dominique", type: "comptable",
      permissions: {
        customized: true,
        services: ["personnel", "parc_informatique", "consommables"],
        actions: [
          "personnel_lecture", "personnel_gestion", "personnel_documents", "personnel_validation",
          "parc_informatique_lecture", "parc_informatique_gestion", "parc_informatique_validation",
          "consommables_lecture", "consommables_gestion", "consommables_validation",
          "paie_lecture", "paie_preparation", "paie_validation", "paie_paiement", "paie_parametrage",
        ],
      },
    },
  ];

  for (const c of comptes) {
    const doc = {
      nom: c.nom,
      prenom: c.prenom,
      name: `${c.prenom} ${c.nom}`,
      email: c.email,
      password: hash,
      type: c.type,
      failedAttempts: 0,
      remainingAttempts: 4,
      isLocked: false,
      ...(c.entrepriseId === undefined && c.type !== "adminsuper" ? { entrepriseId } : {}),
      ...(c.type !== "adminsuper" ? { entrepriseId } : {}),
      ...(c.permissions ? { permissions: c.permissions } : {}),
    };
    if (c.type !== "adminsuper") doc.entrepriseId = entrepriseId;
    log("user", c.email, await upsert(users, { email: c.email }, doc));
  }

  // ---------- 4. Base tenant ----------
  const tdb = conn.connection.useDb(TENANT_DB).db;
  log("Base tenant", TENANT_DB);

  const col = (name) => tdb.collection(name);
  const TODAY = new Date();
  const at = (h, m = 0) => new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate(), h, m);

  // Médecins
  const medecinDocs = [
    { nom: "KONE", prenoms: "Seydou", specialite: "Médecine générale", service: "medecin", EmailMed: "medecin@demo.local", TauxHonoraire: 30, userEmail: "medecin@demo.local" },
    { nom: "TRAORE", prenoms: "Mariam", specialite: "Odontologie", service: "dentaire", EmailMed: "dentaire@demo.local", TauxHonoraire: 30, userEmail: "dentaire@demo.local" },
    { nom: "COULIBALY", prenoms: "Ibrahim", specialite: "Radiologie", service: "radio", EmailMed: "radio@demo.local", TauxHonoraire: 40, userEmail: "radio@demo.local" },
    { nom: "SANGARE", prenoms: "Aicha", specialite: "Biologie médicale", service: "biologiste", EmailMed: "biologiste@demo.local", TauxHonoraire: 40, userEmail: "biologiste@demo.local" },
    { nom: "BAMBA", prenoms: "Awa", specialite: "Sage-femme", service: "sagefemme", EmailMed: "sagefemme@demo.local", TauxHonoraire: 30, userEmail: "sagefemme@demo.local" },
    { nom: "OUATTARA", prenoms: "Fatou", specialite: "Soins infirmiers", service: "infirmier", EmailMed: "infirmier@demo.local", TauxHonoraire: 0, userEmail: "infirmier@demo.local" },
  ];
  const medIds = {};
  for (const m of medecinDocs) {
    const { userEmail, ...mDoc } = m;
    const linkedUser = await users.findOne({ email: userEmail });
    await upsert(col("medecins"), { nom: m.nom, prenoms: m.prenoms }, { ...mDoc, userId: linkedUser?._id, entrepriseId: entrepriseId.toString() });
    medIds[m.nom] = (await col("medecins").findOne({ nom: m.nom, prenoms: m.prenoms }))._id;
  }
  log("medecins:", medecinDocs.length);

  // Assurances
  const assurances = [
    { codeassurance: "NSIA", designationassurance: "NSIA Assurances" },
    { codeassurance: "SUNU", designationassurance: "SUNU Assurances" },
    { codeassurance: "ALLIANZ", designationassurance: "Allianz Côte d'Ivoire" },
  ];
  for (const a of assurances) {
    await upsert(col("assurances"), { codeassurance: a.codeassurance }, {
      ...a,
      telephone: "+225 27 00 00 00 00",
      email: `contact-${a.codeassurance.toLowerCase()}@assurance-demo.local`,
      accepteSurplus: true,
    });
  }
  // Nettoie les fiches d'un ancien format de seed (Code/Designation) qui feraient planter le tri par designationassurance.
  await col("assurances").deleteMany({ codeassurance: { $exists: false } });
  log("assurances:", assurances.length);
  const assNSIA = (await col("assurances").findOne({ codeassurance: "NSIA" }))._id;

  // Patients (noms fictifs)
  const patientsData = [
    ["KOUAME", "Affoué", "F", 34, "1989-04-12"], ["YAO", "Koffi", "M", 41, "1982-11-03"],
    ["N'DRI", "Aya", "F", 27, "1997-02-25"], ["TRA", "Salif", "M", 52, "1971-07-19"],
    ["BROU", "Akissi", "F", 29, "1995-09-08"], ["COULIBALY", "Aminata", "F", 23, "2001-05-30"],
    ["DIARRASSOUBA", "Lacina", "M", 63, "1960-12-01"], ["EDJEME", "Nadège", "F", 38, "1986-03-17"],
    ["FOFANA", "Mamadou", "M", 45, "1978-08-22"], ["GBAZALE", "Christelle", "F", 31, "1993-01-09"],
    ["HIEN", "Boukary", "M", 36, "1988-06-14"], ["ISSOUF", "Rabia", "F", 26, "1998-10-27"],
    ["KAMAGATE", "Sékou", "M", 48, "1976-04-05"], ["LOBIGNON", "Marie", "F", 55, "1969-02-11"],
    ["MEITE", "Abou", "M", 30, "1994-07-23"],
  ];
  let i = 0;
  const patientIds = [];
  for (const [nom, prenoms, sexe, age, naiss] of patientsData) {
    i++;
    const code = `DEMO-P${String(i).padStart(4, "0")}`;
    const doc = {
      Nom: nom, Prenoms: prenoms, sexe, Age_partient: age,
      Date_naisse: new Date(naiss), Code_dossier: code,
      Contact: `+225 01 00 00 00 ${String(i).padStart(2, "0")}`,
      Situationgeo: "Abidjan (démo)",
      entrepriseId: entrepriseId.toString(),
      ...(i % 3 === 0 ? { Assurance: "NSIA Assurances", IDASSURANCE: assNSIA, Taux: 80, Souscripteur: `${prenoms} ${nom}`, Matricule: `NSIA-DEMO-${i}` } : {}),
      ...(i === 1 ? { MotDePassePortail: hash } : {}),
    };
    await upsert(col("patients"), { Code_dossier: code }, doc);
    patientIds.push((await col("patients").findOne({ Code_dossier: code }))._id);
  }
  log("patients:", patientsData.length);

  // Types d'actes + actes cliniques
  const typeActeDefs = [
    { Designation: "Consultation", LettresCles: ["C", "CS"], Hospitalisation: false },
    { Designation: "Biologie", LettresCles: ["B"], Hospitalisation: false },
    { Designation: "Radiologie", LettresCles: ["R"], Hospitalisation: false },
    { Designation: "Soins", LettresCles: ["S"], Hospitalisation: true },
    { Designation: "Accouchement", LettresCles: ["ACC"], Hospitalisation: true },
    { Designation: "Dentaire", LettresCles: ["D"], Hospitalisation: false },
  ];
  for (const t of typeActeDefs) {
    await upsert(col("typeactes"), { Designation: t.Designation }, t);
  }
  const acteDefs = [
    { designationacte: "Consultation générale", lettreCle: "C", prixClinique: 5000, prixMutuel: 4000, prixPreferentiel: 4500 },
    { designationacte: "Consultation spécialisée", lettreCle: "CS", prixClinique: 10000, prixMutuel: 8000, prixPreferentiel: 9000 },
    { designationacte: "NFS (Numération Formule Sanguine)", lettreCle: "B", prixClinique: 6000, prixMutuel: 5000, prixPreferentiel: 5500 },
    { designationacte: "Glycémie à jeun", lettreCle: "B", prixClinique: 2000, prixMutuel: 1500, prixPreferentiel: 1800 },
    { designationacte: "Sérologie VIH", lettreCle: "B", prixClinique: 5000, prixMutuel: 4000, prixPreferentiel: 4500 },
    { designationacte: "Échographie obstétricale", lettreCle: "B", prixClinique: 15000, prixMutuel: 12000, prixPreferentiel: 13000 },
    { designationacte: "Radiographie thorax", lettreCle: "R", prixClinique: 8000, prixMutuel: 6500, prixPreferentiel: 7000 },
    { designationacte: "Échographie abdominale", lettreCle: "R", prixClinique: 12000, prixMutuel: 10000, prixPreferentiel: 11000 },
    { designationacte: "Injection intramusculaire", lettreCle: "S", prixClinique: 1000, prixMutuel: 800, prixPreferentiel: 900 },
    { designationacte: "Pansement simple", lettreCle: "S", prixClinique: 2000, prixMutuel: 1500, prixPreferentiel: 1800 },
    { designationacte: "Accouchement voie basse", lettreCle: "ACC", prixClinique: 150000, prixMutuel: 120000, prixPreferentiel: 135000 },
    { designationacte: "Consultation dentaire", lettreCle: "D", prixClinique: 5000, prixMutuel: 4000, prixPreferentiel: 4500 },
    { designationacte: "Détartrage", lettreCle: "D", prixClinique: 15000, prixMutuel: 12000, prixPreferentiel: 13000 },
    { designationacte: "Extraction dentaire", lettreCle: "D", prixClinique: 10000, prixMutuel: 8000, prixPreferentiel: 9000 },
    { designationacte: "Hospitalisation (jour)", lettreCle: "H", prixClinique: 15000, prixMutuel: 12000, prixPreferentiel: 13500 },
  ];
  const acteIds = {};
  for (const a of acteDefs) {
    await upsert(col("actecliniques"), { designationacte: a.designationacte }, a);
    acteIds[a.designationacte] = (await col("actecliniques").findOne({ designationacte: a.designationacte }))._id;
  }
  log("actes:", acteDefs.length);

  // Chambres & lits
  const chambreDocs = [
    { Designation: "Chambre 101", Categorie: "Standard", PrixJour: 15000 },
    { Designation: "Chambre 102", Categorie: "Standard", PrixJour: 15000 },
    { Designation: "Salle de travail", Categorie: "Maternité", PrixJour: 25000 },
  ];
  for (const c of chambreDocs) {
    await upsert(col("chambres"), { Designation: c.Designation }, c);
    const ch = await col("chambres").findOne({ Designation: c.Designation });
    for (let l = 1; l <= 2; l++) {
      await upsert(col("lits"), { IDCHAMBRE: ch._id, Numero: l }, { IDCHAMBRE: ch._id, Chambre: c.Designation, Numero: l, Statut: "libre" });
    }
  }
  log("chambres:", chambreDocs.length);

  // Planning médecin + rendez-vous du jour
  const planIds = {};
  for (const nom of ["KONE", "TRAORE", "COULIBALY"]) {
    const medId = medIds[nom];
    const planDoc = {
      IDMEDECIN: medId,
      DateDebut: TODAY, DateFin: TODAY,
      heureDebut: "08:00", HeureFin: "17:00",
      Dureconsul: 30, TotalRDV: 20, ResteRDV: 14,
      DESCRIPTION: `Consultations du jour — ${nom} (démo)`,
      saisiepar: "seed-demo", SaisiLe: TODAY,
      entrepriseId: entrepriseId.toString(),
    };
    await upsert(col("planningmeds"), { IDMEDECIN: medId, DateDebut: TODAY }, planDoc);
    planIds[nom] = (await col("planningmeds").findOne({ IDMEDECIN: medId, DateDebut: TODAY }))._id;
  }
  const rdvDefs = [
    { patient: 1, medecin: "KONE", heure: "09:00" },
    { patient: 3, medecin: "KONE", heure: "10:30" },
    { patient: 5, medecin: "TRAORE", heure: "11:00" },
    { patient: 8, medecin: "COULIBALY", heure: "14:00" },
  ];
  for (const [idx, r] of rdvDefs.entries()) {
    const p = patientsData[r.patient - 1];
    const h = parseInt(r.heure.split(":")[0], 10);
    const m = parseInt(r.heure.split(":")[1], 10);
    await upsert(col("rendezvous"), {
      LibelleRDV: `RDV-DEMO-${idx + 1}`,
    }, {
      LibelleRDV: `RDV-DEMO-${idx + 1}`,
      IdPatient: patientIds[r.patient - 1],
      PatientR: `${p[0]} ${p[1]}`,
      IDMEDECIN: medIds[r.medecin],
      Medecinr: r.medecin,
      IDPLANNING_MED: planIds[r.medecin],
      DatePlanning: TODAY,
      RENDEZVOUSLE: at(h, m),
      StatutRdv: "en attente",
      Statutrdvpris: true,
      RendezVousPrisPar: "accueil@demo.local",
      Contact: p[0],
      DESCRIPTION: `Rendez-vous de consultation (démo) ${r.heure}`,
      entrepriseId: entrepriseId.toString(),
    });
  }
  log("rendez-vous:", rdvDefs.length);

  // Tickets salle d'attente (schéma réel : jour YYYY-MM-DD, numero numérique)
  const jour = TODAY.toISOString().split("T")[0];
  const servicesTickets = ["accueil", "medecin", "laboratoire", "caisse"];
  for (const [idx, s] of servicesTickets.entries()) {
    const p = patientsData[idx];
    const numero = idx + 1;
    await upsert(col("ticketattentes"), { entrepriseId: entrepriseId.toString(), jour, numero }, {
      entrepriseId: entrepriseId.toString(),
      jour,
      numero,
      nomComplet: `${p[1]} ${p[0]}`,
      IdPatient: patientIds[idx].toString(),
      codeDossier: `DEMO-P${String(idx + 1).padStart(4, "0")}`,
      serviceCourant: s,
      medecinNom: s === "medecin" ? "KONE" : undefined,
      statut: idx === 0 ? "appele" : "en_attente",
      dernierAppel: idx === 0 ? { date: at(8, 40), poste: "Accueil", nb: 1, par: "accueil@demo.local" } : null,
      historique: [],
      creePar: "seed-demo",
    });
  }
  await upsert(col("salleattentereglages"), { entrepriseId: entrepriseId.toString() }, {
    entrepriseId: entrepriseId.toString(),
    postes: [
      { _id: OID(), libelle: "Accueil", service: "accueil" },
      { _id: OID(), libelle: "Caisse 1", service: "caisse" },
    ],
    ecrans: [{ _id: OID(), nom: "Écran hall (démo)", services: servicesTickets, actif: true }],
    annonce: { voix: true, repetitions: 2, carillon: true, mode: "tv", genre: "auto", vitesse: 0.8, volume: 1, elements: ["code", "poste"], intro: "Ticket" },
  });
  log("tickets salle d'attente:", servicesTickets.length);

  // Consultations (payées / à facturer / en attente médecin)
  const consultationsDef = [
    { patient: 1, statut: "payee", medecin: "KONE", motif: "Céphalées persistantes", heure: "08:45" },
    { patient: 2, statut: "a_facturer", medecin: "KONE", motif: "Douleurs abdominales", heure: "09:30" },
    { patient: 4, statut: "attente_medecin", medecin: "KONE", motif: "Contrôle tension", heure: "10:00" },
    { patient: 6, statut: "attente_medecin", medecin: "BAMBA", motif: "Consultation prénatale", heure: "10:15" },
    { patient: 9, statut: "a_solder", medecin: "KONE", motif: "Fièvre", heure: "08:20" },
  ];
  for (const [idx, c] of consultationsDef.entries()) {
    const p = patientsData[c.patient - 1];
    const code = `PST-DEMO-${String(idx + 1).padStart(3, "0")}`;
    const payee = c.statut === "payee";
    const aSolder = c.statut === "a_solder";
    const enAttente = c.statut === "attente_medecin";
    const facturee = payee || aSolder || enAttente;
    await upsert(col("consultations"), { CodePrestation: code }, {
      CodePrestation: code,
      Code_dossier: `DEMO-P${String(c.patient).padStart(4, "0")}`,
      designationC: "Consultation générale",
      assurance: "Aucune",
      Assure: "NON",
      IdPatient: patientIds[c.patient - 1],
      PatientP: `${p[0]} ${p[1]}`,
      Sexe: p[2],
      Medecin: c.medecin,
      IDMEDECIN: medIds[c.medecin],
      MotifConsultation: c.motif,
      Date_consulation: at(parseInt(c.heure), parseInt(c.heure.split(":")[1])),
      Heure_Consultation: c.heure,
      IDACTE: String(acteIds["Consultation générale"]),
      PrixClinique: 5000,
      Prix_Assurance: 0,
      PartAssurance: 0,
      montantapayer: 5000,
      Restapayer: aSolder ? 2500 : 0,
      Montantencaisse: payee || enAttente ? 5000 : aSolder ? 2500 : 0,
      Recupar: "caisse@demo.local",
      StatutPaiement: payee || enAttente ? "Payé" : aSolder ? "Partiellement payé" : "En cours de Paiement",
      StatutFacturation: facturee,
      StatutFacture: payee || enAttente,
      StatutC: enAttente ? false : true,
      Numfacture: facturee ? `FAC-DEMO-${idx + 1}` : undefined,
      Modepaiement: facturee ? "Espèces" : undefined,
      DateFacturation: facturee ? at(9, 30) : undefined,
      Caissiere: facturee ? "caisse@demo.local" : undefined,
      attenteMedecin: enAttente ? 0 : payee || aSolder ? 2 : 0,
      Temperature: enAttente ? "36.8" : undefined,
      Poids: enAttente ? "72" : undefined,
      Tension: enAttente ? "12/8" : undefined,
      Pouls: enAttente ? "76" : undefined,
      entrepriseId: entrepriseId.toString(),
    });
  }
  log("consultations:", consultationsDef.length);

  // Examens labo : à réceptionner / saisis / validés via ligneprestations
  const examDefs = [
    { patient: 2, acte: "NFS (Numération Formule Sanguine)", statut: "a_receptionner" },
    { patient: 7, acte: "Glycémie à jeun", statut: "a_saisir" },
    { patient: 9, acte: "Sérologie VIH", statut: "a_valider" },
    { patient: 11, acte: "NFS (Numération Formule Sanguine)", statut: "valide" },
    { patient: 13, acte: "Glycémie à jeun", statut: "valide" },
  ];
  const statutMap = {
    a_receptionner: { receptionne: false, saisi: false, valide: false },
    a_saisir: { receptionne: true, saisi: false, valide: false },
    a_valider: { receptionne: true, saisi: true, valide: false },
    valide: { receptionne: true, saisi: true, valide: true },
  };
  for (const [idx, e] of examDefs.entries()) {
    const p = patientsData[e.patient - 1];
    const code = `EXA-DEMO-${idx + 1}`;
    const st = statutMap[e.statut];
    const acte = acteDefs.find((a) => a.designationacte === e.acte);
    await upsert(col("ligneprestations"), { CodePrestation: code }, {
      CodePrestation: code,
      IdPatient: patientIds[e.patient - 1],
      PatientP: `${p[0]} ${p[1]}`,
      Code_dossier: `DEMO-P${String(e.patient).padStart(4, "0")}`,
      designationacte: e.acte,
      lettreCle: "B",
      IDACTE: String(acteIds[e.acte]),
      prixClinique: acte.prixClinique,
      Medecin: "KONE",
      IDMEDECIN: medIds.KONE,
      DateDemande: at(9, idx * 10),
      DateReception: st.receptionne ? at(9, idx * 10 + 20) : undefined,
      DateResultat: st.saisi ? at(10, idx * 10) : undefined,
      DateValidation: st.valide ? at(11, idx * 10) : undefined,
      ReceptionnePar: st.receptionne ? "laboratoire@demo.local" : undefined,
      SaisiPar: st.saisi ? "laboratoire@demo.local" : undefined,
      ValidePar: st.valide ? "biologiste@demo.local" : undefined,
      StatutReception: st.receptionne,
      StatutSaisie: st.saisi,
      StatutValidation: st.valide,
      Resultat: st.saisi ? "RAS — valeurs dans les plages de référence (démo)" : undefined,
      entrepriseId: entrepriseId.toString(),
    });
  }
  log("examens labo:", examDefs.length);

  // Examens radio
  const radioDefs = [
    { patient: 4, acte: "Radiographie thorax", statut: "a_saisir" },
    { patient: 12, acte: "Échographie abdominale", statut: "valide" },
  ];
  for (const [idx, e] of radioDefs.entries()) {
    const p = patientsData[e.patient - 1];
    const st = statutMap[e.statut === "valide" ? "valide" : "a_saisir"];
    const acte = acteDefs.find((a) => a.designationacte === e.acte);
    await upsert(col("ligneprestations"), { CodePrestation: `RAD-DEMO-${idx + 1}` }, {
      CodePrestation: `RAD-DEMO-${idx + 1}`,
      IdPatient: patientIds[e.patient - 1],
      PatientP: `${p[0]} ${p[1]}`,
      designationacte: e.acte,
      lettreCle: "R",
      IDACTE: String(acteIds[e.acte]),
      prixClinique: acte.prixClinique,
      Medecin: "KONE",
      IDMEDECIN: medIds.KONE,
      DateDemande: at(9, 30 + idx * 15),
      StatutReception: st.receptionne,
      StatutSaisie: st.saisi,
      StatutValidation: st.valide,
      CompteRendu: st.saisi ? "Examen sans anomalie décelable (démonstration)." : undefined,
      entrepriseId: entrepriseId.toString(),
    });
  }
  log("examens radio:", radioDefs.length);

  // Pharmacie : médicaments, stock, fournisseurs, commande
  const medocDefs = [
    { Designation: "Paracétamol 500mg (démo)", Reference: "DEM-MED-001", PrixVente: 500, stock: 500, seuil: 100 },
    { Designation: "Amoxicilline 500mg (démo)", Reference: "DEM-MED-002", PrixVente: 1500, stock: 300, seuil: 50 },
    { Designation: "Artésunate 100mg (démo)", Reference: "DEM-MED-003", PrixVente: 2500, stock: 15, seuil: 40 },
    { Designation: "Sérum physiologique 500ml (démo)", Reference: "DEM-MED-004", PrixVente: 800, stock: 120, seuil: 30, peremption: new Date(Date.now() + 20 * 864e5) },
    { Designation: "Insuline rapide (démo)", Reference: "DEM-MED-005", PrixVente: 8000, stock: 40, seuil: 10 },
  ];
  for (const m of medocDefs) {
    await upsert(col("pharmacies"), { Reference: m.Reference }, {
      Designation: m.Designation,
      Reference: m.Reference,
      PrixVente: m.PrixVente,
      PrixAchat: Math.round(m.PrixVente * 0.6),
      ModeVente: "UNITE",
      QteParConditionnement: 1,
      SeuilAlerte: m.seuil,
      DatePeremption: m.peremption || new Date(Date.now() + 400 * 864e5),
      entrepriseId: entrepriseId.toString(),
    });
    const med = await col("pharmacies").findOne({ Reference: m.Reference });
    await upsert(col("stocks"), { IDMEDICAMENT: med._id }, {
      IDMEDICAMENT: med._id,
      Designation: m.Designation,
      Reference: m.Reference,
      QteEnStock: m.stock,
      SeuilAlerte: m.seuil,
      DatePeremption: m.peremption || new Date(Date.now() + 400 * 864e5),
      entrepriseId: entrepriseId.toString(),
    });
  }
  log("médicaments:", medocDefs.length);

  const fournisseurDocs = [
    { Designation: "Copharmed Démo", Contact: "+225 01 00 00 10 01", Email: "contact@copharmed-demo.local" },
    { Designation: "Ubipharm Démo", Contact: "+225 01 00 00 10 02", Email: "contact@ubipharm-demo.local" },
  ];
  for (const f of fournisseurDocs) {
    await upsert(col("fournisseurs"), { Designation: f.Designation }, f);
  }
  const f1 = await col("fournisseurs").findOne({ Designation: "Copharmed Démo" });
  const med1 = await col("pharmacies").findOne({ Reference: "DEM-MED-003" });
  await upsert(col("commandefournisseurs"), { Numero: "CMD-DEMO-001" }, {
    Numero: "CMD-DEMO-001",
    IDFOURNISSEUR: f1._id,
    Fournisseur: f1.Designation,
    DateCommande: at(8, 0),
    Statut: "en_cours",
    lignes: [{ IDMEDICAMENT: med1._id, Designation: med1.Designation, QteCommandee: 200, QteRecue: 0 }],
    entrepriseId: entrepriseId.toString(),
  });
  await upsert(col("entreestocks"), { Reference: "ENT-DEMO-001" }, {
    Reference: "ENT-DEMO-001",
    IDMEDICAMENT: med1._id,
    Designation: med1.Designation,
    Qte: 15,
    DateEntree: at(7, 30),
    Motif: "Réception initiale (démo)",
    entrepriseId: entrepriseId.toString(),
  });
  log("pharmacie: fournisseurs + 1 commande en cours");

  // Hospitalisation : avis + patient admis
  const ch101 = await col("chambres").findOne({ Designation: "Chambre 101" });
  const lit101 = await col("lits").findOne({ IDCHAMBRE: ch101._id, Numero: 1 });
  await col("lits").updateOne({ _id: lit101._id }, { $set: { Statut: "occupe" } });
  await upsert(col("avishospits"), { CodeAvis: "AVH-DEMO-001" }, {
    CodeAvis: "AVH-DEMO-001",
    IdPatient: patientIds[13],
    PatientP: "LOBIGNON Marie",
    Medecin: "KONE",
    Motif: "Surveillance post-opératoire (démo)",
    DateAvis: at(8, 0),
    Statut: "en_attente",
    entrepriseId: entrepriseId.toString(),
  });
  await upsert(col("examenhospitalisations"), { CodePrestation: "HOSP-DEMO-001" }, {
    CodePrestation: "HOSP-DEMO-001",
    IdPatient: patientIds[10],
    PatientP: "HIEN Boukary",
    IDCHAMBRE: ch101._id,
    Chambre: "Chambre 101",
    IDLIT: lit101._id,
    Lit: 1,
    DateAdmission: at(7, 45),
    Statut: "admis",
    entrepriseId: entrepriseId.toString(),
  });
  log("hospitalisation: 1 avis + 1 patient admis");

  // Maternité : grossesse + CPN + travail en cours
  const gId = OID();
  await upsert(col("grossesses"), { _id: gId }, {
    _id: gId,
    IdPatient: patientIds[5],
    PatientP: "COULIBALY Aminata",
    DDR: new Date(Date.now() - 190 * 864e5),
    Terme: new Date(Date.now() + 90 * 864e5),
    Statut: "en_cours",
    SageFemme: "BAMBA",
    visites: [
      { date: new Date(Date.now() - 60 * 864e5), type: "CPN1", observations: "RAS (démo)" },
      { date: new Date(Date.now() - 20 * 864e5), type: "CPN2", observations: "RAS (démo)" },
    ],
    entrepriseId: entrepriseId.toString(),
  });
  await upsert(col("accouchements"), { CodeAccouchement: "ACC-DEMO-001" }, {
    CodeAccouchement: "ACC-DEMO-001",
    IdPatient: patientIds[11],
    PatientP: "ISSOUF Rabia",
    IdGrossesse: gId,
    SageFemme: "BAMBA",
    Statut: "travail_en_cours",
    DateDebutTravail: at(6, 30),
    suivisTravail: [
      { heure: at(7, 0), dilatation: "3 cm", rcf: "140 bpm", observation: "Début de travail (démo)" },
      { heure: at(8, 0), dilatation: "5 cm", rcf: "138 bpm", observation: "Évolution normale (démo)" },
    ],
    entrepriseId: entrepriseId.toString(),
  });
  log("maternité: 1 grossesse (2 CPN) + 1 travail en cours");

  // Caisse : encaissements + session
  const encDocs = [
    { ref: "ENC-DEMO-001", patient: 1, montant: 5000 },
    { ref: "ENC-DEMO-002", patient: 9, montant: 2500 },
    { ref: "ENC-DEMO-003", patient: 11, montant: 6000 },
  ];
  for (const e of encDocs) {
    const p = patientsData[e.patient - 1];
    await upsert(col("encaissementcaisses"), { Reference: e.ref }, {
      Reference: e.ref,
      IdPatient: patientIds[e.patient - 1],
      PatientP: `${p[0]} ${p[1]}`,
      Montant: e.montant,
      Modepaiement: "Espèces",
      Caissiere: "caisse@demo.local",
      DateEncaissement: at(9, 45),
      entrepriseId: entrepriseId.toString(),
    });
  }
  // Session de caisse ouverte (schéma SessionCaisse : userId = _id du compte,
  // statut minuscule). Sans elle, la sidebar caisse reste verrouillée.
  const caisseUser = await users.findOne({ email: "caisse@demo.local" });
  await col("sessioncaisses").deleteMany({ cle: "session-demo" });
  await upsert(col("sessioncaisses"), { userId: String(caisseUser._id), statut: "ouverte" }, {
    userId: String(caisseUser._id),
    caissiere: "N'GUESSAN Adjoua",
    poste: "Caisse principale",
    fondDeCaisse: 50000,
    dateOuverture: at(7, 0),
    statut: "ouverte",
    entrepriseId: entrepriseId.toString(),
  });
  log("encaissements:", encDocs.length);

  // Facturation : honoraires + factures assurances
  for (const [idx, nom] of ["KONE", "TRAORE", "COULIBALY"].entries()) {
    await upsert(col("honorairemeds"), { IDMEDECIN: medIds[nom], Mois: TODAY.getMonth() + 1, Annee: TODAY.getFullYear() }, {
      IDMEDECIN: medIds[nom],
      Medecin: nom,
      Mois: TODAY.getMonth() + 1,
      Annee: TODAY.getFullYear(),
      MontantBrut: 45000 * (idx + 1),
      MontantNet: 40000 * (idx + 1),
      MontantPaye: idx === 0 ? 40000 : 0,
      Statut: idx === 0 ? "solde" : "a_payer",
      entrepriseId: entrepriseId.toString(),
    });
  }
  const factAssurDefs = [
    { num: "FA-DEMO-001", statut: "a_deposer", montant: 48000 },
    { num: "FA-DEMO-002", statut: "deposee", montant: 32000 },
    { num: "FA-DEMO-003", statut: "recouvree", montant: 61000 },
  ];
  for (const f of factAssurDefs) {
    await upsert(col("factureassurs"), { Numero: f.num }, {
      Numero: f.num,
      Assurance: "NSIA Assurances",
      IDASSURANCE: assNSIA,
      MontantTotal: f.montant,
      Statut: f.statut,
      DateFacture: at(8, 30),
      entrepriseId: entrepriseId.toString(),
    });
  }
  await upsert(col("apporteurs"), { Email: "apporteur@demo.local" }, {
    Nom: "SORO", Prenoms: "Gaoussou", Email: "apporteur@demo.local",
    Telephone: "+225 01 00 00 20 01", TauxCommission: 5, Actif: true,
    entrepriseId: entrepriseId.toString(),
  });
  log("facturation: honoraires + factures assurances + 1 apporteur");

  // Modules gestion : personnel / parc / consommables
  const gd = col("gestiondossiers");
  const gdDefs = [
    { module: "personnel", reference: "EMP-DEMO-001", designation: "YAO Amani", categorie: "Accueil", statut: "actif", poste: "Agent d'accueil", contrat: "CDI", debut: new Date("2024-01-15"), email: "accueil@demo.local", service: "Accueil" },
    { module: "personnel", reference: "EMP-DEMO-002", designation: "OUATTARA Fatou", categorie: "Soins", statut: "actif", poste: "Infirmière", contrat: "CDI", debut: new Date("2023-06-01"), email: "infirmier@demo.local", service: "Soins", soldeConges: 18 },
    { module: "parc_informatique", reference: "MAT-DEMO-001", designation: "PC Accueil (démo)", categorie: "Ordinateur", statut: "en_service", marque: "HP ProDesk (démo)", serie: "SN-DEMO-001", detenteur: "YAO Amani", prochaineMaintenance: new Date(Date.now() + 45 * 864e5) },
    { module: "parc_informatique", reference: "MAT-DEMO-002", designation: "Imprimante Caisse (démo)", categorie: "Périphérique", statut: "en_service", marque: "Epson TM (démo)", serie: "SN-DEMO-002", detenteur: "N'GUESSAN Adjoua" },
    { module: "consommables", reference: "CONS-DEMO-001", designation: "Gants latex (démo)", categorie: "Protection", statut: "en_stock", stock: 800, unite: "pièce", seuil: 200 },
    { module: "consommables", reference: "CONS-DEMO-002", designation: "Seringues 5ml (démo)", categorie: "Injection", statut: "en_stock", stock: 60, unite: "pièce", seuil: 100 },
  ];
  for (const g of gdDefs) {
    await upsert(gd, { module: g.module, reference: g.reference }, { ...g, version: 1, historique: [], mouvements: [], processus: [], clesOperations: [], entrepriseId: entrepriseId.toString() });
  }
  log("dossiers gestion:", gdDefs.length);

  // Paramètres NFS pour les écrans de saisie labo
  const nfsParams = [
    { Designation: "Hémoglobine", Unite: "g/dL", MinH: 13, MaxH: 17, MinF: 12, MaxF: 16 },
    { Designation: "Globules blancs", Unite: "10³/µL", MinH: 4, MaxH: 10, MinF: 4, MaxF: 10 },
    { Designation: "Plaquettes", Unite: "10³/µL", MinH: 150, MaxH: 400, MinF: 150, MaxF: 400 },
  ];
  for (const p of nfsParams) {
    await upsert(col("parametrenfs"), { Designation: p.Designation }, { ...p, entrepriseId: entrepriseId.toString() });
  }

  await conn.disconnect();
  console.log("\n✅ Seed démo terminé. Comptes (mot de passe commun : " + DEMO_PASSWORD + ") :");
  comptes.forEach((c) => console.log("   -", c.email, `(${c.type})`));
}

main().catch((e) => {
  console.error("❌ Échec du seed :", e);
  process.exit(1);
});
