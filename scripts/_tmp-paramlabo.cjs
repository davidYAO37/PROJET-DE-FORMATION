const { MongoClient } = require('mongodb');
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
(async () => {
  const client = new MongoClient('mongodb://localhost:27017/');
  await client.connect();
  const db = client.db('bd_esaymed');
  const params = await db.collection('paramlabos').find({}).toArray();
  const kw = /globule|hemo|hematocrit|vgm|tcmh|ccmh|plaquett|neutro|lympho|monocyt|eosino|basoph|rdw|vpm|idp|lcr|lcc|aly|lic|nfs|numeration|formule|reticul|wbc|rbc|hgb|hct|mcv|mch|plt/i;
  const hits = params.filter(p => kw.test(p.Param_designation||'') || kw.test(p.ParamAbrege||''));
  console.log(`${hits.length} entrée(s) catalogue pertinentes (sur ${params.length}):`);
  hits.forEach(p => {
    console.log(`- "${p.Param_designation}" [${p.ParamAbrege||'-'}] unité=${p['UnitéParam']||'-'} | normale=${p.ValeurNormale||'-'} | H=${p.PlageMinMaxHomme||'-'} F=${p.PlageMinMaxFemme||'-'} Enf=${p.PlageMinMaxEnfant||'-'} Né=${p.PlageMinMaxNé||'-'}`);
  });
  await client.close();
})().catch(e => { console.error(e); process.exit(1); });
