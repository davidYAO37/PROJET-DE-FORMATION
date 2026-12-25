// Extrait les rôles par route API (lecture seule des fichiers)
const fs = require("fs");
const path = require("path");

const ROUTES = [
  "prescription","prescription/[id]","patientprescription","patientprescription/[id]",
  "patientprescriptionFacture","patientprescriptionFacture/[id]","prescriptionMedecin","prescriptionMedecin/[id]",
  "prescriptions","prescriptions/[id]/administrer","prescription-ambulatoire","fichePrescriptionMedecin",
  "ListePrescription","facturesPrescriptionListe","printficheprescription","recu-pharmacie/[id]",
  "pharmacie/parametres","pharmacie/statistiques",
  "stock","stock/[id]","stock/alertes","sortiestock","sortiestock/[id]",
  "gestionstock/stock","gestionstock/stock/[id]","gestionstock/stock/reference","gestionstock/stock/reference/[reference]",
  "gestionstock/entrestock","gestionstock/entrestock/[id]","gestionstock/sortiestock","gestionstock/sortiestock/[id]",
  "gestionstock/inventaire","gestionstock/inventaire/ajuster","gestionstock/inventaire/historique",
  "mouvementsstock",
  "medicaments","medicaments/[id]","medicaments/[id]/prix-vente","medicaments/import","medicaments/next-reference",
  "fournisseur","fournisseur/[id]","commande-fournisseur","commande-fournisseur/[id]","commande-fournisseur/[id]/reception",
  "approvisionnement","approvisionnement/[id]",
  "facturation","encaissementcaisse","pointcaisse","codeconsultation","patients","modepaiement",
  "consultation/code","consultationFacture/prescriptionAttentePaiement",
];

const METHODS = ["GET","POST","PUT","DELETE","PATCH"];

function extract(file) {
  const src = fs.readFileSync(file, "utf8");
  const lines = src.split("\n");
  const out = [];
  let curMethod = null;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/export async function (GET|POST|PUT|DELETE|PATCH)/);
    if (m) curMethod = m[1];
    const wt = lines[i].match(/withTenant\(\s*(?:request|req)\s*,\s*([A-Z_a-z\[\]0-9",\s'\.]+?)\s*(?:,\s*\{[^}]*\})?\)/);
    if (wt) {
      out.push({ method: curMethod || "?", roles: wt[1].replace(/\s+/g," ").trim(), line: i+1 });
    }
  }
  // consts ROLES
  const consts = [...src.matchAll(/const (\w*(?:ROLES|roles)\w*)\s*=\s*(\[[^\]]*\])/g)].map(x => `${x[1]}=${x[2]}`);
  return { calls: out, consts };
}

for (const r of ROUTES) {
  const f = path.join("app/api", r, "route.ts");
  if (!fs.existsSync(f)) { console.log(`\n### ${r} — ABSENT`); continue; }
  const { calls, consts } = extract(f);
  console.log(`\n### ${r}`);
  for (const c of consts) console.log(`  ${c}`);
  for (const c of calls) console.log(`  ${c.method}: ${c.roles}`);
}
