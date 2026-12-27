import mongoose, { Schema, Document, Model } from "mongoose";

export interface IMedecin extends Omit<Document, '_id'> {
  _id: mongoose.Types.ObjectId | string;
  nom: string;
  prenoms: string;
  specialite?: string;
  service?: string; // "medecin" (défaut) | "infirmier" | "sagefemme" — voir lib/medecin.ts
  EmailMed: string;
  TauxHonoraire?: number;
  TauxPrescription?: number;
  TauxExecution?: number;
  TauxAideOperatoire?: number;
  TauxAnesthesiste?: number;
  entrepriseId?: string;
  userId?: mongoose.Types.ObjectId;
}

const MedecinSchema = new Schema<IMedecin>(
  {
    nom: { type: String, required: true, maxlength: 100 },
    prenoms: { type: String, required: true, maxlength: 100 },
    specialite: { type: String },
    service: { type: String, default: "medecin" },
    EmailMed: { type: String },
    TauxHonoraire: { type: Number },
    TauxPrescription: { type: Number },
    TauxExecution: { type: Number },
    TauxAideOperatoire: { type: Number },
    TauxAnesthesiste: { type: Number },
    entrepriseId: { type: String },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Medecin: Model<IMedecin> =
  mongoose.models.Medecin || mongoose.model<IMedecin>("Medecin", MedecinSchema);
