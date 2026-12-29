import mongoose, { Model, Schema } from "mongoose";

export type TypeFactureNettoyage = "Consultation" | "Facturation" | "ExamenHospitalisation";

/**
 * Trace d'un « nettoyage » de la liste des factures à solder :
 * remise à zéro de Restapayer sans toucher aux encaissements (facture déjà réglée
 * par un autre canal). Chaque ligne garde l'ancienne valeur pour restauration.
 */
export interface INettoyageFacture extends Omit<Document, "_id"> {
    _id?: string;
    DateNettoyage?: Date;
    NettoyePar?: string;
    Motif?: string;
    typeFacture?: TypeFactureNettoyage;
    sourceId?: string;
    CodePrestation?: string;
    Patient?: string;
    Designation?: string;
    RestapayerAvant?: number;
    StatutPaiementAvant?: string;
    restaure?: boolean;
    RestaureLe?: Date;
    RestaurePar?: string;
    entrepriseId?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

const NettoyageFactureSchema = new Schema<INettoyageFacture>(
    {
        DateNettoyage: { type: Date, default: Date.now },
        NettoyePar: { type: String, maxlength: 80 },
        Motif: { type: String, maxlength: 200 },
        typeFacture: { type: String, enum: ["Consultation", "Facturation", "ExamenHospitalisation"] },
        sourceId: { type: String, maxlength: 60 },
        CodePrestation: { type: String, maxlength: 50 },
        Patient: { type: String, maxlength: 150 },
        Designation: { type: String, maxlength: 200 },
        RestapayerAvant: { type: Number },
        StatutPaiementAvant: { type: String, maxlength: 50 },
        restaure: { type: Boolean, default: false },
        RestaureLe: { type: Date },
        RestaurePar: { type: String, maxlength: 80 },
        entrepriseId: { type: String },
    },
    { timestamps: true }
);

NettoyageFactureSchema.index({ sourceId: 1, typeFacture: 1, DateNettoyage: -1 });

export const NettoyageFacture: Model<INettoyageFacture> =
    mongoose.models.NettoyageFacture ||
    mongoose.model<INettoyageFacture>("NettoyageFacture", NettoyageFactureSchema);
