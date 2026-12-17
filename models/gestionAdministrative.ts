import mongoose, { Schema } from "mongoose";

const evenement = new Schema({
  action: { type: String, required: true }, par: { type: String, required: true },
  date: { type: Date, default: Date.now }, detail: { type: String, maxlength: 2000 },
}, { _id: false });
const mouvement = new Schema({
  cle: { type: String, required: true }, quantite: { type: Number, required: true },
  motif: { type: String, required: true }, beneficiaire: String, par: String,
  date: { type: Date, default: Date.now },
}, { _id: false });
const schema = new Schema({
  entrepriseId: { type: String, required: true, index: true },
  module: { type: String, required: true, enum: ["personnel", "parc_informatique", "consommables"] },
  reference: { type: String, required: true, trim: true, maxlength: 80 },
  designation: { type: String, required: true, trim: true, maxlength: 200 },
  categorie: { type: String, trim: true, maxlength: 100 },
  service: { type: String, trim: true, maxlength: 100 },
  site: { type: String, default: "Site principal", maxlength: 100 },
  statut: { type: String, required: true },
  email: { type: String, maxlength: 200 }, telephone: { type: String, maxlength: 40 },
  poste: { type: String, maxlength: 150 }, contrat: { type: String, enum: ["CDI", "CDD", "Stage", "Prestation"] },
  debut: Date, fin: Date,
  marque: { type: String, maxlength: 100 }, serie: { type: String, maxlength: 100 },
  detenteur: { type: String, maxlength: 200 }, prochaineMaintenance: Date,
  unite: { type: String, maxlength: 40 }, seuil: { type: Number, min: 0, default: 0 },
  stock: { type: Number, min: 0, default: 0 },
  salarieId: String,
  soldeConges: { type: Number, default: 0, min: 0 },
  conditionnements: { type: [{ nom: String, facteur: Number }], default: [] },
  processus: { type: [Schema.Types.Mixed], default: [] },
  clesOperations: { type: [String], default: [] },
  notes: { type: String, maxlength: 2000 },
  historique: { type: [evenement], default: [] },
  mouvements: { type: [mouvement], default: [] },
  version: { type: Number, default: 0 }, archive: { type: Boolean, default: false },
}, { timestamps: true, strict: "throw" });
schema.index({ entrepriseId: 1, module: 1, reference: 1 }, { unique: true });
schema.index({ entrepriseId: 1, module: 1, archive: 1, designation: 1 });

const parametres = new Schema({
  entrepriseId: { type: String, required: true }, module: { type: String, required: true },
  pays: { type: String, default: "CI" }, devise: { type: String, default: "XOF" },
  fuseau: { type: String, default: "Africa/Abidjan" }, site: { type: String, default: "Site principal" },
  categories: [String], rappelsJours: [Number], alerteContratMois: Number,
  paie: String, paiements: String, calculPaieActif: { type: Boolean, default: false },
  initialisePar: String, versionDefaut: String,
}, { timestamps: true });
parametres.index({ entrepriseId: 1, module: 1 }, { unique: true });
export const GestionDossier = mongoose.models.GestionDossier || mongoose.model("GestionDossier", schema);
export const GestionParametres = mongoose.models.GestionParametres || mongoose.model("GestionParametres", parametres);
