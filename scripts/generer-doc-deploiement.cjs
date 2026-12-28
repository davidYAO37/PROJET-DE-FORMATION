#!/usr/bin/env node
/**
 * generer-doc-deploiement.cjs — Genere le guide PDF d'exploitation Easy Medical.
 * Usage : node scripts/generer-doc-deploiement.cjs [chemin-sortie.pdf]
 */
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const SORTIE = process.argv[2] || path.join(process.env.USERPROFILE || ".", "Desktop", "GUIDE-EXPLOITATION-EASY-MEDICAL.pdf");

const doc = new PDFDocument({ size: "A4", margins: { top: 55, bottom: 55, left: 55, right: 55 } });
doc.pipe(fs.createWriteStream(SORTIE));

const C = { titre: "#1a5276", h1: "#154360", h2: "#1f618d", texte: "#212121", code: "#1e1e1e", codeBg: "#f2f3f4", note: "#7d6608", noteBg: "#fef9e7", gris: "#707b7c" };
const LARGEUR = doc.page.width - 110;
let yTitre = 0;

function saut(cond = 60) { if (doc.y > doc.page.height - cond) doc.addPage(); }
function h1(t) { doc.addPage(); yTitre = doc.y; doc.font("Helvetica-Bold").fontSize(20).fillColor(C.h1).text(t); doc.moveDown(0.6); }
function h2(t) { saut(50); doc.moveDown(0.5); doc.font("Helvetica-Bold").fontSize(13.5).fillColor(C.h2).text(t); doc.moveDown(0.3); }
function p(t, opt = {}) { doc.font("Helvetica").fontSize(10.5).fillColor(C.texte).text(t, { lineGap: 3, ...opt }); doc.moveDown(0.25); }
function liste(items) { for (const i of items) { saut(30); doc.font("Helvetica").fontSize(10.5).fillColor(C.texte).text(`•  ${i}`, { indent: 12, lineGap: 3 }); } doc.moveDown(0.3); }
function code(lignes) {
  const txt = Array.isArray(lignes) ? lignes.join("\n") : lignes;
  const h = doc.heightOfString(txt, { width: LARGEUR - 20 }) + 14;
  saut(h + 20);
  const y = doc.y;
  doc.roundedRect(55, y, LARGEUR, h, 4).fill(C.codeBg);
  doc.font("Courier").fontSize(9).fillColor(C.code).text(txt, 65, y + 7, { width: LARGEUR - 20, lineGap: 1.5 });
  doc.y = y + h + 6; doc.x = 55;
  doc.moveDown(0.3);
}
function note(t) {
  const h = doc.heightOfString(t, { width: LARGEUR - 24 }) + 16;
  saut(h + 20);
  const y = doc.y;
  doc.roundedRect(55, y, LARGEUR, h, 4).fill(C.noteBg);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(C.note).text("À SAVOIR — " + t, 67, y + 8, { width: LARGEUR - 24, lineGap: 2 });
  doc.y = y + h + 6; doc.x = 55;
  doc.moveDown(0.3);
}
function tableau(lignes, largeurs) {
  for (const [i, ligne] of lignes.entries()) {
    saut(26);
    const y = doc.y;
    if (i === 0) doc.rect(55, y, LARGEUR, 18).fill("#eaf2f8");
    doc.y = y;
    let x = 57;
    ligne.forEach((cell, j) => {
      doc.font(i === 0 ? "Helvetica-Bold" : "Helvetica").fontSize(9.5).fillColor(C.texte)
        .text(cell, x, y + 4, { width: largeurs[j] - 8, lineBreak: false, ellipsis: true });
      x += largeurs[j];
    });
    doc.y = y + 20; doc.x = 55;
    doc.moveTo(55, doc.y).lineTo(55 + LARGEUR, doc.y).strokeColor("#d5dbdb").lineWidth(0.5).stroke();
  }
  doc.moveDown(0.4);
}

/* ============ PAGE DE GARDE ============ */
doc.fontSize(26).fillColor(C.titre).font("Helvetica-Bold").text("Easy Medical", { align: "center" });
doc.moveDown(0.3);
doc.fontSize(16).fillColor(C.h2).text("Guide d'exploitation du serveur", { align: "center" });
doc.fontSize(12).fillColor(C.gris).text("Configuration, mises à jour, sauvegardes — pour débutant", { align: "center" });
doc.moveDown(3);
doc.fontSize(11).fillColor(C.texte).font("Helvetica").text(
  "Ce document explique, étape par étape, tout ce qu'il faut savoir pour administrer le serveur de production Easy Medical : s'y connecter, déployer une mise à jour, vérifier les sauvegardes, et réagir en cas de problème.",
  { align: "center", width: 420, align: "center" }
);
doc.moveDown(2.5);
doc.fontSize(10).fillColor(C.gris).text(`Serveur : VPS OVH 148.113.36.159  |  Ubuntu 26.04  |  6 vCPU / 12 Go / 96 Go`, { align: "center" });
doc.text(`Domaines : medical-easy.com + easy-kiosque.com`, { align: "center" });
doc.text(`Version du document : ${new Date().toLocaleDateString("fr-FR")}`, { align: "center" });

/* ============ 1. ARCHITECTURE ============ */
h1("1. Comment c'est fait (vue d'ensemble)");
p("Tout tourne sur UN serveur (le VPS OVH). Voici les morceaux et leur rôle :");
tableau(
  [
    ["Composant", "Rôle", "Où"],
    ["Next.js easy_medical", "L'application principale", "pm2 'easy-medical', port 3000"],
    ["Next.js easy-kiosque", "L'application kiosque", "pm2 'easy-kiosque', port 3002"],
    ["Worker rappels", "Tâches planifiées (emails, alertes)", "pm2 'rappels'"],
    ["Caddy", "Porte d'entrée HTTPS (certificats auto)", "service caddy, ports 80/443"],
    ["MongoDB 8.0", "La base de données", "service mongod, port 27017 (local)"],
    ["pm2", "Garde les applis allumées + démarrage auto", "commande pm2"],
    ["ufw", "Pare-feu : n'ouvre que 22, 80, 443", "commande ufw"],
  ],
  [130, 220, 135]
);
p("Schéma du trajet d'une requête :");
code([
  "navigateur du client",
  "   --> https://medical-easy.com (port 443, chiffré)",
  "   --> Caddy (certificat Let's Encrypt)",
  "   --> Next.js sur 127.0.0.1:3000 (pm2 easy-medical)",
  "   --> MongoDB 127.0.0.1:27017 (base du tenant)",
].join("\n"));
note("MongoDB n'écoute que sur 127.0.0.1 : personne ne peut s'y connecter depuis Internet. Seules les applications du serveur y accèdent.");

h2("Les bases de données");
p("Chaque entreprise (tenant) a sa propre base. La base bd_esaymed est la « base maître » : elle contient la liste des entreprises, les licences et les utilisateurs super-admin.");
tableau(
  [
    ["Base", "Contenu"],
    ["bd_esaymed", "Base maître : entreprises, licences, plans, super-admins"],
    ["bd_easy_medical", "Tenant"],
    ["bd_cmilla", "Tenant"],
    ["bd_smandre_fourche", "Tenant"],
    ["bd_colombe_adzope", "Tenant"],
    ["bd_cmbirayapk18", "Tenant"],
    ["bdd_easy_kiosque", "Données du kiosque"],
  ],
  [160, 325]
);

/* ============ 2. SE CONNECTER ============ */
h1("2. Se connecter au serveur (SSH)");
h2("Ouvrir un terminal sur Windows");
liste([
  "Touche Windows + R -> tapez cmd -> Entrée (une fenêtre noire s'ouvre).",
  "Ou : menu Démarrer -> tapez « terminal » ou « powershell » -> Entrée.",
]);
h2("Se connecter");
code("ssh ubuntu@148.113.36.159");
liste([
  "Le mot de passe vous est demandé : tapez-le (RIEN ne s'affiche pendant la frappe — c'est normal, c'est une protection).",
  "Depuis le PC du développeur, une clé SSH est déjà installée : la connexion se fait sans mot de passe.",
  "Pour quitter le serveur : tapez exit.",
]);
h2("Premiers repères une fois connecté");
code([
  "ls                      # voir les dossiers",
  "cd ~/easy_medical       # aller dans le dossier de l'app principale",
  "cd ~/easy-kiosque       # aller dans le dossier du kiosque",
  "pm2 list                # voir les applications qui tournent",
  "df -h                   # espace disque restant",
  "free -h                 # mémoire disponible",
].join("\n"));

/* ============ 3. METTRE A JOUR ============ */
h1("3. Faire une mise à jour (déploiement)");
p("Le principe : on développe et on teste sur le PC, puis un script envoie le code au serveur, le compile et redémarre l'application.");
h2("Pas à pas");
liste([
  "1. Modifiez le code sur le PC comme d'habitude.",
  "2. Testez en local : npm run dev puis vérifiez dans le navigateur.",
  "3. Quand c'est bon, lancez le script de déploiement :",
]);
code([
  ":: pour l'application principale (medical-easy.com)",
  "scripts\\deploy-vps.bat",
  "",
  ":: pour le kiosque (easy-kiosque.com)",
  "scripts\\deploy-vps.bat kiosque",
].join("\n"));
p("Le script fait automatiquement, dans l'ordre :");
tableau(
  [
    ["Étape", "Ce qui se passe", "Durée env."],
    ["1/4 Sauvegarde", "Dump des 7 bases + envoi par mail", "1-2 min"],
    ["2/4 Transfert", "Le code part sur le VPS (sans .env, sans node_modules)", "30 s"],
    ["3/4 Build", "npm ci + compilation production sur le serveur", "2-4 min"],
    ["4/4 Redémarrage", "pm2 restart — la nouvelle version est en ligne", "5 s"],
  ],
  [110, 290, 85]
);
note("Pendant le build le site reste en ligne. Il n'y a qu'une micro-coupure d'une seconde au redémarrage final.");
h2("Si quelque chose échoue");
liste([
  "Le script s'arrête et affiche « !!! ECHEC !!! » : copiez le message d'erreur.",
  "Si la sauvegarde échoue, le script demande si vous voulez continuer quand même — répondez N sauf urgence.",
  "L'ancienne version continue de tourner tant que l'étape 4 n'a pas réussi : un déploiement raté ne casse pas le site.",
]);
h2("Point critique : les variables d'environnement");
p("Le fichier .env du serveur n'est JAMAIS écrasé par le déploiement. Si vous ajoutez une NOUVELLE variable dans le .env local (clé API, secret...), il faut l'ajouter à la main sur le serveur :");
code([
  "ssh ubuntu@148.113.36.159",
  "nano ~/easy_medical/.env        # ajouter la ligne, Ctrl+O, Entrée, Ctrl+X",
  "pm2 restart easy-medical",
].join("\n"));

/* ============ 4. SAUVEGARDES ============ */
h1("4. Les sauvegardes");
h2("Sauvegarde automatique (tous les jours à 2 h du matin)");
p("Chaque nuit, le serveur sauvegarde les 7 bases, compresse chacune en .zip et envoie le tout par mail à mondevyao@gmail.com. Sujet du mail : « [Easy Medical] Sauvegarde BD du <date> ».");
liste([
  "Les zip font 1 à 3 Mo chacun — consultables comme pièces jointes.",
  "Les dumps restent aussi 7 jours sur le serveur dans /var/backups/easymedical (puis les plus vieux sont supprimés automatiquement).",
  "Journal du job : ~/sauvegarde-mail.log sur le serveur.",
]);
h2("Faire une sauvegarde tout de suite");
code([
  "ssh ubuntu@148.113.36.159",
  "cd ~/easy_medical",
  "node scripts/sauvegarde-mail.cjs",
].join("\n"));
p("Le mail part dans la minute avec les 7 bases en pièces jointes.");
h2("Format des sauvegardes");
p("Le dossier <base>_<date> contient un fichier .json par collection au format EJSON (les identifiants et dates MongoDB sont préservés), les index (.indexes.json) et un manifest.json. C'est le MÊME format que le bouton « Sauvegarde BD » de l'interface super-admin — donc restaurable par le même outil.");
h2("Restaurer une base");
p("Deux façons, au choix :");
liste([
  "Via l'interface : connectez-vous en super-admin -> Paramètres -> Entreprises -> « Sauvegarde BD » -> bouton « Restaurer » (il faut retaper le nom de la base pour confirmer).",
  "En ligne de commande sur le serveur :",
]);
code([
  "cd ~/easy_medical",
  "SAUVEGARDE_JOB='{\"action\":\"restore\",\"mongoUri\":\"mongodb://easyadmin:MDP@127.0.0.1:27017\",\"dbName\":\"bd_cmilla\",\"dossier\":\"bd_cmilla_2026-12-28_02-00-00\"}' \\",
  "  SAUVEGARDE_BD_DIR=/var/backups/easymedical \\",
  "  node scripts/sauvegarde-bd-worker.cjs",
].join("\n"));
note("La restauration REMPLACE entièrement la base cible. Tout ce qui a été saisi après la date de la sauvegarde est perdu. À n'utiliser qu'en cas de vrai problème.");

/* ============ 5. SURVEILLER ============ */
h1("5. Surveiller le serveur");
h2("Vérifier que tout tourne");
code([
  "pm2 list                    # les 3 process doivent être 'online'",
  "pm2 logs easy-medical       # logs de l'app (Ctrl+C pour quitter)",
  "pm2 logs rappels --lines 50",
  "sudo systemctl status mongod caddy",
].join("\n"));
h2("Tableau des commandes utiles");
tableau(
  [
    ["Besoin", "Commande"],
    ["Voir les applis", "pm2 list"],
    ["Logs d'une app", "pm2 logs <nom>  (easy-medical / easy-kiosque / rappels)"],
    ["Redémarrer une app", "pm2 restart easy-medical"],
    ["État de MongoDB", "sudo systemctl status mongod"],
    ["Redémarrer MongoDB", "sudo systemctl restart mongod"],
    ["État de Caddy (HTTPS)", "sudo systemctl status caddy"],
    ["Recharger Caddy", "sudo systemctl reload caddy"],
    ["Espace disque", "df -h"],
    ["Mémoire", "free -h"],
    ["Se connecter à MongoDB", "mongosh -u easyadmin -p 'MDP' --authenticationDatabase admin"],
    ["Voir les tâches planifiées", "crontab -l"],
  ],
  [170, 315]
);

/* ============ 6. DÉPANNAGE ============ */
h1("6. Dépannage — cas fréquents");
h2("Le site ne répond plus / erreur 502");
p("Le serveur web Caddy est OK mais l'application ne répond pas :");
code([
  "pm2 list                          # l'app est-elle 'online' ou 'errored' ?",
  "pm2 restart easy-medical          # la redémarrer",
  "pm2 logs easy-medical --lines 50  # chercher l'erreur",
].join("\n"));
h2("« Erreur MongoDB » ou données qui ne chargent pas");
code([
  "sudo systemctl status mongod      # doit être 'active (running)'",
  "sudo systemctl restart mongod     # sinon le relancer",
  "pm2 restart easy-medical easy-kiosque   # repartir propre ensuite",
].join("\n"));
h2("Le site est lent / le disque se remplit");
code([
  "df -h                                        # regarder si / est > 85%",
  "du -sh /var/backups/easymedical/* | sort -h  # place des sauvegardes",
  "pm2 flush                                    # vider les logs pm2 si énormes",
].join("\n"));
h2("Après un redémarrage / coupure du VPS");
p("Tout est prévu pour repartir seul : pm2 relance les applis, mongod et caddy sont des services systemd. Vérifiez juste après le retour du serveur :");
code("pm2 list && sudo systemctl is-active mongod caddy");
h2("Le certificat HTTPS semble expiré / erreur de sécurité");
p("Caddy renouvelle tout seul ~30 jours avant expiration. En cas de doute :");
code([
  "sudo journalctl -u caddy -n 30 --no-pager | grep -i cert",
  "sudo systemctl reload caddy   # force une vérification",
].join("\n"));

/* ============ 7. SECRETS ============ */
h1("7. Où sont les mots de passe et secrets");
tableau(
  [
    ["Secret", "Où il est", "À quoi il sert"],
    ["Mdp SSH ubuntu", "En votre possession", "Connexion au serveur"],
    ["Mdp MongoDB easyadmin", "~/easy_medical/.env (ligne MONGO_URI)", "Accès bases de données"],
    ["JWT_SECRET", "~/easy_medical/.env", "Sessions utilisateurs"],
    ["LICENCE_SECRET", "~/easy_medical/.env", "Signature des licences"],
    ["SMTP_PASS (mot de passe d'application Gmail)", "~/easy_medical/.env", "Envoi des emails + sauvegardes mail"],
    ["SAUVEGARDE_MAIL", "~/easy_medical/.env", "Destinataire des sauvegardes"],
    ["GESTION_CRON_SECRET", "~/easy_medical/.env", "Auth du worker rappels"],
  ],
  [130, 175, 180]
);
note("Ne collez jamais ces secrets dans un mail, un ticket ou un dépôt Git public. Gardez-en une copie dans un endroit sûr HORS du serveur (gestionnaire de mots de passe).");
h2("Changer le destinataire des sauvegardes mail");
code([
  "ssh ubuntu@148.113.36.159",
  "nano ~/easy_medical/.env     # modifier la ligne SAUVEGARDE_MAIL",
].join("\n"));

/* ============ 8. DNS ============ */
h1("8. Les domaines (DNS)");
p("Les deux domaines sont achetés/gérés chez Vercel (DNS), mais pointent vers le VPS OVH :");
tableau(
  [
    ["Nom DNS", "Type", "Valeur", "Sert à"],
    ["medical-easy.com (@)", "A", "148.113.36.159", "Site principal"],
    ["www.medical-easy.com", "A", "148.113.36.159", "Alias www"],
    ["easy-kiosque.com (@)", "A", "148.113.36.159", "Kiosque"],
    ["www.easy-kiosque.com", "A", "148.113.36.159", "Alias www"],
  ],
  [150, 50, 120, 165]
);
p("À ne toucher que si l'IP du serveur change (changement de VPS par exemple). Les lignes CAA (letsencrypt.org) sont indispensables : elles autorisent l'émission du certificat HTTPS. Ne les supprimez jamais.");

/* ============ 9. CHECKLIST ============ */
h1("9. Aide-mémoire du débutant");
h2("Routine hebdomadaire");
liste([
  "Vérifier que le mail de sauvegarde arrive chaque nuit dans mondevyao@gmail.com.",
  "Un coup d'œil à pm2 list : les 3 process doivent être 'online'.",
  "Tester une connexion sur https://medical-easy.com.",
]);
h2("Avant une mise à jour");
liste([
  "Le code marche en local (npm run dev).",
  "Rien d'autre à faire : la sauvegarde est intégrée au script de déploiement.",
]);
h2("Les numéros à retenir");
tableau(
  [
    ["Élément", "Valeur"],
    ["IP du serveur", "148.113.36.159"],
    ["Utilisateur SSH", "ubuntu"],
    ["Dossier app", "~/easy_medical"],
    ["Dossier kiosque", "~/easy-kiosque"],
    ["Sauvegardes sur le serveur", "/var/backups/easymedical (7 jours)"],
    ["Mail des sauvegardes", "mondevyao@gmail.com (tous les jours à 2 h)"],
    ["Script de déploiement", "scripts\\deploy-vps.bat  (+ 'kiosque' pour l'autre app)"],
    ["Sauvegarde manuelle", "cd ~/easy_medical && node scripts/sauvegarde-mail.cjs"],
    ["Restart complet", "pm2 restart all"],
  ],
  [170, 315]
);
doc.moveDown(2);
doc.font("Helvetica").fontSize(9).fillColor(C.gris).text(
  "Document généré pour l'exploitation d'Easy Medical — VPS OVH. En cas de doute, privilégier la prudence : une sauvegarde avant toute opération risquée.",
  { align: "center" }
);

doc.end();
console.log("PDF genere :", SORTIE);
