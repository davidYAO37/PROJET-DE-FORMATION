
import mongoose, { Schema, model, Document, Types, Model } from 'mongoose';

export interface IExamenHospitalisation extends Omit<Document, '_id'> {
    _id: string
    CodePrestation?: string;
    numeroAutomate?: string;
    NomMed?: string;
    PatientP?: string;
    Code_dossier?: string;
    DatePres?: Date;
    SaisiPar?: string;
    Rclinique?: string;
    Montanttotal?: number;
    TotalPaye?: number;
    TotaleTaxe?: number;
    MontantRecu?: number;
    reduction?: number;
    tauxreduction?: number;
    MotifRemise?: string;
    Restapayer?: number;
    DateEncaissement?: Date;
    TotalapayerPatient?: number;
    SocieteP?: string;
    PartAssuranceP?: number;
    Partassure?: number;
    /** Montant réellement accordé par l'assurance (accord partiel global). */
    MontantAccordeAssurance?: number;
    Assurance?: string;
    Taux?: string;
    IDASSURANCE?: Types.ObjectId;
    IDTYPE_ACTE?: String;
    FacturePar?: string;
    IdPatient?: Types.ObjectId;
    CompteClient?: boolean;
    ModifierPar?: string;
    HeureModif?: string;
    IDAPPORTEUR?: number;
    Entrele?: Date;
    SortieLe?: Date;
    Chambre?: string;
    nombreDeJours?: number;
    Numcarte?: string;
    Designationtypeacte?: string;
    StatutFacture?: boolean;
    Numfacture?: string;
    NumBon?: string;
    MontantMedecin?: number;
    PartApporteur?: number;
    idMedecin?: Types.ObjectId;
    idMedecinAnesthesiste?: Types.ObjectId;
    prescripteurExterne?: boolean;
    idPrescripteurExterne?: Types.ObjectId;
    Statumed?: string;
    BanqueC?: string;
    NumCheque?: string;
    Modepaiement?: string;
    TotalReliquatPatient?: number;
    CautionPatient?: number;
    Assure?: string;
    MontantMedecinExécutant?: number;
    NummedecinExécutant?: string;
    MedecinExécutant?: string;
    Payeoupas?: boolean;
    resultatacte?: string;
    StatutApporteur?: string;
    Statutexécutant?: string;
    ObservationC?: string;
    Receptionnerpar?: string;
    Datetransferbiologiste?: Date;
    Transferepar?: string;
    DATERECEPTIONNER?: Date;
    Heurereception?: string;
    Heure_service?: string;
    dateretour?: Date;
    Document?: Buffer;
    ExtensionF?: string;
    Souscripteur?: string;
    Heure_Facturation?: string;
    CONCLUSIONGENE?: string;
    NumCarteVisa?: string;
    NumCompteVisa?: string;
    DateValidation?: Date;
    resultatRemisPar?: string;
    resultatRemisParId?: Types.ObjectId;
    dateRemiseResultat?: Date;
    resultatRecuPar?: string;
    telephoneReceptionResultat?: string;
    IDSOCIETEPARTENAIRE?: Types.ObjectId;
    PartenaireBilan?: string;
    ProvenanceExamen?: string;
    NIdentificationExamen?: string;
    Biologiste?: string;
    CachetBiologiste?: Buffer;
    CachetMedecin?: Buffer;
    Externe_Interne?: string;
    factureannule?: boolean;
    StatutLaboratoire?: number;
    ObservationHospitalisation?: string;
    IDCHAMBRE?: Types.ObjectId;
    IDSOCIETEASSURANCE?: Types.ObjectId;
    accepteSurplus?: boolean;
    SOCIETE_PATIENT?: string;
    statutPrescriptionMedecin?: number;
    hospitalisationId?: Types.ObjectId | string;
    consultationId?: Types.ObjectId | string;
    litId?: Types.ObjectId | string;
    avisHospitId?: Types.ObjectId | string;
    sourceType?: 'avis_medecin' | 'manuel';
    motifHospitalisation?: string;
    service?: string;
    typeVisiteur?: 'assure' | 'non_assure' | 'compte_client';
    heureEntree?: string;
    heureSortie?: string;
    statutHospitalisation?: 'en_cours' | 'sortie' | 'transfere' | 'decede';
    montantChambre?: number;
    montantActes?: number;
    montantExamens?: number;
    montantMedicaments?: number;
    montantSoins?: number;
    montantHonoraires?: number;
    remise?: number;
    entrepriseId?: string;
    resultatSaisiePar?: string;
    dateSaisieResultat?: Date;
    sexe?: string;
}

const ExamenHospitalisationSchema = new Schema<IExamenHospitalisation>(
    {
        CodePrestation: { type: String, maxlength: 50 },
        numeroAutomate: { type: String, match: /^\d+$/ },
        NomMed: { type: String, maxlength: 250 },
        PatientP: { type: String, maxlength: 250 },
        Code_dossier: { type: String },
        DatePres: { type: Date },
        SaisiPar: { type: String, maxlength: 60 },
        Rclinique: { type: String, maxlength: 250 },
        Montanttotal: { type: Number },
        TotalPaye: { type: Number },
        TotaleTaxe: { type: Number },
        MontantRecu: { type: Number },
        reduction: { type: Number },
        tauxreduction: { type: Number },
        MotifRemise: { type: String, maxlength: 100 },
        Restapayer: { type: Number },
        DateEncaissement: { type: Date },
        TotalapayerPatient: { type: Number },
        SocieteP: { type: String, maxlength: 100 },
        PartAssuranceP: { type: Number },
        Partassure: { type: Number },
        MontantAccordeAssurance: { type: Number },
        Assurance: { type: String, maxlength: 50 },
        Taux: { type: String, maxlength: 4 },
        IDASSURANCE: { type: Schema.Types.ObjectId, ref: 'Assurance' },
        IDTYPE_ACTE: { type: String },
        FacturePar: { type: String, maxlength: 50 },
        IdPatient: { type: Schema.Types.ObjectId, ref: 'Patient' },
        CompteClient: { type: Boolean },
        ModifierPar: { type: String, maxlength: 50 },
        HeureModif: { type: String, maxlength: 10 },
        IDAPPORTEUR: { type: Number },
        Entrele: { type: Date },
        SortieLe: { type: Date },
        Chambre: { type: String, maxlength: 50 },
        nombreDeJours: { type: Number },
        Numcarte: { type: String, maxlength: 50 },
        Designationtypeacte: { type: String, maxlength: 100 },
        StatutFacture: { type: Boolean },
        Numfacture: { type: String, maxlength: 50 },
        NumBon: { type: String, maxlength: 50 },
        MontantMedecin: { type: Number },
        PartApporteur: { type: Number },
        idMedecin: { type: Schema.Types.ObjectId, ref: 'Medecin' },
        idMedecinAnesthesiste: { type: Schema.Types.ObjectId, ref: 'Medecin' },
        // Prescripteur externe (registre) : nom dupliqué dans NomMed, jamais payé
        prescripteurExterne: { type: Boolean },
        idPrescripteurExterne: { type: Schema.Types.ObjectId, ref: 'PrescripteurExterne' },
        Statumed: { type: String, maxlength: 5 },
        BanqueC: { type: String, maxlength: 50 },
        NumCheque: { type: String, maxlength: 50 },
        Modepaiement: { type: String, maxlength: 50 },
        TotalReliquatPatient: { type: Number },
        CautionPatient: { type: Number },
        Assure: { type: String, maxlength: 25 },
        MontantMedecinExécutant: { type: Number },
        NummedecinExécutant: { type: String },
        MedecinExécutant: { type: String, maxlength: 50 },
        Payeoupas: { type: Boolean },
        resultatacte: { type: String },
        StatutApporteur: { type: String, maxlength: 5 },
        Statutexécutant: { type: String, maxlength: 5 },
        StatutLaboratoire: { type: Number },
        ObservationC: { type: String, maxlength: 120 },
        Receptionnerpar: { type: String, maxlength: 60 },
        Datetransferbiologiste: { type: Date },
        Transferepar: { type: String, maxlength: 60 },
        DATERECEPTIONNER: { type: Date },
        Heurereception: { type: String, maxlength: 10 },
        Heure_service: { type: String, maxlength: 10 },
        dateretour: { type: Date },
        Document: { type: Buffer },
        ExtensionF: { type: String, maxlength: 10 },
        Souscripteur: { type: String, maxlength: 60 },
        Heure_Facturation: { type: String, maxlength: 10 },
        CONCLUSIONGENE: { type: String, maxlength: 1000 },
        NumCarteVisa: { type: String, maxlength: 50 },
        NumCompteVisa: { type: String, maxlength: 50 },
        DateValidation: { type: Date },
        resultatRemisPar: { type: String, maxlength: 200 },
        resultatRemisParId: { type: Schema.Types.ObjectId, ref: 'User' },
        dateRemiseResultat: { type: Date },
        resultatRecuPar: { type: String, maxlength: 150 },
        telephoneReceptionResultat: { type: String, maxlength: 30 },
        IDSOCIETEPARTENAIRE: { type: Schema.Types.ObjectId, ref: 'Societe' },
        PartenaireBilan: { type: String, maxlength: 100 },
        ProvenanceExamen: { type: String, maxlength: 150 },
        NIdentificationExamen: { type: String, maxlength: 50 },
        Biologiste: { type: String, maxlength: 60 },
        CachetBiologiste: { type: Buffer },
        CachetMedecin: { type: Buffer },
        Externe_Interne: { type: String, maxlength: 15 },
        factureannule: { type: Boolean },
        ObservationHospitalisation: { type: String },
        IDCHAMBRE: { type: Schema.Types.ObjectId, ref: 'Chambre' },
        IDSOCIETEASSURANCE: { type: Schema.Types.ObjectId, ref: 'SocieteAssurance' },
        accepteSurplus: { type: Boolean, default: true },
        SOCIETE_PATIENT: { type: String, maxlength: 60 },
        statutPrescriptionMedecin: { type: Number },
        hospitalisationId: { type: Schema.Types.ObjectId, index: true },
        consultationId: { type: Schema.Types.ObjectId, ref: 'Consultation', index: true },
        litId: { type: Schema.Types.ObjectId, ref: 'Lit', index: true },
        avisHospitId: { type: Schema.Types.ObjectId, ref: 'AvisHospit', index: true },
        sourceType: { type: String, enum: ['avis_medecin', 'manuel'] },
        motifHospitalisation: { type: String },
        service: { type: String },
        typeVisiteur: { type: String, enum: ['assure', 'non_assure', 'compte_client'] },
        heureEntree: { type: String, maxlength: 10 },
        heureSortie: { type: String, maxlength: 10 },
        statutHospitalisation: { type: String, enum: ['en_cours', 'sortie', 'transfere', 'decede'] },
        montantChambre: { type: Number, default: 0 },
        montantActes: { type: Number, default: 0 },
        montantExamens: { type: Number, default: 0 },
        montantMedicaments: { type: Number, default: 0 },
        montantSoins: { type: Number, default: 0 },
        montantHonoraires: { type: Number, default: 0 },
        remise: { type: Number, default: 0 },
        entrepriseId: { type: String },
        resultatSaisiePar: { type: String, maxlength: 60 },
        dateSaisieResultat: { type: Date },
        sexe: { type: String, maxlength: 10 },
    },
    { timestamps: true }
);
ExamenHospitalisationSchema.index({ entrepriseId: 1, numeroAutomate: 1 }, { unique: true, partialFilterExpression: { numeroAutomate: { $type: 'string' } } });

export const ExamenHospitalisation: Model<IExamenHospitalisation> = mongoose.models.ExamenHospitalisation || mongoose.model<IExamenHospitalisation>('ExamenHospitalisation', ExamenHospitalisationSchema);