// Relance un job de mise a jour WinDev pour une entreprise donnee.
// Usage : node scripts/import_windev/relaunch_update.cjs <entrepriseId>
require("dotenv").config({ path: ".env" });
const { MongoClient, ObjectId } = require("mongodb");
const { spawn } = require("child_process");
const path = require("path");

const enterpriseId = process.argv[2];
if (!enterpriseId) { console.error("Usage : node relaunch_update.cjs <entrepriseId>"); process.exit(1); }

(async () => {
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const jobs = client.db("bd_esaymed").collection("windevimportjobs");
  const entreprise = await client.db("bd_esaymed").collection("entreprises").findOne({ _id: new ObjectId(enterpriseId) });
  if (!entreprise) throw new Error("Entreprise introuvable");
  const result = await jobs.insertOne({
    entrepriseId: new ObjectId(enterpriseId),
    entreprise: entreprise.NomSociete || "",
    dbName: entreprise.dbName,
    status: "pending",
    progress: 0,
    createdAt: new Date(),
    exportDir: process.env.WINDEV_EXPORT_DIR,
    isUploadDir: false,
  });
  const jobId = result.insertedId.toString();
  console.log("Job cree :", jobId);

  const child = spawn(process.execPath, [path.join("scripts", "import_windev", "run_update_job.js"), enterpriseId, jobId], {
    env: { ...process.env, WINDEV_EXPORT_DIR: process.env.WINDEV_EXPORT_DIR },
    detached: true,
    stdio: "ignore",
  });
  console.log("Worker pid :", child.pid);
  await jobs.updateOne({ _id: result.insertedId }, { $set: { pid: child.pid } });
  child.unref();
  await client.close();
  console.log("Relance effectuee — suivre le job dans l'interface super-admin.");
  process.exit(0);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
