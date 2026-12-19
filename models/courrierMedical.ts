import mongoose, { Schema, InferSchemaType } from 'mongoose';
import { COURRIER_TYPES } from '@/types/documentsMedicaux';

const courrierMedicalSchema = new Schema({
  entrepriseId: { type: String, index: true },
  patientId: { type: Schema.Types.ObjectId, required: true, index: true },
  patientNom: { type: String, required: true },
  patientPrenoms: String,
  patientNumeroDossier: String,
  patientDateNaissance: Date,
  patientSexe: String,
  typeCourrier: { type: String, enum: COURRIER_TYPES, required: true },
  destinataire: { type: String, default: '' },
  qualiteDestinataire: { type: String, default: '' },
  objet: { type: String, default: '' },
  corps: { type: String, required: true },
  signataire: { type: String, required: true },
  hospitalisationId: { type: Schema.Types.ObjectId },
  auteurId: { type: String, required: true },
  validePar: String,
  dateValidation: Date,
  statut: { type: String, enum: ['brouillon', 'valide'], default: 'brouillon', required: true },
}, { timestamps: true });

export type ICourrierMedical = InferSchemaType<typeof courrierMedicalSchema>;
export const CourrierMedical = mongoose.models.CourrierMedical || mongoose.model('CourrierMedical', courrierMedicalSchema);
