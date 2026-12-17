import mongoose, { Schema, Document, Model } from "mongoose";

// Prescripteur externe : médecin d'une autre structure qui envoie des examens
// ou des radios à exécuter. Identifié sur les documents, jamais payé.
export interface IPrescripteurExterne extends Omit<Document, '_id'> {
    _id: mongoose.Types.ObjectId | string;
    nom: string;
    prenoms?: string;
    specialite?: string;
    telephone?: string;
    actif: boolean;
    entrepriseId?: string;
}

const PrescripteurExterneSchema = new Schema<IPrescripteurExterne>(
    {
        nom: { type: String, required: true },
        prenoms: { type: String },
        specialite: { type: String },
        telephone: { type: String },
        actif: { type: Boolean, default: true },
        entrepriseId: { type: String },
    },
    { timestamps: true }
);

export const PrescripteurExterne: Model<IPrescripteurExterne> =
    mongoose.models.PrescripteurExterne || mongoose.model<IPrescripteurExterne>("PrescripteurExterne", PrescripteurExterneSchema);
