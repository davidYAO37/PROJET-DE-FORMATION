const mongoose = require('mongoose');
(async () => {
  await mongoose.connect('mongodb://localhost:27017/bd_esaymed');
  const db = mongoose.connection.db;
  const params = await db.collection('nfstraitements').distinct('NFS_parametres');
  console.log('NFS_parametres distincts:', params.length);
  params.forEach(p => console.log('-', p));
  const total = await db.collection('nfstraitements').countDocuments();
  console.log('Total documents :', total);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
