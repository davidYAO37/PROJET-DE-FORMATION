import mongoose, { Schema, Model, Types } from "mongoose";

export type FneTypeDocument = "vente" | "avoir";
export type FneStatut =
  | "a_certifier"
  | "en_cours"
  | "certifiee"
  | "erreur"
  | "avoir_emis";

/**
 * Document FNE lié à une facture (Facturation) : certification, avoirs et
 * journal. La clé d'idempotence stable évite de consommer deux stickers sur un
 * double envoi ; la réservation passe par une transition atomique
 * a_certifier/erreur -> en_cours avant l'appel DGI.
 */
export interface IFneAvoir {
  referenceFne?: string;
  emisLe?: Date;
  emisPar?: string;
  motif?: string;
  montant?: number;
  reponse?: Record<string, unknown>;
}

export interface IFneDocument {
  _id?: Types.ObjectId;
  factureId: Types.ObjectId;
  typeDocument: FneTypeDocument;
  statut: FneStatut;
  /** Clé stable : factureId pour la vente, factureId+index pour les avoirs. */
  cleIdempotence: string;
  /** Identifiant du document côté plateforme FNE (sert au refund). */
  fneId?: string;
  referenceFne?: string;
  /** Token/URL de vérification retourné par la DGI (matérialisé en QR). */
  tokenQr?: string;
  soldeStickers?: number;
  montant?: number;
  template?: string;
  payloadEnvoye?: Record<string, unknown>;
  reponseFne?: Record<string, unknown>;
  erreur?: string;
  tentatives: number;
  avoirs: IFneAvoir[];
  certifieLe?: Date;
  certifiePar?: string;
  modifieLe?: Date;
  entrepriseId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const FneAvoirSchema = new Schema<IFneAvoir>(
  {
    referenceFne: { type: String },
    emisLe: { type: Date },
    emisPar: { type: String, maxlength: 60 },
    motif: { type: String, maxlength: 300 },
    montant: { type: Number },
    reponse: { type: Schema.Types.Mixed },
  },
  { _id: false }
);

const FneDocumentSchema = new Schema<IFneDocument>(
  {
    factureId: { type: Schema.Types.ObjectId, ref: "Facturation", required: true },
    typeDocument: { type: String, enum: ["vente", "avoir"], default: "vente" },
    statut: {
      type: String,
      enum: ["a_certifier", "en_cours", "certifiee", "erreur", "avoir_emis"],
      default: "a_certifier",
      index: true,
    },
    cleIdempotence: { type: String, required: true, unique: true },
    fneId: { type: String },
    referenceFne: { type: String },
    tokenQr: { type: String },
    soldeStickers: { type: Number },
    montant: { type: Number },
    template: { type: String },
    payloadEnvoye: { type: Schema.Types.Mixed },
    reponseFne: { type: Schema.Types.Mixed },
    erreur: { type: String },
    tentatives: { type: Number, default: 0 },
    avoirs: { type: [FneAvoirSchema], default: [] },
    certifieLe: { type: Date },
    certifiePar: { type: String, maxlength: 60 },
    modifieLe: { type: Date },
    entrepriseId: { type: String },
  },
  { timestamps: true }
);

FneDocumentSchema.index({ factureId: 1, typeDocument: 1 });

export const FneDocument: Model<IFneDocument> =
  mongoose.models.FneDocument ||
  mongoose.model<IFneDocument>("FneDocument", FneDocumentSchema);
