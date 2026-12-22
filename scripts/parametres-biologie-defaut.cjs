// Initialise le paramétrage par défaut des actes biologiques, directement en
// base, sans passer par l'API — même logique que POST /api/acteparamlabo/defaut.
//
// Sans --acte : complète uniquement les référentiels globaux (parametrenfs =
// mapping automate NFS, paramlabos = catalogue) sur chaque base. Aucun acte
// n'est modifié — les actes B gardent leurs propres paramètres.
//
// Avec --acte <id> : remplace ENTIÈREMENT les paramètres de cet acte
// (lettre clé "B" exigée) par le gabarit correspondant à sa désignation.
//
// Avec --sans-parametres : applique le gabarit correspondant à chaque acte B
// dépourvu de paramètres (les actes déjà paramétrés ne sont jamais touchés).
//
// Usage :
//   node scripts/parametres-biologie-defaut.cjs                          # référentiels seuls
//   node scripts/parametres-biologie-defaut.cjs --dry-run                # aperçu sans écriture
//   node scripts/parametres-biologie-defaut.cjs --db bd_esaymed
//   node scripts/parametres-biologie-defaut.cjs --acte 6b0c93cbae53bb4b5d26780c
//   node scripts/parametres-biologie-defaut.cjs --sans-parametres --dry-run
require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

// Charge un module TS du projet (transpilé à la volée) ; `mocks` remplace les
// imports "@/..." qui ne sont pas résolubles hors Next.
function requireTs(fichier, mocks = {}) {
    const src = fs.readFileSync(path.join(process.cwd(), fichier), "utf8");
    const js = ts.transpileModule(src, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        fileName: fichier,
    }).outputText;
    const module = { exports: {} };
    const requireStub = (spec) => (spec in mocks ? mocks[spec] : require(spec));
    new Function("require", "module", "exports", js)(requireStub, module, module.exports);
    return module.exports;
}

const searchText = requireTs("lib/searchText.ts");
const {
    PARAMETRES_BIOLOGIE_DEFAUT,
    champsParametreDefaut,
    cleParametre,
    ligneCorrespondAuDefaut,
} = requireTs("lib/parametresBiologieDefaut.ts", { "@/lib/searchText": searchText });
const {
    REGLES_PARAMETRES_ACTES,
    regleParametresPourActe,
    champsParametreActe,
} = requireTs("lib/parametresActesDefaut.ts", {
    "@/lib/searchText": searchText,
    "@/lib/parametresBiologieDefaut": {
        PARAMETRES_BIOLOGIE_DEFAUT,
        champsParametreDefaut,
        cleParametre,
        ligneCorrespondAuDefaut,
    },
});

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const argValeur = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
};
const DB_FORCEE = argValeur("--db");
const ACTE_FORCE = argValeur("--acte");
const SANS_PARAMETRES = args.includes("--sans-parametres");

const BASE_PRIMAIRE = "bd_esaymed"; // même valeur que db/mongoConnect.ts

async function initialiserBase(db) {

    // 1) parametrenfs : codes manquants insérés, descriptions corrigées.
    let nfsAjoutes = 0;
    let nfsCorriges = 0;
    const nfsExistants = await db.collection("parametrenfs").find({}).toArray();
    const nfsParCode = new Map(
        nfsExistants.filter((p) => cleParametre(p.PARAMETRE)).map((p) => [cleParametre(p.PARAMETRE), p])
    );
    for (const def of PARAMETRES_BIOLOGIE_DEFAUT) {
        const existant = nfsParCode.get(cleParametre(def.code));
        if (!existant) {
            nfsAjoutes++;
            if (!DRY_RUN) {
                await db.collection("parametrenfs").insertOne({
                    PARAMETRE: def.code, DESCRIPTION: def.description,
                    createdAt: new Date(), updatedAt: new Date(), __v: 0,
                });
            }
        } else if (existant.DESCRIPTION !== def.description) {
            nfsCorriges++;
            if (!DRY_RUN) {
                await db.collection("parametrenfs").updateOne(
                    { _id: existant._id }, { $set: { DESCRIPTION: def.description } }
                );
            }
        }
    }

    // 2) paramlabos : entrée catalogue repérée ou créée par défaut.
    const catalogue = await db.collection("paramlabos").find({}).toArray();
    const idParamLaboParCode = new Map();
    let paramLaboCrees = 0;
    for (const def of PARAMETRES_BIOLOGIE_DEFAUT) {
        const existant = catalogue.find((p) => ligneCorrespondAuDefaut(def, p));
        if (existant) {
            idParamLaboParCode.set(def.code, existant._id);
        } else {
            paramLaboCrees++;
            const doc = { ...champsParametreDefaut(def), createdAt: new Date(), updatedAt: new Date(), __v: 0 };
            if (DRY_RUN) {
                idParamLaboParCode.set(def.code, "(nouveau)");
            } else {
                const r = await db.collection("paramlabos").insertOne(doc);
                idParamLaboParCode.set(def.code, r.insertedId);
            }
        }
    }

    // 3) Actes : le gabarit appliqué dépend de la désignation
    //    (regleParametresPourActe — l'acte NFS retombe sur les 29 paramètres).
    //    --acte <id>          : cet acte uniquement (remplacement complet)
    //    --sans-parametres    : tous les actes B dépourvus de paramètres
    let actesTraites = 0, supprimes = 0, ajoutes = 0;
    const parRegle = {};
    const sansGabarit = [];

    // Index du catalogue pour alimenter IDPARAM_LABO (clé = désignation
    // normalisée ; les entrées absentes sont créées, dédupliquées).
    const catalogueParCle = new Map();
    for (const e of catalogue) {
        const c = cleParametre(e.Param_designation);
        if (c && !catalogueParCle.has(c)) catalogueParCle.set(c, e);
    }
    async function idCataloguePour(designation, unite) {
        const c = cleParametre(designation);
        if (!c) return undefined;
        const trouve = catalogueParCle.get(c);
        if (trouve) return trouve._id instanceof ObjectId ? trouve._id : undefined;
        const doc = {
            Param_designation: designation,
            "UnitéParam": unite,
            createdAt: new Date(), updatedAt: new Date(), __v: 0,
        };
        paramLaboCrees++;
        if (DRY_RUN) {
            catalogueParCle.set(c, { _id: "(nouveau)", Param_designation: designation });
            return undefined;
        }
        const r = await db.collection("paramlabos").insertOne(doc);
        catalogueParCle.set(c, { _id: r.insertedId, Param_designation: designation });
        return r.insertedId;
    }

    async function parametrerActe(acte) {
        const regle = regleParametresPourActe(acte.designationacte);
        if (!regle) {
            sansGabarit.push(acte.designationacte);
            return;
        }
        const existants = await db.collection("acteparamlabos")
            .find({ IDACTEP: acte._id }).toArray();
        supprimes += existants.length;
        parRegle[regle.nom] = (parRegle[regle.nom] || 0) + 1;
        if (!DRY_RUN) {
            // Snapshot automatique (bouton « Restaurer » de l'app) —
            // même collection que le modèle ActeParamLaboSauvegarde.
            if (existants.length) {
                await db.collection("acteparamlabosauvegardes").insertOne({
                    IDACTEP: acte._id,
                    origine: "cli",
                    nombreParametres: existants.length,
                    parametres: existants,
                    ...(acte.entrepriseId ? { entrepriseId: acte.entrepriseId } : {}),
                    createdAt: new Date(), updatedAt: new Date(), __v: 0,
                });
            }
            await db.collection("acteparamlabos")
                .deleteMany({ IDACTEP: acte._id });
            const docs = [];
            for (const [i, pd] of regle.params.entries()) {
                docs.push({
                    ...champsParametreActe(pd),
                    IDACTEP: acte._id,
                    IDPARAM_LABO: await idCataloguePour(pd.designation, pd.unite),
                    NUM_PARAM: i + 1, ORdonnancementAffichage: i + 1,
                    createdAt: new Date(), updatedAt: new Date(), __v: 0,
                    // Même convention qu'avecTenant : sur base partagée,
                    // le paramètre hérite l'entreprise de son acte.
                    ...(acte.entrepriseId ? { entrepriseId: acte.entrepriseId } : {}),
                });
            }
            const r = await db.collection("acteparamlabos").insertMany(docs, { ordered: false });
            ajoutes += r.insertedCount;
        } else {
            ajoutes += regle.params.length;
            for (const pd of regle.params) await idCataloguePour(pd.designation, pd.unite);
        }
        actesTraites++;
    }

    if (ACTE_FORCE) {
        const acte = await db.collection("actecliniques")
            .findOne({ _id: new ObjectId(ACTE_FORCE) },
                { projection: { designationacte: 1, lettreCle: 1, entrepriseId: 1 } });
        if (!acte || String(acte.lettreCle || "").trim().toUpperCase() !== "B") {
            console.log(`Acte ${ACTE_FORCE} introuvable ou lettre clé != "B" — ignoré`);
        } else {
            await parametrerActe(acte);
        }
    } else if (SANS_PARAMETRES) {
        const actesB = await db.collection("actecliniques")
            .find({ lettreCle: "B" })
            .project({ designationacte: 1, entrepriseId: 1 })
            .toArray();
        const counts = await db.collection("acteparamlabos")
            .aggregate([{ $group: { _id: "$IDACTEP", n: { $sum: 1 } } }]).toArray();
        const nPar = new Map(counts.map((x) => [String(x._id), x.n]));
        const sans = actesB.filter((a) => !nPar.get(String(a._id)));
        console.log(`${sans.length} acte(s) B sans paramètre`);
        for (const acte of sans) {
            await parametrerActe(acte);
        }
    }

    return { nfsAjoutes, nfsCorriges, paramLaboCrees, actesTraites, supprimes, ajoutes, parRegle, sansGabarit };
}

(async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI absent de .env");
    const client = new MongoClient(uri);
    await client.connect();

    const primaire = client.db(BASE_PRIMAIRE);
    const entreprises = DB_FORCEE
        ? []
        : await primaire.collection("entreprises").find({}).toArray().catch(() => []);

    // Cibles : une par nom de base (les lectures applicatives ne filtrent
    // pas par entrepriseId, un seul passage par base suffit).
    const nomsBases = new Set();
    if (DB_FORCEE) {
        nomsBases.add(DB_FORCEE);
    } else if (!entreprises.length) {
        nomsBases.add(BASE_PRIMAIRE);
    } else {
        for (const e of entreprises) nomsBases.add(e.dbName || BASE_PRIMAIRE);
    }

    for (const nomBase of nomsBases) {
        const db = client.db(nomBase);
        console.log(`\n=== ${db.databaseName}${DRY_RUN ? " — DRY RUN" : ""} ===`);
        const r = await initialiserBase(db);
        console.log(`parametrenfs : +${r.nfsAjoutes} inséré(s), ${r.nfsCorriges} corrigé(s)`);
        console.log(`paramlabos   : +${r.paramLaboCrees} entrée(s) catalogue créée(s)`);
        if (r.actesTraites) {
            console.log(`actes        : ${r.actesTraites} paramétré(s), ${r.supprimes} paramètre(s) supprimé(s) (sauvegardés), +${r.ajoutes} inséré(s)`);
            for (const [nom, n] of Object.entries(r.parRegle).sort((a, b) => b[1] - a[1])) {
                console.log(`   ${nom}: ${n}`);
            }
        } else {
            console.log(`actes        : aucun (--acte <id> ou --sans-parametres)`);
        }
        if (r.sansGabarit.length) {
            console.log(`sans gabarit : ${r.sansGabarit.length} acte(s) non paramétré(s)`);
            r.sansGabarit.forEach((d) => console.log(`   - ${d}`));
        }
    }
    await client.close();
})().catch((e) => { console.error("ERR", e); process.exit(1); });
