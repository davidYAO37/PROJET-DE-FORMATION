import mongoose, { Schema, Document, Model } from 'mongoose';

// Archive d'un bordereau assurance annulé : snapshot complet du bordereau
// (FactureAssur) + ses lignes (LigneFacture) + ses recaps (FactureRecap),
// conservé pour l'audit après suppression des documents d'origine.
export interface IFactureAssurAnnule extends Document {
    sourceId?: string;
    Reference?: string;
    Saisirpar?: string;
    Date?: Date;
    etat_facture?: boolean;
    DateDepot?: Date;
    DepotPar?: string;
    DateRetrait?: Date;
    RetirePar?: string;
    NumChèque?: string;
    MontantTotalFacture?: number;
    Partassure?: number;
    PartAssurance?: number;
    DebutF?: Date;
    FinF?: Date;
    Assurance?: string;
    TYPEACTE?: string;
    TotalPaye?: number;
    Restapayer?: number;
    creeLe?: Date;
    lignes?: any[];
    recaps?: any[];
    nbLignes?: number;
    annulePar?: string;
    annuleLe?: Date;
    motifAnnulation?: string;
    entrepriseId?: string;
}

const FactureAssurAnnuleSchema = new Schema<IFactureAssurAnnule>({
    sourceId: { type: String },
    Reference: { type: String, maxlength: 100 },
    Saisirpar: { type: String, maxlength: 60 },
    Date: { type: Date },
    etat_facture: { type: Boolean },
    DateDepot: { type: Date },
    DepotPar: { type: String, maxlength: 100 },
    DateRetrait: { type: Date },
    RetirePar: { type: String, maxlength: 150 },
    NumChèque: { type: String, maxlength: 50 },
    MontantTotalFacture: { type: Number },
    Partassure: { type: Number },
    PartAssurance: { type: Number },
    DebutF: { type: Date },
    FinF: { type: Date },
    Assurance: { type: String, maxlength: 50 },
    TYPEACTE: { type: String, maxlength: 50 },
    TotalPaye: { type: Number },
    Restapayer: { type: Number },
    creeLe: { type: Date },
    lignes: { type: [Schema.Types.Mixed] },
    recaps: { type: [Schema.Types.Mixed] },
    nbLignes: { type: Number },
    annulePar: { type: String, maxlength: 60 },
    annuleLe: { type: Date },
    motifAnnulation: { type: String, maxlength: 500 },
    entrepriseId: { type: String },
}, { timestamps: true });

export const FactureAssurAnnule: Model<IFactureAssurAnnule> = mongoose.models.FactureAssurAnnule || mongoose.model<IFactureAssurAnnule>('FactureAssurAnnule', FactureAssurAnnuleSchema);
