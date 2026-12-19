import mongoose, { Schema, InferSchemaType } from 'mongoose';
import { CERTIFICAT_TYPES } from '@/types/documentsMedicaux';

const certificatMedicalSchema = new Schema({
  entrepriseId: { type: String, index: true },
  patientId: { type: Schema.Types.ObjectId, required: true, index: true },
  patientNom: { type: String, required: true },
  patientPrenoms: String,
  patientNumeroDossier: String,
  patientDateNaissance: Date,
  patientSexe: String,
  typeCertificat: { type: String, enum: CERTIFICAT_TYPES, required: true },
  corps: { type: String, required: true },
  medecin: { type: String, required: true },
  numeroOrdre: String,
  lieuEtablissement: { type: String, required: true },
  // Liens optionnels vers les objets sources (pré-remplissage / traçabilité)
  grossesseId: { type: Schema.Types.ObjectId, ref: 'Grossesse' },
  accouchementId: { type: Schema.Types.ObjectId, ref: 'Accouchement' },
  hospitalisationId: { type: Schema.Types.ObjectId },
  auteurId: { type: String, required: true },
  validePar: String,
  dateValidation: Date,
  statut: { type: String, enum: ['brouillon', 'valide'], default: 'brouillon', required: true },
}, { timestamps: true });

export type ICertificatMedical = InferSchemaType<typeof certificatMedicalSchema>;
export const CertificatMedical = mongoose.models.CertificatMedical || mongoose.model('CertificatMedical', certificatMedicalSchema);
