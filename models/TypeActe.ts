import mongoose, { Schema, Document, Model } from "mongoose";

export interface ITypeActe extends Document {
    Designation: string;
    Hospitalisation: boolean;
    LettresCles?: string[];
    ActesInclus?: string[]; // ids d'actes rattachés manuellement (même si lettre clé différente)
    ActesExclus?: string[]; // ids d'actes retirés du type malgré leur lettre clé
}

const TypeActeSchema: Schema = new Schema({
    Designation: { type: String },
    Hospitalisation: { type: Boolean, default: false },
    LettresCles: { type: [String], default: [] },
    ActesInclus: { type: [String], default: [] },
    ActesExclus: { type: [String], default: [] },
});

export const TypeActe: Model<ITypeActe> = mongoose.models.TypeActe || mongoose.model<ITypeActe>('TypeActe', TypeActeSchema);