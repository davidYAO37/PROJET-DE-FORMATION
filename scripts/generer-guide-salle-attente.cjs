// Génère le guide PDF « Système d'appel en salle d'attente ».
// Usage : node scripts/generer-guide-salle-attente.cjs
// Sortie : public/guide/salle_attente/guide-appel-patients.pdf
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');

const sortie = path.join(__dirname, '..', 'public', 'guide', 'salle_attente', 'guide-appel-patients.pdf');

const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<style>
  @page { size: A4; margin: 18mm 16mm 20mm 16mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1f2937; font-size: 10.5pt; line-height: 1.5; }
  h1 { color: #0b3a75; font-size: 24pt; margin: 0 0 4mm; }
  h2 { color: #0b3a75; font-size: 15pt; border-bottom: 2px solid #0d6efd; padding-bottom: 2mm; margin-top: 9mm; page-break-after: avoid; }
  h3 { color: #0d6efd; font-size: 12pt; margin: 5mm 0 2mm; page-break-after: avoid; }
  .couverture { height: 245mm; display: flex; flex-direction: column; justify-content: center; text-align: center; page-break-after: always; }
  .couverture .sous { font-size: 14pt; color: #475569; }
  .couverture .bandeau { margin: 12mm auto; width: 60%; border-top: 4px solid #0d6efd; }
  table { width: 100%; border-collapse: collapse; margin: 3mm 0; page-break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 2mm 2.5mm; vertical-align: top; text-align: left; }
  th { background: #e8f0fe; color: #0b3a75; }
  .note, .attention, .astuce { border-left: 4px solid; padding: 2.5mm 4mm; margin: 3mm 0; border-radius: 2mm; page-break-inside: avoid; }
  .note { border-color: #0d6efd; background: #eef4ff; }
  .attention { border-color: #dc3545; background: #fdecee; }
  .astuce { border-color: #198754; background: #eaf7ef; }
  ol li, ul li { margin-bottom: 1.2mm; }
  .chemin { font-family: Consolas, monospace; background: #f1f5f9; padding: 0 1.5mm; border-radius: 1mm; font-size: 9.5pt; }
  .btn { display: inline-block; background: #0d6efd; color: #fff; padding: 0 2mm; border-radius: 1mm; font-size: 9.5pt; }
  .ecran { background: #0b1220; color: #fff; text-align: center; padding: 6mm; border-radius: 3mm; margin: 3mm 0; page-break-inside: avoid; }
  .ecran .num { font-size: 34pt; font-weight: 800; }
  .ecran .nom { font-size: 15pt; }
  .ecran .poste { color: #fbbf24; font-size: 12pt; }
  .sommaire li { margin-bottom: 1mm; }
  .saut { page-break-before: always; }
</style></head><body>

<div class="couverture">
  <h1>Easy Medical</h1>
  <div class="sous">Guide de configuration et d'utilisation</div>
  <div class="bandeau"></div>
  <h1 style="font-size:28pt">Système d'appel<br>en salle d'attente</h1>
  <div class="sous" style="margin-top:8mm">Tickets · Appel des patients · Écrans TV · Annonce vocale</div>
  <div class="sous" style="margin-top:20mm;font-size:11pt">Accueil · Caisse · Médecin · Imagerie · Laboratoire · Biologiste</div>
</div>

<h2>Sommaire</h2>
<ol class="sommaire">
  <li>Présentation</li>
  <li>Activer le module (super-administrateur)</li>
  <li>Droits des utilisateurs</li>
  <li>Configurer les postes, les écrans et l'annonce (administrateur)</li>
  <li>Installer un écran TV</li>
  <li>Utilisation au quotidien, service par service</li>
  <li>Statuts et actions d'un ticket</li>
  <li>Exemple de parcours patient</li>
  <li>Questions fréquentes et dépannage</li>
  <li>Bonnes pratiques et confidentialité</li>
</ol>

<h2>1. Présentation</h2>
<p>Le système d'appel permet d'appeler les patients présents en salle d'attente depuis chaque service, et d'afficher l'appel sur un ou plusieurs écrans TV, accompagné d'un carillon et d'une annonce vocale.</p>
<ul>
  <li><strong>Un ticket par patient et par jour</strong>. Le numéro affiché est le <strong>code prestation</strong> de l'acte source (ex. « JK012 », déjà remis au patient à l'accueil) ; à défaut, un numéro de série journalier (001, 002…).</li>
  <li><strong>Le patient garde le même numéro</strong> d'un service à l'autre (caisse, puis médecin, puis laboratoire…).</li>
  <li>L'écran affiche le <strong>numéro du ticket et le nom complet</strong> du patient, ainsi que le poste où il doit se présenter.</li>
  <li>Un établissement peut utiliser <strong>un seul écran</strong> pour tous les services, ou <strong>plusieurs écrans</strong> (un par service ou par salle).</li>
</ul>
<div class="ecran">
  <div style="color:#38bdf8;font-size:10pt;letter-spacing:2px">NUMÉRO APPELÉ</div>
  <div class="num">JK012</div>
  <div class="nom">KOUASSI Jean</div>
  <div class="poste">Caisse 1</div>
</div>
<p style="text-align:center;color:#64748b;font-size:9pt">Exemple d'affichage sur l'écran TV — annonce par défaut : « Ticket J, K, douze, veuillez vous présenter à la caisse 1. » (lettres épelées, chiffres lus en nombre)</p>

<h2>2. Activer le module (super-administrateur)</h2>
<p>Le système d'appel est un module de licence. Tant qu'il n'est pas activé pour l'établissement, aucun menu ni bouton d'appel n'apparaît, pour personne (administrateur compris).</p>
<ol>
  <li>Se connecter en <strong>super-administrateur</strong>.</li>
  <li>Ouvrir <span class="chemin">Paramètres › Gestion des licences</span> (<span class="chemin">/dashboard/parametres/licences</span>).</li>
  <li>Sur la ligne de l'établissement, cliquer sur <span class="btn">Modules</span> (licence payée) — ou cocher le module lors de la création d'une licence d'essai ou d'un achat.</li>
  <li>Cocher <strong>« Salle d'attente / Appel patients »</strong>, puis enregistrer.</li>
</ol>
<div class="attention"><strong>Important :</strong> le module doit être <strong>coché explicitement</strong>. Une entreprise dont la liste de modules est vide (anciennes entreprises « tout autorisé ») n'a <strong>pas</strong> accès au système d'appel tant que le module n'est pas coché.</div>
<div class="note">Les utilisateurs doivent se déconnecter/reconnecter ou recharger la page pour voir apparaître les nouveaux menus.</div>

<h2>3. Droits des utilisateurs</h2>
<p>Chaque utilisateur ne peut appeler que les patients présents dans la file de <strong>son service</strong>.</p>
<table>
  <tr><th>Profil</th><th>File(s) accessible(s)</th><th>Peut créer des tickets</th><th>Paramétrage</th></tr>
  <tr><td>Administrateur</td><td>Toutes</td><td>Oui</td><td>Oui</td></tr>
  <tr><td>Accueil</td><td>Accueil</td><td>Oui</td><td>Non</td></tr>
  <tr><td>Caisse</td><td>Caisse</td><td>Oui</td><td>Non</td></tr>
  <tr><td>Accueil-caisse</td><td>Accueil et Caisse</td><td>Oui</td><td>Non</td></tr>
  <tr><td>Médecin</td><td>Consultation médecin</td><td>Non</td><td>Non</td></tr>
  <tr><td>Radiologue</td><td>Imagerie</td><td>Non</td><td>Non</td></tr>
  <tr><td>Technicien labo</td><td>Laboratoire</td><td>Non</td><td>Non</td></tr>
  <tr><td>Biologiste</td><td>Biologiste</td><td>Non</td><td>Non</td></tr>
</table>
<div class="note">Les services d'un utilisateur se règlent comme d'habitude dans ses <strong>permissions personnalisées</strong> : un utilisateur à qui l'on accorde un service supplémentaire peut aussi appeler dans la file de ce service. L'annulation d'un ticket est réservée à l'accueil, à la caisse et à l'administrateur.</div>

<h2 class="saut">4. Configurer les postes, les écrans et l'annonce (administrateur)</h2>
<p>Menu de l'administrateur : <span class="chemin">Écrans &amp; postes d'appel</span> (<span class="chemin">/dashboard/parametres/salle-attente</span>). La page comporte trois blocs.</p>
<h3>4.0 Paramétrage par défaut</h3>
<p>À la première ouverture, l'établissement reçoit automatiquement une configuration prête à l'emploi, que vous pouvez renommer, compléter ou supprimer :</p>
<table>
  <tr><th>Postes par défaut</th><th>Écrans par défaut</th></tr>
  <tr><td>Accueil 1 (Accueil) · Caisse 1 (Caisse) · Bureau 1 et Bureau 2 (Consultation médecin) · Salle d'imagerie (Imagerie) · Salle de prélèvement (Laboratoire) · Retrait des résultats (Biologiste)</td>
      <td><strong>Écran principal</strong> : tous les services, <strong>actif</strong>.<br>Accueil / Caisse, Consultations, Laboratoire (Laboratoire + Biologiste), Imagerie : créés <strong>inactifs</strong>, à activer si vous avez des salles d'attente séparées.</td></tr>
</table>
<p>Le bouton <span class="btn">Paramétrage par défaut</span> (en haut de la page) ajoute à tout moment les postes et écrans par défaut <strong>manquants</strong>, sans modifier ni supprimer ceux qui existent, et sans toucher aux liens d'écran déjà générés.</p>
<div class="astuce"><strong>Démarrage rapide :</strong> générez le lien de l'« Écran principal », ouvrez-le sur la TV, et le système est opérationnel. Ajustez ensuite les postes (ex. ajouter « Caisse 2 », « Bureau 3 ») selon votre organisation.</div>

<h3>4.1 Postes d'appel</h3>
<p>Un poste est l'endroit où le patient doit se présenter : « Bureau 3 », « Caisse 1 », « Salle de prélèvement », « Échographie »… Il est annoncé sur l'écran et par la voix.</p>
<ol>
  <li>Dans le bloc <strong>Postes d'appel</strong>, cliquer sur <span class="btn">Ajouter</span> : une ligne vide apparaît.</li>
  <li>Choisir le <strong>Service</strong> du poste (Accueil, Caisse, Consultation médecin, Imagerie, Laboratoire, Biologiste).</li>
  <li>Saisir le <strong>Libellé du poste</strong> (obligatoire, 100 caractères maximum).</li>
  <li><strong>Cliquer en dehors du champ</strong> : le poste est enregistré et le message « Réglages enregistrés » s'affiche.</li>
</ol>
<p>Pour supprimer un poste, cliquer sur l'icône corbeille de sa ligne.</p>
<div class="astuce"><strong>Sans poste configuré</strong> pour un service, les appels de ce service affichent simplement le nom du service (ex. « Caisse »). Créez un poste par guichet ou bureau pour guider précisément les patients.</div>

<h3>4.2 Écrans TV</h3>
<ol>
  <li>Dans le bloc <strong>Écrans TV</strong>, cliquer sur <span class="btn">Ajouter</span>.</li>
  <li>Donner un <strong>nom</strong> à l'écran (ex. « Hall d'accueil », « Laboratoire »), puis cliquer en dehors du champ.</li>
  <li>Cocher les <strong>services affichés</strong> par cet écran. <strong>Aucune case cochée = tous les services</strong> (écran unique de l'établissement).</li>
  <li>Laisser l'interrupteur <strong>Actif</strong> allumé (l'éteindre coupe immédiatement l'écran).</li>
  <li>Cliquer sur <span class="btn">Générer le lien</span>, puis <strong>copier le lien affiché</strong>.</li>
</ol>
<div class="attention"><strong>Le lien n'est affiché qu'une seule fois.</strong> Conservez-le pour le saisir sur la TV. S'il est perdu ou diffusé par erreur, cliquez sur <strong>Régénérer le lien</strong> : l'ancien lien cesse immédiatement de fonctionner.</div>
<table>
  <tr><th>Organisation</th><th>Configuration conseillée</th></tr>
  <tr><td>Petite clinique, une seule salle d'attente</td><td>Un écran « Hall », aucun service coché.</td></tr>
  <tr><td>Salles d'attente séparées</td><td>Un écran par salle : « Accueil / Caisse » (Accueil + Caisse), « Consultations » (Consultation médecin), « Laboratoire » (Laboratoire + Biologiste), « Imagerie » (Imagerie).</td></tr>
</table>

<h3>4.3 Annonce vocale</h3>
<p><strong>Où jouer l'annonce ?</strong> L'administrateur choisit l'un des trois modes :</p>
<table>
  <tr><th>Mode</th><th>Fonctionnement</th><th>Quand le choisir</th></tr>
  <tr><td>Écrans TV</td><td>Le carillon et la voix sortent des haut-parleurs des écrans TV.</td><td>Établissement équipé d'écrans en salle d'attente.</td></tr>
  <tr><td>PC de l'agent (haut-parleurs locaux)</td><td>Le carillon et la voix sortent des haut-parleurs de l'ordinateur qui clique sur « Appeler ». Aucun écran n'est nécessaire. Les écrans éventuels affichent l'appel <strong>sans le son</strong>.</td><td>Pas d'écran TV, ou guichets proches de la salle d'attente.</td></tr>
  <tr><td>Écrans TV et PC de l'agent</td><td>L'annonce est jouée sur les deux.</td><td>Grande salle d'attente et agents éloignés de l'écran.</td></tr>
</table>
<ul>
  <li><strong>Annonce vocale</strong> : active ou coupe la lecture du message par l'écran.</li>
  <li><strong>Carillon avant l'annonce</strong> : joue un « ding-dong » avant le message.</li>
  <li><strong>Répétitions (1 à 3)</strong> : nombre de fois où le message est répété (2 par défaut).</li>
  <li><strong>Voix</strong> : Automatique (voix par défaut de l'appareil), Femme ou Homme. La voix exacte dépend des voix françaises installées sur l'appareil ; s'il n'y en a pas du genre demandé, la voix par défaut est utilisée (la TV peut avoir d'autres voix que le PC de réglage).</li>
  <li><strong>Vitesse</strong> : de « Très lente » à « Très rapide » (« Normale » par défaut).</li>
  <li><strong>Volume</strong> : de 25 % à 100 % du volume de l'appareil.</li>
  <li><strong>Éléments lus</strong> : ce que la voix prononce — le code (n° du reçu), le nom complet du patient et/ou le poste (« veuillez vous présenter à la caisse 1 », « au bureau 2 », « à l'accueil 1 » : l'article est ajouté automatiquement selon le libellé du poste ; un libellé qui commence déjà par « à »/« au » est lu tel quel). Au moins un élément est obligatoire. <em>Confidentialité : si le nom est coché, il sera prononcé à voix haute dans la salle d'attente.</em></li>
  <li><strong>Texte d'introduction</strong> : mot prononcé avant le code (« Ticket » par défaut, 30 caractères maximum).</li>
  <li><strong>🔊 Tester la voix</strong> : joue un appel d'exemple sur le poste avec les réglages choisis, et indique la voix réellement utilisée sur ce poste.</li>
</ul>
<p>Exemple d'annonce par défaut : « Ticket A, quatre mille sept cent quatre-vingt-neuf, veuillez vous présenter à la caisse 1. »</p>
<p>Ces réglages s'appliquent à tous les écrans de l'établissement et sont pris en compte en quelques secondes.</p>

<h2 class="saut">5. Installer un écran TV</h2>
<p>Matériel : une TV ou un moniteur relié à un PC, un mini-PC, une box ou une Smart TV disposant d'un navigateur récent (Google Chrome ou Microsoft Edge recommandés), connecté au réseau ayant accès à Easy Medical, avec haut-parleurs.</p>
<ol>
  <li>Ouvrir le navigateur sur la TV et <strong>coller le lien complet</strong> généré à l'étape 4.2 (il se termine par <span class="chemin">/ecran-attente#t=…</span>). Aucune connexion utilisateur n'est nécessaire.</li>
  <li>Passer en <strong>plein écran</strong> (touche <strong>F11</strong>).</li>
  <li>Cliquer une fois sur le bouton <span class="btn">🔊 Activer le son</span> en bas à droite. <em>Les navigateurs exigent ce clic pour autoriser le son.</em></li>
  <li>Vérifier depuis un poste : appeler un patient de test, l'écran doit afficher l'appel en moins de 3 secondes et l'annoncer.</li>
</ol>
<div class="note">L'écran affiche en grand le dernier appel (numéro, nom complet, poste) avec un clignotement, la liste des derniers appels, l'heure et le nombre de patients en attente par service. Les appels déjà présents à l'ouverture de la page ne sont pas ré-annoncés.</div>
<div class="astuce"><strong>Conseils :</strong> désactiver la mise en veille de la TV/du PC ; ajouter le lien en favori ou en page de démarrage ; après chaque redémarrage du navigateur, recliquer sur « Activer le son » ; régler le volume du système. La qualité de la voix dépend de la voix française installée sur l'appareil (Windows : Paramètres › Heure et langue › Voix).</div>

<h2 class="saut">6. Utilisation au quotidien, service par service</h2>

<h3>6.1 Choisir son poste d'appel</h3>
<p>Au-dessus de chaque liste comportant des boutons d'appel, une liste déroulante permet de choisir <strong>son poste</strong> (ex. « Caisse 2 »). Le choix est mémorisé sur l'ordinateur : il n'est à faire qu'une fois par poste de travail. Elle n'apparaît que si des postes ont été configurés pour le service.</p>

<h3>6.2 Le bouton Appeler dans les listes</h3>
<table>
  <tr><th>Affichage</th><th>Signification</th></tr>
  <tr><td><span class="btn">Appeler</span></td><td>Le patient n'a pas encore été appelé dans ce service. Un clic crée son ticket si besoin et l'appelle.</td></tr>
  <tr><td>Badge <strong>JK012 · 10:42 · 2× · Caisse 1</strong> + <span class="btn">Rappeler</span></td><td>Patient appelé (numéro, heure du dernier appel, nombre d'appels, poste). « Rappeler » relance l'annonce.</td></tr>
  <tr><td>Badge vert, sans bouton</td><td>Patient déjà pris en charge dans ce service.</td></tr>
</table>
<div class="note">Un rappel n'est possible que <strong>10 secondes</strong> après l'appel précédent, pour éviter les doubles annonces.</div>

<h3>6.3 Accueil</h3>
<ul>
  <li><strong>Salle d'attente du jour</strong> (fenêtre habituelle) : bouton <span class="btn">Appeler</span> puis <span class="btn">Rappeler</span> sur chaque consultation, avec le choix du poste en haut de la fenêtre. Une fois les constantes enregistrées, le patient repasse automatiquement dans la file de son médecin, avec le même numéro.</li>
  <li><strong>Salle d'attente du jour</strong> : bouton <span class="btn">🎫 Ticket</span> sur chaque consultation. Il attribue le numéro du patient, c'est-à-dire son code prestation (affiché « Ticket JK012 »), et le place dans la file du médecin concerné. C'est le même code que sur la fiche de consultation.</li>
  <li>Menu <span class="chemin">Appel patients</span> : file de l'accueil, bouton <span class="btn">Nouveau ticket</span> (nom complet obligatoire, code dossier et code prestation facultatifs, service de destination, médecin éventuel), et toutes les actions (Appeler, Présent, Orienter…).</li>
</ul>

<h3>6.4 Caisse</h3>
<ul>
  <li><span class="chemin">Factures en attente</span> : bouton <span class="btn">Appeler</span> sur chaque ligne (consultation, prestation, pharmacie). Le patient est appelé au poste de caisse choisi.</li>
  <li>L'encaissement se fait ensuite exactement comme avant.</li>
  <li>Menu <span class="chemin">Appel patients</span> : file de la caisse et création de tickets.</li>
</ul>

<h3>6.5 Médecin</h3>
<ul>
  <li>Menu <span class="chemin">Appel patients</span> : file « Consultation médecin ». Par défaut, le médecin voit <strong>ses</strong> patients et ceux sans médecin attribué ; le filtre « Médecin » permet de choisir « Tous ».</li>
  <li>Cliquer <span class="btn">Appeler</span>, puis <strong>Présent</strong> quand le patient entre, et <strong>Terminer</strong> ou <strong>Orienter</strong> (vers le laboratoire, l'imagerie, la caisse…) à la fin de la consultation.</li>
</ul>

<h3>6.6 Laboratoire</h3>
<ul>
  <li><span class="chemin">Tableau de bord › Liste des examens à réceptionner</span> : bouton <span class="btn">Appeler</span> à côté du bouton « Réceptionner ». Appelez le patient au poste de prélèvement, puis réceptionnez normalement.</li>
  <li>Menu <span class="chemin">Appel patients</span> : file du laboratoire.</li>
</ul>

<h3>6.7 Biologiste (retrait des résultats)</h3>
<ul>
  <li><span class="chemin">Liste Examens Validés</span> / <span class="chemin">Résultats Validés</span> : bouton <span class="btn">Appeler</span> sur les résultats <strong>non encore remis</strong>. Appelez le patient venu retirer ses résultats, puis enregistrez la <strong>Remise</strong> comme d'habitude.</li>
  <li>Menu <span class="chemin">Appel patients</span> : file du biologiste.</li>
</ul>

<h3>6.8 Infirmerie</h3>
<p>Fenêtre <span class="chemin">Salle d'attente du jour</span> du menu infirmier : bouton <span class="btn">Appeler</span> pour faire venir le patient à la prise des constantes (poste par défaut « Salle de soins »). Après l'enregistrement des constantes, le patient repasse automatiquement dans la file de son médecin.</p>

<h3>6.8 bis Imagerie</h3>
<p>Menu <span class="chemin">Appel patients</span> : file « Imagerie ». Les patients y arrivent lorsqu'un autre service les <strong>oriente</strong> vers l'imagerie.</p>

<h3>6.9 Administrateur</h3>
<p>Menu <span class="chemin">Appel patients</span> (<span class="chemin">/dashboard/salle-attente</span>) : vue de toutes les files par onglets, création de tickets et toutes les actions.</p>

<h2 class="saut">7. Statuts et actions d'un ticket</h2>
<table>
  <tr><th>Statut</th><th>Signification</th><th>Actions possibles</th></tr>
  <tr><td>En attente</td><td>Le patient attend dans la file du service.</td><td>Appeler, Absent, Orienter, Annuler</td></tr>
  <tr><td>Appelé</td><td>Le patient a été appelé (affiché et annoncé).</td><td>Rappeler, Présent, Absent, Orienter, Terminer</td></tr>
  <tr><td>En service</td><td>Le patient est pris en charge.</td><td>Orienter, Terminer</td></tr>
  <tr><td>Absent</td><td>Le patient ne s'est pas présenté.</td><td>Appeler, Remettre (en attente), Orienter, Annuler</td></tr>
  <tr><td>Terminé</td><td>Passage terminé dans le service.</td><td>Peut être de nouveau appelé par un autre service le même jour.</td></tr>
  <tr><td>Annulé</td><td>Ticket annulé (accueil, caisse ou administrateur).</td><td>Aucune</td></tr>
</table>
<ul>
  <li><strong>Orienter</strong> : envoie le patient dans la file d'un autre service (et, pour la consultation, chez un médecin précis), <strong>en conservant son numéro</strong>.</li>
  <li>Si deux personnes agissent en même temps sur le même ticket, la seconde reçoit un message « Le ticket a changé… » et la liste se recharge : il suffit de refaire l'action si elle est toujours nécessaire.</li>
  <li>Les files se mettent à jour automatiquement toutes les 5 secondes.</li>
</ul>

<h2>8. Exemple de parcours patient</h2>
<ol>
  <li><strong>Accueil</strong> : enregistrement de la consultation, clic sur <span class="btn">🎫 Ticket</span> → le patient reçoit le numéro <strong>JK012</strong> (son code prestation).</li>
  <li><strong>Caisse</strong> : dans « Factures en attente », clic sur <span class="btn">Appeler</span> → écran : « JK012 — KOUASSI Jean — Caisse 1 ». Encaissement.</li>
  <li><strong>Médecin</strong> : dans « Appel patients », <span class="btn">Appeler</span> → « JK012 — Bureau 3 », puis Présent. À la fin : Orienter vers Laboratoire.</li>
  <li><strong>Laboratoire</strong> : dans « Examens à réceptionner », <span class="btn">Appeler</span> → « JK012 — Prélèvement 1 », puis Réceptionner.</li>
  <li><strong>Biologiste</strong> (plus tard dans la journée) : dans « Examens validés », <span class="btn">Appeler</span> → « JK012 — Retrait des résultats », puis Remise.</li>
</ol>

<h2 class="saut">9. Questions fréquentes et dépannage</h2>
<table>
  <tr><th>Problème</th><th>Cause / solution</th></tr>
  <tr><td>Le menu « Appel patients » ou les boutons Appeler n'apparaissent pas.</td><td>Le module n'est pas coché dans la licence (voir §2), la licence est bloquée, ou la page n'a pas été rechargée. Vérifier aussi que l'utilisateur a bien le service concerné.</td></tr>
  <tr><td>« Module salle d'attente non inclus dans la licence. »</td><td>Faire cocher « Salle d'attente / Appel patients » par le super-administrateur.</td></tr>
  <tr><td>« Service non autorisé. »</td><td>L'utilisateur tente d'agir sur la file d'un autre service. Orienter le patient vers le bon service ou ajuster les permissions de l'utilisateur.</td></tr>
  <tr><td>« Libellé de poste invalide. »</td><td>Le libellé est vide ou dépasse 100 caractères. Saisir un libellé puis cliquer en dehors du champ.</td></tr>
  <tr><td>« Poste inconnu pour le service… »</td><td>Le poste mémorisé sur l'ordinateur a été supprimé ou renommé. Choisir à nouveau son poste dans la liste déroulante.</td></tr>
  <tr><td>« Patient déjà appelé il y a moins de 10 secondes. »</td><td>Protection contre les doubles clics : patienter quelques secondes avant de rappeler.</td></tr>
  <tr><td>L'écran affiche « Jeton d'écran invalide ou révoqué ».</td><td>Le lien a été régénéré, l'écran a été désactivé ou supprimé, ou le lien est incomplet. Régénérer le lien (§4.2) et le recoller sur la TV.</td></tr>
  <tr><td>L'écran affiche les appels mais reste muet.</td><td>Cliquer sur « Activer le son » ; vérifier que l'annonce vocale est activée (§4.3), le volume de l'appareil et la présence d'une voix française.</td></tr>
  <tr><td>Un appel n'apparaît pas sur un écran.</td><td>L'écran n'affiche pas ce service : cocher le service dans la configuration de l'écran, ou ne cocher aucun service pour tout afficher.</td></tr>
  <tr><td>« Ce ticket a été annulé pour aujourd'hui. »</td><td>Le ticket a été annulé. Créer un nouveau ticket depuis l'accueil ou la caisse.</td></tr>
</table>

<h2>10. Bonnes pratiques et confidentialité</h2>
<ul>
  <li>L'écran affiche le <strong>nom complet</strong> des patients : placez-le dans la salle d'attente, pas dans un lieu public extérieur.</li>
  <li>Le lien d'un écran donne accès aux derniers appels : ne le transmettez pas, ne le publiez pas ; régénérez-le en cas de doute ou de changement de matériel.</li>
  <li>Désactivez (interrupteur « Actif ») un écran inutilisé plutôt que de laisser son lien en circulation.</li>
  <li>Marquez « Absent » un patient qui ne répond pas après plusieurs appels, puis « Remettre » s'il revient.</li>
  <li>Utilisez « Orienter » plutôt que de créer un nouveau ticket : le patient garde son numéro toute la journée.</li>
</ul>
</body></html>`;

(async () => {
  fs.mkdirSync(path.dirname(sortie), { recursive: true });
  const navigateur = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await navigateur.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({
      path: sortie,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: '<div style="font-size:8pt;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between"><span>Easy Medical — Guide du système d\'appel en salle d\'attente</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
      margin: { top: '18mm', bottom: '20mm', left: '16mm', right: '16mm' },
    });
  } finally {
    await navigateur.close();
  }
  console.log('Guide généré :', sortie);
})().catch((e) => { console.error(e); process.exit(1); });
