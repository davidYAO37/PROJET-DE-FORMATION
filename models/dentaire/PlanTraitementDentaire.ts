import mongoose, { Schema, Document, Model } from "mongoose";

export const STATUTS_LIGNE_PLAN = [
  "propose",
  "accepte",
  "realise",
  "annule",
] as const;

export const STATUTS_PLAN = [
  "en_cours",
  "accepte",
  "termine",
  "annule",
] as const;

export type StatutLignePlan = (typeof STATUTS_LIGNE_PLAN)[number];
export type StatutPlan = (typeof STATUTS_PLAN)[number];

export interface ILignePlanTraitement {
  dent?: number; // numéro FDI optionnel
  idActe?: mongoose.Types.ObjectId; // référence ActeClinique
  designation: string;
  qte: number;
  prix: number;
  statut: StatutLignePlan;
  consultationId?: mongoose.Types.ObjectId; // consultation utilisée à la facturation
  idLignePrestation?: mongoose.Types.ObjectId; // ligne de prestation créée à la facturation
}

export interface IPlanTraitementDentaire extends Omit<Document, "_id"> {
  _id: string;
  IdPatient: mongoose.Types.ObjectId;
  Code_dossier?: string;
  PatientNom?: string;
  PatientPrenoms?: string;
  titre: string;
  statut: StatutPlan;
  consultationId?: mongoose.Types.ObjectId; // consultation de facturation du devis
  examenId?: mongoose.Types.ObjectId;       // ExamenHospitalisation "DENTISTERIE" associé
  CodePrestation?: string;                  // CodePrestation de cette consultation
  lignes: ILignePlanTraitement[];
  CreePar?: string;
  entrepriseId?: string;
}

const LignePlanSchema = new Schema<ILignePlanTraitement>(
  {
    dent: { type: Number },
    idActe: { type: Schema.Types.ObjectId, ref: "ActeClinique" },
    designation: { type: String, required: true, maxlength: 200 },
    qte: { type: Number, default: 1, min: 1 },
    prix: { type: Number, default: 0, min: 0 },
    statut: { type: String, enum: STATUTS_LIGNE_PLAN, default: "propose" },
    consultationId: { type: Schema.Types.ObjectId, ref: "Consultation" },
    idLignePrestation: { type: Schema.Types.ObjectId, ref: "LignePrestation" },
  },
  { _id: true }
);

const PlanTraitementDentaireSchema = new Schema<IPlanTraitementDentaire>(
  {
    IdPatient: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    Code_dossier: { type: String },
    PatientNom: { type: String },
    PatientPrenoms: { type: String },
    titre: { type: String, required: true, maxlength: 200 },
    statut: { type: String, enum: STATUTS_PLAN, default: "en_cours" },
    consultationId: { type: Schema.Types.ObjectId, ref: "Consultation" },
    examenId: { type: Schema.Types.ObjectId, ref: "ExamenHospitalisation" },
    CodePrestation: { type: String },
    lignes: { type: [LignePlanSchema], default: [] },
    CreePar: { type: String },
    entrepriseId: { type: String },
  },
  { timestamps: true }
);

PlanTraitementDentaireSchema.index({ IdPatient: 1, entrepriseId: 1 });

export const PlanTraitementDentaire: Model<IPlanTraitementDentaire> =
  mongoose.models.PlanTraitementDentaire ||
  mongoose.model<IPlanTraitementDentaire>(
    "PlanTraitementDentaire",
    PlanTraitementDentaireSchema
  );
