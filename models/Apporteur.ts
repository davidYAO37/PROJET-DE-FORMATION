import mongoose, { Model, Schema } from "mongoose";

export interface IApporteur {
    _id: mongoose.Types.ObjectId | string;
    nom: string;
    telephone?: string;
    adresse?: string;
    typeApporteur?: string;
    notes?: string;
    taux: number;
    actif: boolean;
    idPrescripteurExterne?: mongoose.Types.ObjectId;
    entrepriseId?: string;
}

const ApporteurSchema = new Schema<IApporteur>({
    nom: { type: String, required: true, trim: true },
    telephone: { type: String, trim: true },
    adresse: { type: String, trim: true },
    typeApporteur: { type: String, trim: true },
    notes: { type: String, trim: true },
    taux: { type: Number, required: true, min: 0, max: 100 },
    actif: { type: Boolean, default: true },
    idPrescripteurExterne: { type: Schema.Types.ObjectId, ref: "PrescripteurExterne" },
    entrepriseId: { type: String },
}, { timestamps: true });

export const Apporteur: Model<IApporteur> = mongoose.models.Apporteur || mongoose.model<IApporteur>("Apporteur", ApporteurSchema);
