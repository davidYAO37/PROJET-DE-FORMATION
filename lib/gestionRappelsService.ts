import { randomUUID, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import type { Connection } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import { dateAlerteContrat, type GestionModule } from "@/lib/gestionCatalogue";
import { executerProcessus } from "@/lib/gestionProcessusService";
import type { TenantContext } from "@/lib/withTenant";

export async function synchroniserRappels(connection: Connection, entrepriseId: string, module: GestionModule, envoyerEmails = false, maintenant = new Date()) {
  const Dossier = getTenantModel<any>(connection, "GestionDossier");
  const Notification = getTenantModel<any>(connection, "GestionNotification");
  const Reglages = getTenantModel<any>(connection, "GestionReglages");
  const scope = { entrepriseId, module };
  const reglages = await Reglages.findOneAndUpdate(scope, { $setOnInsert: { ...scope, rappelsJours: module === "personnel" ? [15, 7, 0] : [30, 7, 0] } }, { upsert: true, new: true }).lean<any>();
  const cycle = randomUUID();
  const verrou = await Reglages.findOneAndUpdate({ ...scope, $or: [{ verrouRappels: null }, { verrouRappels: { $lte: new Date() } }] }, { $set: { verrouRappels: new Date(Date.now() + 30 * 60000), jetonRappels: cycle } });
  if (!verrou) return { notifications: 0, mails: 0, dejaEnCours: true };
  try {
  const jours = reglages.rappelsJours?.length ? [...reglages.rappelsJours].sort((a: number, b: number) => a - b) : [0, 7, 15, 30];
  let nombre = 0;
  const notifier = async (dossier: any, cle: string, titre: string, message: string, type: string, echeance?: Date) => {
    const filtre = { ...scope, cle };
    const donnees = { titre, message, type, echeance, dossierId: String(dossier._id), dernierCycle: cycle };
    await Notification.updateOne({ ...filtre, etat: "resolue" }, { $set: { ...donnees, etat: "active", lusPar: [], mailStatut: reglages.emailActif ? "attente" : "desactive", mailEssais: 0 }, $inc: { generation: 1 }, $unset: { mailProchainEssai: 1, mailBail: 1, mailJeton: 1, mailEnvoyeLe: 1 } });
    try {
      await Notification.updateOne(filtre, { $set: donnees, $setOnInsert: { ...scope, cle, etat: "active", mailStatut: reglages.emailActif ? "attente" : "desactive" } }, { upsert: true });
    } catch (e: any) { if (e.code !== 11000) throw e; }
    nombre++;
  };
  const dossiers = Dossier.find({ ...scope, archive: false }).cursor();
  for await (const doc of dossiers) {
    const dossier: any = doc.toObject();
    if (module === "personnel" && dossier.statut !== "Sorti") {
      for (const op of dossier.processus || []) if (op.type === "avenant" && op.statut === "planifie" && op.donnees.effet <= maintenant.toISOString().slice(0, 10)) {
        const contexte = { entrepriseId, connection, userObjectId: "planificateur", isSharedConnection: false } as unknown as TenantContext;
        try {
          const result = await executerProcessus(contexte, module, { dossierId: String(dossier._id), version: dossier.version, cle: `avenant-${op.id}`, action: "appliquer", processusId: op.id, data: {} });
          if (result.data) Object.assign(dossier, result.data);
        } catch { await notifier(dossier, `avenant-erreur-${op.id}`, "Avenant à traiter", `${dossier.reference} : l’avenant arrivé à échéance doit être contrôlé.`, "avenant", new Date(op.donnees.effet)); }
      }
    }
    const fin = module === "personnel" && dossier.statut !== "Sorti" ? dossier.fin : module === "parc_informatique" && !["Réformé", "Perdu", "Volé"].includes(dossier.statut) ? dossier.prochaineMaintenance : null;
    if (fin) {
      const echeance = new Date(fin);
      const restants = Math.ceil((echeance.getTime() - maintenant.getTime()) / 86400000);
      const stade = jours.find((j: number) => restants <= j);
      const moisAvant = module === "personnel" && maintenant >= dateAlerteContrat(echeance);
      if (stade !== undefined || moisAvant) {
        const niveau = restants <= 0 ? "echeance" : stade === undefined ? "un-mois" : String(stade);
        await notifier(dossier, `${String(dossier._id)}:${echeance.toISOString()}:${niveau}`, module === "personnel" ? "Fin de contrat à anticiper" : "Entretien à prévoir", `${dossier.reference} — ${dossier.designation} : échéance le ${echeance.toISOString().slice(0, 10)}${restants < 0 ? " (en retard)" : ""}.`, module === "personnel" ? "contrat" : "maintenance", echeance);
      }
    }
    if (module === "consommables" && dossier.statut === "Actif" && dossier.stock <= dossier.seuil) await notifier(dossier, `${String(dossier._id)}:stock`, "Stock à réapprovisionner", `${dossier.reference} — ${dossier.designation} : ${dossier.stock} ${dossier.unite}, seuil ${dossier.seuil}.`, "stock");
    for (const op of dossier.processus || []) if (op.statut === "demande" && new Date(op.creeLe).getTime() + (reglages.delaiValidationJours ?? 3) * 86400000 <= maintenant.getTime()) {
      await notifier(dossier, `validation:${op.id}`, "Validation en attente", `${dossier.reference} : un parcours ${op.type} attend une validation.`, "validation", new Date(op.creeLe));
    }
  }
  await Notification.updateMany({ ...scope, etat: "active", dernierCycle: { $ne: cycle } }, { $set: { etat: "resolue" } });
  await Reglages.updateOne(scope, { $set: { dernierPassageRappels: maintenant, erreurRappels: "" } });
  let mails = 0;
  if (envoyerEmails && reglages.emailActif && reglages.destinataires?.length) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM && !process.env.SMTP_USER) {
      await Reglages.updateOne(scope, { $set: { erreurRappels: "SMTP non configuré : les notifications internes sont conservées." } });
      return { notifications: nombre, mails, smtpAbsent: true };
    }
    const port = Number(process.env.SMTP_PORT) || 587;
    const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, connectionTimeout: 15000, socketTimeout: 30000,
      ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}) });
    for (let i = 0; i < 2; i++) {
      const mailJeton = randomUUID();
      const notification = await Notification.findOneAndUpdate({ ...scope, etat: "active", mailEssais: { $lt: 5 }, $or: [
        { mailStatut: { $in: ["attente", "echec"] }, $or: [{ mailProchainEssai: { $lte: maintenant } }, { mailProchainEssai: null }] },
        { mailStatut: "en_cours", mailBail: { $lte: maintenant } },
      ] }, { $set: { mailStatut: "en_cours", mailJeton, mailBail: new Date(Date.now() + 5 * 60000) }, $inc: { mailEssais: 1 } }, { new: true }).lean<any>();
      if (!notification) break;
      try {
        const hash = createHash("sha256").update(`${entrepriseId}:${notification._id}:${notification.createdAt}:${notification.generation ?? 0}`).digest("hex");
        await transport.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, bcc: reglages.destinataires, subject: `Easy Medical — ${notification.titre}`, text: `${notification.message}\n\nConnectez-vous à Easy Medical pour traiter cette notification.`, messageId: `<${hash}@easy-medical.local>` });
        await Notification.updateOne({ ...scope, _id: notification._id, mailJeton }, { $set: { mailStatut: "envoye", mailEnvoyeLe: new Date() }, $unset: { mailJeton: 1, mailBail: 1, mailErreur: 1 } });
        mails++;
      } catch {
        await Notification.updateOne({ ...scope, _id: notification._id, mailJeton }, { $set: { mailStatut: "echec", mailErreur: "Échec SMTP. Vérifiez la configuration du serveur.", mailProchainEssai: new Date(Date.now() + Math.min(24, 2 ** notification.mailEssais) * 3600000) }, $unset: { mailJeton: 1, mailBail: 1 } });
      }
    }
    transport.close();
  }
  return { notifications: nombre, mails };
  } finally {
    await Reglages.updateOne({ ...scope, jetonRappels: cycle }, { $unset: { verrouRappels: 1, jetonRappels: 1 } });
  }
}
