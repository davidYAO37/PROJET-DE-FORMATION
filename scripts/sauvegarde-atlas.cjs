/**
 * Sauvegarde MongoDB Atlas — Easy Medical
 * ========================================
 *
 * Exporte chaque collection de chaque base en JSON compressé (gzip) dans
 *   backups/atlas-AAAA-MM-JJ_HH-mm/<base>/<collection>.json.gz
 *
 * Bases sauvegardées :
 *   - la base de l'URI MONGO_URI (.env)
 *   - toutes les bases tenant déclarées (champ `dbName` des documents
 *     `entreprises` du cluster, quand la collection est accessible)
 *
 * Prérequis : aucun outil externe (utilise le driver mongodb du projet).
 *
 * Usage :
 *   node scripts/sauvegarde-atlas.cjs                    # sauvegarde complète
 *   node scripts/sauvegarde-atlas.cjs --db bd_esaymed    # une seule base
 *   node scripts/sauvegarde-atlas.cjs --out D:\sauvegardes
 *   node scripts/sauvegarde-atlas.cjs --conserver 7      # ne garde que les 7 dernières
 *
 * Restauration : importer chaque .json.gz (décompresser puis mongoimport,
 * ou scripts/restore-atlas.cjs si présent).
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { MongoClient } = require("mongodb");

// ── Chargement minimal de .env (sans dépendance) ────────────────────────────
function chargerEnv() {
  const fichier = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(fichier)) return;
  for (const ligne of fs.readFileSync(fichier, "utf8").split(/\r?\n/)) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

// ── Arguments ────────────────────────────────────────────────────────────────
function lireArgs() {
  const args = process.argv.slice(2);
  const opt = { db: null, out: null, conserver: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--db") opt.db = args[++i];
    else if (args[i] === "--out") opt.out = args[++i];
    else if (args[i] === "--conserver") opt.conserver = parseInt(args[++i], 10);
  }
  return opt;
}

function horodatage() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

function nomBaseDepuisUri(uri) {
  try {
    const m = new URL(uri);
    const db = m.pathname.replace(/^\//, "").split("?")[0];
    return db || null;
  } catch {
    return null;
  }
}

// ── Dump d'une base ──────────────────────────────────────────────────────────
async function sauvegarderBase(client, dbName, dossierBase, manifest) {
  const db = client.db(dbName);
  const collections = await db.listCollections().toArray();
  const noms = collections.map((c) => c.name).filter((n) => !n.startsWith("system."));

  fs.mkdirSync(dossierBase, { recursive: true });
  const infoBase = { collections: {}, totalDocuments: 0 };

  for (const nom of noms) {
    const fichier = path.join(dossierBase, `${nom}.json.gz`);
    const flux = zlib.createGzip();
    const sortie = fs.createWriteStream(fichier);
    flux.pipe(sortie);

    const curseur = db.collection(nom).find({});
    let total = 0;
    for await (const doc of curseur) {
      // EJSON.stringify conserve les types BSON (ObjectId, Date, Decimal128…)
      flux.write(JSON.stringify(doc) + "\n");
      total++;
    }
    flux.end();
    await new Promise((resolve, reject) => {
      sortie.on("finish", resolve);
      sortie.on("error", reject);
    });

    infoBase.collections[nom] = total;
    infoBase.totalDocuments += total;
    process.stdout.write(`    ${nom}: ${total} doc(s)\n`);

    // Index de la collection (nécessaires à la restauration des unicités)
    try {
      const index = await db.collection(nom).indexes();
      fs.writeFileSync(
        path.join(dossierBase, `${nom}.indexes.json`),
        JSON.stringify(index, null, 2)
      );
    } catch {
      // indexes() indisponible : la restauration fonctionnera sans index
    }
  }

  manifest.bases[dbName] = infoBase;
  console.log(`  → ${infoBase.totalDocuments} documents au total`);
}

// ── Rétention : supprime les sauvegardes les plus anciennes ─────────────────
function appliquerRetention(racineBackups, conserver) {
  if (!conserver || conserver < 1) return;
  const dossiers = fs
    .readdirSync(racineBackups)
    .filter((n) => n.startsWith("atlas-"))
    .sort(); // tri lexicographique = tri chronologique avec ce nommage
  const aSupprimer = dossiers.slice(0, Math.max(0, dossiers.length - conserver));
  for (const d of aSupprimer) {
    fs.rmSync(path.join(racineBackups, d), { recursive: true, force: true });
    console.log(`  Ancienne sauvegarde supprimée : ${d}`);
  }
}

async function main() {
  chargerEnv();
  const opt = lireArgs();

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("❌ MONGO_URI introuvable dans .env");
    process.exit(1);
  }

  const racineBackups = opt.out || path.join(__dirname, "..", "backups");
  const dossierSauvegarde = path.join(racineBackups, `atlas-${horodatage()}`);
  fs.mkdirSync(dossierSauvegarde, { recursive: true });

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000 });
  const manifest = {
    date: new Date().toISOString(),
    bases: {},
  };

  try {
    console.log("Connexion au cluster Atlas…");
    await client.connect();
    console.log("✅ Connecté\n");

    // ── Déterminer les bases à sauvegarder ────────────────────────────────
    let bases = new Set();
    if (opt.db) {
      bases.add(opt.db);
    } else {
      const baseUri = nomBaseDepuisUri(mongoUri);
      if (baseUri) bases.add(baseUri);

      // Bases tenant déclarées dans la collection entreprises
      try {
        const dbPrincipal = client.db(baseUri || "bd_esaymed");
        const entreprises = await dbPrincipal
          .collection("entreprises")
          .find({}, { projection: { dbName: 1 } })
          .toArray();
        for (const e of entreprises) {
          if (e.dbName) bases.add(e.dbName);
        }
      } catch {
        console.log("  (collection entreprises inaccessible — base de l'URI seule)");
      }
    }

    console.log(`Bases à sauvegarder : ${[...bases].join(", ")}\n`);

    for (const dbName of bases) {
      console.log(`▶ ${dbName}`);
      await sauvegarderBase(client, dbName, path.join(dossierSauvegarde, dbName), manifest);
    }

    fs.writeFileSync(
      path.join(dossierSauvegarde, "manifest.json"),
      JSON.stringify(manifest, null, 2)
    );

    console.log(`\n✅ Sauvegarde terminée : ${dossierSauvegarde}`);

    appliquerRetention(racineBackups, opt.conserver);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("❌ Échec de la sauvegarde :", err.message);
  process.exit(1);
});
