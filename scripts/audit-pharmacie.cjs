// Audit pharmacie — LECTURE SEULE. Aucune écriture, aucune déconnexion de l'app.
// Usage : node scripts/audit-pharmacie.cjs [--db <nomDbTenant>]
require("dotenv").config();
const mongoose = require("mongoose");

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};

const uri = process.env.MONGO_URI;
if (!uri) { console.error("MONGO_URI manquant"); process.exit(1); }

const safe = (v) => (v === undefined ? "∅" : JSON.stringify(v));

async function listCollections(db) {
  const cols = await db.listCollections().toArray();
  return cols.map((c) => c.name);
}

async function count(db, name, q = {}) {
  try { return await db.collection(name).countDocuments(q); }
  catch { return -1; }
}

async function sample(db, name, q = {}, proj = null, limit = 5, sort = { _id: -1 }) {
  try {
    return await db.collection(name).find(q, { projection: proj }).sort(sort).limit(limit).toArray();
  } catch (e) { return [{ __err: String(e) }]; }
}

(async () => {
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000 }).asPromise();
  const admin = conn.db.admin();
  const { databases } = await admin.listDatabases();
  console.log("=== BASES DU CLUSTER ===");
  for (const d of databases) console.log(` - ${d.name} (${(d.sizeOnDisk / 1048576).toFixed(1)} Mo)`);

  // 1) Entreprises dans la base principale
  const primary = conn.useDb("bd_esaymed").db;
  const entreprises = await primary.collection("entreprises").find({}).toArray();
  console.log("\n=== ENTREPRISES (bd_esaymed) ===");
  for (const e of entreprises) {
    console.log(` - ${e._id} | ${e.nom || e.raisonSociale || e.designation || "?"} | dbName=${e.dbName || "(défaut)"} | pharmacieMode=${e.pharmacieMode || "stock(défaut)"} | modules=${JSON.stringify(e.modules || [])}`);
  }

  // 2) Choisir la base tenant
  const dbNameArg = arg("--db");
  const tenants = dbNameArg
    ? [dbNameArg]
    : [...new Set(entreprises.map((e) => e.dbName).filter(Boolean))];
  if (tenants.length === 0) tenants.push("bd_esaymed");

  for (const tenantDb of tenants) {
    const db = conn.useDb(tenantDb).db;
    console.log(`\n############ TENANT DB : ${tenantDb} ############`);
    const cols = await listCollections(db);
    console.log("Collections:", cols.join(", "));

    // --- Entreprise (si répliquée dans le tenant)
    const entTenant = await db.collection("entreprises").find({}).toArray().catch(() => []);
    for (const e of entTenant) {
      console.log(`Entreprise tenant: ${e.nom || e.designation} | pharmacieMode=${e.pharmacieMode || "stock(défaut)"}`);
    }

    // --- Utilisateurs & rôles
    const users = await db.collection("users").find({}, { projection: { nom: 1, nom_utilisateur: 1, login: 1, email: 1, type: 1, role: 1, permissions: 1, actif: 1 } }).toArray().catch(() => []);
    console.log("\n=== UTILISATEURS ===");
    for (const u of users) {
      console.log(` - ${u.login || u.email || u.nom_utilisateur || u.nom} | type=${u.type || u.role} | actif=${u.actif !== false} | perms=${u.permissions?.customized ? JSON.stringify(u.permissions) : "défaut"}`);
    }

    // --- Volumétrie pharmacie
    console.log("\n=== VOLUMÉTRIE ===");
    for (const c of ["medicaments", "stocks", "entreesstocks", "sortiestocks", "prescriptions", "patientprescriptions", "facturations", "encaissementcaisses", "consultations"]) {
      console.log(` ${c}: ${await count(db, c)}`);
    }

    // --- Médicaments
    const medSansPrix = await count(db, "medicaments", { $or: [{ prixUnitaire: { $exists: false } }, { prixUnitaire: null }, { prixUnitaire: 0 }] });
    const medSansCond = await count(db, "medicaments", { $or: [{ QteParConditionnement: { $exists: false } }, { QteParConditionnement: null }, { QteParConditionnement: { $lte: 0 } }] });
    console.log(`\nMédicaments sans prix: ${medSansPrix} | sans QteParConditionnement: ${medSansCond}`);
    const medSample = await sample(db, "medicaments", {}, { Designation: 1, designation: 1, prixUnitaire: 1, QteParConditionnement: 1, reference: 1 }, 3);
    console.log("Exemples médicaments:", safe(medSample));

    // --- Stock
    const stockNeg = await sample(db, "stocks", { QteEnStock: { $lt: 0 } }, { IDMEDICAMENT: 1, Designation: 1, QteEnStock: 1 }, 20, { QteEnStock: 1 });
    console.log(`\nStocks négatifs (${stockNeg.length}):`, safe(stockNeg));
    const stockSansMed = await sample(db, "stocks", { $or: [{ IDMEDICAMENT: { $exists: false } }, { IDMEDICAMENT: null }] }, null, 10);
    console.log(`Lignes stock sans IDMEDICAMENT: ${stockSansMed.length}`, safe(stockSansMed));
    // Doublons IDMEDICAMENT dans stocks
    const dupStock = await db.collection("stocks").aggregate([
      { $group: { _id: "$IDMEDICAMENT", n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
    ]).toArray().catch(() => []);
    console.log(`IDMEDICAMENT dupliqués dans stocks: ${dupStock.length}`, safe(dupStock.slice(0, 10)));

    // --- Prescriptions PHARMACIE récentes
    console.log("\n=== PRESCRIPTIONS (20 dernières) ===");
    const prescs = await sample(db, "prescriptions", {}, {
      CodePrestation: 1, Designation: 1, StatutPaiement: 1, Payéoupas: 1, StatuPrescriptionMedecin: 1,
      Montanttotal: 1, PartAssure: 1, PartAssurance: 1, SaisiPar: 1, Caissiere: 1, DatePres: 1, createdAt: 1,
    }, 20);
    for (const p of prescs) {
      console.log(` ${p._id} | ${p.CodePrestation} | ${p.Designation} | payé=${p["Payéoupas"]} | statutPaiement=${p.StatutPaiement} | statutPresc=${p.StatuPrescriptionMedecin} | total=${p.Montanttotal} | par=${p.SaisiPar || p.Caissiere} | ${p.createdAt || p.DatePres}`);
    }

    // Doublons CodePrestation dans prescriptions
    const dupPresc = await db.collection("prescriptions").aggregate([
      { $match: { CodePrestation: { $nin: [null, ""] } } },
      { $group: { _id: "$CodePrestation", n: { $sum: 1 }, payees: { $sum: { $cond: ["$Payéoupas", 1, 0] } } } },
      { $match: { n: { $gt: 1 } } },
    ]).toArray().catch(() => []);
    console.log(`\nCodePrestation dupliqués dans prescriptions: ${dupPresc.length}`);
    for (const d of dupPresc.slice(0, 15)) console.log(`   ${d._id}: ${d.n} prescriptions (${d.payees} payées)`);

    // --- PatientPrescription (lignes)
    console.log("\n=== PATIENTPRESCRIPTIONS ===");
    const ppStats = await db.collection("patientprescriptions").aggregate([
      { $group: { _id: "$actePayeCaisse", n: { $sum: 1 } } },
    ]).toArray().catch(() => []);
    console.log("Répartition actePayeCaisse:", safe(ppStats));
    const ppSansMed = await count(db, "patientprescriptions", { $or: [{ medicament: { $exists: false } }, { medicament: null }] });
    const ppSansCode = await count(db, "patientprescriptions", { $or: [{ CodePrestation: { $exists: false } }, { CodePrestation: null }, { CodePrestation: "" }] });
    const ppOrphans = await db.collection("patientprescriptions").aggregate([
      { $lookup: { from: "prescriptions", localField: "IDPRESCRIPTION", foreignField: "_id", as: "p" } },
      { $match: { p: { $size: 0 }, IDPRESCRIPTION: { $nin: [null, ""] } } },
      { $count: "n" },
    ]).toArray().catch(() => []);
    console.log(`Lignes sans médicament lié: ${ppSansMed} | sans CodePrestation: ${ppSansCode} | orphelines (IDPRESCRIPTION inconnu): ${ppOrphans[0]?.n ?? "?"}`);
    // _id string vs ObjectId
    const ppIdString = await count(db, "patientprescriptions", { _id: { $type: "string" } });
    const prescIdString = await count(db, "prescriptions", { _id: { $type: "string" } });
    const medIdString = await count(db, "medicaments", { _id: { $type: "string" } });
    console.log(`_id en string (héritage import): patientprescriptions=${ppIdString} prescriptions=${prescIdString} medicaments=${medIdString}`);

    // Lignes Payé sans sortie stock (mode stock)
    const lignesPayees = await db.collection("patientprescriptions").find(
      { actePayeCaisse: "Payé" },
      { projection: { IDPRESCRIPTION: 1, medicament: 1, IDMEDICAMENT: 1, nomMedicament: 1, QteP: 1, reference: 1, IdPatient: 1, IDPARTIENT: 1, CodePrestation: 1 } }
    ).limit(2000).toArray().catch(() => []);
    const sorties = await db.collection("sortiestocks").find(
      { Motif: "Vente" },
      { projection: { Prescription: 1, IDPRESCRIPTION: 1, IDMEDICAMENT: 1, Reference: 1, Patient: 1, Quantite: 1 } }
    ).toArray().catch(() => []);
    const keySortie = new Set(sorties.map((s) => `${s.Prescription || s.IDPRESCRIPTION}|${s.IDMEDICAMENT || ""}|${s.Reference || ""}|${s.Patient || ""}`));
    let payeSansSortie = 0; const exPayeSansSortie = [];
    for (const l of lignesPayees) {
      const med = String(l.medicament || l.IDMEDICAMENT || "");
      const k = `${l.IDPRESCRIPTION}|${med}|${l.reference || ""}|${l.IDPARTIENT || l.IdPatient || ""}`;
      const k2 = `${l.IDPRESCRIPTION}|${med}|${l.reference || ""}|`;
      if (!keySortie.has(k) && !keySortie.has(k2) && med) {
        payeSansSortie++;
        if (exPayeSansSortie.length < 10) exPayeSansSortie.push({ _id: l._id, code: l.CodePrestation, med: l.nomMedicament, qte: l.QteP });
      }
    }
    console.log(`\nLignes Payé SANS sortie stock correspondante: ${payeSansSortie}/${lignesPayees.length}`);
    for (const e of exPayeSansSortie) console.log("   ", safe(e));

    // Sorties Vente orphelines (sans prescription)
    const prescIds = new Set((await db.collection("prescriptions").find({}, { projection: { _id: 1 } }).toArray().catch(() => [])).map((p) => String(p._id)));
    const sortiesOrphelines = sorties.filter((s) => { const pid = String(s.Prescription || s.IDPRESCRIPTION || ""); return pid && !prescIds.has(pid); });
    console.log(`Sorties "Vente" orphelines (prescription absente): ${sortiesOrphelines.length}`);

    // Sorties sans IDMEDICAMENT
    const sortiesSansMed = await count(db, "sortiestocks", { $or: [{ IDMEDICAMENT: { $exists: false } }, { IDMEDICAMENT: null }] });
    console.log(`Sorties sans IDMEDICAMENT: ${sortiesSansMed}`);

    // --- Facturations PHARMACIE
    console.log("\n=== FACTURATIONS PHARMACIE (10 dernières) ===");
    const facts = await sample(db, "facturations", { typefacture: "PHARMACIE" }, {
      CodePrestation: 1, Montanttotal: 1, MontantRecu: 1, StatutFacture: 1, StatutPaiement: 1,
      SaisiPar: 1, "FacturéPar": 1, DateFacturation: 1, Modepaiement: 1,
    }, 10);
    for (const f of facts) {
      console.log(` ${f._id} | ${f.CodePrestation} | total=${f.Montanttotal} | reçu=${f.MontantRecu} | SF=${f.StatutFacture} | SP=${f.StatutPaiement} | par=${f["FacturéPar"] || f.SaisiPar} | ${f.DateFacturation}`);
    }

    // --- Cohérence stock : recalcul rapide sur quelques médicaments mouvementés
    console.log("\n=== COHÉRENCE STOCK (échantillon) ===");
    const stocksDocs = await db.collection("stocks").find({}).limit(10).toArray().catch(() => []);
    for (const s of stocksDocs) {
      const idMed = s.IDMEDICAMENT;
      const entrees = await db.collection("entreesstocks").aggregate([
        { $match: { IDMEDICAMENT: idMed } },
        { $group: { _id: null, q: { $sum: "$Quantite" } } },
      ]).toArray().catch(() => []);
      const sortiesQ = await db.collection("sortiestocks").aggregate([
        { $match: { IDMEDICAMENT: idMed } },
        { $group: { _id: null, q: { $sum: "$Quantite" } } },
      ]).toArray().catch(() => []);
      const attendu = (entrees[0]?.q || 0) - (sortiesQ[0]?.q || 0);
      const flag = attendu === s.QteEnStock ? "OK" : "ÉCART";
      console.log(` ${flag} ${s.Designation || idMed}: stock=${s.QteEnStock} | entrées=${entrees[0]?.q || 0} | sorties=${sortiesQ[0]?.q || 0} | attendu=${attendu}`);
    }
  }

  await conn.close();
  console.log("\nAudit terminé (lecture seule).");
  process.exit(0);
})().catch((e) => { console.error("ÉCHEC AUDIT:", e); process.exit(1); });
