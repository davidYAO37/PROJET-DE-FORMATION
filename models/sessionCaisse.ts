import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ITotalSessionCaisse {
    // Encaissements groupés par mode de paiement (toutes sources confondues)
    parMode?: { mode: string; montant: number }[];
    totalEncaisse?: number;
    especesEncaissees?: number;
    cautionsNettes?: number;
    entreesJournal?: number;
    sortiesJournal?: number;
    // fond + espèces encaissées + entrées journal - sorties journal
    especesTheorique?: number;
    nbMouvements?: number;
}

export interface ISessionCaisse extends Document {
    userId?: string;
    caissiere?: string;
    poste?: string;
    fondDeCaisse?: number;
    dateOuverture?: Date;
    statut?: 'ouverte' | 'fermee';
    dateFermeture?: Date;
    fermeePar?: string;
    fermeeParId?: string;
    forcee?: boolean;
    totaux?: ITotalSessionCaisse;
    montantCompteEspeces?: number;
    ecart?: number;
    observation?: string;
    entrepriseId?: string;
}

const SessionCaisseSchema = new Schema<ISessionCaisse>({
    userId: { type: String, required: true },
    caissiere: { type: String, required: true, maxlength: 150 },
    poste: { type: String, maxlength: 100 },
    fondDeCaisse: { type: Number, default: 0 },
    dateOuverture: { type: Date, default: Date.now },
    statut: { type: String, enum: ['ouverte', 'fermee'], default: 'ouverte' },
    dateFermeture: { type: Date },
    fermeePar: { type: String, maxlength: 150 },
    fermeeParId: { type: String },
    forcee: { type: Boolean, default: false },
    totaux: {
        parMode: [{
            mode: { type: String },
            montant: { type: Number },
        }],
        totalEncaisse: { type: Number, default: 0 },
        especesEncaissees: { type: Number, default: 0 },
        cautionsNettes: { type: Number, default: 0 },
        entreesJournal: { type: Number, default: 0 },
        sortiesJournal: { type: Number, default: 0 },
        especesTheorique: { type: Number, default: 0 },
        nbMouvements: { type: Number, default: 0 },
    },
    montantCompteEspeces: { type: Number },
    ecart: { type: Number },
    observation: { type: String, maxlength: 1000 },
    entrepriseId: { type: String },
}, { timestamps: true });

// Une seule session ouverte par utilisateur (et par entreprise sur la base partagée)
SessionCaisseSchema.index(
    { entrepriseId: 1, userId: 1 },
    { unique: true, partialFilterExpression: { statut: 'ouverte' } }
);
SessionCaisseSchema.index({ entrepriseId: 1, dateOuverture: -1 });
SessionCaisseSchema.index({ entrepriseId: 1, userId: 1, dateOuverture: -1 });

export const SessionCaisse: Model<ISessionCaisse> =
    mongoose.models.SessionCaisse || mongoose.model<ISessionCaisse>('SessionCaisse', SessionCaisseSchema);
