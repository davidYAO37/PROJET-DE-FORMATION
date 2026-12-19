import mongoose, { Schema, InferSchemaType } from 'mongoose';
import { CONSENTEMENT_TYPES } from '@/types/documentsMedicaux';

const consentementMedicalSchema = new Schema({
  entrepriseId: { type: String, index: true },
  patientId: { type: Schema.Types.ObjectId, required: true, index: true },
  patientNom: { type: String, required: true },
  patientPrenoms: String,
  patientNumeroDossier: String,
  patientDateNaissance: Date,
  patientSexe: String,
  typeConsentement: { type: String, enum: CONSENTEMENT_TYPES, required: true },
  acte: { type: String, required: true },
  risques: { type: String, default: '' },
  // Le consentement peut être signé par le patient ou un représentant
  consentantNom: { type: String, default: '' },
  consentantLien: { type: String, default: '' },
  praticien: { type: String, required: true },
  auteurId: { type: String, required: true },
  statut: { type: String, enum: ['brouillon', 'valide'], default: 'valide', required: true },
}, { timestamps: true });

export type IConsentementMedical = InferSchemaType<typeof consentementMedicalSchema>;
export const ConsentementMedical = mongoose.models.ConsentementMedical || mongoose.model('ConsentementMedical', consentementMedicalSchema);
