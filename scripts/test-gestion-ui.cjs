const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const ts = require('typescript');

async function verifier(page, ui) {
  const calls = [];
  let modulesLicence = ['personnel', 'parc_informatique', 'consommables'];
  let licenceBloquee = false;
  let lectures = 0;
  await page.route('**/api/licence/status', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ modules: modulesLicence, isBlocked: licenceBloquee }) }));
  const records = {
    personnel: { _id: 'sal1', reference: 'SAL-001', designation: 'Salarié de démonstration', statut: 'Actif', categorie: 'Administration', service: 'Accueil', contrat: 'CDD', debut: '2026-01-01', fin: '2026-12-31', version: 0 },
    parc_informatique: { _id: 'pc1', reference: 'PC-001', designation: 'Ordinateur accueil', statut: 'Affecté', categorie: 'Ordinateur portable', detenteur: 'Accueil', prochaineMaintenance: '2026-12-20', version: 0 },
    consommables: { _id: 'ram1', reference: 'RAM-001', designation: 'Ramette A4', statut: 'Actif', categorie: 'Bureautique', stock: 2, seuil: 5, unite: 'ramette', version: 0 },
  };
  await page.route('**/api/gestion/*', async route => {
    const req = route.request();
    if (req.method() === 'GET') lectures++;
    const module = new URL(req.url()).pathname.split('/').at(-1);
    const record = records[module];
    const noms = { personnel: ['Aminata Koné', 'Moussa Traoré', 'Jean Kouassi', 'Fatou Coulibaly', 'Paul Yao', 'Awa N’Guessan', 'Serge Koffi'], parc_informatique: ['Poste consultation 01', 'Imprimante accueil', 'Serveur applicatif', 'Onduleur principal', 'Routeur réseau', 'Poste comptabilité', 'Scanner administration'], consommables: ['Papier toilette', 'Stylos bleus', 'Café', 'Savon liquide', 'Gobelets', 'Sacs poubelle', 'Chemises cartonnées'] };
    const categories = { personnel: ['Administration', 'Médical', 'Support'], parc_informatique: ['Ordinateur portable', 'Périphérique', 'Réseau'], consommables: ['Bureautique', 'Hygiène', 'Pause / cuisine'] };
    const data = [record, ...noms[module].map((nom, i) => ({ ...record, _id: `${module}-demo-${i}`, designation: nom, reference: `DEMO-00${i + 2}`, categorie: categories[module][i % 3], contrat: 'CDI', fin: null, prochaineMaintenance: new Date(Date.now() + 90 * 86400000).toISOString(), stock: 20 + i * 4 }))];
    const statistiques = { statuts: [{ _id: record.statut, total: data.length }], categories: categories[module].map(c => ({ _id: c, total: data.filter(d => d.categorie === c).length })), categoriesTotal: [{ total: 3 }], alertesTotal: 1 };
    let body = { data, statistiques, alertes: [record], total: data.length, totalGlobal: data.length, parametres: { site: 'Site principal', categories: ['Bureautique', 'Administration', 'Ordinateur portable'], devise: 'XOF', fuseau: 'Africa/Abidjan', versionDefaut: 'CI-1' } };
    if (req.method() === 'POST') { calls.push(req.postDataJSON()); body = { message: 'Enregistrement effectué.' }; }
    else if (new URL(req.url()).searchParams.has('id')) body = { data: { ...record, historique: [{ action: 'Création', par: 'Utilisateur test', date: '2026-12-01' }], mouvements: [] } };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  for (const module of Object.keys(records)) {
    await page.goto(new URL('/?module=' + module, page.url()).href);
    await page.getByText(records[module].designation, { exact: true }).first().waitFor();
    await ui.snapshot();
    await page.screenshot({ path: path.join(os.tmpdir(), `gestion-design-${module}-desktop.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Débordement mobile : ${module}`);
    await page.screenshot({ path: path.join(os.tmpdir(), `gestion-design-${module}-mobile.png`), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Modifier', exact: true }).first().click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('dialog').evaluate(async el => { await Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))); });
    await page.screenshot({ path: path.join(os.tmpdir(), `gestion-design-${module}-formulaire.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Formulaire mobile : ${module}`);
    await page.screenshot({ path: path.join(os.tmpdir(), `gestion-design-${module}-formulaire-mobile.png`) });
    await page.setViewportSize({ width: 1440, height: 1000 });
    assert.equal(await page.getByLabel(/^(Référence|Matricule)/).count(), 1);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(calls.at(-1).action, 'modifier');
    await page.getByRole('tab', { name: 'Échéances & alertes' }).click();
    await page.getByRole('button', { name: 'Consulter', exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Paramètres', exact: true }).click();
    await page.getByRole('button', { name: 'Personnaliser les paramètres' }).click();
    await page.getByLabel('Site par défaut').fill('Annexe test');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(calls.at(-1).site, 'Annexe test');
    await page.getByRole('tab', { name: 'Registre', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Entrée / sortie' }).first().click();
  await page.getByLabel('Type de mouvement').selectOption('sortie');
  await page.getByLabel('Motif / référence justificatif').fill('Distribution');
  await page.getByLabel('Bénéficiaire / service destinataire').fill('Accueil');
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(calls.at(-1).quantite, -1);
  await page.getByRole('button', { name: 'Paramétrage par défaut' }).click();
  await page.getByRole('button', { name: 'Appliquer les défauts' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(calls.at(-1).action, 'defaut');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Débordement horizontal mobile');
  await page.setViewportSize({ width: 1440, height: 1000 });
  modulesLicence = ['consommables'];
  await page.reload();
  await page.getByText('Ramette A4', { exact: true }).first().waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Modules de gestion' }).getByRole('link').count(), 1);
  const lecturesAvantRefus = lectures;
  for (const scenario of ['exclu', 'vide', 'bloque']) {
    modulesLicence = scenario === 'vide' ? [] : ['consommables'];
    licenceBloquee = scenario === 'bloque';
    await page.goto(new URL('/?module=' + (scenario === 'exclu' ? 'personnel' : 'consommables'), page.url()).href);
    await page.getByRole('alert').filter({ hasText: 'Ce module n’est pas inclus' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Paramétrage par défaut' }).count(), 0);
    assert.equal(lectures, lecturesAvantRefus, 'Aucune donnée métier chargée sans licence');
  }
  const avance = await require('./test-gestion-avancee-ui.cjs')(page, ui);
  return { avance, verified: ['trois modules', 'édition', 'alertes', 'paramètres', 'sortie de stock', 'défauts', 'mobile', 'navigation filtrée', 'licence exclue/vide/bloquée'], mutations: calls.length };
}
module.exports = function(sourceOrPage, ui) {
  if (typeof sourceOrPage !== 'string') return verifier(sourceOrPage, ui);
  if (this.resourcePath?.endsWith('.css')) {
    const names = [...sourceOrPage.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]);
    const css = sourceOrPage.replace(/:global\(([^)]+)\)|\.([a-zA-Z][\w-]*)/g, (match, global, local) => global || `.gestion_ui_${local}`);
    return `const style = document.createElement('style'); style.textContent = ${JSON.stringify(css)}; document.head.appendChild(style); export default ${JSON.stringify(Object.fromEntries(names.map(n => [n, 'gestion_ui_' + n])))};`;
  }
  return ts.transpileModule(sourceOrPage, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
};
async function lancer() {
  const webpack = require('webpack');
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-gestion-ui-'));
  fs.writeFileSync(path.join(directory, 'link.js'), 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }');
  fs.writeFileSync(path.join(directory, 'entry.tsx'), `import React from 'react'; import {createRoot} from 'react-dom/client'; import Page from ${JSON.stringify(path.join(root, 'app/pages/gestion/[module]/GestionModulePage.tsx'))}; const module = new URLSearchParams(location.search).get('module') || 'consommables'; createRoot(document.getElementById('root')).render(<Page module={module}/>);`);
  const compiler = webpack({ mode: 'development', devtool: false, entry: path.join(directory, 'entry.tsx'), output: { path: directory, filename: 'bundle.js' }, resolve: { extensions: ['.tsx', '.ts', '.js', '.json'], modules: [path.join(root, 'node_modules'), 'node_modules'], alias: { '@': root, 'next/link': path.join(directory, 'link.js') } }, module: { rules: [{ test: /\.(tsx?|css)$/, exclude: /node_modules/, use: [{ loader: __filename }] }] } });
  await new Promise((resolve, reject) => compiler.run((error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString({ all: false, errors: true }))) : resolve()));
  await new Promise(resolve => compiler.close(resolve));
  const server = http.createServer((req, res) => {
    if (req.url === '/bundle.js') { res.setHeader('Content-Type', 'application/javascript'); fs.createReadStream(path.join(directory, 'bundle.js')).pipe(res); }
    else if (req.url === '/bootstrap.css') { res.setHeader('Content-Type', 'text/css'); fs.createReadStream(path.join(root, 'node_modules/bootstrap/dist/css/bootstrap.min.css')).pipe(res); }
    else if (req.url.startsWith('/?') || req.url === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gestion — test isolé</title><link rel="stylesheet" href="/bootstrap.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>'); }
    else if (req.url.startsWith('/api/gestion/')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: [], total: 0, totalGlobal: 0, alertes: [] })); }
    else if (req.url === '/api/licence/status') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ modules: [], isBlocked: false })); }
    else if (req.url === '/favicon.ico') { res.statusCode = 204; res.end(); }
    else { res.statusCode = 404; res.end(); }
  });
  server.listen(0, '127.0.0.1', () => console.log(`UI_TEST_READY http://127.0.0.1:${server.address().port} ; composants réels, API simulées ; ${directory}`));
}
if (require.main === module) lancer().catch(e => { console.error(e); process.exitCode = 1; });
