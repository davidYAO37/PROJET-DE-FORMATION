import mongoose, { Schema } from "mongoose";
import { SERVICES_FILE, STATUTS_TICKET, MODES_ANNONCE, GENRES_VOIX, ELEMENTS_ANNONCE } from "@/lib/salleAttente";

const dernierAppelSchema = new Schema(
  {
    date: { type: Date, required: true },
    poste: { type: String, required: true, maxlength: 100 },
    nb: { type: Number, required: true, min: 1, default: 1 },
    par: { type: String, required: true },
  },
  { _id: false }
);

const historiqueSchema = new Schema(
  {
    action: { type: String, required: true, maxlength: 40 },
    service: { type: String, required: true, enum: SERVICES_FILE },
    poste: { type: String, maxlength: 100 },
    par: { type: String, required: true },
    date: { type: Date, default: Date.now },
    detail: { type: String, maxlength: 500 },
  },
  { _id: false }
);

const ticketSchema = new Schema(
  {
    entrepriseId: { type: String, required: true },
    jour: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    numero: { type: Number, required: true, min: 1 },
    nomComplet: { type: String, required: true, trim: true, maxlength: 120 },
    IdPatient: { type: String },
    codeDossier: { type: String, maxlength: 60 },
    codePrestation: { type: String, maxlength: 60 },
    consultationId: { type: String },
    // Référence source générique "<type>:<id>" (consultation, examen,
    // prestation, prescription) : garantit l'idempotence par ligne métier.
    reference: { type: String, maxlength: 120 },
    serviceCourant: { type: String, required: true, enum: SERVICES_FILE },
    medecinId: { type: String },
    medecinNom: { type: String, maxlength: 120 },
    statut: { type: String, required: true, enum: STATUTS_TICKET, default: "en_attente" },
    dernierAppel: { type: dernierAppelSchema, default: null },
    historique: { type: [historiqueSchema], default: [] },
    version: { type: Number, default: 0 },
    creePar: { type: String, required: true },
  },
  { timestamps: true, strict: "throw" }
);

ticketSchema.index({ entrepriseId: 1, jour: 1, numero: 1 }, { unique: true });
// Idempotence : une consultation ne produit qu'un ticket par jour.
ticketSchema.index(
  { entrepriseId: 1, jour: 1, consultationId: 1 },
  {
    unique: true,
    partialFilterExpression: { consultationId: { $exists: true, $type: "string" } },
  }
);
ticketSchema.index(
  { entrepriseId: 1, jour: 1, reference: 1 },
  {
    unique: true,
    partialFilterExpression: { reference: { $exists: true, $type: "string" } },
  }
);
ticketSchema.index({ entrepriseId: 1, jour: 1, serviceCourant: 1, statut: 1 });
ticketSchema.index({ entrepriseId: 1, jour: 1, "dernierAppel.date": -1 });

const compteurSchema = new Schema({
  _id: { type: String, required: true }, // `${entrepriseId}:${jour}`
  seq: { type: Number, required: true, default: 0 },
});

const posteSchema = new Schema({
  libelle: { type: String, required: true, trim: true, maxlength: 100 },
  service: { type: String, required: true, enum: SERVICES_FILE },
});

const ecranSchema = new Schema({
  nom: { type: String, required: true, trim: true, maxlength: 100 },
  services: { type: [String], default: [], validate: [(v: string[]) => v.every((s) => (SERVICES_FILE as readonly string[]).includes(s)), "Service inconnu"] },
  jetonHash: { type: String, maxlength: 128 },
  jetonCreeLe: { type: Date },
  actif: { type: Boolean, default: true },
});

const reglagesSchema = new Schema(
  {
    entrepriseId: { type: String, required: true },
    postes: { type: [posteSchema], default: [] },
    ecrans: { type: [ecranSchema], default: [] },
    annonce: {
      voix: { type: Boolean, default: true },
      repetitions: { type: Number, min: 1, max: 3, default: 2 },
      carillon: { type: Boolean, default: true },
      mode: { type: String, enum: MODES_ANNONCE, default: "tv" },
      genre: { type: String, enum: GENRES_VOIX, default: "auto" },
      vitesse: { type: Number, min: 0.5, max: 1.5, default: 0.8 },
      volume: { type: Number, min: 0, max: 1, default: 1 },
      elements: { type: [String], enum: ELEMENTS_ANNONCE, default: ["code", "poste"] },
      intro: { type: String, maxlength: 30, default: "Ticket" },
    },
  },
  { timestamps: true, strict: "throw" }
);

reglagesSchema.index({ entrepriseId: 1 }, { unique: true });

export const TicketAttente =
  mongoose.models.TicketAttente || mongoose.model("TicketAttente", ticketSchema);
export const CompteurTicket =
  mongoose.models.CompteurTicket || mongoose.model("CompteurTicket", compteurSchema);
export const SalleAttenteReglages =
  mongoose.models.SalleAttenteReglages ||
  mongoose.model("SalleAttenteReglages", reglagesSchema);
