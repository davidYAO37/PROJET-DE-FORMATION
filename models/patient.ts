import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPatient extends Omit<Document, '_id'> {
  _id: mongoose.Types.ObjectId | string;
  Nom: string;
  Prenoms: string;
  sexe: string;
  Age_partient: number;
  Date_naisse: Date;
  Code_dossier: string;
  Situationgeo: string;
  Reçule: Date;
  Contact: string;
  ProvisionClient: number;
  DepenseProvision: number;
  SocieteP: string;
  Matricule: string;
  AntecedentMedico: string;
  AnteChirurgico: string;
  AnteFamille: string;
  AutreAnte: string;
  Souscripteur: string;
  AlergiePatient: string;
  IDASSURANCE: mongoose.Types.ObjectId; // relation
  Assurance: string;
  IDSOCIETEASSURANCE: mongoose.Types.ObjectId; // relation
  SOCIETE_PATIENT: string;
  Taux: number;
  TarifPatient: string;
  entrepriseId: string;
  MotDePassePortail?: string;
  portailFailedAttempts?: number;
  portailLockedUntil?: Date;
  admissionVersion?: number;
}

const PatientSchema = new Schema<IPatient>(
  {
    Nom: { type: String, required: true, maxlength: 100 },
    Prenoms: { type: String, required: true, maxlength: 100 },
    sexe: { type: String, required: true },
    Age_partient: { type: Number, required: true },
    Date_naisse: { type: Date, required: true },
    Code_dossier: { type: String, required: true },
    Situationgeo: { type: String, required: false },
    Reçule: { type: Date, required: false },
    Contact: { type: String, required: false },
    ProvisionClient: { type: Number, required: false, default: 0 },
    DepenseProvision: { type: Number, required: false, default: 0 },
    SocieteP: { type: String, required: false },
    Matricule: { type: String, required: false },
    AntecedentMedico: { type: String, required: false },
    AnteChirurgico: { type: String, required: false },
    AnteFamille: { type: String, required: false },
    AutreAnte: { type: String, required: false },
    Souscripteur: { type: String, required: false },
    AlergiePatient: { type: String, required: false },
    IDASSURANCE: { type: Schema.Types.ObjectId, ref: 'Assurance', required: false },
    Assurance: { type: String, required: false },
    IDSOCIETEASSURANCE: { type: Schema.Types.ObjectId, ref: 'SocietePatient', required: false },
    SOCIETE_PATIENT: { type: String, required: false },
    Taux: { type: Number, required: false },
    TarifPatient: { type: String, required: false },
    entrepriseId: { type: String, required: false },
    MotDePassePortail: { type: String, required: false },
    portailFailedAttempts: { type: Number, required: false, default: 0 },
    portailLockedUntil: { type: Date, required: false },
    admissionVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

PatientSchema.index({ Code_dossier: 1, entrepriseId: 1 }, { unique: true });

export const Patient: Model<IPatient> = mongoose.models.Patient || mongoose.model<IPatient>("Patient", PatientSchema);
