// Test reel : fait passer les lignes NFS et VS d'un export CSV Easy Connect
// a travers les vrais services d'import (importerNfs / importerAutomate).
// Usage : node scripts/test-import-csv.cjs "C:\chemin\vers\resultats.csv"
// Demarre son propre MongoDB temporaire ; aucune donnee applicative touchee.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const Module = require('node:module');
const ts = require('typescript');
const mongoose = require('mongoose');

const root = path.resolve(__dirname, '..');
const csvPath = process.argv[2];
if (!csvPath || !fs.existsSync(csvPath)) {
  console.error('Usage : node scripts/test-import-csv.cjs <fichier.csv>');
  process.exit(1);
}

const compile = filename => ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
require.extensions['.ts'] = (mod, filename) => mod._compile(compile(filename), filename);
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

// --- Parsing CSV -> contrat JSON attendu par les services d'import ---
function parseCsv(filename) {
  const lignes = fs.readFileSync(filename, 'utf8').trim().split(/\r?\n/);
  const cols = lignes[0].split(';');
  const rows = lignes.slice(1).map(l => {
    const v = l.split(';');
    const o = {};
    cols.forEach((c, i) => { o[c] = v[i] ?? ''; });
    return o;
  });
  return {
    nfs: rows.filter(r => r.famille === 'nfs').map(r => ({
      id: Number(r.id), parametres: r.parametre, resultat: r.valeur,
      nom: r.nom || undefined, prenom: r.prenom || undefined,
      ages: r.age || undefined, sexe: r.sexe || undefined,
      numDossier: r.id_patient || r.echantillon, idNfs: r.echantillon,
      dateAnalyse: r.date_analyse || undefined, status: r.statut || undefined,
      unite: r.unite || undefined, plageRef: r.plage_reference || undefined,
      idEchantillon: r.echantillon,
    })),
    vs: rows.filter(r => r.famille === 'vs').map(r => ({
      id: Number(r.id), parametres: r.parametre, resultat: r.valeur,
      numDossier: r.id_patient || r.echantillon,
      dateVitesse: r.date_analyse || undefined, unite: r.unite || undefined,
    })),
    biochimieCount: rows.filter(r => r.famille === 'biochimie').length,
  };
}

async function main() {
  const probe = net.createServer();
  await listen(probe);
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-medical-csv-test-'));
  const mongod = spawn(process.env.NFS_TEST_MONGOD || 'mongod',
    ['--dbpath', dbpath, '--port', String(port), '--bind_ip', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  mongod.stdout.resume(); mongod.stderr.resume();

  try {
    let conn;
    for (let i = 0; i < 50; i++) {
      const c = mongoose.createConnection(`mongodb://127.0.0.1:${port}/csv_test`, { serverSelectionTimeoutMS: 200 });
      try { conn = await c.asPromise(); break; } catch { await c.close().catch(() => {}); await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(conn, 'MongoDB local de test indisponible');

    const sources = { NfsTraitement: 'nfsTraitement', ParametreNfs: 'parametreNfs', ActeClinique: 'acteclinique', VitesseTraitement: 'VitesseTraitement' };
    for (const [name, source] of Object.entries(sources)) {
      require(path.join(root, 'models', `${source}.ts`));
      await conn.model(name, mongoose.models[name].schema.clone()).init();
    }

    const load = relative => {
      const filename = path.join(root, relative);
      const mod = new Module(filename, module);
      mod.filename = filename; mod.paths = module.paths;
      mod.require = id => {
        if (id === '@/lib/tenantModels') return { getTenantModel: (c, name) => c.models[name] };
        if (id === '@/lib/nfsImportService') return nfsService;
        return require(id);
      };
      mod._compile(compile(filename), filename);
      return mod.exports;
    };
    const nfsService = load('lib/nfsImportService.ts');
    const automateService = load('lib/automateImportService.ts');

    const data = parseCsv(csvPath);
    const ent = 'tenant-csv-test';
    const filter = { entrepriseId: ent };
    const ParametreNfs = conn.models.ParametreNfs;
    const Nfs = conn.models.NfsTraitement;
    const Vs = conn.models.VitesseTraitement;

    const codesCsv = [...new Set(data.nfs.map(l => l.parametres))].sort();
    console.log(`\n=== CSV : ${data.nfs.length} lignes NFS, ${data.vs.length} lignes VS, ${data.biochimieCount} biochimie ===`);
    console.log(`Codes NFS distincts dans le CSV : ${codesCsv.length}`);

    // ---- Scenario 1 : NFS avec table vide (aucun code configure) ----
    console.log('\n--- 1) NFS, table ParametreNfs vide ---');
    try {
      const r = await nfsService.importerNfs(conn, ent, filter, data.nfs);
      console.log('Importe:', r);
    } catch (e) {
      console.log(`REFUS ${e.status} : ${e.message.slice(0, 400)}`);
    }

    // ---- Scenario 2 : on ajoute les codes du CSV dans ParametreNfs ----
    console.log('\n--- 2) On ajoute les codes du CSV dans ParametreNfs (mapping) ---');
    await ParametreNfs.insertMany(codesCsv.map(code => ({ PARAMETRE: code, DESCRIPTION: `PARAM ${code}` })));
    const r2 = await nfsService.importerNfs(conn, ent, filter, data.nfs);
    console.log('Resultat:', JSON.stringify(r2));
    const echantillon = await Nfs.findOne({ entrepriseId: ent }).lean();
    console.log('Exemple de document stocke:', JSON.stringify({
      NFS_id: echantillon.NFS_id, NFS_parametres: echantillon.NFS_parametres,
      NFS_resultat: echantillon.NFS_resultat, CodePrestation: echantillon.CodePrestation,
      PatientP: echantillon.PatientP,
    }, null, 2));

    // ---- Scenario 3 : reimport du meme lot (idempotence) ----
    console.log('\n--- 3) Reimport du meme lot NFS (anti-doublon) ---');
    const r3 = await nfsService.importerNfs(conn, ent, filter, data.nfs);
    console.log('Resultat:', JSON.stringify(r3));

    // ---- Scenario 4 : VS (ESR inconnu est ignore, le reste passe) ----
    console.log('\n--- 4) VS avec le code ESR non reconnu ---');
    const codesVs = [...new Set(data.vs.map(l => l.parametres))].sort();
    console.log('Codes VS dans le CSV :', codesVs.join(', '));
    console.log('Codes VS acceptes par le code : VS(18°), KATZ, 2HESR');
    try {
      const r4 = await automateService.importerAutomate(conn, ent, filter, 'vs', data.vs);
      console.log('Resultat:', JSON.stringify(r4));
    } catch (e) {
      console.log(`REFUS ${e.status} : ${e.message}`);
    }
    const nbConnus = data.vs.filter(l => ['KATZ', '2HESR'].includes(l.parametres)).length;
    const nbInconnus = data.vs.length - nbConnus;
    console.log(`Attendu : ${nbConnus} lignes importees (KATZ/2HESR), ${nbInconnus} lignes ESR ignorees.`);
    console.log(`Total en base VS : ${await Vs.countDocuments()}`);

    // ---- Scenario 5 : NFS avec un seul code manquant ----
    console.log('\n--- 5) NFS : on retire UN code de la table ---');
    await ParametreNfs.deleteOne({ PARAMETRE: codesCsv[0] });
    const lot5 = data.nfs.map(l => ({ ...l, id: l.id + 900000 }));
    const nbAvecCode = lot5.filter(l => (l.parametres || '').toUpperCase() === codesCsv[0]).length;
    try {
      const r5 = await nfsService.importerNfs(conn, ent, filter, lot5);
      console.log('Resultat:', JSON.stringify(r5));
      console.log(`Attendu : ${lot5.length - nbAvecCode} importees, code ${codesCsv[0]} dans ignores (${nbAvecCode} lignes).`);
    } catch (e) {
      console.log(`REFUS ${e.status} : ${e.message.slice(0, 300)}`);
    }

    console.log(`\nBase de test conservee : ${dbpath}`);
  } finally {
    await mongoose.disconnect().catch(() => {});
    mongod.kill();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
