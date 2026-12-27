/**
 * Test sauvegarde / restauration tenant — Easy Medical
 * ====================================================
 * Vérifie lib/sauvegardeBd.ts (compilé dans scripts/.tmp-sauvegarde) :
 *   1. sauvegarde d'une base tenant réelle (lecture seule) dans SAUVEGARDE_DIR
 *   2. restauration dans une base JETABLE bd_test_restauration_tmp (jamais la vraie)
 *   3. comparaison des comptages par collection
 *   4. garde anti path-traversal de resoudreDossierSauvegarde
 *
 * Usage : node scripts/test-sauvegarde-bd.cjs [--db bd_xxx]
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const lib = require("./.tmp-sauvegarde/sauvegardeBd.js");

function chargerEnv() {
  for (const nom of [".env", ".env.local"]) {
    const fichier = path.join(__dirname, "..", nom);
    if (!fs.existsSync(fichier)) continue;
    for (const ligne of fs.readFileSync(fichier, "utf8").split(/\r?\n/)) {
      const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const BASE_TEST = `bd_test_restauration_${Date.now()}`;
let pass = 0, fail = 0;
function check(nom, ok, detail = "") {
  if (ok) { pass++; console.log(`  ✅ ${nom}`); }
  else { fail++; console.log(`  ❌ ${nom} ${detail}`); }
}

async function main() {
  chargerEnv();
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) { console.error("MONGO_URI introuvable"); process.exit(1); }

  const argDb = process.argv.indexOf("--db") > -1 ? process.argv[process.argv.indexOf("--db") + 1] : null;

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();

  try {
    // Base source : argument ou première entreprise avec dbName
    let dbName = argDb;
    if (!dbName) {
      const baseUri = (() => { try { return new URL(mongoUri).pathname.replace(/^\//, "").split("?")[0]; } catch { return null; } })();
      const ent = await client.db(baseUri || "bd_esaymed").collection("entreprises")
        .findOne({ dbName: { $exists: true, $ne: "" } }, { projection: { dbName: 1 } });
      dbName = ent?.dbName;
    }
    if (!dbName) { console.error("Aucune base tenant trouvée"); process.exit(1); }
    console.log(`Base source : ${dbName}`);

    // ── 1. Garde anti path-traversal ──────────────────────────────────────
    console.log("\n▶ Garde des chemins");
    check("resoudreDossierSauvegarde rejette '..'", lib.resoudreDossierSauvegarde("..\\..\\Windows") === null);
    check("resoudreDossierSauvegarde rejette un sous-chemin", lib.resoudreDossierSauvegarde("a/b") === null);
    check("resoudreDossierSauvegarde rejette l'inexistant", lib.resoudreDossierSauvegarde("dossier_inexistant_xyz") === null);

    // ── 2. Sauvegarde réelle ──────────────────────────────────────────────
    console.log("\n▶ Sauvegarde");
    const res = await lib.sauvegarderBase({ mongoUri, dbName });
    check("dossier de sauvegarde créé", fs.existsSync(res.chemin), res.chemin);
    const manifest = JSON.parse(fs.readFileSync(path.join(res.chemin, "manifest.json"), "utf8"));
    check("manifest.base correct", manifest.base === dbName);
    check("manifest.totalDocuments > 0", manifest.totalDocuments > 0, `= ${manifest.totalDocuments}`);
    const nbFichiers = fs.readdirSync(res.chemin).filter(f => f.endsWith(".json") && !f.endsWith(".indexes.json") && f !== "manifest.json").length;
    check("un .json par collection", nbFichiers === res.collections, `${nbFichiers}/${res.collections}`);
    const dossierOk = lib.resoudreDossierSauvegarde(res.dossier);
    check("resoudreDossierSauvegarde accepte le dossier créé", dossierOk === path.resolve(res.chemin));

    // Vérifie le format EJSON (types conservés : $oid / $date)
    const premierFichier = fs.readdirSync(res.chemin).find(f => f.endsWith(".json") && !f.endsWith(".indexes.json") && f !== "manifest.json" && fs.statSync(path.join(res.chemin, f)).size > 0);
    if (premierFichier) {
      const ligne = fs.readFileSync(path.join(res.chemin, premierFichier), "utf8").split("\n")[0];
      check("format EJSON ($oid présent)", ligne.includes('"$oid"'), ligne.slice(0, 80));
    }

    // ── 3. Restauration vers une base jetable ─────────────────────────────
    console.log(`\n▶ Restauration vers base jetable ${BASE_TEST}`);
    const cibleTest = { mongoUri, dbName: BASE_TEST };
    const resR = await lib.restaurerBase(cibleTest, res.dossier);
    check("collections restaurées", resR.collections === res.collections, `${resR.collections}/${res.collections}`);
    check("documents restaurés", resR.totalDocuments === res.totalDocuments, `${resR.totalDocuments}/${res.totalDocuments}`);

    // Comptages par collection
    const dbTest = client.db(BASE_TEST);
    let comptagesOk = true;
    for (const [nom, attendu] of Object.entries(manifest.collections)) {
      const reel = await dbTest.collection(nom).countDocuments();
      if (reel !== attendu) { comptagesOk = false; console.log(`    ⚠ ${nom}: ${reel}/${attendu}`); }
    }
    check("comptages identiques par collection", comptagesOk);

    // Types restaurés (ObjectId réel, pas chaîne)
    const colAvecDocs = Object.entries(manifest.collections).find(([, n]) => n > 0)?.[0];
    if (colAvecDocs) {
      const doc = await dbTest.collection(colAvecDocs).findOne({});
      check("_id restauré en ObjectId", doc && doc._id && doc._id.constructor.name === "ObjectId", doc?._id?.constructor?.name);
    }

    // Index restaurés sur au moins une collection indexée
    const colIndexee = fs.readdirSync(res.chemin).find(f => {
      if (!f.endsWith(".indexes.json")) return false;
      const idx = JSON.parse(fs.readFileSync(path.join(res.chemin, f), "utf8"));
      return idx.length > 1;
    });
    if (colIndexee) {
      const nomCol = colIndexee.replace(".indexes.json", "");
      const attendus = JSON.parse(fs.readFileSync(path.join(res.chemin, colIndexee), "utf8")).filter(i => i.name !== "_id_").length;
      const reels = (await dbTest.collection(nomCol).indexes()).filter(i => i.name !== "_id_").length;
      check(`index restaurés sur ${nomCol}`, reels >= attendus, `${reels}/${attendus}`);
    }

    // ── 4. Nettoyage de la base jetable ───────────────────────────────────
    await dbTest.dropDatabase();
    console.log(`\nBase jetable ${BASE_TEST} supprimée.`);
    console.log(`Sauvegarde conservée : ${res.chemin}`);
  } finally {
    await client.close();
  }

  console.log(`\n${pass} test(s) réussi(s), ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error("❌", e); process.exit(1); });
