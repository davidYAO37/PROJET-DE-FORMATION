// Initialise le replica set single-node "rs0" sur le mongod local (127.0.0.1:27017).
// Idempotent : ne fait rien si le replica set est déjà configuré.
const { MongoClient } = require("mongodb");

async function main() {
  const client = new MongoClient("mongodb://127.0.0.1:27017/?directConnection=true");
  await client.connect();
  const admin = client.db("admin");

  const hello = await admin.command({ hello: 1 });
  if (hello.isWritablePrimary || hello.ismaster) {
    console.log("Replica set deja initialise (primary).");
    await client.close();
    return;
  }
  if (hello.setName) {
    console.log("Replica set", hello.setName, "en cours d'initialisation...");
    await client.close();
    return;
  }

  const res = await admin.command({
    replSetInitiate: {
      _id: "rs0",
      members: [{ _id: 0, host: "127.0.0.1:27017" }],
    },
  });
  console.log("replSetInitiate:", JSON.stringify(res));
  await client.close();
}

main().catch((err) => {
  console.error("Echec:", err.message);
  process.exit(1);
});
