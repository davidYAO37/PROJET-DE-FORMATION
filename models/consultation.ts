import mongoose, { Schema, Document, Model } from "mongoose";
import { CompteurPrestationSchema } from "./compteurPrestation";

export interface IActeSupplementaire {
  idActe: string;
  designation: string;
  qte: number;
  prixClinique: number;      // montant clinique unitaire
  montantAssurance: number;  // tarif assurance/société unitaire
  partAssurance: number;     // part assurance pour la ligne (qte comprise)
  partAssure: number;        // part patient pour la ligne
  surplus: number;           // surplus patient pour la ligne
}

export interface IConsultation extends Document {
  designationC: string;
  assurance: string;
  Assure: string;                       // "NON ASSURE" | "TARIF MUTUALISTE" | "TARIF ASSURE"
  IDASSURANCE?: mongoose.Types.ObjectId;
  typePassage?: "CONSULTATION" | "EXAMEN_DIRECT";
  idPrescripteurExterne?: mongoose.Types.ObjectId;
  idApporteurPassage?: mongoose.Types.ObjectId;

  Prix_Assurance: number;
  PrixClinique: number;
  Restapayer: number;
  montantapayer: number;
  ReliquatPatient: number;

  Code_dossier: string;
  CodePrestation: string;
  Date_consulation: Date;
  Heure_Consultation: string;

  StatutC: boolean;
  StatutPaiement: string;
  Toutencaisse: boolean;

  tauxAssurance: number;
  PartAssurance: number;
  /** Montant réellement accordé par l'assurance (accord partiel sans détail). */
  MontantAccordeAssurance?: number;
  tiket_moderateur: number;
  accepteSurplus?: boolean;
  numero_carte?: string;
  NumBon?: string;
  reduction?: number;
  MotifRemise?: string;

  Recupar: string;
  IDACTE: string;
  actesSupplementaires?: IActeSupplementaire[];

  IdPatient?: mongoose.Types.ObjectId;
  Souscripteur?: string;
  PatientP?: string;
  SOCIETE_PATIENT?: string;
  IDSOCIETEASSURANCE?: string;

  Medecin?: string;
  IDMEDECIN?: mongoose.Types.ObjectId;
  MedecinExterne?: boolean;
  MontantMedecin: number;
  Sexe?: string;

  IDAPPORTEUR?: string;
  idApporteur?: mongoose.Types.ObjectId;
  acteApporteur?: string;
  tauxApporteur?: number;
  montantApporteur?: number;
  apporteurPaye?: boolean;
  statutPrescriptionMedecin?: number;
  Diagnostic?: string;
  ExamenClinique?: string;
  CodeAffection?: string;
  MotifConsultation?: string;
  ExamenParaclinique?: string;
  TraitementClinique?: string,
  ConclusionClinique?: string

  AncienMedecin?: string;
  datetransfert?: Date;
  TransfererPar?: string;


  Temperature?: string; // Temperature
  Poids?: string; // Poids
  Tension?: string; // Tension
  Pouls?: string; // Pouls
  TailleCons?: string; // TailleCons

  AttenteAccueil?: number;
  attenteMedecin?: number;


  Montantencaisse?: number;
  DateFacturation?: Date;
  Modepaiement?: string;
  Caissiere?: string;
  sessionCaisseId?: string;
  entrepriseId?: string;
  Statumed?: number;

  // Forçage « Nouveau N° » malgré un passage ouvert
  nouveauPassageForce?: boolean;
  motifNouveauPassage?: string;
  nouveauPassageForcePar?: string;
  passagePrecedent?: string;

  // Champs pour l'annulation
  StatutFacturation: boolean;
  StatutFacture?: boolean;
  Numfacture?: string;
  Ordonnerlannulation: number;
  AnnulOrdonnerPar: string;
  AnnulationOrdonneLe: Date;
  StatutAnnulation?: 'en_cours' | 'refusee' | 'validee';
  MotifAnnulationFacture?: string;
  Annulerle?: Date;
  AnnulerPar?: string;

}

const ConsultationSchema: Schema<IConsultation> = new Schema(
  {
    designationC: { type: String, required: true },
    assurance: { type: String, required: true },
    Assure: { type: String, required: true },
    IDASSURANCE: { type: Schema.Types.ObjectId, ref: "Assurance" },
    typePassage: { type: String, enum: ["CONSULTATION", "EXAMEN_DIRECT"] },
    idPrescripteurExterne: { type: Schema.Types.ObjectId, ref: "PrescripteurExterne" },
    idApporteurPassage: { type: Schema.Types.ObjectId, ref: "Apporteur" },

    Prix_Assurance: { type: Number, default: 0 },
    PrixClinique: { type: Number, default: 0 },
    Restapayer: { type: Number, default: 0 },
    montantapayer: { type: Number, default: 0 },
    ReliquatPatient: { type: Number, default: 0 },

    Code_dossier: { type: String, required: false },
    CodePrestation: { type: String, required: false },
    Date_consulation: { type: Date, default: Date.now },
    Heure_Consultation: { type: String },

    StatutC: { type: Boolean, default: false },
    StatutPaiement: { type: String, default: "En cours de Paiement" },
    Toutencaisse: { type: Boolean, default: false },

    tauxAssurance: { type: Number, default: 0 },
    PartAssurance: { type: Number, default: 0 },
    MontantAccordeAssurance: { type: Number },
    tiket_moderateur: { type: Number, default: 0 },
    accepteSurplus: { type: Boolean, default: true },
    numero_carte: { type: String },
    NumBon: { type: String },
    reduction: { type: Number, default: 0 },
    MotifRemise: { type: String, maxlength: 200 },

    Recupar: { type: String, required: true },
    IDACTE: { type: String, required: true },
    actesSupplementaires: {
      type: [
        {
          idActe: { type: String, required: true },
          designation: { type: String, required: true },
          qte: { type: Number, default: 1 },
          prixClinique: { type: Number, default: 0 },
          montantAssurance: { type: Number, default: 0 },
          partAssurance: { type: Number, default: 0 },
          partAssure: { type: Number, default: 0 },
          surplus: { type: Number, default: 0 },
        },
      ],
      default: [],
    },

    IdPatient: { type: Schema.Types.ObjectId, ref: "Patient" },
    Souscripteur: { type: String },
    PatientP: { type: String },
    SOCIETE_PATIENT: { type: String },
    IDSOCIETEASSURANCE: { type: String },

    Medecin: { type: String },
    IDMEDECIN: { type: Schema.Types.ObjectId, ref: "Medecin" },
    MedecinExterne: { type: Boolean, default: false },
    MontantMedecin: { type: Number, default: 0 },
    Sexe: { type: String },
    IDAPPORTEUR: { type: String },
    idApporteur: { type: Schema.Types.ObjectId, ref: "Apporteur" },
    acteApporteur: { type: String, default: "NON" },
    tauxApporteur: { type: Number, default: 0 },
    montantApporteur: { type: Number, default: 0 },
    apporteurPaye: { type: Boolean, default: false },
    statutPrescriptionMedecin: { type: Number, default: 2 },
    Diagnostic: { type: String },
    ExamenClinique: { type: String },
    CodeAffection: { type: String },
    MotifConsultation: { type: String },
    ExamenParaclinique: { type: String },
    TraitementClinique: { type: String },
    ConclusionClinique: { type: String },

    AncienMedecin: { type: String },
    datetransfert: { type: Date },
    TransfererPar: { type: String },

    Temperature: { type: String },
    Poids: { type: String },
    Tension: { type: String },
    Pouls: { type: String },
    TailleCons: { type: String },

    AttenteAccueil: { type: Number, default: 0 },
    attenteMedecin: { type: Number, default: 0 },

    Montantencaisse: { type: Number },
    DateFacturation: { type: Date },
    Modepaiement: { type: String },
    Caissiere: { type: String },
    sessionCaisseId: { type: String },
    entrepriseId: { type: String },
    Statumed: { type: Number, default: 0 },

    nouveauPassageForce: { type: Boolean, default: false },
    motifNouveauPassage: { type: String, maxlength: 200 },
    nouveauPassageForcePar: { type: String },
    passagePrecedent: { type: String },

    // Champs pour l'annulation
    StatutFacturation: { type: Boolean, default: false },
    StatutFacture: { type: Boolean, default: false },
    Numfacture: { type: String },
    Ordonnerlannulation: { type: Number, default: 0 },
    AnnulOrdonnerPar: { type: String },
    AnnulationOrdonneLe: { type: Date },
    StatutAnnulation: { type: String, enum: ['en_cours', 'refusee', 'validee'] },
    MotifAnnulationFacture: { type: String },
    Annulerle: { type: Date },
    AnnulerPar: { type: String },

  },
  { timestamps: true }
);

// ---------------------------
// 🔹 Génération automatique CodePrestation
// ---------------------------
ConsultationSchema.pre<IConsultation>("save", async function (next) {
  if (!this.isNew) return next();

  try {
    const Model = this.constructor as mongoose.Model<IConsultation>;
    const PatientModel = Model.db.model("Patient");
    const patient = await PatientModel.findById(this.IdPatient).lean<{
      Nom?: string;
      Prenoms?: string;
    }>();

    if (!patient) {
      return next(new Error("Patient introuvable pour générer le CodePrestation"));
    }

    const ConsultationModel = Model.db.model("Consultation");
    const Compteur =
      Model.db.models.CompteurPrestation ||
      Model.db.model("CompteurPrestation", CompteurPrestationSchema);

    const initialNom = patient.Nom ? patient.Nom.substring(0, 1).toUpperCase() : "X";
    const initialPrenom = patient.Prenoms ? patient.Prenoms.substring(0, 1).toUpperCase() : "X";
    const initials = `${initialNom}${initialPrenom}`;

    // Compteur atomique : à la première utilisation, il démarre du nombre de
    // consultations existantes (compatible avec l'ancien countDocuments), puis
    // chaque save fait +1 par $inc — insensible aux suppressions et aux
    // enregistrements simultanés.
    await Compteur.updateOne(
      { _id: "consultation" },
      { $setOnInsert: { seq: await ConsultationModel.countDocuments() } },
      { upsert: true }
    ).catch((e: any) => {
      if (e?.code !== 11000) throw e; // upsert concurrent déjà inséré : ignorer
    });
    const compteur = await Compteur.findOneAndUpdate(
      { _id: "consultation" },
      { $inc: { seq: 1 } },
      { new: true }
    ).lean() as unknown as { seq: number };

    this.CodePrestation = `${initials}${String(compteur.seq).padStart(3, "0")}`;

    next();
  } catch (err) {
    next(new Error(err instanceof Error ? err.message : String(err)));
  }
});


export const Consultation: Model<IConsultation> = mongoose.models.Consultation || mongoose.model<IConsultation>("Consultation", ConsultationSchema);
