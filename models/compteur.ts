import mongoose, { Schema, Document, Model } from "mongoose";

export interface ICompteur extends Omit<Document, '_id'> {
  _id: mongoose.Types.ObjectId | string;
  tenantId: string;
  scope: string;
  seq: number;
}

const CompteurSchema = new Schema<ICompteur>(
  {
    tenantId: { type: String, required: true },
    scope: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

CompteurSchema.index({ tenantId: 1, scope: 1 }, { unique: true });

export const Compteur: Model<ICompteur> = mongoose.models.Compteur || mongoose.model<ICompteur>("Compteur", CompteurSchema);
