/**
 * Restauration locale d'une sauvegarde — Easy Medical (script autonome)
 * =====================================================================
 * À lancer sur la machine cible (ex. 192.168.1.15) après y avoir copié le
 * dossier de sauvegarde produit par le bouton « Sauvegarde BD ».
 *
 * Prérequis : Node.js + le module `mongodb` (présent dans node_modules du
 * projet ; sinon `npm install mongodb` dans le dossier du script).
 *
 * Usage :
 *   node restauration-bd.cjs <dossier_sauvegarde> [--db bd_x] [--uri mongodb://127.0.0.1:27017]
 *
 * Exemples :
 *   node restauration-bd.cjs "C:\sauvegardeBD\bd_cmbirayapk18_2026-12-27_17-51-37"
 *   node restauration-bd.cjs ./bd_cmbirayapk18_2026-12-27_17-51-37 --db bd_cmbirayapk18_local
 *
 * La base cible est ENTIÈREMENT remplacée (dropDatabase puis réinsertion des
 * documents et des index). Le nom par défaut est celui du manifest.json.
 */

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { MongoClient, BSON } = require("mongodb");
const { EJSON } = BSON;

function lireArgs() {
  const args = process.argv.slice(2);
  const opt = { dossier: null, db: null, uri: "mongodb://127.0.0.1:27017" };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--db") opt.db = args[++i];
    else if (args[i] === "--uri") opt.uri = args[++i];
    else if (!opt.dossier) opt.dossier = args[i];
  }
  return opt;
}

async function main() {
  const opt = lireArgs();
  if (!opt.dossier) {
    console.error("Usage : node restauration-bd.cjs <dossier_sauvegarde> [--db bd_x] [--uri mongodb://...]");
    process.exit(1);
  }
  const dir = path.resolve(opt.dossier);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    console.error("❌ Dossier introuvable :", dir);
    process.exit(1);
  }

  let dbName = opt.db;
  const manifestPath = path.join(dir, "manifest.json");
  if (!dbName && fs.existsSync(manifestPath)) {
    dbName = JSON.parse(fs.readFileSync(manifestPath, "utf8")).base;
  }
  if (!dbName) {
    console.error("❌ Nom de base introuvable — précisez --db bd_x");
    process.exit(1);
  }

  const fichiers = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".indexes.json") && f !== "manifest.json");
  if (!fichiers.length) {
    console.error("❌ Aucune collection (.json) dans ce dossier");
    process.exit(1);
  }

  console.log(`▶ Restauration de ${fichiers.length} collection(s) vers ${opt.uri}/${dbName}`);
  const client = new MongoClient(opt.uri, { serverSelectionTimeoutMS: 15000 });

  try {
    await client.connect();
    const db = client.db(dbName);
    await db.dropDatabase();
    console.log("  Base cible vidée (dropDatabase)");

    let totalDocuments = 0;
    for (const f of fichiers) {
      const nomCollection = f.slice(0, -".json".length);
      const collection = db.collection(nomCollection);
      await db.createCollection(nomCollection).catch(() => {});

      const flux = fs.createReadStream(path.join(dir, f));
      const rl = readline.createInterface({ input: flux, crlfDelay: Infinity });
      let lot = [];
      let total = 0;
      for await (const ligne of rl) {
        const t = ligne.trim();
        if (!t) continue;
        lot.push(EJSON.parse(t));
        if (lot.length >= 500) {
          await collection.insertMany(lot, { ordered: true });
          total += lot.length;
          lot = [];
        }
      }
      if (lot.length) {
        await collection.insertMany(lot, { ordered: true });
        total += lot.length;
      }
      totalDocuments += total;
      console.log(`    ${nomCollection}: ${total} doc(s)`);

      const fichierIndex = path.join(dir, `${nomCollection}.indexes.json`);
      if (fs.existsSync(fichierIndex)) {
        try {
          const index = JSON.parse(fs.readFileSync(fichierIndex, "utf8"));
          const aCreer = index
            .filter((i) => i.name !== "_id_")
            .map((i) => {
              const { v, ...rest } = i;
              return rest;
            });
          if (aCreer.length) await collection.createIndexes(aCreer);
        } catch (e) {
          console.log(`    ⚠ index de ${nomCollection} non restaurés : ${e.message}`);
        }
      }
    }

    console.log(`\n✅ ${dbName} restaurée : ${fichiers.length} collection(s), ${totalDocuments} document(s)`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("❌ Échec de la restauration :", err.message);
  process.exit(1);
});
