// Tests API isolés du point de caisse à l'heure (postes 9 h → 9 h).
// MongoDB temporaire (`mongod` ou NFS_TEST_MONGOD), authentification et
// licence simulées, vraies routes et vrais modèles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const Module = require('node:module');
const ts = require('typescript');
const mongoose = require('mongoose');
const { NextRequest } = require('next/server');

const root = path.resolve(__dirname, '..');
const compile = (filename) => ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.React },
}).outputText;

const etat = { context: null, connection: null };

const mocks = {
  '@/lib/withTenant': {
    withTenant: async () => etat.context
      ? { context: etat.context, response: null }
      : { context: null, response: Response.json({}, { status: 401 }) },
    getTenantFilter: (c) => (c && c.isSharedConnection && c.entrepriseId ? { entrepriseId: c.entrepriseId } : {}),
  },
  '@/lib/tenantModels': {
    getTenantModel: (c, n) => c.models[n] || c.model(n, mongoose.models[n].schema.clone()),
  },
  '@/db/mongoConnect': { db: async () => {} },
};

const cache = new Map();
function charger(filename) {
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = module.paths;
  cache.set(filename, mod);
  const dir = path.dirname(filename);
  mod.require = (id) => {
    if (mocks[id]) return mocks[id];
    if (id.startsWith('@/')) return charger(path.join(root, id.slice(2) + '.ts'));
    if (id.startsWith('.')) {
      const base = path.resolve(dir, id);
      return charger(fs.existsSync(base + '.ts') ? base + '.ts' : path.join(base, 'route.ts'));
    }
    return require(id);
  };
  mod._compile(compile(filename), filename);
  return mod.exports;
}

const U = 'http://localhost/api/pointcaisse';
const iso = (s) => new Date(s);

// Fenêtre de test : J 09:00 UTC → J+1 09:00 UTC (poste de nuit)
const J = '2025-03-10';
const DEBUT = `${J}T09:00:00.000Z`;
const FIN = '2025-03-11T09:00:00.000Z';

async function appel(handler, { method = 'GET', url = U, body } = {}) {
  const req = new NextRequest(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handler(req);
  return { status: res.status, body: await res.json() };
}

async function main() {
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-pointcaisse-test-'));
  const mongod = spawn(process.env.NFS_TEST_MONGOD || 'mongod', ['--dbpath', dbpath, '--port', String(port), '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let startupError;
  mongod.on('error', (e) => { startupError = e; });
  mongod.stdout.resume(); mongod.stderr.resume();
  let connection;
  try {
    for (let i = 0; i < 80; i++) {
      if (startupError) throw startupError;
      const c = mongoose.createConnection(`mongodb://127.0.0.1:${port}/pointcaisse_test_${new mongoose.Types.ObjectId()}`, { serverSelectionTimeoutMS: 200 });
      try { connection = await c.asPromise(); break; } catch { await c.close().catch(() => {}); await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.ok(connection, 'MongoDB de test indisponible');
    etat.connection = connection;
    etat.context = { entrepriseId: 'A', userObjectId: new mongoose.Types.ObjectId(), connection, user: { type: 'admin', email: 'agent@test' }, isSharedConnection: false };

    const fichiers = {
      Consultation: 'consultation', Facturation: 'Facturation',
      EncaissementCaisse: 'EncaissementCaisse', SessionCaisse: 'sessionCaisse',
      LignePrestation: 'lignePrestation', PatientPrescription: 'PatientPrescription',
      EncaissementCaisseAnnule: 'EncaissementCaisseAnnule', Caisse: 'caisse',
      ComptePatient: 'ComptePatient',
    };
    const models = {};
    for (const [name, source] of Object.entries(fichiers)) {
      charger(path.join(root, 'models', `${source}.ts`));
      models[name] = connection.model(name, mongoose.models[name].schema.clone());
      await models[name].init();
    }

    const route = charger(path.join(root, 'app/api/pointcaisse/route.ts'));
    const caisseDates = charger(path.join(root, 'lib/caisseDates.ts'));
    const sessionService = charger(path.join(root, 'lib/sessionCaisseService.ts'));
    const point = (params) => appel(route.GET, { url: `${U}?${params}` });

    let passed = 0;
    const check = async (label, run) => { await run(); passed++; console.log(`OK ${label}`); };

    const consultation = (extra) => models.Consultation.collection.insertOne({
      PatientP: 'PATIENT T', designationC: 'CONSULTATION', PrixClinique: 5000,
      montantapayer: 5000, Montantencaisse: 5000, Restapayer: 0,
      Caissiere: 'CAISS X', Modepaiement: 'ESPECES', ...extra,
    });
    const facturation = (extra) => models.Facturation.collection.insertOne({
      Designationtypeacte: 'PHARMACIE', PatientP: 'PATIENT T', Montanttotal: 3000,
      TotalapayerPatient: 3000, MontantRecu: 3000, Restapayer: 0,
      SaisiPar: 'CAISS X', Modepaiement: 'ESPECES', ...extra,
    });
    const encaissement = (extra) => models.EncaissementCaisse.collection.insertOne({
      Patient: 'PATIENT T', Designation: 'RADIO', Totalacte: 7000,
      Montantencaisse: 7000, Restapayer: 0, Utilisateur: 'CAISS X',
      Modepaiement: 'ESPECES', ...extra,
    });

    // (1) Poste 9h → 9h lendemain : tri sur l'instant de paiement
    await check('poste 9h→9h : inclus/exclus selon l\'instant de paiement', async () => {
      // créée J 08:50, payée J 09:10 → dans le poste
      await consultation({ Date_consulation: iso(`${J}T08:50:00Z`), DateFacturation: iso(`${J}T09:10:00Z`), designationC: 'CONS IN' });
      // payée J 08:59 → hors poste
      await consultation({ Date_consulation: iso(`${J}T08:55:00Z`), DateFacturation: iso(`${J}T08:59:00Z`), designationC: 'CONS OUT', Montantencaisse: 2000 });
      await encaissement({ DateEncaissement: iso('2025-03-11T08:30:00Z'), Designation: 'ENC IN' });
      await encaissement({ DateEncaissement: iso('2025-03-11T09:30:00Z'), Designation: 'ENC OUT' });
      const r = await point(`dateDebut=${DEBUT}&dateFin=${FIN}`);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const designations = r.body.data.map((l) => l.Designation).sort();
      assert.deepEqual(designations, ['CONS IN', 'ENC IN']);
      assert.equal(r.body.periode.debut, DEBUT);
      assert.equal(r.body.periode.fin, FIN);
      await models.Consultation.deleteMany({}); await models.EncaissementCaisse.deleteMany({});
    });

    // (2) Vente pharmacie à date seule : reconstitution de l'instant
    await check('pharmacie date seule : createdAt puis Heure_Facturation', async () => {
      await facturation({ DateFacturation: iso(`${J}T00:00:00Z`), createdAt: iso(`${J}T13:39:00Z`), Heure_Facturation: '13:39:29', Designationtypeacte: 'PHARMACIE IN' });
      await facturation({ DateFacturation: iso(`${J}T00:00:00Z`), createdAt: iso(`${J}T08:00:00Z`), Designationtypeacte: 'PHARMACIE OUT', MontantRecu: 4000 });
      // sans createdAt mais avec Heure_Facturation 10:00
      await facturation({ DateFacturation: iso(`${J}T00:00:00Z`), Heure_Facturation: '10:00:00', Designationtypeacte: 'PHARMACIE HF' });
      const r = await point(`dateDebut=${DEBUT}&dateFin=${FIN}`);
      const designations = r.body.data.map((l) => l.Designation).sort();
      assert.deepEqual(designations, ['PHARMACIE HF', 'PHARMACIE IN']);
      const ligne = r.body.data.find((l) => l.Designation === 'PHARMACIE IN');
      assert.equal(new Date(ligne.DateEncaissement).toISOString(), `${J}T13:39:00.000Z`);
      await models.Facturation.deleteMany({});
    });

    // (3) Consultation non payée dans la fenêtre → présente comme avant
    await check('consultation non payée créée dans la fenêtre → présente', async () => {
      await consultation({ Date_consulation: iso(`${J}T12:00:00Z`), designationC: 'NON PAYEE', Montantencaisse: 0 });
      await consultation({ Date_consulation: iso('2025-03-09T12:00:00Z'), designationC: 'VEILLE NON PAYEE' });
      const r = await point(`dateDebut=${DEBUT}&dateFin=${FIN}`);
      assert.deepEqual(r.body.data.map((l) => l.Designation), ['NON PAYEE']);
      await models.Consultation.deleteMany({});
    });

    // (4) Rétro-compatibilité "YYYY-MM-DD" → journée entière UTC
    await check('format YYYY-MM-DD → journée entière', async () => {
      await encaissement({ DateEncaissement: iso('2025-03-11T23:00:00Z'), Designation: 'JOUR J+1' });
      await consultation({ Date_consulation: iso(`${J}T12:00:00Z`), DateFacturation: iso(`${J}T09:10:00Z`), designationC: 'VEILLE' });
      const r = await point('dateDebut=2025-03-11&dateFin=2025-03-11');
      assert.deepEqual(r.body.data.map((l) => l.Designation), ['JOUR J+1']);
      assert.equal(r.body.periode.fin, '2025-03-11T23:59:59.999Z');
      await models.EncaissementCaisse.deleteMany({}); await models.Consultation.deleteMany({});
    });

    // (5) fin < début → 400
    await check('fin < début → 400', async () => {
      const r = await point(`dateDebut=${FIN}&dateFin=${DEBUT}`);
      assert.equal(r.status, 400);
      const r2 = await point('dateDebut=pas-une-date&dateFin=2025-03-11');
      assert.equal(r2.status, 400);
    });

    // (6) Mode session : fenêtre + caissière de la session
    let sessionId;
    await check('mode session : fenêtre session + caissière filtrée', async () => {
      const s = await models.SessionCaisse.collection.insertOne({
        userId: 'u1', caissiere: 'CAISS X', dateOuverture: iso(DEBUT),
        dateFermeture: iso(FIN), statut: 'fermee',
      });
      sessionId = String(s.insertedId);
      await consultation({ Date_consulation: iso(`${J}T08:50:00Z`), DateFacturation: iso(`${J}T09:10:00Z`), designationC: 'CONS X' });
      await consultation({ Date_consulation: iso(`${J}T09:30:00Z`), DateFacturation: iso(`${J}T10:00:00Z`), designationC: 'CONS Y', Caissiere: 'CAISS Y' });
      await encaissement({ DateEncaissement: iso('2025-03-11T08:30:00Z'), Designation: 'ENC X' });
      await encaissement({ DateEncaissement: iso('2025-03-11T08:30:00Z'), Designation: 'ENC Y', Utilisateur: 'CAISS Y' });
      const r = await point(`sessionId=${sessionId}&dateDebut=2000-01-01&dateFin=2000-01-01`);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const designations = r.body.data.map((l) => l.Designation).sort();
      assert.deepEqual(designations, ['CONS X', 'ENC X']);
      assert.equal(r.body.periode.debut, DEBUT);
      assert.equal(r.body.periode.fin, FIN);
    });

    // (7) calculerTotauxSession : mêmes instants que le point de caisse
    await check('calculerTotauxSession aligné sur le point de caisse', async () => {
      await models.Consultation.deleteMany({}); await models.Facturation.deleteMany({}); await models.EncaissementCaisse.deleteMany({});
      await consultation({ Date_consulation: iso(`${J}T08:50:00Z`), DateFacturation: iso(`${J}T09:10:00Z`), Montantencaisse: 1000 });
      await consultation({ Date_consulation: iso(`${J}T08:55:00Z`), DateFacturation: iso(`${J}T08:59:00Z`), Montantencaisse: 2000 });
      await facturation({ DateFacturation: iso(`${J}T00:00:00Z`), createdAt: iso(`${J}T13:39:00Z`), MontantRecu: 3000 });
      await facturation({ DateFacturation: iso(`${J}T00:00:00Z`), createdAt: iso(`${J}T08:00:00Z`), MontantRecu: 4000 });
      const session = await models.SessionCaisse.findById(sessionId).lean();
      const totaux = await sessionService.calculerTotauxSession(etat.context, session);
      const especes = totaux.parMode.filter((m) => /esp/i.test(m.mode)).reduce((s, m) => s + m.montant, 0);
      // 1000 (cons 09:10) + 3000 (pharmacie 13:39) ; ni 2000 ni 4000
      assert.equal(especes, 4000);
    });

    // (8) instantFacturation : cas unitaires
    await check('instantFacturation : cas unitaires', async () => {
      const { instantFacturation } = caisseDates;
      // horodatage normal pris tel quel
      assert.equal(instantFacturation({ DateFacturation: iso(`${J}T15:00:00Z`) }).toISOString(), `${J}T15:00:00.000Z`);
      // minuit pile + createdAt même jour → createdAt
      assert.equal(instantFacturation({ DateModif: iso(`${J}T00:00:00Z`), createdAt: iso(`${J}T13:39:00Z`) }).toISOString(), `${J}T13:39:00.000Z`);
      // minuit pile + createdAt autre jour → base + Heure_Facturation
      assert.equal(instantFacturation({ DateModif: iso(`${J}T00:00:00Z`), createdAt: iso('2025-03-12T13:39:00Z'), Heure_Facturation: '14:05:30' }).toISOString(), `${J}T14:05:30.000Z`);
      // minuit pile sans rien → base
      assert.equal(instantFacturation({ DateModif: iso(`${J}T00:00:00Z`) }).toISOString(), `${J}T00:00:00.000Z`);
      // sans date → createdAt ; sans rien → null
      assert.equal(instantFacturation({ createdAt: iso(`${J}T10:00:00Z`) }).toISOString(), `${J}T10:00:00.000Z`);
      assert.equal(instantFacturation({}), null);
    });

    console.log(`${passed} tests réussis sur MongoDB temporaire : ${connection.name}`);
  } finally {
    if (connection) await connection.close();
    mongod.kill();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
