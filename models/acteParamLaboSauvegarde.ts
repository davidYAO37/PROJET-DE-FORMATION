import mongoose, { Schema, Document, Types, Model } from 'mongoose';

export interface IActeParamLaboSauvegarde extends Omit<Document, '_id'> {
    _id: string;
    IDACTEP?: Types.ObjectId;
    entrepriseId?: Types.ObjectId;
    origine?: string;
    nombreParametres?: number;
    parametres?: Record<string, unknown>[];
    createdAt?: Date;
    updatedAt?: Date;
}

const ActeParamLaboSauvegardeSchema = new Schema<IActeParamLaboSauvegarde>({
    IDACTEP: { type: Schema.Types.ObjectId, ref: 'Acte' },
    entrepriseId: { type: Schema.Types.ObjectId },
    origine: { type: String, maxlength: 30 },
    nombreParametres: { type: Number },
    parametres: { type: [Schema.Types.Mixed], default: [] },
}, { timestamps: true });

export const ActeParamLaboSauvegarde: Model<IActeParamLaboSauvegarde> = mongoose.models.ActeParamLaboSauvegarde || mongoose.model<IActeParamLaboSauvegarde>('ActeParamLaboSauvegarde', ActeParamLaboSauvegardeSchema);
