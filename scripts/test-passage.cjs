// Tests API isolés du « passage patient » (un N° prestation par passage).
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
  '@/lib/apporteurService': { checkApporteurActif: async () => false },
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

const U = 'http://localhost/api/consultation';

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
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-passage-test-'));
  const mongod = spawn(process.env.NFS_TEST_MONGOD || 'mongod', ['--dbpath', dbpath, '--port', String(port), '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let startupError;
  mongod.on('error', (e) => { startupError = e; });
  mongod.stdout.resume(); mongod.stderr.resume();
  let connection;
  try {
    for (let i = 0; i < 80; i++) {
      if (startupError) throw startupError;
      const c = mongoose.createConnection(`mongodb://127.0.0.1:${port}/passage_test_${new mongoose.Types.ObjectId()}`, { serverSelectionTimeoutMS: 200 });
      try { connection = await c.asPromise(); break; } catch { await c.close().catch(() => {}); await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.ok(connection, 'MongoDB de test indisponible');
    etat.connection = connection;
    etat.context = { entrepriseId: 'A', userObjectId: new mongoose.Types.ObjectId(), connection, user: { type: 'admin', email: 'agent@test' }, isSharedConnection: false };

    const fichiers = {
      Patient: 'patient', Consultation: 'consultation', Medecin: 'medecin',
      Assurance: 'assurance', ActeClinique: 'acteclinique',
      ExamenHospitalisation: 'examenHospit', Prescription: 'Prescription',
      PatientPrescription: 'PatientPrescription', Apporteur: 'Apporteur',
      PrescripteurExterne: 'PrescripteurExterne', CompteurPrestation: 'compteurPrestation',
    };
    const models = {};
    for (const [name, source] of Object.entries(fichiers)) {
      charger(path.join(root, 'models', `${source}.ts`));
      models[name] = connection.model(name, mongoose.models[name].schema.clone());
      await models[name].init();
    }

    const route = charger(path.join(root, 'app/api/consultation/route.ts'));
    const factureService = charger(path.join(root, 'services/factureService.ts'));
    const creer = (body) => appel(route.POST, { method: 'POST', url: U, body });
    const consulter = (params) => appel(route.GET, { url: `${U}?${params}` });

    let seq = 0;
    const fixture = async () => {
      seq++;
      const patient = await models.Patient.create({
        Nom: 'TEST', Prenoms: `Passage${seq}`, sexe: 'M', Age_partient: 30,
        Date_naisse: new Date('1990-01-01'), Code_dossier: `TEST-${new mongoose.Types.ObjectId()}`,
      });
      const acte = await models.ActeClinique.create({
        designationacte: `ACTE-${seq}-${new mongoose.Types.ObjectId()}`,
        lettreCle: 'C', coefficient: 1, prixClinique: 5000,
      });
      const body = {
        selectedActe: String(acte._id), selectedActeDesignation: acte.designationacte,
        medecinExterne: 'Dr TEST', assure: 'non', Recupar: 'agent test',
        IdPatient: String(patient._id), montantClinique: 5000,
      };
      return { patient, acte, body };
    };

    let passed = 0;
    const check = async (label, run) => { await run(); passed++; console.log(`OK ${label}`); };

    // (1)+(2) : premier passage puis refus 409 le même jour
    let premier;
    await check('1re consultation du jour → code créé', async () => {
      const f = await fixture();
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      premier = { f, code: r.body.consultation.CodePrestation };
      assert.ok(premier.code);
      assert.equal(await models.Consultation.countDocuments({ IdPatient: f.patient._id }), 1);
    });
    await check('2e consultation le même jour → 409 PASSAGE_EN_COURS', async () => {
      const acte2 = await models.ActeClinique.create({ designationacte: `AUTRE-${new mongoose.Types.ObjectId()}`, lettreCle: 'C', coefficient: 1, prixClinique: 3000 });
      const r = await creer({ ...premier.f.body, selectedActe: String(acte2._id), selectedActeDesignation: acte2.designationacte });
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'PASSAGE_EN_COURS');
      assert.equal(r.body.passage.CodePrestation, premier.code);
      assert.equal(r.body.passage.source, 'jour');
      assert.equal(await models.Consultation.countDocuments({ IdPatient: premier.f.patient._id }), 1);
    });
    await check('forçage avec motif trop court → 400', async () => {
      const r = await creer({ ...premier.f.body, forcerNouveauPassage: true, motifNouveauPassage: 'abc' });
      assert.equal(r.status, 400);
      assert.equal(await models.Consultation.countDocuments({ IdPatient: premier.f.patient._id }), 1);
    });
    await check('forçage avec motif valide → nouveau code tracé', async () => {
      const acte3 = await models.ActeClinique.create({ designationacte: `TROIS-${new mongoose.Types.ObjectId()}`, lettreCle: 'C', coefficient: 1, prixClinique: 2000 });
      const r = await creer({ ...premier.f.body, selectedActe: String(acte3._id), selectedActeDesignation: acte3.designationacte, forcerNouveauPassage: true, motifNouveauPassage: 'Second motif de visite indépendant' });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const c = r.body.consultation;
      assert.ok(c.CodePrestation && c.CodePrestation !== premier.code);
      assert.equal(c.nouveauPassageForce, true);
      assert.equal(c.motifNouveauPassage, 'Second motif de visite indépendant');
      assert.equal(c.nouveauPassageForcePar, 'agent test');
      assert.equal(c.passagePrecedent, premier.code);
      assert.equal(await models.Consultation.countDocuments({ IdPatient: premier.f.patient._id }), 2);
    });
    await check('Date_consulation bien enregistré', async () => {
      const doc = await models.Consultation.findOne({ CodePrestation: premier.code }).lean();
      assert.ok(doc.Date_consulation instanceof Date);
    });
    await check('consultation annulée → n\'ouvre pas de passage', async () => {
      const f = await fixture();
      await models.Consultation.collection.insertOne({
        IdPatient: f.patient._id, CodePrestation: 'ANNULE-1', designationC: 'AUTRE ACTE',
        IDACTE: 'autre', Date_consulation: new Date(), StatutAnnulation: 'validee', Recupar: 'x',
      });
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    });
    await check('consultation d\'hier → pas de passage (mais règle 15 j possible)', async () => {
      const f = await fixture();
      const hier = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await models.Consultation.collection.insertOne({
        IdPatient: f.patient._id, CodePrestation: 'HIER-1', designationC: 'AUTRE ACTE',
        IDACTE: 'autre', Date_consulation: hier, Recupar: 'x',
      });
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const p = await consulter(`patientId=${f.patient._id}&passageEnCours=1`);
      assert.equal(p.status, 200);
      assert.equal(p.body.passage.CodePrestation, r.body.consultation.CodePrestation);
      assert.equal(p.body.passage.source, 'jour');
    });
    await check('hospitalisation en_cours d\'hier → passage ouvert sur son code', async () => {
      const f = await fixture();
      const hier = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const consultId = new mongoose.Types.ObjectId();
      await models.Consultation.collection.insertOne({
        _id: consultId, IdPatient: f.patient._id, CodePrestation: 'HOSP-CODE',
        designationC: 'CONSULTATION HOSPIT', IDACTE: 'hosp', Date_consulation: hier, Recupar: 'x',
      });
      await models.ExamenHospitalisation.collection.insertOne({
        IdPatient: f.patient._id, statutHospitalisation: 'en_cours',
        CodePrestation: 'HOSP-CODE', Entrele: hier,
      });
      const p = await consulter(`patientId=${f.patient._id}&passageEnCours=1`);
      assert.equal(p.body.passage.CodePrestation, 'HOSP-CODE');
      assert.equal(p.body.passage.source, 'hospitalisation');
      const r = await creer(f.body);
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'PASSAGE_EN_COURS');
      assert.equal(r.body.passage.source, 'hospitalisation');
    });
    await check('examen direct avec passage ouvert → réutilise le code', async () => {
      const f = premier.f;
      const avant = await models.Consultation.countDocuments({ IdPatient: f.patient._id });
      const r = await creer({
        typePassage: 'EXAMEN_DIRECT', IdPatient: String(f.patient._id),
        Recupar: 'agent test', assure: 'non', medecinExterne: 'Dr TEST',
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const code = r.body.consultation.CodePrestation;
      assert.equal(await models.Consultation.countDocuments({ IdPatient: f.patient._id }), avant);
      assert.ok(premier.code === code || (await models.Consultation.findOne({ CodePrestation: code })), 'code existant réutilisé');
      const doc = await models.Consultation.findOne({ CodePrestation: code, IdPatient: f.patient._id }).lean();
      assert.ok(doc, 'la consultation réutilisée appartient au patient');
    });
    await check('examen direct sans passage → crée la visite', async () => {
      const f = await fixture();
      const r = await creer({
        typePassage: 'EXAMEN_DIRECT', IdPatient: String(f.patient._id),
        Recupar: 'agent test', assure: 'non', medecinExterne: 'Dr TEST',
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const doc = await models.Consultation.findOne({ IdPatient: f.patient._id }).lean();
      assert.equal(doc.typePassage, 'EXAMEN_DIRECT');
      assert.ok(doc.Date_consulation instanceof Date);
      const v = await consulter(`patientId=${f.patient._id}&visiteExamenJour=1`);
      assert.equal(v.body.CodePrestation, doc.CodePrestation);
    });

    // --- Règle des 15 jours -------------------------------------------------
    const fixture15 = async () => {
      const f = await fixture();
      const vieille = async (jours, extra = {}) => {
        await models.Consultation.collection.insertOne({
          IdPatient: f.patient._id, CodePrestation: `OLD-${jours}-${new mongoose.Types.ObjectId()}`,
          designationC: f.acte.designationacte, IDACTE: String(f.acte._id),
          Date_consulation: new Date(Date.now() - jours * 24 * 60 * 60 * 1000), Recupar: 'x', ...extra,
        });
      };
      return { ...f, vieille };
    };
    await check('même acte facturable il y a 10 j → 409 ACTE_FACTURABLE_15J', async () => {
      const f = await fixture15();
      await f.vieille(10);
      const r = await creer(f.body);
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'ACTE_FACTURABLE_15J');
    });
    await check('même acte facturable il y a 10 j → pas de contournement par forçage', async () => {
      const f = await fixture15();
      await f.vieille(10);
      const r = await creer({ ...f.body, forcerNouveauPassage: true, motifNouveauPassage: 'Motif valide de forçage' });
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'ACTE_FACTURABLE_15J');
    });
    await check('même acte il y a 20 j → OK', async () => {
      const f = await fixture15();
      await f.vieille(20);
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    });
    await check('acte non facturable → pas de restriction 15 j', async () => {
      const f = await fixture15();
      await f.vieille(2);
      await models.ActeClinique.updateOne({ _id: f.acte._id }, { $set: { ActeNonFacturable: true } });
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    });
    await check('acte fait il y a 10 j mais annulé → OK', async () => {
      const f = await fixture15();
      await f.vieille(10, { StatutAnnulation: 'validee' });
      const r = await creer(f.body);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    });

    // --- Pharmacie : plusieurs ordonnances sur le même code -----------------
    await check('getDetailPharmacie agrège 2 ordonnances du même code', async () => {
      const f = await fixture();
      const code = 'CP-MULTI';
      await models.Consultation.collection.insertOne({
        IdPatient: f.patient._id, CodePrestation: code, designationC: 'CONSULTATION',
        IDACTE: 'x', Date_consulation: new Date(), Recupar: 'x', Medecin: 'Dr TEST',
      });
      const p1 = await models.Prescription.collection.insertOne({ CodePrestation: code, Designation: 'ORDONNANCE', Taux: 0, Payele: 'OUI', DatePres: new Date() });
      const p2 = await models.Prescription.collection.insertOne({ CodePrestation: code, Designation: 'ORDONNANCE 2', Taux: 0, Payele: 'NON', DatePres: new Date() });
      await models.PatientPrescription.collection.insertOne({
        IDPRESCRIPTION: String(p1.insertedId), CodePrestation: code, nomMedicament: 'PARACETAMOL',
        QteP: 2, prixUnitaire: 100, prixTotal: 200, partAssure: 200, StatutPrescriptionMedecin: 3,
      });
      await models.PatientPrescription.collection.insertOne({
        IDPRESCRIPTION: String(p2.insertedId), CodePrestation: code, nomMedicament: 'AMOXICILLINE',
        QteP: 1, prixUnitaire: 500, prixTotal: 500, partAssure: 500, StatutPrescriptionMedecin: 3,
      });
      await models.PatientPrescription.collection.insertOne({
        IDPRESCRIPTION: String(p2.insertedId), CodePrestation: code, nomMedicament: 'NON PAYE',
        QteP: 1, prixUnitaire: 50, prixTotal: 50, StatutPrescriptionMedecin: 2,
      });
      const detail = await factureService.getDetailPharmacie(connection, code);
      assert.equal(detail.medicaments.length, 2);
      const noms = detail.medicaments.map((m) => m.nomMedicament).sort();
      assert.deepEqual(noms, ['AMOXICILLINE', 'PARACETAMOL']);
      const amox = detail.medicaments.find((m) => m.nomMedicament === 'AMOXICILLINE');
      assert.equal(amox.Designation, 'ORDONNANCE 2');
      assert.equal(amox.Payele, 'NON');
      assert.equal(amox.PrixTotal, 500);
    });

    console.log(`${passed} tests réussis sur MongoDB temporaire : ${connection.name}`);
  } finally {
    if (connection) await connection.close();
    mongod.kill();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
