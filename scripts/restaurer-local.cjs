/**
 * Restauration d'une sauvegarde Atlas vers MongoDB local — Easy Medical
 * =====================================================================
 *
 * Lit un dossier produit par scripts/sauvegarde-atlas.cjs
 *   <dossier>/<base>/<collection>.json.gz (+ <collection>.indexes.json)
 * et réinsère les données dans un MongoDB local.
 *
 * Prérequis : mongod local démarré (sur Windows : service MongoDB, ou
 *   mongod --replSet rs0 si les transactions sont nécessaires).
 *
 * Usage :
 *   node scripts/restaurer-local.cjs
 *       → restaure la DERNIÈRE sauvegarde atlas-* vers mongodb://localhost:27017
 *   node scripts/restaurer-local.cjs --depuis backups\atlas-2026-12-24_10-30
 *   node scripts/restaurer-local.cjs --vers "mongodb://localhost:27017/?replicaSet=rs0"
 *   node scripts/restaurer-local.cjs --base bd_esaymed          # une seule base
 *   node scripts/restaurer-local.cjs --vider                    # supprime les collections cibles avant insertion
 *   node scripts/restaurer-local.cjs --sans-index               # ne recrée pas les index
 *
 * ⚠️  --vider supprime les collections EXISTANTES du même nom en local.
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const readline = require("readline");
const { MongoClient, BSON } = require("mongodb");
const { EJSON } = BSON;

function lireArgs() {
  const args = process.argv.slice(2);
  const opt = {
    depuis: null,
    vers: "mongodb://localhost:27017",
    base: null,
    vider: false,
    index: true,
  };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--depuis") opt.depuis = args[++i];
    else if (args[i] === "--vers") opt.vers = args[++i];
    else if (args[i] === "--base") opt.base = args[++i];
    else if (args[i] === "--vider") opt.vider = true;
    else if (args[i] === "--sans-index") opt.index = false;
  }
  return opt;
}

// Dernier dossier backups/atlas-* si --depuis absent
function dernierDossier(racineBackups) {
  if (!fs.existsSync(racineBackups)) return null;
  const dossiers = fs
    .readdirSync(racineBackups)
    .filter((n) => n.startsWith("atlas-"))
    .sort();
  return dossiers.length ? path.join(racineBackups, dossiers[dossiers.length - 1]) : null;
}

const TAILLE_LOT = 500;

async function restaurerCollection(db, fichierJson, nomCollection, opt) {
  const collection = db.collection(nomCollection);

  if (opt.vider) {
    await collection.drop().catch(() => {});
  }

  const flux = fs.createReadStream(fichierJson).pipe(zlib.createGunzip());
  const rl = readline.createInterface({ input: flux, crlfDelay: Infinity });

  let lot = [];
  let total = 0;
  let inseres = 0;
  let ignores = 0;

  const vider = async () => {
    if (lot.length === 0) return;
    total += lot.length;
    try {
      const res = await collection.insertMany(lot, { ordered: false });
      inseres += res.insertedCount;
    } catch (err) {
      // Erreurs de doublon (11000) : les autres docs du lot sont insérés quand même
      inseres += err.result?.insertedCount ?? err.insertedDocs?.length ?? 0;
      ignores += lot.length - (err.result?.insertedCount ?? err.insertedDocs?.length ?? 0);
      if (err.code !== 11000 && !String(err.message).includes("duplicate key")) {
        console.warn(`      ⚠️  ${nomCollection}: ${err.message}`);
      }
    }
    lot = [];
  };

  for await (const ligne of rl) {
    if (!ligne.trim()) continue;
    lot.push(EJSON.parse(ligne));
    if (lot.length >= TAILLE_LOT) await vider();
  }
  await vider();

  process.stdout.write(`    ${nomCollection}: ${inseres} inséré(s)${ignores ? `, ${ignores} ignoré(s)` : ""}\n`);
}

async function restaurerIndex(db, fichierIndex, nomCollection) {
  const index = EJSON.parse(fs.readFileSync(fichierIndex, "utf8"));
  for (const idx of index) {
    if (idx.name === "_id_") continue; // toujours présent
    const { key, ...options } = idx;
    delete options.v; // champs internes à MongoDB
    delete options.background;
    try {
      await db.collection(nomCollection).createIndex(key, options);
    } catch (err) {
      console.warn(`      ⚠️  index ${idx.name} (${nomCollection}): ${err.message}`);
    }
  }
}

async function main() {
  const opt = lireArgs();

  const racineBackups = path.join(__dirname, "..", "backups");
  const depuis = opt.depuis
    ? path.resolve(opt.depuis)
    : dernierDossier(racineBackups);

  if (!depuis || !fs.existsSync(depuis)) {
    console.error("❌ Aucune sauvegarde trouvée. Lance d'abord : node scripts/sauvegarde-atlas.cjs");
    process.exit(1);
  }

  const bases = fs
    .readdirSync(depuis, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .filter((n) => !opt.base || n === opt.base);

  if (opt.base && bases.length === 0) {
    console.error(`❌ Base "${opt.base}" absente de ${depuis}`);
    process.exit(1);
  }

  console.log(`Sauvegarde : ${depuis}`);
  console.log(`Destination : ${opt.vers}`);
  console.log(`Bases : ${bases.join(", ")}\n`);

  const client = new MongoClient(opt.vers, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    console.log("✅ MongoDB local connecté\n");
  } catch {
    console.error("❌ Impossible de se connecter au MongoDB local.");
    console.error("   Vérifie que mongod tourne (service MongoDB ou mongod --replSet rs0).");
    process.exit(1);
  }

  try {
    for (const dbName of bases) {
      const dossierBase = path.join(depuis, dbName);
      const fichiers = fs
        .readdirSync(dossierBase)
        .filter((n) => n.endsWith(".json.gz") && !n.endsWith(".indexes.json.gz"));

      console.log(`▶ ${dbName} (${fichiers.length} collections)`);
      const db = client.db(dbName);

      for (const fichier of fichiers) {
        const nomCollection = fichier.replace(/\.json\.gz$/, "");
        await restaurerCollection(db, path.join(dossierBase, fichier), nomCollection, opt);

        if (opt.index) {
          const fichierIndex = path.join(dossierBase, `${nomCollection}.indexes.json`);
          if (fs.existsSync(fichierIndex)) {
            await restaurerIndex(db, fichierIndex, nomCollection);
          }
        }
      }
    }
    console.log("\n✅ Restauration terminée.");
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("❌ Échec de la restauration :", err.message);
  process.exit(1);
});
