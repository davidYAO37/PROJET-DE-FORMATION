const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const Module = require('node:module');
const ts = require('typescript');
const mongoose = require('mongoose');
const { NextResponse } = require('next/server');
const root = path.resolve(__dirname, '..');
const compile = filename => ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
require.extensions['.ts'] = (mod, filename) => mod._compile(compile(filename), filename);
const catalogue = require(path.join(root, 'lib/gestionCatalogue.ts'));
const validation = require(path.join(root, 'lib/gestionValidation.ts'));

async function main() {
  assert.equal(catalogue.dateAlerteContrat(new Date('2027-03-31T00:00:00Z')).toISOString().slice(0, 10), '2027-02-28');
  assert.equal(catalogue.dateAlerteContrat(new Date('2028-03-31T00:00:00Z')).toISOString().slice(0, 10), '2028-02-29');
  assert.equal(catalogue.limiteAlerteContrat(new Date('2027-02-28T00:00:00Z')).toISOString().slice(0, 10), '2027-03-31');
  assert.equal(catalogue.limiteAlerteContrat(new Date('2028-02-28T00:00:00Z')).toISOString().slice(0, 10), '2028-03-28');
  assert.throws(() => validation.validerDossier('personnel', { reference: 'S1', designation: 'Test', statut: 'Actif', contrat: 'CDD', debut: '2026-02-30' }));
  assert.throws(() => validation.validerDossier('consommables', { reference: 'A', designation: 'Test', statut: 'Actif', unite: 'pièce', seuil: -1 }));
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-gestion-test-'));
  const mongod = spawn(process.env.NFS_TEST_MONGOD || 'mongod', ['--dbpath', dbpath, '--port', String(port), '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let startupError;
  mongod.on('error', e => { startupError = e; });
  mongod.stdout.resume(); mongod.stderr.resume();
  let connection;
  try {
    for (let i = 0; i < 50; i++) {
      if (startupError) throw startupError;
      const c = mongoose.createConnection(`mongodb://127.0.0.1:${port}/gestion_test`, { serverSelectionTimeoutMS: 200 });
      try { connection = await c.asPromise(); break; } catch { await c.close().catch(() => {}); await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(connection, 'MongoDB de test indisponible');
    require(path.join(root, 'models/gestionAdministrative.ts'));
    require(path.join(root, 'models/gestionAvancee.ts'));
    for (const name of ['GestionDossier', 'GestionParametres', 'GestionReglages']) await connection.model(name, mongoose.models[name].schema.clone()).init();
    let modulesLicence = Object.keys(catalogue.GESTION_MODULES);
    const filename = path.join(root, 'app/api/gestion/[module]/route.ts');
    const mod = new Module(filename, module);
    mod.filename = filename; mod.paths = module.paths;
    mod.require = id => {
      if (id === '@/lib/withTenant') return { withTenant: async (req, roles, options) => !req.context ? { response: NextResponse.json({}, { status: 401 }) } : req.denied || !options.actions.every(a => req.actions.includes(a)) ? { response: NextResponse.json({}, { status: 403 }) } : { context: req.context } };
      if (id === '@/lib/tenantModels') return { getTenantModel: (c, n) => c.models[n] };
      if (id === '@/db/mongoConnect') return { db: async () => {} };
      if (id === '@/models/entreprise') return { Entreprise: { findById: () => ({ lean: async () => ({ modules: modulesLicence }) }) } };
      if (id === '@/models/users.model') return { User: { findById: () => ({ select: () => ({ lean: async () => ({}) }) }) } };
      if (id === '@/lib/moduleAccess') return { hasModuleAccess: () => true };
      if (id === '@/lib/permissions') return { hasServiceAccess: () => true, hasActionPermission: () => true };
      if (id.startsWith('@/')) return require(path.join(root, id.slice(2) + '.ts'));
      return require(id);
    };
    mod._compile(compile(filename), filename);
    const route = mod.exports;
    const invoke = async (module, body, tenant = 'A', options = {}) => {
      const req = { method: body ? 'POST' : 'GET', nextUrl: new URL('http://localhost/api/gestion/' + module + (options.query || '')), text: async () => JSON.stringify(body),
        context: { entrepriseId: tenant, userObjectId: new mongoose.Types.ObjectId(), connection }, actions: [`${module}_lecture`, `${module}_gestion`], ...options };
      const response = await route[req.method](req, { params: Promise.resolve({ module }) });
      return { status: response.status, body: await response.json() };
    };
    assert.equal((await invoke('personnel', null, 'A', { context: null })).status, 401);
    assert.equal((await invoke('personnel', { action: 'defaut' }, 'A', { actions: ['personnel_lecture'] })).status, 403);
    modulesLicence = [];
    for (const code of Object.keys(catalogue.GESTION_MODULES)) {
      assert.equal((await invoke(code, null)).status, 403);
      assert.equal((await invoke(code, { action: 'defaut' })).status, 403);
    }
    modulesLicence = ['personnel'];
    assert.equal((await invoke('parc_informatique', null)).status, 403);
    assert.equal((await invoke('consommables', null)).status, 403);
    modulesLicence = Object.keys(catalogue.GESTION_MODULES);
    for (const module of Object.keys(catalogue.GESTION_MODULES)) {
      assert.equal((await invoke(module, { action: 'defaut' })).status, 200);
      assert.equal((await invoke(module, { action: 'defaut' })).status, 200);
      assert.equal(await connection.models.GestionParametres.countDocuments({ entrepriseId: 'A', module }), 1);
      assert.equal((await invoke(module, { action: 'parametres', site: 'Annexe', categories: ['Test'] })).status, 200);
      const reglagesScope = { entrepriseId: 'A', module };
      assert.equal(await connection.models.GestionReglages.countDocuments(reglagesScope), 1);
      await connection.models.GestionReglages.updateOne(reglagesScope, { $set: { delaiValidationJours: 5 } });
      await invoke(module, { action: 'defaut' });
      assert.equal((await invoke(module, null)).body.parametres.site, 'Annexe');
      assert.equal((await connection.models.GestionReglages.findOne(reglagesScope)).delaiValidationJours, 5, 'Les défauts conservent les rappels personnalisés');
    }
    const personnel = { reference: 'SAL-1', designation: 'Personnel test', statut: 'Actif', contrat: 'CDD', debut: '2026-01-01', fin: '2026-12-31' };
    let res = await invoke('personnel', { action: 'creer', data: personnel });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal((await invoke('personnel', { action: 'creer', data: personnel })).status, 409);
    const vueB = (await invoke('personnel', null, 'B')).body;
    assert.equal(vueB.totalGlobal, 0);
    assert.deepEqual(vueB.statistiques.statuts, [], 'Le dashboard ne mélange pas les entreprises');
    const vueFiltree = (await invoke('personnel', null, 'A', { query: '?q=introuvable-dashboard' })).body;
    assert.equal(vueFiltree.total, 0);
    assert.equal(vueFiltree.statistiques.statuts.reduce((n, groupe) => n + groupe.total, 0), 1, 'Les indicateurs restent globaux même après une recherche');
    assert.equal((await invoke('personnel', null, 'B', { query: '?id=' + res.body.data._id })).status, 404);
    assert.equal((await invoke('personnel', { action: 'modifier', id: res.body.data._id, version: 0, data: { ...personnel, fin: '2025-12-31' } })).status, 400);
    res = await invoke('parc_informatique', { action: 'creer', data: { reference: 'PC-1', designation: 'Poste test', statut: 'Disponible', prochaineMaintenance: '2026-12-01' } });
    assert.equal(res.status, 201);
    const pc = res.body.data;
    assert.equal((await invoke('parc_informatique', { action: 'maintenance', id: pc._id, version: pc.version, prochaine: '2099-01-01', compteRendu: 'Nettoyage et contrôle' })).status, 200);
    const article = { reference: 'RAM-1', designation: 'Ramette A4', statut: 'Actif', unite: 'ramette', seuil: 2, stock: 100000 };
    res = await invoke('consommables', { action: 'creer', data: article });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.stock, 0, 'Le client ne peut pas imposer le stock');
    let item = res.body.data;
    const movement = { action: 'mouvement', id: item._id, version: item.version, quantite: 5, cle: 'test-entree-00000001', motif: 'Ouverture', beneficiaire: '' };
    res = await invoke('consommables', movement);
    assert.equal(res.status, 200); assert.equal(res.body.data.stock, 5);
    assert.equal((await invoke('consommables', movement)).status, 200);
    assert.equal((await invoke('consommables', null, 'A', { query: '?id=' + item._id })).body.data.stock, 5);
    item = res.body.data;
    const sorties = await Promise.all([1, 2].map(n => invoke('consommables', { ...movement, version: item.version, quantite: -4, cle: 'test-sortie-0000000' + n, beneficiaire: 'Accueil' })));
    assert.deepEqual(sorties.map(r => r.status).sort(), [200, 409]);
    const final = (await invoke('consommables', null, 'A', { query: '?id=' + item._id })).body.data;
    assert.equal(final.stock, 1); assert.equal(final.mouvements.length, 2);
    assert.equal((await invoke('consommables', { ...movement, version: final.version, quantite: -2, cle: 'test-sortie-00000003', beneficiaire: 'Accueil' })).status, 409);
    await require('./test-gestion-avancee.cjs')(connection);
    console.log('OK : validation, paramètres idempotents, CRUD, isolation tenant, stock atomique, concurrence et anti-doublon. Authentification et licence simulées.');
    console.log('Données de test conservées : ' + dbpath);
  } finally { if (connection) await connection.close(); mongod.kill(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
