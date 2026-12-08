// Dedoublonne parametrenfs et ajoute les parametres extra du HumaCount 5D.
// Usage : node scripts/maj-parametrenfs.cjs
require("dotenv").config({ path: ".env" });
const { MongoClient } = require("mongodb");

const EXTRA = [
  ["ALY#", "Lymphocytes atypiques (nombre)"],
  ["ALY%", "Lymphocytes atypiques (%)"],
  ["LIC#", "Grandes cellules immatures (nombre)"],
  ["LIC%", "Grandes cellules immatures (%)"],
  ["RDW-CV", "RDW-CV (distribution erythrocytaire)"],
  ["RDW-SD", "RDW-SD"],
  ["MPV", "VPM (volume plaquettaire moyen)"],
  ["PDW", "IDP (distribution plaquettaire)"],
  ["PCT", "Plaquettocrite"],
  ["P-LCR", "Taux de grandes plaquettes"],
  ["P-LCC", "Grandes plaquettes (nombre)"],
];

(async () => {
  const client = new MongoClient(process.env.MONGO_URI);
  await client.connect();
  const col = client.db("bd_easy_medical").collection("parametrenfs");
  const all = await col.find().sort({ createdAt: 1 }).toArray();
  console.log("Avant :", all.length, "docs");

  const parCode = new Map();
  all.forEach((d) => parCode.set(d.PARAMETRE, [...(parCode.get(d.PARAMETRE) || []), d]));
  const aSupprimer = [];
  for (const docs of parCode.values()) {
    if (docs.length < 2) continue;
    docs.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    aSupprimer.push(...docs.slice(0, -1).map((d) => d._id));
  }
  if (aSupprimer.length) {
    const r = await col.deleteMany({ _id: { $in: aSupprimer } });
    console.log("Doublons supprimes :", r.deletedCount);
  }

  const existants = new Set(
    (await col.find({}, { projection: { PARAMETRE: 1 } }).toArray()).map((p) => p.PARAMETRE.trim().toUpperCase())
  );
  const aCreer = EXTRA.filter(([c]) => !existants.has(c)).map(([PARAMETRE, DESCRIPTION]) => ({
    PARAMETRE, DESCRIPTION, createdAt: new Date(), updatedAt: new Date(), __v: 0,
  }));
  if (aCreer.length) {
    await col.insertMany(aCreer);
    console.log("Crees :", aCreer.map((p) => p.PARAMETRE).join(", "));
  }

  const final = await col.find({}, { projection: { PARAMETRE: 1, DESCRIPTION: 1, _id: 0 } }).toArray();
  console.log("\n=== parametrenfs final (" + final.length + ") ===");
  final.forEach((p) => console.log("  " + p.PARAMETRE + " => " + p.DESCRIPTION));
  await client.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
