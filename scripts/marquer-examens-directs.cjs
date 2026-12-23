// Marque typePassage = "EXAMEN_DIRECT" sur les anciennes consultations
// « VISITE D'EXAMEN » à 0 F (passages créés uniquement pour obtenir un
// CodePrestation). Même normalisation que lib/examenDirect.ts.
//
// Usage :
//   node scripts/marquer-examens-directs.cjs --dry-run
//   node scripts/marquer-examens-directs.cjs --db bd_esaymed
//   node scripts/marquer-examens-directs.cjs --db bd_esaymed --dry-run
require("dotenv").config({ path: ".env" });
const { MongoClient } = require("mongodb");

function normalizeText(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function estDesignationVisiteExamen(d) {
    return normalizeText(d).replace(/[^a-z]/g, "") === "visitedexamen";
}

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const argValeur = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
};
const DB_CIBLE = argValeur("--db") || "bd_esaymed";

(async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI absent de .env");
    const client = new MongoClient(uri);
    await client.connect();

    const db = client.db(DB_CIBLE);
    console.log(`=== ${db.databaseName}${DRY_RUN ? " — DRY RUN" : ""} ===`);

    const consultations = db.collection("consultations");
    const candidats = await consultations.find({
        designationC: { $exists: true },
        typePassage: { $exists: false },
        $or: [{ PrixClinique: 0 }, { PrixClinique: { $exists: false } }],
    }).toArray();

    const visites = candidats.filter((c) => estDesignationVisiteExamen(c.designationC));
    const ids = visites.map((c) => c._id);
    console.log(`candidats « visite d'examen » à 0 F : ${visites.length}`);

    // Visites sans aucun examen (examenhospitalisations même CodePrestation)
    const codes = visites.map((c) => c.CodePrestation).filter(Boolean);
    const avecExamen = new Set(
        codes.length
            ? (await db.collection("examenhospitalisations")
                .find({ CodePrestation: { $in: codes } })
                .project({ CodePrestation: 1 })
                .toArray()).map((e) => e.CodePrestation)
            : []
    );
    const sansExamen = visites.filter((c) => !avecExamen.has(c.CodePrestation));
    console.log(`sans aucun examen lié : ${sansExamen.length}`);

    if (!DRY_RUN && ids.length) {
        const r = await consultations.updateMany(
            { _id: { $in: ids } },
            { $set: { typePassage: "EXAMEN_DIRECT" } }
        );
        console.log(`marquées : ${r.modifiedCount}`);
    } else {
        console.log(`marquées : ${DRY_RUN ? "(dry-run) " : ""}${ids.length}`);
    }

    await client.close();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
