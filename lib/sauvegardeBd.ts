import fs from "fs";
import path from "path";
import { spawn } from "child_process";

// Dossier racine des sauvegardes sur le disque du serveur.
// Surchargeable par SAUVEGARDE_BD_DIR dans .env — par défaut C:\sauvegardeBD.
export const SAUVEGARDE_DIR = process.env.SAUVEGARDE_BD_DIR || "C:\\sauvegardeBD";

// La sauvegarde/restauration proprement dite tourne dans un processus enfant
// (scripts/sauvegarde-bd-worker.cjs), comme pour windev-update : le worker n'est
// jamais importé, donc ses accès fs dynamiques ne sont pas tracés par Turbopack.
const WORKER_SCRIPT = path.join(process.cwd(), "scripts", "sauvegarde-bd-worker.cjs");

export interface CibleBase {
  mongoUri: string;
  dbName: string;
}

export interface SauvegardeInfo {
  dossier: string;
  base: string;
  date: string | null;
  collections: number;
  totalDocuments: number;
  tailleOctets: number;
}

export interface ResultatSauvegarde {
  dossier: string;
  chemin: string;
  base: string;
  collections: number;
  totalDocuments: number;
}

export interface ResultatRestauration {
  base: string;
  collections: number;
  totalDocuments: number;
}

function nomBaseDepuisUri(uri: string): string | null {
  try {
    const m = new URL(uri);
    const db = m.pathname.replace(/^\//, "").split("?")[0];
    return db || null;
  } catch {
    return null;
  }
}

/** Cible de connexion d'une entreprise : son mongoUri propre ou MONGO_URI partagé. */
export function cibleDepuisEntreprise(entreprise: { mongoUri?: string; dbName?: string }): CibleBase | null {
  const mongoUri = entreprise.mongoUri || process.env.MONGO_URI;
  if (!mongoUri) return null;
  const dbName = entreprise.dbName || nomBaseDepuisUri(mongoUri) || "bd_esaymed";
  return { mongoUri, dbName };
}

function tailleDossier(dir: string): number {
  let total = 0;
  try {
    for (const f of fs.readdirSync(/*turbopackIgnore: true*/ dir)) {
      const st = fs.statSync(path.join(/*turbopackIgnore: true*/ dir, f));
      if (st.isFile()) total += st.size;
    }
  } catch {}
  return total;
}

/** Liste les sauvegardes présentes dans SAUVEGARDE_DIR (les plus récentes d'abord). */
export function listerSauvegardes(): SauvegardeInfo[] {
  if (!fs.existsSync(/*turbopackIgnore: true*/ SAUVEGARDE_DIR)) return [];
  const suffixe = /_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;
  return fs
    .readdirSync(/*turbopackIgnore: true*/ SAUVEGARDE_DIR)
    .map((nom) => {
      const dir = path.join(/*turbopackIgnore: true*/ SAUVEGARDE_DIR, nom);
      try {
        if (!fs.statSync(/*turbopackIgnore: true*/ dir).isDirectory()) return null;
        const manifestPath = path.join(/*turbopackIgnore: true*/ dir, "manifest.json");
        let manifest: { base?: string; date?: string; collections?: Record<string, number>; totalDocuments?: number } | null = null;
        if (fs.existsSync(/*turbopackIgnore: true*/ manifestPath)) {
          manifest = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ manifestPath, "utf8"));
        }
        return {
          dossier: nom,
          base: manifest?.base || nom.replace(suffixe, "") || nom,
          date: manifest?.date || null,
          collections: manifest?.collections ? Object.keys(manifest.collections).length : 0,
          totalDocuments: manifest?.totalDocuments ?? 0,
          tailleOctets: tailleDossier(dir),
        } as SauvegardeInfo;
      } catch {
        return null;
      }
    })
    .filter((s): s is SauvegardeInfo => !!s)
    .sort((a, b) => b.dossier.localeCompare(a.dossier));
}

/** Résout un nom de dossier de sauvegarde en chemin sûr, sans sortir de SAUVEGARDE_DIR. */
export function resoudreDossierSauvegarde(nom: string): string | null {
  if (!nom || nom.includes("..") || nom.includes("/") || nom.includes("\\")) return null;
  const racine = path.resolve(/*turbopackIgnore: true*/ SAUVEGARDE_DIR);
  const dir = path.resolve(/*turbopackIgnore: true*/ racine, nom);
  if (!dir.startsWith(racine + path.sep)) return null;
  try {
    if (!fs.statSync(/*turbopackIgnore: true*/ dir).isDirectory()) return null;
  } catch {
    return null;
  }
  return dir;
}

/**
 * Exécute une sauvegarde ou une restauration dans le worker enfant et attend
 * son résultat. La config (dont mongoUri) passe par l'environnement du process,
 * pas en ligne de commande.
 */
export function executerJobSauvegarde(job: Record<string, unknown>): Promise<ResultatSauvegarde | ResultatRestauration> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER_SCRIPT], {
      env: { ...process.env, SAUVEGARDE_JOB: JSON.stringify(job), SAUVEGARDE_BD_DIR: SAUVEGARDE_DIR },
      windowsHide: true,
    });
    let sortie = "";
    let erreur = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Délai dépassé : le traitement de la sauvegarde a pris trop de temps"));
    }, 30 * 60 * 1000);
    child.stdout.on("data", (d) => (sortie += d.toString()));
    child.stderr.on("data", (d) => (erreur += d.toString()));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const ligneResultat = sortie.trim().split("\n").find((l) => l.startsWith("SAUV_RESULT:") || l.startsWith("SAUV_ERROR:"));
      if (ligneResultat?.startsWith("SAUV_RESULT:")) {
        resolve(JSON.parse(ligneResultat.slice("SAUV_RESULT:".length)));
      } else if (ligneResultat?.startsWith("SAUV_ERROR:")) {
        reject(new Error(JSON.parse(ligneResultat.slice("SAUV_ERROR:".length))?.message || "Échec du traitement"));
      } else {
        reject(new Error(erreur.trim() || `Le traitement s'est arrêté (code ${code})`));
      }
    });
  });
}
