// Détecte les documents dont le _id existe à la fois en string ET en
// ObjectId dans la même collection, et produit un rapport.
//
// Contexte : des imports historiques ont inséré des documents avec un _id en
// string ("6b2afd…") collidant avec des ObjectId générés par l'application.
// Pour MongoDB ce sont deux documents distincts, mais une fois sérialisés en
// JSON ils ont la même valeur — les listes React affichaient des clés
// dupliquées (« Encountered two children with the same key ») et des
// entrées en double (ex. prescripteur « Yao — externe » deux fois).
//
// ATTENTION : les deux documents d'une paire ont des CONTENUS DIFFÉRENTS —
// ce ne sont pas des copies. Aucune suppression automatique n'est proposée :
// la fusion exige une migration dédiée (choisir quelle version fait foi,
// repointer les références stockées en string).
//
// Usage :
//   node scripts/doublons-id.cjs                 # rapport console + JSON
//   node scripts/doublons-id.cjs --db bd_esaymed
//   node scripts/doublons-id.cjs --sortie rapport.json

require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const opt = (nom, def) => {
    const i = args.indexOf(`--${nom}`);
    return i >= 0 ? args[i + 1] : def;
};
const DB_NAME = opt("db", "bd_esaymed");
const SORTIE = opt("sortie", `rapport-doublons-id-${DB_NAME}.json`);

const HEX24 = /^[0-9a-fA-F]{24}$/;

(async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI absent de .env");
    const client = new MongoClient(uri);
    await client.connect();
    const db = client.db(DB_NAME);

    const collections = (await db.listCollections().toArray())
        .map((c) => c.name)
        .filter((n) => !n.startsWith("system."));

    const rapport = {};
    let total = 0;
    for (const nom of collections) {
        const col = db.collection(nom);
        // _id en string au format ObjectId
        const ids = (await col
            .find({ _id: { $type: "string" } }, { projection: { _id: 1 } })
            .toArray())
            .map((d) => d._id)
            .filter((id) => HEX24.test(id));
        if (!ids.length) continue;
        // Jumeaux ObjectId existants, en une seule requête
        const jumeaux = new Set(
            (await col
                .find(
                    { _id: { $in: ids.map((id) => new ObjectId(id)) } },
                    { projection: { _id: 1 } }
                )
                .toArray())
                .map((d) => String(d._id))
        );
        const paires = ids.filter((id) => jumeaux.has(id));
        if (paires.length) {
            rapport[nom] = paires;
            total += paires.length;
        }
    }

    for (const [nom, paires] of Object.entries(rapport)) {
        console.log(`${nom}: ${paires.length} paire(s)`);
    }
    console.log(`Total: ${total} paire(s) _id string/ObjectId.`);

    fs.mkdirSync(path.dirname(path.resolve(SORTIE)) === "." ? "." : path.dirname(path.resolve(SORTIE)), { recursive: true });
    fs.writeFileSync(SORTIE, JSON.stringify(rapport, null, 2));
    console.log(`Rapport écrit dans ${SORTIE}`);
    await client.close();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
