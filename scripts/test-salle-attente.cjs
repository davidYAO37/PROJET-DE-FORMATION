// Tests API isolés du système d'appel en salle d'attente.
// MongoDB temporaire (`mongod` ou NFS_TEST_MONGOD), authentification et
// licence simulées, vraies routes et vrai service.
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

const etat = { context: null, user: { type: 'admin' }, entreprise: { modules: ['salle_attente'] }, connection: null };

const mocks = {
  '@/lib/withTenant': {
    withTenant: async () => etat.context
      ? { context: etat.context, response: null }
      : { context: null, response: Response.json({}, { status: 401 }) },
  },
  '@/lib/tenantModels': {
    getTenantModel: (c, n) => c.models[n] || c.model(n, mongoose.models[n].schema.clone()),
  },
  '@/db/mongoConnect': { db: async () => {} },
  '@/models/entreprise': {
    Entreprise: { findById: (id) => ({ lean: async () => (String(id) === 'A' ? etat.entreprise : null) }) },
  },
  '@/models/users.model': {
    User: { findById: () => ({ select: () => ({ lean: async () => etat.user }) }) },
  },
  '@/lib/moduleAccess': { hasModuleAccess: (e) => !!e && !e.bloque },
  '@/lib/permissions': { hasServiceAccess: (u, s) => (u.services || []).includes(s) },
  '@/lib/tenantDb': { getTenantConnection: async () => etat.connection },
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

const route = (rel) => charger(path.join(root, 'app/api/salle-attente', rel, 'route.ts'));

async function appel(handler, { method = 'GET', url = 'http://localhost/api/salle-attente', body, headers = {}, params } = {}) {
  const req = new NextRequest(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handler(req, params ? { params: Promise.resolve(params) } : undefined);
  return { status: res.status, body: await res.json() };
}

function seConnecter(type, services = []) {
  etat.user = { type, permissions: { services }, services };
  etat.context = { entrepriseId: 'A', userObjectId: new mongoose.Types.ObjectId(), connection: etat.connection, user: { type } };
}

async function main() {
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-salle-attente-test-'));
  const mongod = spawn(process.env.NFS_TEST_MONGOD || 'mongod', ['--dbpath', dbpath, '--port', String(port), '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let startupError;
  mongod.on('error', (e) => { startupError = e; });
  mongod.stdout.resume(); mongod.stderr.resume();
  let connection;
  try {
    for (let i = 0; i < 80; i++) {
      if (startupError) throw startupError;
      const c = mongoose.createConnection(`mongodb://127.0.0.1:${port}/salle_attente_test`, { serverSelectionTimeoutMS: 200 });
      try { connection = await c.asPromise(); break; } catch { await c.close().catch(() => {}); await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.ok(connection, 'MongoDB de test indisponible');
    etat.connection = connection;
    charger(path.join(root, 'models/salleAttente.ts'));
    for (const n of ['TicketAttente', 'CompteurTicket', 'SalleAttenteReglages']) {
      await connection.model(n, mongoose.models[n].schema.clone()).init();
    }

    const tickets = route('tickets');
    const action = route('tickets/[id]/action');
    const direct = route('appel-direct');
    const reglages = route('reglages');
    const defaut = route('reglages/defaut');
    const jeton = route('reglages/ecrans/[id]/jeton');
    const ecran = route('ecran');
    const U = 'http://localhost/api/salle-attente/tickets';
    const creer = (body) => appel(tickets.POST, { method: 'POST', url: U, body });
    const agir = (id, body) => appel(action.POST, { method: 'POST', url: U, body, params: { id } });

    // --- Licence : inclusion explicite obligatoire --------------------------
    seConnecter('admin');
    etat.context = null;
    assert.equal((await appel(tickets.GET, { url: U + '?service=accueil' })).status, 401);
    seConnecter('admin');
    for (const modules of [[], undefined, ['accueil', 'medecin']]) {
      etat.entreprise = { modules };
      assert.equal((await appel(tickets.GET, { url: U + '?service=accueil' })).status, 403, `modules=${modules}`);
      assert.equal((await creer({ nomComplet: 'X', service: 'accueil' })).status, 403);
    }
    etat.entreprise = { modules: ['salle_attente'], bloque: true };
    assert.equal((await appel(tickets.GET, { url: U + '?service=accueil' })).status, 403);
    etat.entreprise = { modules: ['salle_attente'] };

    // --- Numérotation concurrente ------------------------------------------
    const crees = await Promise.all(Array.from({ length: 25 }, (_, i) => creer({ nomComplet: `Patient ${i}`, service: 'accueil' })));
    assert.ok(crees.every((r) => r.status === 201));
    const numeros = crees.map((r) => r.body.data.numero).sort((a, b) => a - b);
    assert.deepEqual(numeros, Array.from({ length: 25 }, (_, i) => i + 1));

    // --- Validation & idempotence par référence ----------------------------
    assert.equal((await creer({ nomComplet: '', service: 'accueil' })).status, 400);
    assert.equal((await creer({ nomComplet: 'A', service: 'inconnu' })).status, 400);
    assert.equal((await creer({ nomComplet: 'A', service: 'accueil', reference: 'pirate:1' })).status, 400);
    const ref = 'consultation:' + new mongoose.Types.ObjectId();
    const memes = await Promise.all(Array.from({ length: 6 }, () => creer({ nomComplet: 'Jean Kouassi', service: 'medecin', reference: ref, consultationId: ref.split(':')[1] })));
    assert.ok(memes.every((r) => r.status === 200 || r.status === 201));
    assert.equal(new Set(memes.map((r) => String(r.body.data._id))).size, 1);
    assert.equal(await connection.models.TicketAttente.countDocuments({ reference: ref }), 1);

    // --- Transitions --------------------------------------------------------
    let t = memes[0].body.data;
    assert.equal((await agir(String(t._id), { action: 'present', version: t.version })).status, 409);
    assert.equal((await agir(String(t._id), { action: 'appeler', version: t.version, poste: 'Bureau inconnu' })).status, 400);
    let r = await agir(String(t._id), { action: 'appeler', version: t.version });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.statut, 'appele');
    // Réglages initialisés avec les postes par défaut : premier poste médecin.
    assert.equal(r.body.data.dernierAppel.poste, 'Bureau 1');
    assert.equal(r.body.data.dernierAppel.nb, 1);
    const stale = await agir(String(t._id), { action: 'absent', version: t.version });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.code, 'CONFLIT');
    t = r.body.data;
    r = await agir(String(t._id), { action: 'rappeler', version: t.version });
    assert.equal(r.status, 429);
    await connection.models.TicketAttente.updateOne({ _id: t._id }, { $set: { 'dernierAppel.date': new Date(Date.now() - 11000) } });
    r = await agir(String(t._id), { action: 'rappeler', version: t.version });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.dernierAppel.nb, 2);
    t = r.body.data;
    r = await agir(String(t._id), { action: 'present', version: t.version });
    assert.equal(r.body.data.statut, 'en_service');
    r = await agir(String(t._id), { action: 'orienter', version: r.body.data.version, service: 'caisse' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.serviceCourant, 'caisse');
    assert.equal(r.body.data.statut, 'en_attente');
    assert.equal(r.body.data.dernierAppel, null);
    assert.equal((await agir(String(t._id), { action: 'orienter', version: r.body.data.version, service: 'nulle_part' })).status, 400);
    assert.equal((await agir('nimporte', { action: 'appeler', version: 0 })).status, 400);
    assert.equal((await agir(String(t._id), { action: 'voler', version: 0 })).status, 400);

    // --- Droits par service -------------------------------------------------
    seConnecter('caisse', ['caisse']);
    assert.equal((await appel(tickets.GET, { url: U + '?service=medecin' })).status, 403);
    assert.equal((await appel(tickets.GET, { url: U + '?service=caisse' })).status, 200);
    const ticketAccueil = crees[0].body.data;
    assert.equal((await agir(String(ticketAccueil._id), { action: 'appeler', version: ticketAccueil.version })).status, 403);
    seConnecter('radiologue', ['radio']);
    assert.equal((await creer({ nomComplet: 'Y', service: 'radio' })).status, 403);
    assert.equal((await agir(String(ticketAccueil._id), { action: 'annuler', version: ticketAccueil.version })).status, 403);
    seConnecter('accueil', ['accueil']);
    assert.equal((await agir(String(ticketAccueil._id), { action: 'annuler', version: ticketAccueil.version })).body.data.statut, 'annule');

    // --- Appel direct depuis les listes métier ------------------------------
    seConnecter('technicienlabo', ['laboratoire']);
    const D = 'http://localhost/api/salle-attente/appel-direct';
    const directer = (body) => appel(direct.POST, { method: 'POST', url: D, body });
    assert.equal((await directer({ service: 'biologiste', reference: 'examen:1', nomComplet: 'Awa' })).status, 403);
    r = await directer({ service: 'laboratoire', reference: 'examen:E1', nomComplet: 'Awa Traoré', codePrestation: 'P-77' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.statut, 'appele');
    assert.equal(r.body.data.serviceCourant, 'laboratoire');
    const numeroAwa = r.body.data.numero;
    assert.equal((await directer({ service: 'laboratoire', reference: 'examen:E1', nomComplet: 'Awa Traoré' })).status, 429);
    const lab = await connection.models.TicketAttente.findOne({ reference: 'examen:E1' }).lean();
    await agir(String(lab._id), { action: 'present', version: lab.version });
    seConnecter('biologiste', ['biologiste']);
    r = await directer({ service: 'biologiste', reference: 'examen:E2', nomComplet: 'Awa Traoré', codePrestation: 'P-77' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.numero, numeroAwa, 'même numéro via codePrestation');
    assert.equal(r.body.data.serviceCourant, 'biologiste');
    assert.equal(r.body.data.statut, 'appele');
    let b = r.body.data;
    b = (await agir(String(b._id), { action: 'present', version: b.version })).body.data;
    b = (await agir(String(b._id), { action: 'terminer', version: b.version })).body.data;
    assert.equal(b.statut, 'termine');
    r = await directer({ service: 'biologiste', reference: 'examen:E1', nomComplet: 'Awa Traoré' });
    assert.equal(r.status, 200, 'ticket terminé réouvert par un nouvel appel');
    assert.equal(r.body.data.statut, 'appele');
    assert.equal(r.body.data.numero, numeroAwa);
    r = await appel(tickets.GET, { url: U + '?service=biologiste&references=examen:E1,examen:inconnu' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.length, 1);

    // --- Réglages & écran TV ------------------------------------------------
    seConnecter('accueil', ['accueil']);
    assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { postes: [] } })).status, 403);
    assert.equal((await appel(defaut.POST, { method: 'POST', url: U })).status, 403);
    seConnecter('admin');
    // Valeurs par défaut à l'initialisation.
    r = await appel(reglages.GET, { url: U });
    assert.equal(r.body.data.postes.length, 9);
    assert.equal(r.body.data.annonce.mode, 'tv');
    assert.equal(r.body.data.annonce.genre, 'auto');
    assert.equal(r.body.data.annonce.vitesse, 0.8);
    assert.equal(r.body.data.annonce.volume, 1);
    assert.deepEqual(r.body.data.annonce.elements, ['code', 'poste']);
    assert.equal(r.body.data.annonce.intro, 'Ticket');
    assert.equal(r.body.data.ecrans.length, 6);
    assert.deepEqual(r.body.data.ecrans.filter((e) => e.actif).map((e) => e.nom), ['Écran principal']);
    // Paramétrage par défaut : complète sans écraser ni dupliquer.
    await appel(reglages.PUT, { method: 'PUT', url: U, body: { postes: [{ libelle: 'caisse 1', service: 'caisse' }, { libelle: 'Guichet VIP', service: 'caisse' }], ecrans: [] } });
    r = await appel(defaut.POST, { method: 'POST', url: U });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.ajoutes, { postes: 8, ecrans: 6 });
    assert.ok(r.body.data.postes.some((p) => p.libelle === 'Guichet VIP'));
    assert.equal(r.body.data.postes.filter((p) => p.libelle.toLowerCase() === 'caisse 1').length, 1);
    r = await appel(defaut.POST, { method: 'POST', url: U });
    assert.deepEqual(r.body.ajoutes, { postes: 0, ecrans: 0 });
    r = await appel(reglages.PUT, {
      method: 'PUT', url: U,
      body: {
        postes: [{ libelle: 'Prélèvement 1', service: 'laboratoire' }, { libelle: 'Caisse 1', service: 'caisse' }],
        ecrans: [{ nom: 'Labo', services: ['laboratoire', 'biologiste'] }, { nom: 'Hall', services: [] }],
        annonce: { voix: true, repetitions: 2, carillon: true },
      },
    });
    assert.equal(r.status, 200);
    assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { repetitions: 9 } } })).status, 400);
    assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { postes: [{ libelle: 'x', service: 'zz' }] } })).status, 400);
    const [ecranLabo, ecranHall] = r.body.data.ecrans;
    const j1 = await appel(jeton.POST, { method: 'POST', url: U, params: { id: String(ecranLabo._id) } });
    assert.equal(j1.status, 201);
    assert.match(j1.body.jeton, /^A\./);
    const jHall = (await appel(jeton.POST, { method: 'POST', url: U, params: { id: String(ecranHall._id) } })).body.jeton;
    const lire = await appel(reglages.GET, { url: U });
    assert.ok(!JSON.stringify(lire.body).includes('jetonHash'));
    assert.equal(lire.body.data.ecrans[0].aJeton, true);
    // PUT réglages : le jeton survit à une modification d'écran.
    await appel(reglages.PUT, { method: 'PUT', url: U, body: { ecrans: lire.body.data.ecrans.map((e) => ({ ...e, nom: e.nom + ' ' })) } });

    // Appel avec un poste configuré.
    seConnecter('caisse', ['caisse']);
    const caisseTicket = (await connection.models.TicketAttente.findOne({ reference: ref }).lean());
    r = await agir(String(caisseTicket._id), { action: 'appeler', version: caisseTicket.version, poste: 'Caisse 1' });
    assert.equal(r.body.data.dernierAppel.poste, 'Caisse 1');

    etat.context = null; // route publique : aucune session
    const E = 'http://localhost/api/salle-attente/ecran';
    const voir = (tok) => appel(ecran.GET, { url: E, headers: tok ? { authorization: 'Bearer ' + tok } : {} });
    r = await voir(j1.body.jeton);
    assert.equal(r.status, 200);
    assert.ok(r.body.appels.length >= 1);
    assert.ok(r.body.appels.every((a) => ['laboratoire', 'biologiste'].includes(a.service)));
    assert.ok(!JSON.stringify(r.body).includes('jetonHash'));
    assert.equal(r.body.appels[0].nomComplet, 'Awa Traoré');
    r = await voir(jHall);
    assert.equal(r.status, 200);
    assert.ok(r.body.appels.some((a) => a.service === 'caisse' && a.poste === 'Caisse 1'));
    assert.equal((await voir()).status, 401);
    assert.equal((await voir('A.faux')).status, 401);
    assert.equal((await voir('B.' + j1.body.jeton.split('.')[1])).status, 401);
    etat.entreprise = { modules: [] };
    assert.equal((await voir(j1.body.jeton)).status, 401);
    etat.entreprise = { modules: ['salle_attente'] };
    seConnecter('admin');
    const courant = (await appel(reglages.GET, { url: U })).body.data;
    await appel(reglages.PUT, { method: 'PUT', url: U, body: { ecrans: courant.ecrans.map((e, i) => ({ ...e, actif: i !== 0 })) } });
    etat.context = null;
    assert.equal((await voir(j1.body.jeton)).status, 401, 'écran inactif');
    assert.equal((await voir(jHall)).status, 200);
    seConnecter('admin');
    const j2 = (await appel(jeton.POST, { method: 'POST', url: U, params: { id: String(ecranHall._id) } })).body.jeton;
    etat.context = null;
    assert.equal((await voir(jHall)).status, 401, 'ancien jeton révoqué');
    assert.equal((await voir(j2)).status, 200);

    // --- Mode d'annonce : TV / PC de l'agent / les deux ---------------------
    seConnecter('admin');
    assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { voix: true, repetitions: 1, carillon: true, mode: 'radio' } } })).status, 400);
    const ticketInf = (await creer({ nomComplet: 'Koffi Ama', service: 'accueil', reference: 'consultation:C-INF' })).body.data;
    seConnecter('infirmier', ['infirmier']);
    // Mode TV (défaut) : pas d'annonce locale, l'écran garde le son.
    r = await directer({ service: 'infirmier', reference: 'consultation:C-INF', nomComplet: 'Koffi Ama' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.serviceCourant, 'infirmier');
    assert.equal(r.body.data.numero, ticketInf.numero);
    // Les postes ont été remplacés plus haut (aucun poste infirmerie) : libellé du service.
    assert.equal(r.body.data.dernierAppel.poste, 'Infirmerie');
    assert.equal(r.body.annonceLocale, null);
    etat.context = null;
    assert.equal((await voir(j2)).body.annonce.voix, true);
    // Mode local : annonce renvoyée au PC de l'agent, écran muet (affichage conservé).
    seConnecter('admin');
    assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { voix: true, repetitions: 1, carillon: false, mode: 'local' } } })).body.data.annonce.mode, 'local');
    etat.context = null;
    r = await voir(j2);
    assert.equal(r.body.annonce.voix, false);
    assert.equal(r.body.annonce.carillon, false);
    assert.ok(r.body.appels.some((a) => a.nomComplet === 'Koffi Ama'));
    seConnecter('infirmier', ['infirmier']);
    await connection.models.TicketAttente.updateOne({ reference: 'consultation:C-INF' }, { $set: { 'dernierAppel.date': new Date(Date.now() - 11000) } });
    let tInf = await connection.models.TicketAttente.findOne({ reference: 'consultation:C-INF' }).lean();
    r = await agir(String(tInf._id), { action: 'rappeler', version: tInf.version });
    assert.deepEqual(r.body.annonceLocale, {
      voix: true, carillon: false, repetitions: 1,
      genre: 'auto', vitesse: 0.8, volume: 1, elements: ['code', 'poste'], intro: 'Ticket',
    });
    r = await agir(String(tInf._id), { action: 'present', version: r.body.data.version });
    assert.equal(r.body.annonceLocale, null);
    // Les deux : annonce locale ET son sur l'écran.
    seConnecter('admin');
    await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { voix: true, repetitions: 2, carillon: true, mode: 'les_deux' } } });
    // Le mode est conservé si une mise à jour d'annonce ne le précise pas.
    r = await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { voix: true, repetitions: 3, carillon: true } } });
    assert.equal(r.body.data.annonce.mode, 'les_deux');
    etat.context = null;
    assert.equal((await voir(j2)).body.annonce.voix, true);

    // --- Paramètres de voix (genre, vitesse, volume, éléments, intro) --------
    seConnecter('admin');
    for (const annonce of [
      { genre: 'robot' },
      { vitesse: 3 },
      { vitesse: 'vite' },
      { volume: 2 },
      { elements: [] },
      { elements: ['x'] },
      { elements: 'code' },
      { intro: 12 },
      { intro: 'x'.repeat(31) },
    ]) {
      assert.equal((await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce } })).status, 400, JSON.stringify(annonce));
    }
    r = await appel(reglages.PUT, {
      method: 'PUT', url: U,
      body: { annonce: { voix: true, repetitions: 2, carillon: true, genre: 'homme', vitesse: 1, volume: 0.5, elements: ['nom', 'code', 'nom'], intro: ' Numéro ' } },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.annonce.genre, 'homme');
    assert.equal(r.body.data.annonce.vitesse, 1);
    assert.equal(r.body.data.annonce.volume, 0.5);
    assert.deepEqual(r.body.data.annonce.elements, ['code', 'nom'], 'éléments dédoublonnés et ordonnés');
    assert.equal(r.body.data.annonce.intro, 'Numéro');
    // Une mise à jour d'annonce sans ces champs les conserve.
    r = await appel(reglages.PUT, { method: 'PUT', url: U, body: { annonce: { voix: true, repetitions: 1, carillon: false } } });
    assert.equal(r.body.data.annonce.genre, 'homme');
    assert.deepEqual(r.body.data.annonce.elements, ['code', 'nom']);
    assert.equal(r.body.data.annonce.intro, 'Numéro');
    // L'écran et l'annonce locale renvoient ces paramètres.
    etat.context = null;
    r = await voir(j2);
    assert.equal(r.body.annonce.genre, 'homme');
    assert.equal(r.body.annonce.vitesse, 1);
    assert.deepEqual(r.body.annonce.elements, ['code', 'nom']);
    assert.equal(r.body.annonce.intro, 'Numéro');
    seConnecter('infirmier', ['infirmier']);
    r = await directer({ service: 'infirmier', reference: 'consultation:C-VOIX', nomComplet: 'Siriki Coulibaly' });
    assert.equal(r.body.annonceLocale.genre, 'homme');
    assert.equal(r.body.annonceLocale.intro, 'Numéro');
    assert.deepEqual(r.body.annonceLocale.elements, ['code', 'nom']);
    // Retour aux défauts pour la suite.
    seConnecter('admin');
    await appel(reglages.PUT, {
      method: 'PUT', url: U,
      body: { annonce: { voix: true, repetitions: 2, carillon: true, genre: 'auto', vitesse: 0.8, volume: 1, elements: ['code', 'poste'], intro: 'Ticket' } },
    });

    // --- CodePrestation affiché/annoncé comme numéro de ticket ---------------
    seConnecter('admin');
    const tCode = (await creer({ nomComplet: 'Awa Diabate', service: 'accueil', codePrestation: 'AD099', reference: 'consultation:C-CODE' })).body.data;
    await agir(String(tCode._id), { action: 'appeler', version: tCode.version });
    etat.context = null;
    r = await voir(j2);
    assert.equal(r.body.appels.find((a) => a.nomComplet === 'Awa Diabate')?.codePrestation, 'AD099');
    seConnecter('admin');
    r = await appel(tickets.GET, { url: U + '?service=accueil&references=consultation:C-CODE' });
    assert.equal(r.body.data[0].codePrestation, 'AD099');

    // --- Retour au médecin après la prise des constantes ---------------------
    const service = charger(path.join(root, 'lib/salleAttenteService.ts'));
    const medId = String(new mongoose.Types.ObjectId());
    const oriente = await service.orienterApresConstantes(connection, 'A', 'C-INF', { id: medId, nom: 'Dr Yao' }, 'test');
    assert.equal(oriente.serviceCourant, 'medecin');
    assert.equal(oriente.statut, 'en_attente');
    assert.equal(oriente.medecinId, medId);
    assert.equal(oriente.numero, ticketInf.numero);
    assert.equal(await service.orienterApresConstantes(connection, 'A', 'C-INF', {}, 'test'), null, 'déjà chez le médecin : rien à faire');
    assert.equal(await service.orienterApresConstantes(connection, 'A', 'inexistante', {}, 'test'), null);

    // --- Compteur CodePrestation atomique -----------------------------------
    const { CompteurPrestationSchema } = charger(path.join(root, 'models/compteurPrestation.ts'));
    const Cpt = connection.model('CompteurPrestation', CompteurPrestationSchema.clone ? CompteurPrestationSchema.clone() : CompteurPrestationSchema);
    // Même logique que le hook du modèle : baseline $setOnInsert puis $inc.
    await Cpt.updateOne({ _id: 'consultation' }, { $setOnInsert: { seq: 40 } }, { upsert: true });
    const premier = await Cpt.findOneAndUpdate({ _id: 'consultation' }, { $inc: { seq: 1 } }, { new: true });
    assert.equal(premier.seq, 41, 'le compteur démarre du nombre existant + 1');
    const concurrents = await Promise.all(
      Array.from({ length: 20 }, () => Cpt.findOneAndUpdate({ _id: 'consultation' }, { $inc: { seq: 1 } }, { new: true }))
    );
    const seqs = concurrents.map((c) => c.seq).sort((a, b) => a - b);
    assert.deepEqual(seqs, Array.from({ length: 20 }, (_, i) => 42 + i), 'séquence unique et continue en concurrence');

    console.log('test-salle-attente : OK');
  } finally {
    if (connection) await connection.close();
    mongod.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
