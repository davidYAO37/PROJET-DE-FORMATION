const assert = require('node:assert/strict');

module.exports = async function verifier(page, ui) {
  const mutations = [];
  const dossiers = {
    personnel: { _id: 'sal-test', reference: 'SAL-TEST', designation: 'Salarié test avancé', statut: 'Actif', contrat: 'CDI', debut: '2020-01-01', soldeConges: 20, version: 0, processus: [] },
    parc_informatique: { _id: 'pc-test', reference: 'PC-TEST', designation: 'Ordinateur test avancé', statut: 'Disponible', version: 0, processus: [] },
    consommables: { _id: 'article-test', reference: 'RAM-TEST', designation: 'Ramette test avancé', statut: 'Actif', stock: 10, seuil: 2, unite: 'ramette', version: 0, conditionnements: [], processus: [] },
  };
  const baremes = [];
  const bulletins = [];
  let notifications = [];
  const documents = [];
  let regles = { joursOuvres: [1, 2, 3, 4, 5, 6], joursFeries: [], rappelsJours: [30, 15, 7, 0], delaiValidationJours: 3, emailActif: false, destinataires: [] };
  await page.route('**/api/licence/status', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ modules: Object.keys(dossiers), isBlocked: false }) }));
  await page.route('**/api/gestion/**', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const module = url.pathname.split('/')[3];
    const resource = url.pathname.split('/')[4];
    const dossier = dossiers[module];
    const post = req.method() === 'POST' ? req.headers()['content-type']?.startsWith('multipart/form-data') ? { action: 'deposer_document' } : req.postDataJSON() : null;
    if (post) mutations.push({ module, resource, ...post });
    let body;
    if (resource === 'processus') {
      if (post) {
        if (post.action === 'creer') dossier.processus.push({ id: 'workflow-' + mutations.length, type: post.type, statut: 'demande', donnees: post.data, creeLe: new Date().toISOString(), historique: [] });
        else dossier.processus.find(p => p.id === post.processusId).statut = post.action === 'prendre' ? 'en_cours' : 'approuve';
        dossier.version++;
      }
      body = { data: dossier, salaries: [dossiers.personnel], permissions: { gestion: true, validation: true, paie: true, documents: true } };
    } else if (resource === 'documents') {
      if (post?.action === 'deposer_document') documents.push({ _id: 'document-test', libelle: 'Document privé enregistré par le serveur', confidentialite: 'paie', archive: false, createdAt: new Date().toISOString(), taille: 128 });
      if (post?.action === 'archiver' || post?.action === 'restaurer') documents[0].archive = post.action === 'archiver';
      body = { data: documents.filter(d => url.searchParams.get('archives') === '1' || !d.archive), total: documents.length, peutDeposer: true, peutPaie: true };
    } else if (resource === 'paie') {
      if (post?.action === 'bareme') baremes.push({ ...post, _id: 'bareme-test', version: 0, statut: 'brouillon' });
      if (post?.action === 'modifier_bareme') Object.assign(baremes[0], { ...post, version: baremes[0].version + 1 });
      if (post?.action === 'approuver_bareme') { baremes[0].statut = 'valide'; baremes[0].version++; }
      if (post?.action === 'preparer') bulletins.push({ _id: 'bulletin-test', salarieId: 'sal-test', numero: 'PAIE-TEST', periode: post.periode, statut: 'brouillon', version: 0, salarie: { designation: dossiers.personnel.designation }, calcul: { brut: 300000, net: 241600, chargesPatronales: 40000, its: 39000 }, paiements: [], totalPaye: 0, historique: [] });
      if (post?.action === 'valider') { bulletins[0].statut = 'validee'; bulletins[0].version++; }
      if (post?.action === 'payer') { bulletins[0].statut = 'payee'; bulletins[0].totalPaye = post.montant; bulletins[0].paiements.push({ ...post, date: post.date }); bulletins[0].version++; }
      body = post && ['valider', 'payer'].includes(post.action) ? { data: bulletins[0] } : { data: bulletins, total: bulletins.length, baremes, sources: 'Sources de test', permissions: { paie_preparation: true, paie_validation: true, paie_paiement: true, paie_parametrage: true, personnel_documents: true } };
    } else if (resource === 'notifications') {
      if (post?.action === 'synchroniser') notifications = [{ _id: 'notif-test', titre: 'Échéance de test', message: 'Contrat à contrôler', etat: 'active', mailStatut: 'desactive', lusPar: [], createdAt: new Date().toISOString() }];
      if (post?.action === 'lire') notifications[0].lusPar.push('user-test');
      if (post?.action === 'reglages') regles = { ...regles, ...post };
      body = { data: notifications, total: notifications.length, regles, utilisateurId: 'user-test', peutGerer: true };
    } else body = { data: [dossier], total: 1, totalGlobal: 1, alertes: [], droits: { paie: module === 'personnel' }, parametres: { site: 'Site principal', categories: ['Administration'], devise: 'XOF', fuseau: 'Africa/Abidjan' } };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  const naviguer = async module => { await page.goto(new URL('/?module=' + module, page.url()).href); await page.getByText(dossiers[module].designation, { exact: true }).waitFor(); };
  await naviguer('consommables');
  await ui.snapshot();
  await page.getByRole('button', { name: 'Dossier & opérations' }).click();
  await page.getByRole('button', { name: '+ Conditionnement / conversion' }).click();
  await page.getByLabel('Nom (ex. carton, kilogramme)').fill('carton');
  await page.getByLabel('Nombre d’unités de base par conditionnement').fill('5');
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await page.getByRole('button', { name: 'Valider la conversion' }).click();
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await page.getByText('Approuvé', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await naviguer('parc_informatique');
  await page.getByRole('button', { name: 'Dossier & opérations' }).click();
  await page.getByRole('button', { name: '+ Incident informatique' }).click();
  await page.getByLabel('Description', { exact: false }).fill('Écran noir');
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await page.getByRole('button', { name: 'Prendre en charge', exact: true }).click();
  await page.getByLabel('Technicien / prestataire').fill('Technicien test');
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await page.getByText('En cours', { exact: true }).waitFor();
  await page.screenshot({ path: require('node:path').join(require('node:os').tmpdir(), 'gestion-parcours-detail.png') });
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await naviguer('personnel');
  await page.getByRole('tab', { name: 'Paie & bulletins' }).click();
  await page.getByRole('button', { name: 'Nouveau barème · proposition CI' }).click();
  for (const label of ['AT/MP notifié à l’établissement (%)', 'CMU par personne salarié (XOF)', 'CMU par personne employeur (XOF)', 'Autres taxes patronales agrégées (%)']) await page.getByLabel(label, { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Enregistrer le brouillon', exact: true }).click();
  await page.getByText('Barèmes disponibles (1)', { exact: true }).click();
  await page.getByRole('button', { name: 'Modifier le brouillon', exact: true }).click();
  await page.getByLabel('Sources, convention et vérifications effectuées', { exact: true }).fill('Sources modifiées et revérifiées dans le test');
  await page.getByRole('button', { name: 'Enregistrer le brouillon', exact: true }).click();
  await page.getByLabel(/J’ai vérifié les textes applicables/).check();
  await page.getByRole('button', { name: 'Approuver le barème', exact: true }).click();
  await page.getByRole('button', { name: 'Préparer un bulletin', exact: true }).click();
  await page.getByLabel('Salarié', { exact: true }).selectOption('sal-test');
  await page.getByLabel('Barème approuvé applicable au mois', { exact: true }).selectOption('bareme-test');
  await page.getByLabel('Salaire de base mensuel (XOF)', { exact: true }).fill('300000');
  await page.getByRole('button', { name: 'Calculer et enregistrer le brouillon' }).click();
  await page.getByRole('button', { name: 'Détails / actions' }).click();
  await page.getByRole('button', { name: 'Valider le bulletin' }).click();
  await page.getByRole('button', { name: 'Confirmer valider', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer un paiement', exact: true }).click();
  await page.getByLabel('reference', { exact: true }).fill('VIR-UI-001');
  await page.getByRole('button', { name: 'Confirmer payer', exact: true }).click();
  await page.getByRole('button', { name: 'Clôturer', exact: true }).waitFor();
  await page.getByLabel('Libellé du document').fill('Pièce jointe de test');
  await page.getByLabel('Fichier privé').setInputFiles({ name: 'piece.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await page.getByRole('button', { name: 'Déposer le document', exact: true }).click();
  await page.getByRole('cell', { name: /Document privé enregistré par le serveur/ }).waitFor();
  await page.getByRole('heading', { name: 'Documents privés & justificatifs' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: require('node:path').join(require('node:os').tmpdir(), 'gestion-paie-documents.png') });
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('tab', { name: 'Notifications & rappels' }).click();
  await page.getByRole('button', { name: 'Calculer les rappels maintenant' }).click();
  await page.getByRole('button', { name: 'Marquer comme lu' }).click();
  await page.getByText('Lu', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Configurer calendrier & emails' }).click();
  await page.getByLabel('Relance des validations après (jours)').fill('5');
  await page.getByRole('button', { name: 'Enregistrer les réglages' }).click();
  await page.getByRole('button', { name: 'Configurer calendrier & emails' }).waitFor();
  assert.ok(mutations.some(m => m.action === 'payer' && m.reference === 'VIR-UI-001'));
  assert.ok(mutations.some(m => m.action === 'reglages' && m.delaiValidationJours === 5));
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 1000 });
  return { parcours: true, paie: true, paiements: true, notifications: true, mutations: mutations.length };
};
