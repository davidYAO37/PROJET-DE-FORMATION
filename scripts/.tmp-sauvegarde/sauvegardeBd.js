"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SAUVEGARDE_DIR = void 0;
exports.cibleDepuisEntreprise = cibleDepuisEntreprise;
exports.listerSauvegardes = listerSauvegardes;
exports.resoudreDossierSauvegarde = resoudreDossierSauvegarde;
exports.sauvegarderBase = sauvegarderBase;
exports.restaurerBase = restaurerBase;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const mongodb_1 = require("mongodb");
const bson_1 = require("bson");
// Dossier racine des sauvegardes sur le disque du serveur.
// Surchargeable par SAUVEGARDE_BD_DIR dans .env — par défaut C:\sauvegardeBD.
exports.SAUVEGARDE_DIR = process.env.SAUVEGARDE_BD_DIR || "C:\\sauvegardeBD";
function nomBaseDepuisUri(uri) {
    try {
        const m = new URL(uri);
        const db = m.pathname.replace(/^\//, "").split("?")[0];
        return db || null;
    }
    catch {
        return null;
    }
}
function horodatage() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}
/** Cible de connexion d'une entreprise : son mongoUri propre ou MONGO_URI partagé. */
function cibleDepuisEntreprise(entreprise) {
    const mongoUri = entreprise.mongoUri || process.env.MONGO_URI;
    if (!mongoUri)
        return null;
    const dbName = entreprise.dbName || nomBaseDepuisUri(mongoUri) || "bd_esaymed";
    return { mongoUri, dbName };
}
function tailleDossier(dir) {
    let total = 0;
    try {
        for (const f of fs_1.default.readdirSync(/*turbopackIgnore: true*/ dir)) {
            const st = fs_1.default.statSync(path_1.default.join(/*turbopackIgnore: true*/ dir, f));
            if (st.isFile())
                total += st.size;
        }
    }
    catch { }
    return total;
}
/** Liste les sauvegardes présentes dans SAUVEGARDE_DIR (les plus récentes d'abord). */
function listerSauvegardes() {
    if (!fs_1.default.existsSync(/*turbopackIgnore: true*/ exports.SAUVEGARDE_DIR))
        return [];
    const suffixe = /_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;
    return fs_1.default
        .readdirSync(/*turbopackIgnore: true*/ exports.SAUVEGARDE_DIR)
        .map((nom) => {
        const dir = path_1.default.join(/*turbopackIgnore: true*/ exports.SAUVEGARDE_DIR, nom);
        try {
            if (!fs_1.default.statSync(/*turbopackIgnore: true*/ dir).isDirectory())
                return null;
            const manifestPath = path_1.default.join(/*turbopackIgnore: true*/ dir, "manifest.json");
            let manifest = null;
            if (fs_1.default.existsSync(/*turbopackIgnore: true*/ manifestPath)) {
                manifest = JSON.parse(fs_1.default.readFileSync(/*turbopackIgnore: true*/ manifestPath, "utf8"));
            }
            return {
                dossier: nom,
                base: manifest?.base || nom.replace(suffixe, "") || nom,
                date: manifest?.date || null,
                collections: manifest?.collections ? Object.keys(manifest.collections).length : 0,
                totalDocuments: manifest?.totalDocuments ?? 0,
                tailleOctets: tailleDossier(dir),
            };
        }
        catch {
            return null;
        }
    })
        .filter((s) => !!s)
        .sort((a, b) => b.dossier.localeCompare(a.dossier));
}
/** Résout un nom de dossier de sauvegarde en chemin sûr, sans sortir de SAUVEGARDE_DIR. */
function resoudreDossierSauvegarde(nom) {
    if (!nom || nom.includes("..") || nom.includes("/") || nom.includes("\\"))
        return null;
    const racine = path_1.default.resolve(/*turbopackIgnore: true*/ exports.SAUVEGARDE_DIR);
    const dir = path_1.default.resolve(/*turbopackIgnore: true*/ racine, nom);
    if (!dir.startsWith(racine + path_1.default.sep))
        return null;
    try {
        if (!fs_1.default.statSync(/*turbopackIgnore: true*/ dir).isDirectory())
            return null;
    }
    catch {
        return null;
    }
    return dir;
}
/**
 * Exporte chaque collection de la base cible en JSON étendu (EJSON), un
 * document par ligne — format importable directement dans MongoDB Compass.
 * Les index sont sauvegardés à côté (<collection>.indexes.json) et un
 * manifest.json récapitule le contenu.
 */
async function sauvegarderBase(cible) {
    const nomDossier = `${cible.dbName}_${horodatage()}`;
    const dir = path_1.default.join(/*turbopackIgnore: true*/ exports.SAUVEGARDE_DIR, nomDossier);
    fs_1.default.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const client = new mongodb_1.MongoClient(cible.mongoUri, { serverSelectionTimeoutMS: 15000 });
    const manifest = {
        base: cible.dbName,
        date: new Date().toISOString(),
        collections: {},
        totalDocuments: 0,
    };
    try {
        await client.connect();
        const db = client.db(cible.dbName);
        const cols = await db.listCollections().toArray();
        for (const col of cols) {
            if (col.name.startsWith("system.") || col.type === "view")
                continue;
            const fichier = path_1.default.join(/*turbopackIgnore: true*/ dir, `${col.name}.json`);
            const sortie = fs_1.default.createWriteStream(/*turbopackIgnore: true*/ fichier);
            const curseur = db.collection(col.name).find({});
            let total = 0;
            for await (const doc of curseur) {
                sortie.write(bson_1.EJSON.stringify(doc, { relaxed: false }) + "\n");
                total++;
            }
            sortie.end();
            await new Promise((resolve, reject) => {
                sortie.on("finish", resolve);
                sortie.on("error", reject);
            });
            manifest.collections[col.name] = total;
            manifest.totalDocuments += total;
            try {
                const index = await db.collection(col.name).indexes();
                fs_1.default.writeFileSync(path_1.default.join(/*turbopackIgnore: true*/ dir, `${col.name}.indexes.json`), JSON.stringify(index, null, 2));
            }
            catch {
                // indexes() indisponible : la restauration fonctionnera sans index
            }
        }
        fs_1.default.writeFileSync(path_1.default.join(/*turbopackIgnore: true*/ dir, "manifest.json"), JSON.stringify(manifest, null, 2));
    }
    finally {
        await client.close();
    }
    return {
        dossier: nomDossier,
        chemin: dir,
        base: cible.dbName,
        collections: Object.keys(manifest.collections).length,
        totalDocuments: manifest.totalDocuments,
    };
}
/**
 * Restaure une sauvegarde dans la base cible : la base est entièrement
 * remplacée (dropDatabase puis réinsertion) et les index sauvegardés sont
 * recréés. Opération destructive — le contrôle d'autorisation et la
 * confirmation sont faits par la route appelante.
 */
async function restaurerBase(cible, dossierNom) {
    const dir = resoudreDossierSauvegarde(dossierNom);
    if (!dir)
        throw new Error("Dossier de sauvegarde introuvable");
    const fichiers = fs_1.default
        .readdirSync(/*turbopackIgnore: true*/ dir)
        .filter((f) => f.endsWith(".json") && !f.endsWith(".indexes.json") && f !== "manifest.json");
    if (!fichiers.length)
        throw new Error("Aucune collection dans cette sauvegarde");
    const client = new mongodb_1.MongoClient(cible.mongoUri, { serverSelectionTimeoutMS: 15000 });
    try {
        await client.connect();
        const db = client.db(cible.dbName);
        await db.dropDatabase();
        let totalDocuments = 0;
        for (const f of fichiers) {
            const nomCollection = f.slice(0, -".json".length);
            const collection = db.collection(nomCollection);
            await db.createCollection(nomCollection).catch(() => { });
            const flux = fs_1.default.createReadStream(/*turbopackIgnore: true*/ path_1.default.join(dir, f));
            flux.setEncoding("utf8");
            let reste = "";
            let lot = [];
            let total = 0;
            const pousser = async (t) => {
                if (!t)
                    return;
                lot.push(bson_1.EJSON.parse(t));
                if (lot.length >= 500) {
                    await collection.insertMany(lot, { ordered: true });
                    total += lot.length;
                    lot = [];
                }
            };
            // Un document EJSON tient sur une ligne (JSON.stringify échappe les
            // retours réels). readline n'est pas utilisé : son import déclenche le
            // traçage global du projet par Turbopack/NFT.
            for await (const chunk of flux) {
                reste += chunk;
                let i = reste.indexOf("\n");
                while (i >= 0) {
                    await pousser(reste.slice(0, i).trim());
                    reste = reste.slice(i + 1);
                    i = reste.indexOf("\n");
                }
            }
            await pousser(reste.trim());
            if (lot.length) {
                await collection.insertMany(lot, { ordered: true });
                total += lot.length;
            }
            totalDocuments += total;
            const fichierIndex = path_1.default.join(/*turbopackIgnore: true*/ dir, `${nomCollection}.indexes.json`);
            if (fs_1.default.existsSync(/*turbopackIgnore: true*/ fichierIndex)) {
                try {
                    const index = JSON.parse(await fs_1.default.promises.readFile(/*turbopackIgnore: true*/ fichierIndex, "utf8"));
                    const aCreer = index
                        .filter((i) => i.name !== "_id_")
                        .map((i) => {
                        const { v, ...rest } = i;
                        return rest;
                    });
                    if (aCreer.length)
                        await collection.createIndexes(aCreer);
                }
                catch {
                    // index illisible : les données sont restaurées, index à recréer manuellement
                }
            }
        }
        return { base: cible.dbName, collections: fichiers.length, totalDocuments };
    }
    finally {
        await client.close();
    }
}
