import mongoose, { Schema, model, Model } from "mongoose";

/**
 * Compteur atomique de numérotation des CodePrestation de consultations.
 * Un seul document par base tenant (_id "consultation"), incrémenté par
 * $inc : contrairement à countDocuments, il est insensible aux suppressions
 * et aux enregistrements simultanés.
 */
export interface ICompteurPrestation {
  _id: string;
  seq: number;
}

export const CompteurPrestationSchema = new Schema<ICompteurPrestation>({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});

export const CompteurPrestation: Model<ICompteurPrestation> =
  mongoose.models.CompteurPrestation || model<ICompteurPrestation>("CompteurPrestation", CompteurPrestationSchema);
