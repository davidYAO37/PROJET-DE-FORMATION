const path = require('path');
const APP = path.resolve(process.env.HOME, 'easy_medical');
const req = require('module').createRequire(path.join(APP, 'package.json'));
req('dotenv').config({ path: path.join(APP, '.env'), quiet: true });
const { MongoClient } = req('mongodb');
const J = 86400000;
const jour = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '—');
(async () => {
  const c = await MongoClient.connect(process.env.MONGO_URI);
  const dbs = (await c.db().admin().listDatabases()).databases.map((x) => x.name);
  for (const nom of dbs) {
    const db = c.db(nom);
    const cols = (await db.listCollections({}, { nameOnly: true }).toArray()).map((x) => x.name);
    if (!cols.includes('entreprises')) continue;
    const entreprises = await db.collection('entreprises').find().sort({ NomSociete: 1 }).toArray();
    console.log(`\n===== ${nom} : ${entreprises.length} entreprise(s)`);
    for (const e of entreprises) {
      const now = new Date(); now.setHours(0, 0, 0, 0);
      let etat, bloque = false;
      if (e.licenceStatus === 'resiliated') { etat = 'RÉSILIÉE'; bloque = true; }
      else if (e.licenceStatus === 'suspended' || e.statut === 'suspendue') { etat = 'SUSPENDUE'; bloque = true; }
      else if (e.licenceType === 'trial') {
        const fin = e.licenceEndDate ? new Date(e.licenceEndDate) : null;
        const j = fin ? Math.ceil((fin - now) / J) : null;
        etat = fin && now > fin ? `ESSAI EXPIRÉ (${-j}j)` : `essai${j !== null ? ` ${j}j restants` : ' (sans fin)'}`;
        if (fin && now > fin) bloque = true;
      } else {
        const due = e.maintenanceDueDate ? new Date(e.maintenanceDueDate) : null;
        const grace = e.gracePeriodDays ?? 15;
        if (e.maintenanceAccepted && due) {
          const jr = Math.ceil((due - now) / J);
          etat = jr >= 0 ? `payée, maintenance OK (dans ${jr}j)` : (Math.abs(jr) > grace ? `BLOQUÉE maintenance (retard ${-jr}j)` : `payée, maintenance en retard ${-jr}j (grâce)`);
          if (jr < -grace) bloque = true;
        } else if (e.maintenanceAccepted && !due) etat = 'payée, maintenance SANS date !';
        else etat = 'payée, sans maintenance';
      }
      const modules = (e.modules || []).length;
      console.log(` ${bloque ? '🔴' : '🟢'} ${e.NomSociete || e.nomSociete} [${e.dbName || e.mongoUri || '?'}]`);
      console.log(`    statut=${e.statut || 'active'} | type=${e.licenceType || '—'} | licenceStatus=${e.licenceStatus || '—'} | ${etat}`);
      console.log(`    essai: ${jour(e.licenceStartDate)}→${jour(e.licenceEndDate)} | achetée: ${jour(e.licensePurchasedAt)} | maintenance: acceptée=${!!e.maintenanceAccepted} échéance=${jour(e.maintenanceDueDate)} grâce=${e.gracePeriodDays ?? 15}j`);
      console.log(`    prix licence=${e.licencePrice ?? '—'} maintenance=${e.maintenancePrice ?? '—'} XOF | modules=${modules} | clé licence=${e.licenceKey ? 'oui' : 'NON'} | dateExpiration héritée=${jour(e.dateExpiration)}`);
    }
    // Commandes / paiements
    for (const col of ['licenceorders', 'licencehistories']) {
      if (cols.includes(col)) {
        const docs = await db.collection(col).find().sort({ createdAt: 1 }).toArray();
        console.log(`  ${col} (${docs.length}) :`);
        for (const o of docs) {
          console.log(`    ${jour(o.createdAt)} ${o.action || o.type || ''} ${o.status || ''} ${o.amount ?? o.price ?? ''} ${o.currency || ''} ent=${o.entrepriseId || ''} ${o.notes ? '«' + String(o.notes).slice(0, 60) + '»' : ''}`);
        }
      }
    }
  }
  await c.close();
})();
