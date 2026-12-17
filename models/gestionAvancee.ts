import mongoose, { Schema } from "mongoose";

const audit = new Schema({ date: { type: Date, default: Date.now }, par: String, action: String, detail: String }, { _id: false });
const paiement = new Schema({ cle: { type: String, required: true }, montant: { type: Number, min: 1, required: true }, date: Date, mode: String, reference: String, par: String }, { _id: false });
const paie = new Schema({
  entrepriseId: { type: String, required: true }, salarieId: { type: String, required: true },
  periode: { type: String, required: true }, revision: { type: Number, required: true, default: 1 },
  numero: { type: String, required: true }, statut: { type: String, enum: ["brouillon", "validee", "partielle", "payee", "cloturee", "annulee"], default: "brouillon" },
  employeur: { type: Schema.Types.Mixed, required: true }, salarie: { type: Schema.Types.Mixed, required: true },
  bareme: { type: Schema.Types.Mixed, required: true }, saisie: { type: Schema.Types.Mixed, required: true },
  calcul: { type: Schema.Types.Mixed, required: true }, preparePar: String, validePar: String, valideLe: Date,
  pdfValide: { type: Buffer, select: false },
  totalPaye: { type: Number, default: 0, min: 0 }, paiements: { type: [paiement], default: [] },
  historique: { type: [audit], default: [] }, version: { type: Number, default: 0 },
}, { timestamps: true });
paie.index({ entrepriseId: 1, salarieId: 1, periode: 1, revision: 1 }, { unique: true });
paie.index({ entrepriseId: 1, periode: 1, statut: 1 });
const bareme = new Schema({
  entrepriseId: { type: String, required: true }, reference: { type: String, required: true },
  debut: { type: Date, required: true }, fin: { type: Date, required: true },
  statut: { type: String, enum: ["brouillon", "valide"], default: "brouillon" },
  regles: { type: Schema.Types.Mixed, required: true }, sources: { type: String, required: true },
  validePar: String, valideLe: Date, historique: { type: [audit], default: [] }, version: { type: Number, default: 0 },
}, { timestamps: true });
bareme.index({ entrepriseId: 1, reference: 1 }, { unique: true });
const reglages = new Schema({
  entrepriseId: { type: String, required: true }, module: { type: String, required: true },
  joursOuvres: { type: [Number], default: [1, 2, 3, 4, 5, 6] }, joursFeries: { type: [String], default: [] },
  delaiValidationJours: { type: Number, default: 3 }, rappelsJours: { type: [Number], default: [30, 15, 7, 0] },
  emailActif: { type: Boolean, default: false }, destinataires: { type: [String], default: [] },
  dernierPassageRappels: Date, erreurRappels: String, verrouRappels: Date, jetonRappels: String,
  historique: { type: [audit], default: [] }, version: { type: Number, default: 0 },
}, { timestamps: true });
reglages.index({ entrepriseId: 1, module: 1 }, { unique: true });
const notification = new Schema({
  entrepriseId: { type: String, required: true }, module: { type: String, required: true },
  cle: { type: String, required: true }, dossierId: String, titre: String, message: String,
  echeance: Date, type: String, etat: { type: String, enum: ["active", "resolue"], default: "active" },
  lusPar: { type: [String], default: [] }, dernierCycle: String,
  mailStatut: { type: String, enum: ["attente", "en_cours", "envoye", "echec", "desactive"], default: "attente" },
  mailJeton: String, generation: { type: Number, default: 0 },
  mailEssais: { type: Number, default: 0 }, mailBail: Date, mailProchainEssai: Date, mailErreur: String, mailEnvoyeLe: Date,
}, { timestamps: true });
notification.index({ entrepriseId: 1, module: 1, cle: 1 }, { unique: true });
notification.index({ entrepriseId: 1, module: 1, etat: 1, createdAt: -1 });
const documentPrive = new Schema({
  entrepriseId: { type: String, required: true }, module: { type: String, required: true },
  dossierId: { type: String, required: true }, libelle: { type: String, required: true, maxlength: 200 },
  nom: { type: String, required: true }, mime: String, taille: Number, sha256: String,
  contenu: { type: Buffer, required: true, select: false }, par: String,
  confidentialite: { type: String, enum: ["module", "paie"], default: "module" },
  archive: { type: Boolean, default: false }, historique: { type: [audit], default: [] },
}, { timestamps: true });
documentPrive.index({ entrepriseId: 1, module: 1, dossierId: 1, sha256: 1 }, { unique: true });
export const GestionDocumentPrive = mongoose.models.GestionDocumentPrive || mongoose.model("GestionDocumentPrive", documentPrive);
export const GestionPaie = mongoose.models.GestionPaie || mongoose.model("GestionPaie", paie);
export const GestionBaremePaie = mongoose.models.GestionBaremePaie || mongoose.model("GestionBaremePaie", bareme);
export const GestionReglages = mongoose.models.GestionReglages || mongoose.model("GestionReglages", reglages);
export const GestionNotification = mongoose.models.GestionNotification || mongoose.model("GestionNotification", notification);
