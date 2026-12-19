import mongoose, { Schema, Model, Document } from "mongoose";

export type FneEnvironnement = "sandbox" | "production";
export type FneCodeTaxe = "TVA" | "TVAB" | "TVAC" | "TVAD";

/**
 * Paramètres FNE du tenant : un seul document par entreprise.
 * Le token API est remis par la DGI dans l'espace FNE (onglet Paramétrage) ;
 * l'URL de production est transmise par la DGI après validation des spécimens.
 * Le token n'est jamais renvoyé en clair dans les réponses API (maské).
 */
export interface IFneParametres {
  _id?: mongoose.Types.ObjectId;
  environnement: FneEnvironnement;
  apiToken?: string;
  urlProduction?: string;
  pointOfSale?: string;
  establishment?: string;
  /** Code taxe appliqué par défaut aux lignes de facture. */
  codeTaxeDefaut: FneCodeTaxe;
  /** Solde de stickers observé sur la dernière réponse DGI. */
  dernierSoldeStickers?: number;
  entrepriseId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type FneParametresDocument = IFneParametres & Document;

const FneParametresSchema = new Schema<IFneParametres>(
  {
    environnement: { type: String, enum: ["sandbox", "production"], default: "sandbox" },
    apiToken: { type: String },
    urlProduction: { type: String },
    pointOfSale: { type: String, maxlength: 100 },
    establishment: { type: String, maxlength: 100 },
    codeTaxeDefaut: {
      type: String,
      enum: ["TVA", "TVAB", "TVAC", "TVAD"],
      default: "TVA",
    },
    dernierSoldeStickers: { type: Number },
    entrepriseId: { type: String },
  },
  { timestamps: true }
);

export const FneParametres: Model<IFneParametres> =
  mongoose.models.FneParametres ||
  mongoose.model<IFneParametres>("FneParametres", FneParametresSchema);
