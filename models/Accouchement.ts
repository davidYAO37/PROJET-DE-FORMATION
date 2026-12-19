import mongoose, { Schema, Document, Model } from 'mongoose';
import {
  DECHIRURES,
  Dechirure,
  ETATS_NOUVEAU_NE,
  EtatNouveauNe,
  MODES_ACCOUCHEMENT,
  ModeAccouchement,
  SEXES_NOUVEAU_NE,
  STATUTS_ACCOUCHEMENT,
  StatutAccouchement,
} from '@/lib/accouchement';

export interface INouveauNe {
  Patient?: mongoose.Types.ObjectId;
  sexe: (typeof SEXES_NOUVEAU_NE)[number];
  poids?: number;
  taille?: number;
  apgar1?: number;
  apgar5?: number;
  apgar10?: number;
  etat: EtatNouveauNe;
  allaitementPrecoce?: boolean;
  notes?: string;
}

export interface ISuiviTravail {
  date: Date;
  dilatation?: number;
  rcf?: number;
  notes?: string;
  saisiPar?: string;
}

export interface IAccouchement extends Omit<Document, '_id'> {
  _id: mongoose.Types.ObjectId | string;
  Grossesse: mongoose.Types.ObjectId;
  Patient: mongoose.Types.ObjectId;
  Code_dossier?: string;
  statut: StatutAccouchement;
  dateDebutTravail?: Date;
  dateAccouchement?: Date;
  mode: ModeAccouchement;
  lieu?: string;
  realisePar?: string;
  assistePar?: string;
  episiotomie?: boolean;
  dechirure?: Dechirure;
  sutures?: boolean;
  complications?: string;
  dureeTravailMin?: number;
  suiviTravail: ISuiviTravail[];
  nouveauNes: INouveauNe[];
  CodePrestation?: string;
  Notes?: string;
  historique: { action: string; par?: string; date: Date; detail?: string }[];
  version: number;
  entrepriseId?: string;
}

const nouveauNeSchema = new Schema<INouveauNe>(
  {
    Patient:            { type: Schema.Types.ObjectId, ref: 'Patient' },
    sexe:               { type: String, required: true, enum: SEXES_NOUVEAU_NE as unknown as string[] },
    poids:              { type: Number, min: 0, max: 10000 },
    taille:             { type: Number, min: 0, max: 80 },
    apgar1:             { type: Number, min: 0, max: 10 },
    apgar5:             { type: Number, min: 0, max: 10 },
    apgar10:            { type: Number, min: 0, max: 10 },
    etat:               { type: String, required: true, enum: ETATS_NOUVEAU_NE as unknown as string[], default: 'vivant' },
    allaitementPrecoce: { type: Boolean },
    notes:              { type: String, maxlength: 500 },
  },
  { _id: true }
);

const suiviTravailSchema = new Schema<ISuiviTravail>(
  {
    date:       { type: Date, required: true },
    dilatation: { type: Number, min: 0, max: 10 },
    rcf:        { type: Number, min: 0, max: 300 },
    notes:      { type: String, maxlength: 500 },
    saisiPar:   { type: String, maxlength: 100 },
  },
  { _id: true }
);

const AccouchementSchema = new Schema<IAccouchement>(
  {
    Grossesse:        { type: Schema.Types.ObjectId, ref: 'Grossesse', required: true },
    Patient:          { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    Code_dossier:     { type: String },
    statut:           { type: String, required: true, enum: STATUTS_ACCOUCHEMENT as unknown as string[], default: 'termine' },
    dateDebutTravail: { type: Date },
    dateAccouchement: { type: Date, required(this: IAccouchement) { return this.statut !== 'en_travail'; } },
    mode:             { type: String, required: true, enum: MODES_ACCOUCHEMENT as unknown as string[], default: 'eutocique' },
    lieu:             { type: String, maxlength: 100 },
    realisePar:       { type: String, maxlength: 100 },
    assistePar:       { type: String, maxlength: 100 },
    episiotomie:      { type: Boolean },
    dechirure:        { type: String, enum: DECHIRURES as unknown as string[] },
    sutures:          { type: Boolean },
    complications:    { type: String, maxlength: 1000 },
    dureeTravailMin:  { type: Number, min: 0 },
    suiviTravail:     { type: [suiviTravailSchema], default: [] },
    nouveauNes:       { type: [nouveauNeSchema], default: [] },
    CodePrestation:   { type: String, maxlength: 50 },
    Notes:            { type: String, maxlength: 2000 },
    historique:       { type: [{ action: String, par: String, date: Date, detail: String }], default: [] },
    version:          { type: Number, default: 0 },
    entrepriseId:     { type: String },
  },
  { timestamps: true, strict: 'throw' }
);

// Un seul accouchement par grossesse.
AccouchementSchema.index({ Grossesse: 1, entrepriseId: 1 }, { unique: true });

export const Accouchement: Model<IAccouchement> =
  mongoose.models.Accouchement || mongoose.model<IAccouchement>('Accouchement', AccouchementSchema);
