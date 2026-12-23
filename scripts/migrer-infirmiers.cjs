// Migre la collection « infirmiers » vers « medecins » (collection unique
// des praticiens consultants, champ service="infirmier").
//
// Pour chaque fiche infirmier :
//   - crée la fiche medecin correspondante (dédupliquée par userId puis
//     email puis nom+prénoms) — le champ « grade » n'est PAS migré
//     (supprimé : il n'était lu que par l'écran de paramétrage infirmier) ;
//   - complète les permissions du compte lié (type infirmier) : ajoute le
//     service « medecin » pour l'accès à la consultation
//     (même logique que lib/praticienService.ts > completerPermissionsConsultation).
//
// Usage :
//   node scripts/migrer-infirmiers.cjs --db bd_esaymed --dry-run
//   node scripts/migrer-infirmiers.cjs --db bd_esaymed
//   node scripts/migrer-infirmiers.cjs --db bd_tenant_x --users-db bd_esaymed
require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const argValeur = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
};
const DB_TENANT = argValeur("--db") || "bd_esaymed";
const DB_USERS = argValeur("--users-db") || "bd_esaymed";

// Valeurs par défaut du rôle — miroir de lib/permissions.ts
// (ROLE_SERVICES.infirmier / ROLE_ACTIONS.infirmier).
const ROLE_SERVICES_INFIRMIER = ["infirmier"];
const ROLE_ACTIONS_INFIRMIER = ["laboratoire_reception", "laboratoire_saisie", "consultation_ajout"];

const norm = (v) => String(v ?? "").trim().toLowerCase();

(async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI absent de .env");
    const client = new MongoClient(uri);
    await client.connect();

    const dbTenant = client.db(DB_TENANT);
    const dbUsers = client.db(DB_USERS);
    console.log(`=== tenant ${DB_TENANT} / users ${DB_USERS}${DRY_RUN ? " — DRY RUN" : ""} ===`);

    const infirmiers = dbTenant.collection("infirmiers");
    const medecins = dbTenant.collection("medecins");
    const users = dbUsers.collection("users");

    const docs = await infirmiers.find({}).toArray();
    console.log(`fiches infirmier trouvées : ${docs.length}`);
    if (!docs.length) {
        console.log("rien à migrer.");
        await client.close();
        return;
    }

    // Grades rencontrés (affichés pour information — non migrés)
    const grades = [...new Set(docs.map((d) => d.grade).filter(Boolean))];
    if (grades.length) console.log(`grades abandonnés : ${grades.join(", ")}`);

    let crees = 0, dejaPresents = 0, comptesMaj = 0, erreurs = 0;

    for (const inf of docs) {
        try {
            // Déduplication : userId, puis email, puis nom+prénoms
            let existant = null;
            if (inf.userId) {
                existant = await medecins.findOne({ userId: inf.userId });
            }
            if (!existant && inf.EmailInf) {
                existant = await medecins.findOne({ EmailMed: inf.EmailInf });
            }
            if (!existant) {
                existant = await medecins.findOne({
                    nom: inf.nom,
                    prenoms: inf.prenoms,
                    entrepriseId: inf.entrepriseId ?? null,
                });
            }

            let medecinId;
            if (existant) {
                dejaPresents++;
                medecinId = existant._id;
                // Complète la fiche existante : service + userId si absents
                const maj = {};
                if (!existant.service) maj.service = "infirmier";
                if (!existant.userId && inf.userId) maj.userId = inf.userId;
                if (Object.keys(maj).length && !DRY_RUN) {
                    await medecins.updateOne({ _id: existant._id }, { $set: maj });
                }
            } else {
                const fiche = {
                    nom: inf.nom,
                    prenoms: inf.prenoms,
                    EmailMed: inf.EmailInf || "",
                    service: "infirmier",
                    entrepriseId: inf.entrepriseId ?? null,
                    ...(inf.userId ? { userId: inf.userId } : {}),
                    createdAt: inf.createdAt || new Date(),
                    updatedAt: new Date(),
                };
                if (!DRY_RUN) {
                    const res = await medecins.insertOne(fiche);
                    medecinId = res.insertedId;
                }
                crees++;
            }

            // Permissions du compte lié : + service « medecin »
            if (inf.userId) {
                const user = await users.findOne({ _id: new ObjectId(String(inf.userId)) });
                if (user && user.type === "infirmier") {
                    const p = user.permissions;
                    const deja = p?.customized === true && (p.services || []).includes("medecin");
                    if (!deja) {
                        const servicesBase = p?.customized === true ? (p.services || []) : ROLE_SERVICES_INFIRMIER;
                        const actionsBase = p?.customized === true ? (p.actions || []) : ROLE_ACTIONS_INFIRMIER;
                        const permissions = {
                            services: [...new Set([...servicesBase, "medecin"])],
                            actions: actionsBase,
                            customized: true,
                        };
                        if (!DRY_RUN) {
                            await users.updateOne({ _id: user._id }, { $set: { permissions } });
                        }
                        comptesMaj++;
                    }
                }
            }
        } catch (e) {
            erreurs++;
            console.error(`  ✗ ${inf.nom} ${inf.prenoms} : ${e.message}`);
        }
    }

    console.log(`--- Résultat${DRY_RUN ? " (simulation)" : ""} ---`);
    console.log(`fiches medecin créées        : ${crees}`);
    console.log(`fiches déjà présentes (liées): ${dejaPresents}`);
    console.log(`comptes utilisateurs maj     : ${comptesMaj}`);
    console.log(`erreurs                      : ${erreurs}`);

    await client.close();
})();
