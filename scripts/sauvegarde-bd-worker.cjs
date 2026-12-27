/**
 * Worker sauvegarde / restauration de base tenant — Easy Medical
 * ==============================================================
 * Lancé en processus enfant par les routes /api/adminsuper/sauvegarde et
 * /api/adminsuper/restauration (pattern identique à import_windev). Il n'est
 * JAMAIS importé par le code Next.js : le traçage Turbopack/NFT ne le voit pas.
 *
 * Entrée : variable d'env SAUVEGARDE_JOB (JSON) —
 *   { "action": "backup",  "mongoUri": "...", "dbName": "bd_x" }
 *   { "action": "restore", "mongoUri": "...", "dbName": "bd_x", "dossier": "bd_x_2026-01-01_10-00-00" }
 *   "dossierRacine" optionnel surcharge SAUVEGARDE_DIR.
 *
 * Sortie : la DERNIÈRE ligne stdout est `SAUV_RESULT:{...json}` (succès) ou
 * `SAUV_ERROR:{...}` (échec).
 */

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { MongoClient } = require("mongodb");
const { EJSON } = require("bson");

const job = JSON.parse(process.env.SAUVEGARDE_JOB || "{}");
const SAUVEGARDE_DIR = job.dossierRacine || process.env.SAUVEGARDE_BD_DIR || "C:\\sauvegardeBD";

function horodatage() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function resoudreDossierSauvegarde(nom) {
  if (!nom || nom.includes("..") || nom.includes("/") || nom.includes("\\")) return null;
  const racine = path.resolve(SAUVEGARDE_DIR);
  const dir = path.resolve(racine, nom);
  if (!dir.startsWith(racine + path.sep)) return null;
  try {
    if (!fs.statSync(dir).isDirectory()) return null;
  } catch {
    return null;
  }
  return dir;
}

async function sauvegarderBase(mongoUri, dbName) {
  const nomDossier = `${dbName}_${horodatage()}`;
  const dir = path.join(SAUVEGARDE_DIR, nomDossier);
  fs.mkdirSync(dir, { recursive: true });

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000 });
  const manifest = { base: dbName, date: new Date().toISOString(), collections: {}, totalDocuments: 0 };

  try {
    await client.connect();
    const db = client.db(dbName);
    const cols = await db.listCollections().toArray();

    for (const col of cols) {
      if (col.name.startsWith("system.") || col.type === "view") continue;
      const fichier = path.join(dir, `${col.name}.json`);
      const sortie = fs.createWriteStream(fichier);
      const curseur = db.collection(col.name).find({});
      let total = 0;
      for await (const doc of curseur) {
        sortie.write(EJSON.stringify(doc, { relaxed: false }) + "\n");
        total++;
      }
      sortie.end();
      await new Promise((resolve, reject) => {
        sortie.on("finish", resolve);
        sortie.on("error", reject);
      });
      manifest.collections[col.name] = total;
      manifest.totalDocuments += total;

      try {
        const index = await db.collection(col.name).indexes();
        fs.writeFileSync(path.join(dir, `${col.name}.indexes.json`), JSON.stringify(index, null, 2));
      } catch {
        // indexes() indisponible : la restauration fonctionnera sans index
      }
    }

    fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  } finally {
    await client.close();
  }

  return {
    dossier: nomDossier,
    chemin: dir,
    base: dbName,
    collections: Object.keys(manifest.collections).length,
    totalDocuments: manifest.totalDocuments,
  };
}

async function restaurerBase(mongoUri, dbName, dossierNom) {
  const dir = resoudreDossierSauvegarde(dossierNom);
  if (!dir) throw new Error("Dossier de sauvegarde introuvable");
  const fichiers = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".indexes.json") && f !== "manifest.json");
  if (!fichiers.length) throw new Error("Aucune collection dans cette sauvegarde");

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    await db.dropDatabase();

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
        } catch {
          // index illisible : les données sont restaurées, index à recréer manuellement
        }
      }
    }

    return { base: dbName, collections: fichiers.length, totalDocuments };
  } finally {
    await client.close();
  }
}

(async () => {
  try {
    if (!job.mongoUri || !job.dbName) throw new Error("Configuration de sauvegarde invalide");
    const resultat =
      job.action === "backup"
        ? await sauvegarderBase(job.mongoUri, job.dbName)
        : job.action === "restore"
          ? await restaurerBase(job.mongoUri, job.dbName, job.dossier)
          : null;
    if (!resultat) throw new Error("Action inconnue : " + job.action);
    process.stdout.write("\nSAUV_RESULT:" + JSON.stringify(resultat));
  } catch (err) {
    process.stdout.write("\nSAUV_ERROR:" + JSON.stringify({ message: err instanceof Error ? err.message : String(err) }));
    process.exitCode = 1;
  }
})();
