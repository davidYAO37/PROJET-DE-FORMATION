import mongoose, { Schema, Document, Model } from "mongoose";

/** États possibles d'une dent sur l'odontogramme. */
export const ETATS_DENT = [
  "saine",
  "cariee",
  "absente",
  "traitee",
  "couronne",
  "implant",
  "a_extraire",
] as const;

export type EtatDent = (typeof ETATS_DENT)[number];

/** Numérotation FDI : 11-18, 21-28, 31-38, 41-48. */
export const DENTS_FDI: number[] = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
];

export interface IDentOdontogramme {
  numero: number; // numéro FDI
  etat: EtatDent;
  note?: string;
}

export interface IOdontogramme extends Omit<Document, "_id"> {
  _id: string;
  IdPatient: mongoose.Types.ObjectId;
  Code_dossier?: string;
  dents: IDentOdontogramme[];
  ModifiePar?: string;
  entrepriseId?: string;
}

const DentSchema = new Schema<IDentOdontogramme>(
  {
    numero: { type: Number, required: true },
    etat: { type: String, required: true, enum: ETATS_DENT },
    note: { type: String, maxlength: 200 },
  },
  { _id: false }
);

const OdontogrammeSchema = new Schema<IOdontogramme>(
  {
    IdPatient: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    Code_dossier: { type: String },
    dents: { type: [DentSchema], default: [] },
    ModifiePar: { type: String },
    entrepriseId: { type: String },
  },
  { timestamps: true }
);

// Un seul odontogramme par patient (et par entreprise sur connexion partagée)
OdontogrammeSchema.index({ IdPatient: 1, entrepriseId: 1 }, { unique: true });

export const Odontogramme: Model<IOdontogramme> =
  mongoose.models.Odontogramme ||
  mongoose.model<IOdontogramme>("Odontogramme", OdontogrammeSchema);
