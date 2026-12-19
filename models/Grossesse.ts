import mongoose, { Schema, Document, Model } from 'mongoose';
import {
  MAF_VALEURS,
  METHODES_INTERRUPTION,
  MethodeInterruption,
  NIVEAUX_RISQUE,
  NiveauRisque,
  PRESENTATIONS_FOETALES,
  STATUTS_GROSSESSE,
  StatutGrossesse,
  THEMES_PREPARATION,
  ThemePreparation,
} from '@/lib/grossesse';

export interface IVisitePrenatale {
  date: Date;
  termeSA?: number;
  poids?: number;
  tensionArterielle?: string;
  hauteurUterine?: number;
  rcf?: number;
  maf?: (typeof MAF_VALEURS)[number];
  presentation?: (typeof PRESENTATIONS_FOETALES)[number];
  oedemes?: boolean;
  albuminurie?: string;
  notes?: string;
  saisiPar?: string;
}

export interface IPreparationNaissance {
  date: Date;
  theme?: ThemePreparation;
  dureeMin?: number;
  notes?: string;
  saisiPar?: string;
}

export interface IGrossesse extends Omit<Document, '_id'> {
  _id: mongoose.Types.ObjectId | string;
  Patient: mongoose.Types.ObjectId;
  Code_dossier?: string;
  statut: StatutGrossesse;
  DDR?: Date;
  DPA?: Date;
  Gestite?: number;
  Parite?: number;
  Antecedents?: string;
  NiveauRisque: NiveauRisque;
  Notes?: string;
  SageFemmeNom?: string;
  dateFin?: Date;
  motifFin?: string;
  methodeInterruption?: MethodeInterruption;
  termeSAInterruption?: number;
  visites: IVisitePrenatale[];
  preparations: IPreparationNaissance[];
  historique: { action: string; par?: string; date: Date; detail?: string }[];
  version: number;
  entrepriseId?: string;
}

const visiteSchema = new Schema<IVisitePrenatale>(
  {
    date:              { type: Date, required: true },
    termeSA:           { type: Number, min: 0, max: 45 },
    poids:             { type: Number, min: 0, max: 300 },
    tensionArterielle: { type: String, maxlength: 15 },
    hauteurUterine:    { type: Number, min: 0, max: 60 },
    rcf:               { type: Number, min: 0, max: 300 },
    maf:               { type: String, enum: MAF_VALEURS as unknown as string[] },
    presentation:      { type: String, enum: PRESENTATIONS_FOETALES as unknown as string[] },
    oedemes:           { type: Boolean },
    albuminurie:       { type: String, maxlength: 10 },
    notes:             { type: String, maxlength: 1000 },
    saisiPar:          { type: String, maxlength: 100 },
  },
  { _id: true }
);

const GrossesseSchema = new Schema<IGrossesse>(
  {
    Patient:      { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    Code_dossier: { type: String },
    statut:       { type: String, required: true, enum: STATUTS_GROSSESSE as unknown as string[], default: 'en_cours' },
    DDR:          { type: Date },
    DPA:          { type: Date },
    Gestite:      { type: Number, min: 0, max: 30 },
    Parite:       { type: Number, min: 0, max: 30 },
    Antecedents:  { type: String, maxlength: 2000 },
    NiveauRisque: { type: String, required: true, enum: NIVEAUX_RISQUE as unknown as string[], default: 'normal' },
    Notes:        { type: String, maxlength: 2000 },
    SageFemmeNom: { type: String, maxlength: 100 },
    dateFin:      { type: Date },
    motifFin:     { type: String, maxlength: 500 },
    methodeInterruption:  { type: String, enum: METHODES_INTERRUPTION as unknown as string[] },
    termeSAInterruption:  { type: Number, min: 0, max: 45 },
    visites:      { type: [visiteSchema], default: [] },
    preparations: {
      type: [new Schema<IPreparationNaissance>(
        {
          date:     { type: Date, required: true },
          theme:    { type: String, enum: THEMES_PREPARATION as unknown as string[] },
          dureeMin: { type: Number, min: 0, max: 600 },
          notes:    { type: String, maxlength: 1000 },
          saisiPar: { type: String, maxlength: 100 },
        },
        { _id: true }
      )],
      default: [],
    },
    historique:   { type: [{ action: String, par: String, date: Date, detail: String }], default: [] },
    version:      { type: Number, default: 0 },
    entrepriseId: { type: String },
  },
  { timestamps: true, strict: 'throw' }
);

// Une seule grossesse en cours par patiente (index partiel).
GrossesseSchema.index(
  { Patient: 1, entrepriseId: 1 },
  { unique: true, partialFilterExpression: { statut: 'en_cours' } }
);

export const Grossesse: Model<IGrossesse> =
  mongoose.models.Grossesse || mongoose.model<IGrossesse>('Grossesse', GrossesseSchema);
