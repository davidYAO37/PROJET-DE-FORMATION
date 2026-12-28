#!/usr/bin/env node
/**
 * sauvegarde-mail.cjs — Sauvegarde quotidienne des bases + envoi par email.
 *
 * Usage : node scripts/sauvegarde-mail.cjs [--destinataire mail] [--db nom[,nom...]]
 *
 * Pour chaque base listée dans BASES :
 *   1. lance scripts/sauvegarde-bd-worker.cjs (action "backup") -> format EJSON
 *      identique au bouton « Sauvegarde BD » de l'interface super-admin ;
 *   2. compresse le dossier en .zip ;
 *   3. joint les zip à un email envoyé via la config SMTP_* du .env.
 *
 * Les dumps restent aussi sur le serveur (SAUVEGARDE_BD_DIR), les plus anciens
 * au-delà de RETENTION_JOURS sont purgés.
 *
 * Variables (.env / environnement) :
 *   SAUVEGARDE_BD_DIR   dossier des dumps (défaut /var/backups/easymedical)
 *   MONGO_SAUVEGARDE_URI URI Mongo local avec identifiants (défaut : MONGO_URI
 *                        du .env en remplaçant la base par « /?authSource=admin »)
 *   SAUVEGARDE_MAIL     destinataire (défaut : argument --destinataire requis)
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM (config mail existante)
 *   RETENTION_JOURS     jours de dumps conservés sur disque (défaut 7)
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { spawnSync, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

const BASES_DEFAUT = [
  "bd_esaymed",
  "bd_easy_medical",
  "bd_cmilla",
  "bd_smandre_fourche",
  "bd_colombe_adzope",
  "bd_cmbirayapk18",
  "bdd_easy_kiosque",
];
const RETENTION_JOURS = parseInt(process.env.RETENTION_JOURS || "7", 10);
const TAILLE_MAX_PIECE = 20 * 1024 * 1024; // Gmail : ~25 Mo/pièce, marge de sécurité

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const SAUVEGARDE_DIR = process.env.SAUVEGARDE_BD_DIR || "/var/backups/easymedical";
const DESTINATAIRE = argValue("--destinataire") || process.env.SAUVEGARDE_MAIL;
const BASES = (argValue("--db") || process.env.SAUVEGARDE_BASES || BASES_DEFAUT.join(","))
  .split(",").map((s) => s.trim()).filter(Boolean);

if (!DESTINATAIRE) {
  console.error("Destinataire manquant : --destinataire <mail> ou SAUVEGARDE_MAIL");
  process.exit(1);
}
if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
  console.error("Config SMTP incomplète (SMTP_HOST / SMTP_USER / SMTP_PASS)");
  process.exit(1);
}

// URI Mongo locale avec auth : priorité à MONGO_SAUVEGARDE_URI, sinon on dérive
// MONGO_URI (qui peut pointer sur mongodb+srv externe) vers 127.0.0.1.
function uriLocale() {
  if (process.env.MONGO_SAUVEGARDE_URI) return process.env.MONGO_SAUVEGARDE_URI;
  const uri = process.env.MONGO_URI || "";
  const m = uri.match(/^mongodb:\/\/([^@]+)@/);
  if (m && uri.includes("127.0.0.1")) return `mongodb://${m[1]}@127.0.0.1:27017/?authSource=admin`;
  return uri;
}
const MONGO_URI = uriLocale();

function dumpBase(dbName) {
  const job = JSON.stringify({ action: "backup", mongoUri: MONGO_URI, dbName });
  const res = spawnSync(process.execPath, [path.join(__dirname, "sauvegarde-bd-worker.cjs")], {
    env: { ...process.env, SAUVEGARDE_JOB: job, SAUVEGARDE_BD_DIR: SAUVEGARDE_DIR },
    encoding: "utf8",
    timeout: 30 * 60 * 1000,
  });
  const ligne = (res.stdout || "").split("\n").find((l) => l.startsWith("SAUV_RESULT:"));
  if (!ligne) throw new Error(`dump ${dbName} échoué : ${res.stderr || res.stdout}`);
  return JSON.parse(ligne.slice("SAUV_RESULT:".length));
}

function purgerVieuxDumps() {
  const limite = Date.now() - RETENTION_JOURS * 86400000;
  for (const f of fs.readdirSync(SAUVEGARDE_DIR)) {
    const p = path.join(SAUVEGARDE_DIR, f);
    try {
      if (fs.statSync(p).mtimeMs < limite) fs.rmSync(p, { recursive: true, force: true });
    } catch {}
  }
}

async function main() {
  fs.mkdirSync(SAUVEGARDE_DIR, { recursive: true });
  const attachments = [];
  const zips = [];
  const lignes = [];

  for (const dbName of BASES) {
    process.stdout.write(`Sauvegarde ${dbName}... `);
    const res = dumpBase(dbName);
    const zip = `${res.chemin}.zip`;
    execFileSync("zip", ["-rq", zip, path.basename(res.chemin)], { cwd: SAUVEGARDE_DIR });
    const taille = fs.statSync(zip).size;
    console.log(`${res.totalDocuments} docs (${(taille / 1048576).toFixed(1)} Mo)`);
    lignes.push(`${dbName} : ${res.collections} collections, ${res.totalDocuments} documents`);
    if (taille < TAILLE_MAX_PIECE) {
      attachments.push({ filename: `${dbName}.zip`, path: zip });
      zips.push(zip);
    } else {
      lignes.push(`  (zip ${dbName} trop volumineux pour le mail : ${(taille / 1048576).toFixed(1)} Mo — disponible sur le serveur)`);
      fs.rmSync(zip, { force: true });
    }
  }

  const date = new Date().toISOString().slice(0, 10);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_PORT === "465",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: DESTINATAIRE,
    subject: `[Easy Medical] Sauvegarde BD du ${date}`,
    text: `Sauvegarde automatique des bases MongoDB du ${date}.\n\n${lignes.join("\n")}\n\n` +
      `Chaque zip contient un dossier <base>_<date> au format standard (EJSON), ` +
      `restaurable avec scripts/sauvegarde-bd-worker.cjs ou le bouton « Restaurer » de l'interface.`,
    attachments,
  });

  for (const zip of zips) fs.rmSync(zip, { force: true });
  purgerVieuxDumps();
  console.log(`Email envoyé à ${DESTINATAIRE} (${attachments.length} pièce(s) jointe(s))`);
}

main().catch((err) => {
  console.error("ECHEC sauvegarde-mail:", err.message || err);
  process.exit(1);
});
