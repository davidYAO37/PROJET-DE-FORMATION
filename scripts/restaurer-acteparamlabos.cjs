// Restaure la collection acteparamlabos depuis un backup JSON produit avant
// une application des paramètres par défaut (ou tout autre export).
//
// Modes :
//   (défaut)  fusion : réinsère uniquement les documents absents (_id) —
//             rien n'est supprimé ni écrasé.
//   --complet : remplace TOUTE la collection par le contenu du backup
//             (supprime ce qui a été ajouté depuis, restaure les suppressions).
//   --acte <id> : restaure uniquement les paramètres de cet acte — ses
//             paramètres actuels sont supprimés puis remplacés par ceux du backup.
//
// Options :
//   --acte <id>          restaure uniquement les paramètres de cet acte
//                        (remplace ses paramètres actuels par ceux du backup)
//   --cree-avant <date>  ne retient du backup que les documents créés avant
//                        cette date — utile pour revenir à l'état d'AVANT une
//                        application (ex. --cree-avant 2026-12-21 ignore les
//                        paramètres ajoutés le 21/12)
//   --db <nom>           base cible (défaut : bd_esaymed)
//   --dry-run            aperçu sans écriture
//
// Usage :
//   node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-2026-12-21.json --dry-run
//   node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-2026-12-21.json
//   node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-2026-12-21.json --complet
//   node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-2026-12-21.json --acte 6b0c93cbae53bb4b5d26780c
//   node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-2026-12-21.json --acte 6b0c93cbae53bb4b5d26780c --cree-avant 2026-12-21
require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const COMPLET = args.includes("--complet");
const argValeur = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
};
const FICHIER = args.find((a) => !a.startsWith("--") && a !== argValeur("--acte") && a !== argValeur("--db") && a !== argValeur("--cree-avant"));
const DB_FORCEE = argValeur("--db") || "bd_esaymed";
const ACTE_FORCE = argValeur("--acte");
const CREE_AVANT = argValeur("--cree-avant");

const REGEX_OID = /^[0-9a-fA-F]{24}$/;
const CLES_OID = new Set(["_id", "IDACTEP", "IDPARAM_LABO", "IDFAMILLE_ACTE_BIOLOGIE"]);
const CLES_DATE = new Set(["createdAt", "updatedAt"]);

// Reconvertit les chaînes du JSON en ObjectId / Date.
function raviver(doc) {
    const sortie = {};
    for (const [cle, valeur] of Object.entries(doc)) {
        if (valeur === null || valeur === undefined) { sortie[cle] = valeur; continue; }
        if (CLES_OID.has(cle) && typeof valeur === "string" && REGEX_OID.test(valeur)) {
            sortie[cle] = new ObjectId(valeur);
        } else if (CLES_DATE.has(cle) && typeof valeur === "string") {
            sortie[cle] = new Date(valeur);
        } else {
            sortie[cle] = valeur;
        }
    }
    return sortie;
}

(async () => {
    if (!FICHIER) {
        console.error("Fichier de backup requis. Exemple : node scripts/restaurer-acteparamlabos.cjs backups/acteparamlabos-AAAA-MM-JJ.json");
        process.exit(1);
    }
    const chemin = path.join(process.cwd(), FICHIER);
    if (!fs.existsSync(chemin)) {
        console.error(`Fichier introuvable : ${chemin}`);
        process.exit(1);
    }

    const brut = JSON.parse(fs.readFileSync(chemin, "utf8"));
    if (!Array.isArray(brut)) {
        console.error("Le backup doit être un tableau JSON de documents.");
        process.exit(1);
    }
    let docs = brut.map(raviver);
    if (CREE_AVANT) {
        const borne = new Date(CREE_AVANT);
        if (isNaN(borne.getTime())) {
            console.error(`Date --cree-avant invalide : ${CREE_AVANT} (format attendu : AAAA-MM-JJ)`);
            process.exit(1);
        }
        docs = docs.filter((d) => !d.createdAt || new Date(d.createdAt) < borne);
    }
    if (ACTE_FORCE) {
        docs = docs.filter((d) => String(d.IDACTEP) === ACTE_FORCE);
        if (!docs.length && !CREE_AVANT) {
            console.error(`Aucun paramètre pour l'acte ${ACTE_FORCE} dans ce backup.`);
            process.exit(1);
        }
        // 0 doc avec --cree-avant = l'acte n'avait aucun paramètre à cette date
        // → la restauration videra ses paramètres actuels.
    }
    console.log(`${docs.length} document(s) dans ${FICHIER}${DRY_RUN ? " — DRY RUN" : ""}`);

    const client = new MongoClient(process.env.MONGO_URI);
    await client.connect();
    const col = client.db(DB_FORCEE).collection("acteparamlabos");
    const avant = await col.countDocuments();
    console.log(`Collection actuelle : ${avant} document(s)`);

    if (COMPLET && !ACTE_FORCE) {
        if (!DRY_RUN) {
            await col.deleteMany({});
            if (docs.length) await col.insertMany(docs, { ordered: false });
        }
        console.log(`Mode complet : collection remplacée par ${docs.length} document(s)`);
    } else if (ACTE_FORCE) {
        // Restauration d'un acte : remplacement de ses paramètres actuels.
        const idActe = new ObjectId(ACTE_FORCE);
        const actuels = await col.countDocuments({ IDACTEP: idActe });
        if (!DRY_RUN) {
            await col.deleteMany({ IDACTEP: idActe });
            if (docs.length) await col.insertMany(docs, { ordered: false });
        }
        console.log(`Acte ${ACTE_FORCE} : ${actuels} paramètre(s) remplacé(s) par ${docs.length} du backup`);
    } else {
        // Fusion : réinsère uniquement les _id absents.
        const ids = docs.map((d) => d._id);
        let reinsere = 0;
        for (let i = 0; i < ids.length; i += 500) {
            const lot = docs.slice(i, i + 500);
            const lotIds = lot.map((d) => d._id);
            const presents = new Set(
                (await col.find({ _id: { $in: lotIds } }).project({ _id: 1 }).toArray()).map((d) => String(d._id))
            );
            const absents = lot.filter((d) => !presents.has(String(d._id)));
            if (absents.length && !DRY_RUN) {
                const r = await col.insertMany(absents, { ordered: false });
                reinsere += r.insertedCount;
            } else if (DRY_RUN) {
                reinsere += absents.length;
            }
        }
        console.log(`Fusion : ${reinsere} document(s) réinséré(s), ${docs.length - reinsere} déjà présent(s)`);
    }

    console.log(`Collection après : ${DRY_RUN ? "(inchangée)" : await col.countDocuments()}`);
    await client.close();
})().catch((e) => { console.error("ERR", e); process.exit(1); });
