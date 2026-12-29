/**
 * Import du stock initial pharmacie depuis un inventaire Excel.
 *
 * Usage :
 *   node scripts/import-stock-initial.cjs --fichier "<chemin xlsx>" --db bd_cmbirayapk18 [--dry-run]
 *
 * Effets (par article de l'inventaire) :
 *   - Catalogue `pharmacies` : crée le médicament s'il est absent (référence MED####),
 *     sinon met à jour ses prix. Vente au détail imposée : VenteParDetail=true,
 *     PrixVente = PrixVenteUnite = PrixVenteConditionnement = PVU, QteParConditionnement = 1.
 *   - Stock : calibre `stocks.QteEnStock` sur la quantité comptée (colonne STOCK INITIAL)
 *     via une écriture EntreeStock/SortieStock « Stock initial — inventaire physique »
 *     pour l'écart, comme le fait l'ajustement d'inventaire de l'application.
 *   - Audit : un document `historiqueinventaires` récapitulant toutes les lignes.
 *
 * Options :
 *   --db <nom>        base tenant cible (défaut : bd_cmbirayapk18)
 *   --fichier <path>  fichier Excel (défaut : bureau, LISTE ET PRIX DES MEDICAMENTS (2).xlsx)
 *   --dry-run         rapport complet sans aucune écriture
 *   --saisi-par <nom> auteur des écritures (défaut : "Inventaire initial")
 */

require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");
const XLSX = require("xlsx");

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const DB_NAME = opt("db", "bd_cmbirayapk18");
const FICHIER = opt("fichier", "C:/Users/DAVID-YAO-PC/Desktop/LISTE ET PRIX DES MEDICAMENTS (2).xlsx");
const SAISI_PAR = opt("saisi-par", "Inventaire initial");
const DRY_RUN = args.includes("--dry-run");
const MOTIF = "Stock initial — inventaire physique";

const norm = (s) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

const toNum = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

async function main() {
  // --- Lecture Excel ---
  const wb = XLSX.readFile(FICHIER);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
  const lignes = [];
  const ignores = [];
  for (const r of rows) {
    const des = String(r["DESIGNATION"] ?? "").trim();
    if (!des) continue;
    const qte = toNum(r["STOCK INITIAL"]);
    const pvu = toNum(r["PVU"]);
    if (pvu === null || pvu <= 0) {
      ignores.push({ des, raison: "PVU manquant ou invalide" });
      continue;
    }
    lignes.push({ des, qte, pvu });
  }

  // Déduplication interne au fichier
  const vus = new Map();
  const uniques = [];
  for (const l of lignes) {
    const k = norm(l.des);
    if (vus.has(k)) {
      ignores.push({ des: l.des, raison: `doublon interne de « ${vus.get(k).des} »` });
      continue;
    }
    vus.set(k, l);
    uniques.push(l);
  }

  // --- Connexion ---
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI absent du .env");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(DB_NAME);
  const pharmacies = db.collection("pharmacies");
  const stocks = db.collection("stocks");
  const entrees = db.collection("entreestocks");
  const sorties = db.collection("sortiestocks");
  const historique = db.collection("historiqueinventaires");

  const catalogue = await pharmacies.find({}).toArray();
  const parNorm = new Map();
  for (const m of catalogue) {
    const k = norm(m.Designation);
    if (!parNorm.has(k)) parNorm.set(k, m);
  }
  const stockParMed = new Map();
  for (const s of await stocks.find({}).toArray()) {
    if (s.IDMEDICAMENT) stockParMed.set(String(s.IDMEDICAMENT), s);
  }

  // Prochain numéro de référence MED####
  let maxRef = 0;
  for (const m of catalogue) {
    const match = /^MED(\d+)$/.exec(m.Reference || "");
    if (match) maxRef = Math.max(maxRef, parseInt(match[1], 10));
  }
  const refExistantes = new Set(catalogue.map((m) => m.Reference).filter(Boolean));
  const prochaineRef = () => {
    do { maxRef += 1; } while (refExistantes.has(`MED${String(maxRef).padStart(4, "0")}`));
    const ref = `MED${String(maxRef).padStart(4, "0")}`;
    refExistantes.add(ref);
    return ref;
  };

  const now = new Date();
  const rapport = { misAJour: [], crees: [], stockes: [], sansComptage: [], ignores };
  const lignesHisto = [];

  for (const l of uniques) {
    let med = parNorm.get(norm(l.des));
    let action = "misAJour";

    if (med) {
      // Mise à jour catalogue : prix détail alignés sur PVU
      const maj = {
        PrixVente: l.pvu,
        PrixVenteUnite: l.pvu,
        PrixVenteConditionnement: l.pvu,
        VenteParDetail: true,
        QteParConditionnement: 1,
      };
      if (!DRY_RUN) await pharmacies.updateOne({ _id: med._id }, { $set: maj });
      rapport.misAJour.push({ des: l.des, ref: med.Reference, pvu: l.pvu, ancienPVU: med.PrixVenteUnite });
    } else {
      action = "cree";
      const doc = {
        Reference: prochaineRef(),
        Designation: l.des,
        PrixAchat: 0,
        PrixVente: l.pvu,
        TypeArticle: "PHARMACIE",
        ConditionnementAchat: "AUTRE",
        QteParConditionnement: 1,
        UniteVente: "",
        PrixAchatConditionnement: 0,
        PrixVenteConditionnement: l.pvu,
        PrixVenteUnite: l.pvu,
        VenteParDetail: true,
        Ajouter: now,
      };
      if (!DRY_RUN) {
        const res = await pharmacies.insertOne(doc);
        med = { ...doc, _id: res.insertedId };
      } else {
        med = { ...doc, _id: new ObjectId() };
      }
      rapport.crees.push({ des: l.des, ref: doc.Reference, pvu: l.pvu });
    }

    // --- Stock ---
    if (l.qte === null) {
      rapport.sansComptage.push({ des: l.des, action });
      continue;
    }
    const idMed = String(med._id);
    const stockActuel = stockParMed.get(idMed);
    const theorique = Number(stockActuel?.QteEnStock) || 0;
    const ecart = l.qte - theorique;

    lignesHisto.push({
      IDMEDICAMENT: idMed,
      Medicament: med.Designation,
      Reference: med.Reference,
      QteTheorique: theorique,
      QtePhysique: l.qte,
      Ecart: ecart,
    });

    if (!DRY_RUN) {
      // Fixe QteEnStock à la valeur comptée (upsert si la ligne n'existe pas)
      await stocks.findOneAndUpdate(
        { IDMEDICAMENT: med._id },
        {
          $set: { QteEnStock: l.qte, DateModif: now, AuteurModif: SAISI_PAR },
          $setOnInsert: {
            Reference: med.Reference || "",
            Medicament: med.Designation || "",
            QteMinimum: 0,
            QteMaximum: 0,
            QteStockVirtuel: 0,
          },
        },
        { upsert: true }
      );
      if (ecart !== 0) {
        if (ecart > 0) {
          await entrees.insertOne({
            DateAppro: now,
            Reference: med.Reference || "",
            Medicament: med.Designation || "",
            IDMEDICAMENT: med._id,
            Quantite: ecart,
            PrixAchat: 0,
            PrixVente: l.pvu,
            PRIXTHT: 0,
            MontantTTCE: 0,
            Motif: MOTIF,
            Observations: `Inventaire physique initial : compté ${l.qte}`,
            SaisiPar: SAISI_PAR,
            SaisiLe: now,
          });
        } else {
          await sorties.insertOne({
            DateSortie: now,
            Reference: med.Reference || "",
            ArticleS: med.Designation || "",
            IDMEDICAMENT: med._id,
            Quantite: Math.abs(ecart),
            Prix_unitaire: 0,
            Prix_TotalS: 0,
            Motif: MOTIF,
            TypeMouvement: MOTIF,
            Observations: `Inventaire physique initial : théorique ${theorique}, compté ${l.qte}`,
            SaisiPar: SAISI_PAR,
            SaisiLe: now,
          });
        }
      }
    }
    rapport.stockes.push({ des: l.des, compte: l.qte, theorique, ecart, action });
  }

  if (!DRY_RUN && lignesHisto.length) {
    await historique.insertOne({
      DateInventaire: now,
      SaisiPar: SAISI_PAR,
      Observations: `Import inventaire initial depuis « ${FICHIER.split("/").pop()} »`,
      NbLignes: lignesHisto.length,
      Lignes: lignesHisto,
    });
  }

  // --- Rapport ---
  console.log(`\n===== ${DRY_RUN ? "DRY-RUN" : "IMPORT"} — ${DB_NAME} =====`);
  console.log(`Lignes Excel valides : ${uniques.length} (dont ${rapport.sansComptage.length} sans comptage)`);
  console.log(`Catalogue : ${rapport.misAJour.length} mis à jour, ${rapport.crees.length} créés`);
  console.log(`Stock : ${rapport.stockes.length} lignes calibrées (écarts ≠ 0 : ${rapport.stockes.filter((s) => s.ecart !== 0).length})`);
  console.log(`Ignorés : ${rapport.ignores.length}`);
  if (rapport.ignores.length) {
    console.log("\n--- IGNORÉS ---");
    rapport.ignores.forEach((i) => console.log(`  ${i.des} — ${i.raison}`));
  }
  const prixModifies = rapport.misAJour.filter((m) => m.ancienPVU !== m.pvu);
  console.log(`\n--- PRIX UNITAIRE MODIFIÉ (${prixModifies.length}) ---`);
  prixModifies.forEach((m) => console.log(`  ${m.ref} ${m.des} : ${m.ancienPVU} -> ${m.pvu}`));
  console.log(`\n--- CRÉÉS (${rapport.crees.length}) ---`);
  rapport.crees.forEach((m) => console.log(`  ${m.ref} ${m.des} PVU ${m.pvu}`));
  console.log(`\n--- SANS COMPTAGE (${rapport.sansComptage.length}) ---`);
  rapport.sansComptage.forEach((m) => console.log(`  ${m.des} (${m.action})`));
  const ecarts = rapport.stockes.filter((s) => s.ecart !== 0);
  console.log(`\n--- MOUVEMENTS (${ecarts.length}) ---`);
  ecarts.forEach((s) => console.log(`  ${s.des} : ${s.theorique} -> ${s.compte} (${s.ecart > 0 ? "+" : ""}${s.ecart})`));

  await client.close();
}

main().catch((e) => { console.error("ERREUR:", e); process.exit(1); });
