// Banc UI isolé du PointCaisseModal (vrai composant compilé, API simulées).
// 1) Tests unitaires de calculerPeriodeRapide (heure locale).
// 2) Page servie localement + puppeteer : préréglages, filtres, session,
//    captures PNG dans tmp-captures/pointcaisse/.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const Module = require('node:module');
const ts = require('typescript');
const webpack = require('webpack');

const root = path.resolve(__dirname, '..');
const capturesDir = path.join(root, 'tmp-captures', 'pointcaisse');

const COMPILER_OPTS = {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.CommonJS,
  jsx: ts.JsxEmit.ReactJSX,
  esModuleInterop: true,
};

// Charge un module TS sans dépendances via transpileModule
function chargerSimple(filename) {
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = module.paths;
  const src = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: COMPILER_OPTS }).outputText;
  mod._compile(src, filename);
  return mod.exports;
}

function testsUnitaires() {
  const { calculerPeriodeRapide } = chargerSimple(path.join(root, 'app/pages/servicecaisse/components/periodeRapide.ts'));
  // Mercredi 30/12/2026 10:15 local
  const now = new Date(2026, 11, 30, 10, 15);
  const p = (cle, n = now) => calculerPeriodeRapide(cle, n);

  assert.deepEqual(p('aujourdhui'), { dateDebut: '2026-12-30', heureDebut: '00:00', dateFin: '2026-12-30', heureFin: '23:59' });
  assert.deepEqual(p('hier'), { dateDebut: '2026-12-29', heureDebut: '00:00', dateFin: '2026-12-29', heureFin: '23:59' });
  assert.deepEqual(p('semaine'), { dateDebut: '2026-12-28', heureDebut: '00:00', dateFin: '2027-01-03', heureFin: '23:59' });
  assert.deepEqual(p('semaineDerniere'), { dateDebut: '2026-12-21', heureDebut: '00:00', dateFin: '2026-12-27', heureFin: '23:59' });
  assert.deepEqual(p('mois'), { dateDebut: '2026-12-01', heureDebut: '00:00', dateFin: '2026-12-31', heureFin: '23:59' });
  assert.deepEqual(p('moisDernier'), { dateDebut: '2026-11-01', heureDebut: '00:00', dateFin: '2026-11-30', heureFin: '23:59' });
  assert.deepEqual(p('annee'), { dateDebut: '2026-01-01', heureDebut: '00:00', dateFin: '2026-12-31', heureFin: '23:59' });
  assert.deepEqual(p('24h'), { dateDebut: '2026-12-29', heureDebut: '10:15', dateFin: '2026-12-30', heureFin: '10:15' });
  // Dimanche 03/01/2027 : la semaine reste lundi 28/12 → dimanche 03/01
  const dimanche = new Date(2027, 0, 3, 8, 0);
  assert.deepEqual(p('semaine', dimanche), { dateDebut: '2026-12-28', heureDebut: '00:00', dateFin: '2027-01-03', heureFin: '23:59' });
  console.log('OK tests unitaires calculerPeriodeRapide (9 cas)');
}

// ---- Données simulées ------------------------------------------------------
const LIGNES = [
  { _id: 'l1', DateEncaissement: new Date().toISOString(), Type: 'CONSULTATION', TypeActe: 'CONSULTATION', Patient: 'KOUASSI Awa', Assurance: '', Designation: 'CONSULTATION GENERALISTE', Totalacte: 5000, Taux: 0, PartAssurance: 0, PartPatient: 5000, Montantencaisse: 5000, REMISE: 0, Restapayer: 0, Medecin: 'Dr KONE', Caissiere: 'CAISS X' },
  { _id: 'l2', DateEncaissement: new Date().toISOString(), Type: 'FACTURATION', TypeActe: 'PHARMACIE', Patient: 'KOUASSI Awa', Assurance: 'NSIA', Designation: 'PHARMACIE', Totalacte: 12500, Taux: 80, PartAssurance: 10000, PartPatient: 2500, Montantencaisse: 2500, REMISE: 0, Restapayer: 0, Medecin: '', Caissiere: 'CAISS X' },
  { _id: 'l3', DateEncaissement: new Date().toISOString(), Type: 'ENCAISSEMENT', TypeActe: 'RADIO', Patient: 'YAO Serge', Assurance: '', Designation: 'RADIO THORAX', Totalacte: 15000, Taux: 0, PartAssurance: 0, PartPatient: 0, Montantencaisse: 15000, REMISE: 0, Restapayer: 0, Medecin: 'Dr MENSAH', Caissiere: 'CAISS X' },
  { _id: 'l4', DateEncaissement: new Date().toISOString(), Type: 'FACTURATION', TypeActe: 'LABORATOIRE', Patient: 'TRA Fatou', Assurance: 'ASCOMA', Designation: 'NFS + GLYCEMIE', Totalacte: 8000, Taux: 70, PartAssurance: 5600, PartPatient: 2400, Montantencaisse: 2400, REMISE: 0, Restapayer: 0, Medecin: 'Dr KONE', Caissiere: 'CAISS X' },
  { _id: 'l5', DateEncaissement: new Date().toISOString(), Type: 'CONSULTATION', TypeActe: 'CONSULTATION', Patient: 'DIABY Moussa', Assurance: 'CNAM', Designation: 'CONSULTATION SPECIALISTE', Totalacte: 10000, Taux: 90, PartAssurance: 9000, PartPatient: 1000, Montantencaisse: 1000, REMISE: 0, Restapayer: 0, Medecin: 'Dr BAMBA', Caissiere: 'CAISS X' },
  { _id: 'l6', DateEncaissement: new Date().toISOString(), Type: 'FACTURATION', TypeActe: 'ECHOGRAPHIE', Patient: 'N\'Guessan Aya', Assurance: '', Designation: 'ECHOGRAPHIE OBSTETRICALE', Totalacte: 20000, Taux: 0, PartAssurance: 0, PartPatient: 19000, Montantencaisse: 19000, REMISE: 1000, Restapayer: 0, Medecin: 'Dr SYLLA', Caissiere: 'CAISS X' },
  { _id: 'l7', DateEncaissement: new Date().toISOString(), Type: 'ENCAISSEMENT', TypeActe: 'PRESTATION', Patient: 'SORO Issa', Assurance: '', Designation: 'PANSEMENT', Totalacte: 3000, Taux: 0, PartAssurance: 0, PartPatient: 0, Montantencaisse: 3000, REMISE: 0, Restapayer: 0, Medecin: '', Caissiere: 'CAISS X' },
  { _id: 'l8', DateEncaissement: new Date().toISOString(), Type: 'FACTURATION', TypeActe: 'PHARMACIE', Patient: 'SORO Issa', Assurance: '', Designation: 'PHARMACIE', Totalacte: 4500, Taux: 0, PartAssurance: 0, PartPatient: 4500, Montantencaisse: 4500, REMISE: 0, Restapayer: 0, Medecin: '', Caissiere: 'CAISS X' },
  { _id: 'l9', DateEncaissement: new Date().toISOString(), Type: 'CONSULTATION', TypeActe: 'CONSULTATION', Patient: 'CAMARA Lala', Assurance: 'MSH', Designation: 'CONSULTATION GENERALISTE', Totalacte: 5000, Taux: 80, PartAssurance: 4000, PartPatient: 1000, Montantencaisse: 800, REMISE: 0, Restapayer: 200, Medecin: 'Dr KONE', Caissiere: 'CAISS X' },
  { _id: 'l10', DateEncaissement: new Date().toISOString(), Type: 'FACTURATION', TypeActe: 'HOSPITALISATION', Patient: 'OUATTARA Ali', Assurance: 'SANLAM', Designation: 'HOSPITALISATION', Totalacte: 50000, Taux: 85, PartAssurance: 42500, PartPatient: 7500, Montantencaisse: 7500, REMISE: 0, Restapayer: 0, Medecin: 'Dr BAMBA', Caissiere: 'CAISS X' },
];

async function buildBundle() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-medical-pointcaisse-ui-'));
  const entry = path.join(directory, 'entry.tsx');
  fs.writeFileSync(entry, `import React from 'react'; import {createRoot} from 'react-dom/client'; import PointCaisseModal from ${JSON.stringify(path.join(root, 'app/pages/servicecaisse/components/PointCaisseModal.tsx'))}; createRoot(document.getElementById('root')).render(<PointCaisseModal show={true} onHide={() => {}} />);`);
  const compiler = webpack({
    mode: 'development', devtool: false, entry,
    output: { path: directory, filename: 'bundle.js' },
    resolve: { extensions: ['.tsx', '.ts', '.js', '.json'], modules: [path.join(root, 'node_modules'), 'node_modules'], alias: { '@': root } },
    module: {
      rules: [{
        test: /\.tsx?$/, exclude: /node_modules/, use: [{
          loader: path.join(root, 'scripts', 'ts-loader.cjs'),
        }],
      }],
    },
  });
  await new Promise((resolve, reject) => compiler.run((error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString({ all: false, errors: true }))) : resolve()));
  await new Promise(resolve => compiler.close(resolve));
  return directory;
}

async function servir(directory) {
  const server = http.createServer((req, res) => {
    if (req.url === '/bundle.js') { res.setHeader('Content-Type', 'application/javascript'); fs.createReadStream(path.join(directory, 'bundle.js')).pipe(res); }
    else if (req.url === '/bootstrap.css') { res.setHeader('Content-Type', 'text/css'); fs.createReadStream(path.join(root, 'node_modules/bootstrap/dist/css/bootstrap.min.css')).pipe(res); }
    else if (req.url === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Test point de caisse isolé</title><link rel="stylesheet" href="/bootstrap.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>'); }
    else if (req.url === '/favicon.ico') { res.statusCode = 204; res.end(); }
    else { res.statusCode = 404; res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}

async function main() {
  testsUnitaires();

  const directory = await buildBundle();
  const server = await servir(directory);
  const url = `http://127.0.0.1:${server.address().port}`;
  const puppeteer = require('puppeteer');
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  fs.mkdirSync(capturesDir, { recursive: true });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    await page.evaluateOnNewDocument(() => localStorage.setItem('uid', 'u1'));

    let vide = false;
    const s1Ouverture = new Date(Date.now() - 8 * 3600e3);
    const appelsPoint = [];
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = new URL(req.url());
      const pathname = u.pathname;
      const json = (body) => req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      if (pathname === '/api/me') return json({ user: {} });
      if (pathname === '/api/modepaiement') return json({ data: [{ Modepaiement: 'ESPECES' }, { Modepaiement: 'MOBILE MONEY' }, { Modepaiement: 'CHEQUE' }] });
      if (pathname === '/api/utilisateurs') return json({ data: [{ uid: 'u1', nom: 'CAISS', prenom: 'X', type: 'caisse' }, { uid: 'u2', nom: 'AUTRE', prenom: 'Y', type: 'caisse' }] });
      if (pathname.startsWith('/api/sessioncaisse')) return json({ data: [
        { _id: 's1', caissiere: 'CAISS X', poste: 'nuit', statut: 'ouverte', dateOuverture: s1Ouverture.toISOString() },
        { _id: 's2', caissiere: 'AUTRE Y', poste: 'jour', statut: 'fermee', dateOuverture: new Date(Date.now() - 30 * 3600e3).toISOString(), dateFermeture: new Date(Date.now() - 6 * 3600e3).toISOString() },
      ] });
      if (pathname === '/api/pointcaisse') {
        appelsPoint.push(Object.fromEntries(u.searchParams.entries()));
        return json({
          success: true,
          data: vide ? [] : LIGNES,
          groupes: [],
          totaux: {},
          session: null,
          periode: { debut: u.searchParams.get('dateDebut'), fin: u.searchParams.get('dateFin') },
        });
      }
      req.continue();
    });

    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.modal.show', { timeout: 30000 });
    await new Promise(r => setTimeout(r, 800));

    // (a) Clic « Aujourd'hui » → appel API avec la journée locale en ISO
    const before = appelsPoint.length;
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      btns.find(b => b.textContent.trim() === "Aujourd'hui").click();
    });
    await page.waitForFunction('document.querySelectorAll("tbody tr").length >= 10', { timeout: 10000 });
    assert.ok(appelsPoint.length > before, 'appel pointcaisse attendu');
    const appel = appelsPoint.at(-1);
    const jourDebut = new Date(); jourDebut.setHours(0, 0, 0, 0);
    const jourFin = new Date(); jourFin.setHours(23, 59, 59, 999);
    assert.equal(appel.dateDebut, jourDebut.toISOString());
    assert.equal(appel.dateFin, jourFin.toISOString());
    console.log('OK préréglage Aujourd\'hui → ISO de la journée locale');
    await page.screenshot({ path: path.join(capturesDir, 'plein-ecran-donnees.png') });

    // (a-bis) À 1400×900, au moins 8 lignes du tableau sont visibles
    const lignesVisibles = await page.evaluate(() => {
      const zone = document.querySelector('.table-responsive').getBoundingClientRect();
      return [...document.querySelectorAll('tbody tr')].filter(tr => {
        const r = tr.getBoundingClientRect();
        return r.bottom > zone.top && r.top < zone.bottom;
      }).length;
    });
    assert.ok(lignesVisibles >= 8, `au moins 8 lignes visibles, obtenu ${lignesVisibles}`);
    console.log(`OK ${lignesVisibles} lignes du tableau visibles à 1400x900`);

    // (a-ter) À 1400 et 1920 : les filtres forment 2 lignes distinctes, les
    // contrôles de chaque ligne partagent le même bas (±4 px) et les boutons
    // Actualiser/Réinitialiser sont sur la ligne 2.
    const verifierDeuxLignes = async () => {
      const lignes = await page.evaluate(() => {
        const rangees = [...document.querySelectorAll('.row.g-2.align-items-end')];
        return rangees.map(r => [...r.children]
          .filter(div => div.querySelector('input, select, button'))
          .map(div => ({ txt: div.innerText.slice(0, 20), bottom: Math.round(div.getBoundingClientRect().bottom) })));
      });
      assert.ok(lignes.length >= 2, 'deux lignes de filtres attendues');
      for (const [i, ligne] of lignes.slice(0, 2).entries()) {
        const bottoms = ligne.map(b => b.bottom);
        const ecart = Math.max(...bottoms) - Math.min(...bottoms);
        assert.ok(ecart <= 4, `ligne ${i + 1} : bas non alignés, écart ${ecart}px`);
      }
      const maxL1 = Math.max(...lignes[0].map(b => b.bottom));
      const minL2 = Math.min(...lignes[1].map(b => b.bottom));
      assert.ok(minL2 > maxL1, 'la ligne 2 doit être sous la ligne 1');
      assert.ok(lignes[1].some(b => b.txt.includes('Actualiser')), 'boutons Actualiser/Réinitialiser sur la ligne 2');
      return lignes;
    };
    await page.setViewport({ width: 1400, height: 900 });
    await new Promise(r => setTimeout(r, 300));
    console.log('blocs 1400:', await verifierDeuxLignes());
    await page.setViewport({ width: 1920, height: 1080 });
    await new Promise(r => setTimeout(r, 400));
    await verifierDeuxLignes();
    console.log('OK 1400 et 1920 : filtres sur 2 lignes alignées, boutons sur la ligne 2');
    await page.screenshot({ path: path.join(capturesDir, 'grand-ecran-1920.png') });
    await page.setViewport({ width: 1400, height: 900 });
    await new Promise(r => setTimeout(r, 300));

    // (b) Réinitialiser : caissiere vide + TOUS LES PAIEMENTS
    // Sélectionner d'abord une caissière puis réinitialiser
    await page.evaluate(() => {
      const selects = [...document.querySelectorAll('select')];
      const selCaissiere = selects.find(s => [...s.options].some(o => o.value === 'CAISS X'));
      selCaissiere.value = 'CAISS X';
      selCaissiere.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 500));
    const avant = appelsPoint.length;
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('Réinitialiser les filtres')).click();
    });
    await new Promise(r => setTimeout(r, 500));
    const appelReset = appelsPoint.slice(avant).at(-1);
    assert.equal(appelReset.modePaiement, 'TOUS LES PAIEMENTS');
    assert.equal(appelReset.caissiere, '');
    console.log('OK Réinitialiser → caissiere vide + TOUS LES PAIEMENTS');

    // (c) État vide
    vide = true;
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Hier').click();
    });
    await page.waitForFunction('document.body.innerText.includes("Aucun encaissement sur cette période")', { timeout: 10000 });
    await page.screenshot({ path: path.join(capturesDir, 'plein-ecran-vide.png') });
    console.log('OK état vide');
    vide = false;
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === "Aujourd'hui").click();
    });
    await page.waitForFunction('document.querySelectorAll("tbody tr").length >= 10', { timeout: 10000 });

    // (d) Session sélectionnée → boutons préréglages désactivés + champs bloqués
    await page.evaluate(() => {
      const selects = [...document.querySelectorAll('select')];
      const selSession = selects.find(s => [...s.options].some(o => o.value === 's1'));
      selSession.value = 's1';
      selSession.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 800));
    const desactives = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === "Aujourd'hui");
      const dateInput = document.querySelector('input[type="date"]');
      return { btn: btn.disabled, date: dateInput.disabled };
    });
    assert.equal(desactives.btn, true, 'bouton préréglage désactivé en mode session');
    assert.equal(desactives.date, true, 'champ date désactivé en mode session');
    // Sous-titre : fenêtre de la session (heure d'ouverture) + aucun préréglage actif
    const ouvertureS1 = s1Ouverture.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    const sousTitre = await page.evaluate(() => document.querySelector('.modal-title').innerText);
    assert.ok(sousTitre.includes(ouvertureS1), `sous-titre attendu « ${ouvertureS1} », obtenu « ${sousTitre} »`);
    const presetActif = await page.evaluate(() =>
      [...document.querySelectorAll('button.rounded-pill')].some(b => b.classList.contains('btn-primary') && ["Aujourd'hui", 'Hier', 'Cette semaine', 'Semaine dernière', 'Ce mois', 'Mois dernier', 'Cette année', 'Dernières 24 h'].includes(b.textContent.trim()))
    );
    assert.equal(presetActif, false, 'aucun préréglage ne doit rester actif en mode session');
    console.log('OK session → sous-titre = fenêtre session, aucun préréglage actif');

    // (e) Menu Imprimer ouvert
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('Imprimer')).click();
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: path.join(capturesDir, 'menu-imprimer.png') });
    console.log('OK menu Imprimer');

    // (f) Vue tablette 820×1100
    await page.setViewport({ width: 820, height: 1100 });
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: path.join(capturesDir, 'tablette-820.png') });

    console.log(`Captures : ${capturesDir}`);
    console.log('BANC UI point de caisse : tous les contrôles réussis');
  } finally {
    await browser.close();
    server.close();
  }
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
