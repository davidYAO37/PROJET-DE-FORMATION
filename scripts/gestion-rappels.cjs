const { setTimeout: attendre } = require('node:timers/promises');
require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });

async function cycle() {
  const secret = process.env.GESTION_CRON_SECRET;
  if (!secret || secret.length < 32) throw new Error('GESTION_CRON_SECRET doit contenir au moins 32 caractères.');
  const base = new URL(process.env.GESTION_BASE_URL || 'http://127.0.0.1:3000');
  if (base.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) throw new Error('HTTPS obligatoire hors serveur local.');
  let after = '';
  let total = 0;
  let echecs = 0;
  do {
    const url = new URL('/api/gestion/rappels/cron', base);
    if (after) url.searchParams.set('after', after);
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(290000), redirect: 'error' });
    if (!res.ok) throw new Error(`Le serveur de rappels répond HTTP ${res.status}.`);
    const data = await res.json();
    if (data.nextAfter === after && after) throw new Error('Curseur de pagination inchangé.');
    after = data.nextAfter || '';
    total += data.traites || 0;
    echecs += data.echecs || 0;
  } while (after);
  console.log(`${new Date().toISOString()} : ${total} entreprise(s) traitée(s), ${echecs} échec(s).`);
  if (echecs) throw new Error('Certaines entreprises n’ont pas pu être traitées. Elles seront reprises au prochain cycle.');
}
async function main() {
  const watch = process.argv.includes('--watch');
  do {
    try { await cycle(); } catch (e) { console.error(e.message); if (!watch) { process.exitCode = 1; return; } }
    if (watch) await attendre(3600000);
  } while (watch);
}
main().catch(() => { console.error('Arrêt du planificateur de rappels.'); process.exitCode = 1; });
