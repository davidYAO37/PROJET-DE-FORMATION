import mongoose, { Schema, InferSchemaType } from 'mongoose';
import { ANESTHESIE_TYPES } from '@/types/documentsMedicaux';

const ficheAnesthesieSchema = new Schema({
  entrepriseId: { type: String, index: true },
  patientId: { type: Schema.Types.ObjectId, required: true, index: true },
  patientNom: { type: String, required: true },
  patientPrenoms: String,
  patientNumeroDossier: String,
  dateActe: { type: Date, required: true },
  intervention: { type: String, required: true },
  chirurgien: { type: String, default: '' },
  anesthesiste: { type: String, required: true },
  typeAnesthesie: { type: String, enum: ANESTHESIE_TYPES, required: true },
  classeASA: { type: String, default: '' },
  jeune: { type: String, default: '' },
  produits: { type: String, default: '' },
  monitorage: { type: String, default: '' },
  incidents: { type: String, default: '' },
  reveilPostOp: { type: String, default: '' },
  hospitalisationId: { type: Schema.Types.ObjectId },
  auteurId: { type: String, required: true },
  statut: { type: String, enum: ['brouillon', 'valide'], default: 'brouillon', required: true },
}, { timestamps: true });

export type IFicheAnesthesie = InferSchemaType<typeof ficheAnesthesieSchema>;
export const FicheAnesthesie = mongoose.models.FicheAnesthesie || mongoose.model('FicheAnesthesie', ficheAnesthesieSchema);
