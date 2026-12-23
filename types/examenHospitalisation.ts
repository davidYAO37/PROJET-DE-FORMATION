// types/ExamenHospitalisation.ts
export type Acte = {
    designation: string;
    lettreCle: string;
    prixUnitaire: number;
    quantite: number;
    prixTotal: number;
    coef: number;
    coefAssur?: number;
    surplus: number;
    montantMedecin: number;
    _id?: string;
    date?: string;
    idFamille?: string;
    idType?: string;
    montantacte?: number;
    montantAssurance?: number;
    montantPatient?: number;
    montantSurplus?: number;
    montantReliquat?: number;
    montantTotal?: number;
    idActe?: string;
    idExamenHospitalisation?: string;
    idActeClinique?: string;
    partAssurance?: number;
    Partassure?: number;
    reliquat?: number;
    totalRelicatCoefAssur?: number;
    montantMedExecutant?: number
};

export type Assurance = {
    assuranceId: string;
    designationassurance: string;
    type: string;
    taux: number;
    matricule: string;
    numeroBon: string;
    societe: string;
    societeId?: string;
    accepteSurplus?: boolean;
    numero: string;
    adherent: string;
};

export type ExamenHospitalisationForm = {
    patientId: string;
    medecinId: string;
    apporteurId: string;
    apporteurNom: string;
    apporteurPassageId?: string;
    medecinAnesthesisteId: string;
    dateEntree: string;
    dateSortie: string;
    DatePres: Date;
    nombreDeJours: number;
    diagnostic: string;
    observations: string;
    actes: Acte[];
    typeacte: string;
    Assure: string
    medecinPrescripteur: string;
    medecinPrescripteurId?: string;
    medecinPrescripteurExterne?: boolean;
    assurance: Assurance;
    factureTotal: number;
    resteAPayer: number;
    partAssurance: number;
    Partassure: number;
    surplus: number;
    Rclinique: string;
    societePatient: string;
    CodePrestation: string
    Designationtypeacte: string
    reduction: number;
    MotifRemise: string;
    TotalapayerPatient: number;
    // Legacy / alternate field names (optional) used across the codebase
    PatientP?: string;
    IdPatient?: string;
    MontantRecu?: number;
    IDASSURANCE?: string;
    IDSOCIETEASSURANCE?: string;
    IDSOCIETEPARTENAIRE?: string;
    accepteSurplus?: boolean;
    Souscripteur?: string;
    SOCIETE_PATIENT?: string;
    TotalPaye?: number;
    Taux?: number;
    NumBon?: string;
    numeroBon?: string;
    NomMed?: string;
    Numcarte?: string;
    IDTYPE_ACTE?: string;
    Payeoupas?: boolean;
    TotalReliquatPatient?: number;
    StatutPaiement?: string;
    tauxreduction?: number;
    Modepaiement?: string;
    MontantMedecinExécutant?: number;
    TotaleTaxe?: number;
    //Assure?: boolean;
    IDMEDECIN?: string;
    Code_dossier?: string;
    sexe?: string;
    societePartenaireId?: string;
    societePartenaire?: string;
    aFacturer?: boolean;
};

// ✅ Valeur par défaut centralisée
export const defaultFormData: ExamenHospitalisationForm = {
    patientId: "",
    medecinId: "",
    apporteurId: "",
    apporteurNom: "",
    medecinAnesthesisteId: "",
    dateEntree: "",
    dateSortie: "",
    DatePres: new Date(),
    nombreDeJours: 0,
    diagnostic: "",
    observations: "",
    actes: [],
    typeacte: "",
    Assure: "NON ASSURE",
    medecinPrescripteur: "",
    Rclinique: "",
    societePatient: "",
    assurance: {
        assuranceId: "",
        designationassurance: "",
        type: "",
        taux: 0,
        matricule: "",
        numeroBon: "",
        societe: "",
        numero: "",
        adherent: "",
    },
    factureTotal: 0,
    resteAPayer: 0,
    partAssurance: 0,
    Partassure: 0,
    surplus: 0,
    CodePrestation: "",
    Designationtypeacte: "",
    reduction: 0,
    MotifRemise: "",
    TotalapayerPatient: 0,
    sexe: "",
    societePartenaireId: "",
    societePartenaire: "",
    aFacturer: false
};
