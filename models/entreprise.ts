import mongoose, { Schema, Document, Model } from "mongoose";
import { ALL_MODULE_CODES, LicenceModuleCode } from "@/lib/licenceModules";

export type EntrepriseStatut = "active" | "suspendue" | "resiliee";
// "paid" = licence perpétuelle achetée (pas de date de fin).
export type LicenceType = "trial" | "paid";
export type LicenceStatus = "active" | "suspended" | "resiliated";

export interface IEntreprise extends Document {
  NomSociete?: string;
  nomSociete?: string;
  EnteteSociete?: string;
  enteteSociete?: string;
  LogoE?: string;
  logo?: string;
  PiedPageSociete?: string;
  piedPageSociete?: string;
  NCC?: string;
  ncc?: string;
  adresse?: string;
  contact?: string;
  email?: string;
  mongoUri?: string;
  dbName?: string;
  // Clé API partagée pour la passerelle EASY-MEDICAL CONNECT (mode push)
  cleConnect?: string;
  statut?: EntrepriseStatut;
  isActive?: boolean;
  travailleAvecApporteur?: boolean;
  // Applique la retenue de 7,5 % sur les honoraires médecins (bordereaux)
  appliquerTaxeHonoraireMedecin?: boolean;
  // Applique la retenue de 7,5 % sur les honoraires apporteurs (bordereaux)
  appliquerTaxeHonoraireApporteur?: boolean;

  // Gestion des intrants laboratoire : activable uniquement par le super-admin.
  // Désactivé par défaut (opt-in) : aucune donnée ni menu n'est exposé.
  gestionIntrants?: boolean;
  // Services autorisés à accéder aux intrants quand gestionIntrants est actif
  // (codes service : "laboratoire" = technicienlabo, "biologiste" = biologiste).
  // Choisi par l'admin du tenant ; affine ensuite par utilisateur via
  // les actions "intrants_lecture" / "intrants_gestion" des permissions.
  intrantsServices?: string[];

  // Suivi d'activité en temps réel : activable uniquement par le
  // super-admin (opt-in entreprise). L'admin du tenant consent ensuite en
  // choisissant les services suivis (suiviServices) ; chaque modification
  // est tracée dans suiviConsentement.
  suiviTempsReel?: boolean;
  suiviServices?: string[];
  suiviConsentement?: { par?: string; le?: Date };

  // Sessions de caisse obligatoires : activable uniquement par le
  // super-admin (opt-in entreprise). Quand actif, les routes qui
  // enregistrent de l'argent exigent une session de caisse ouverte
  // pour l'utilisateur courant (équipes jour/nuit).
  caisseSessions?: boolean;

  // Mode de gestion de la pharmacie, choisi par l'admin du tenant :
  // "stock"  = la caisse ne vend que les médicaments en stock et chaque
  //            vente payée écrit une sortie de stock (comportement historique) ;
  // "simple" = la caisse vend tout médicament du catalogue ou en saisie
  //            libre, sans contrôle ni mouvement de stock.
  pharmacieMode?: "stock" | "simple";

  // Licence
  licenceType?: LicenceType;
  licencePlan?: string;
  licenceStatus?: LicenceStatus;
  licenceStartDate?: Date;
  // Date de fin utilisée uniquement pour la période d'essai (la licence achetée est perpétuelle).
  licenceEndDate?: Date;
  // Date d'achat de la licence perpétuelle.
  licensePurchasedAt?: Date;
  // Interrupteur : l'entreprise a-t-elle souscrit/accepté la maintenance annuelle ?
  // Activé automatiquement à l'achat (1ère année incluse) et à chaque paiement de maintenance validé.
  // Peut être désactivé manuellement par le super-admin (l'entreprise n'est alors jamais bloquée).
  maintenanceAccepted?: boolean;
  // Date d'expiration de la maintenance en cours (pertinente uniquement si maintenanceAccepted = true).
  maintenanceDueDate?: Date;
  gracePeriodDays?: number;
  modules?: LicenceModuleCode[];
  licenceKey?: string;
  maintenancePrice?: number;
  licencePrice?: number;

  // Champ historique conservé pour compatibilité, synchronisé avec licenceEndDate
  dateExpiration?: Date;
  lastAlertShownAt?: Date;
}

const EntrepriseSchema = new Schema<IEntreprise>(
  {
    NomSociete: { type: String, alias: "nomSociete", maxlength: 1000 },
    EnteteSociete: { type: String, alias: "enteteSociete", maxlength: 10000 },
    LogoE: { type: String, alias: "logo" },
    PiedPageSociete: { type: String, alias: "piedPageSociete", maxlength: 10000 },
    NCC: { type: String, alias: "ncc", maxlength: 50 },
    adresse: { type: String, maxlength: 500 },
    contact: { type: String, maxlength: 100 },
    email: { type: String, maxlength: 200, lowercase: true },
    mongoUri: { type: String, maxlength: 1000 },
    dbName: { type: String, maxlength: 200, unique: true, sparse: true },
    cleConnect: { type: String, maxlength: 200 },
    statut: {
      type: String,
      enum: ["active", "suspendue", "resiliee"],
      default: "active",
    },
    isActive: { type: Boolean, default: true },
    travailleAvecApporteur: { type: Boolean, default: false },
    // Activé par défaut pour préserver le comportement des tenants existants
    appliquerTaxeHonoraireMedecin: { type: Boolean, default: true },
    // Désactivé par défaut : les bordereaux apporteurs historiques n'avaient pas de retenue
    appliquerTaxeHonoraireApporteur: { type: Boolean, default: false },
    // Opt-in strict : le module intrants reste invisible tant que le
    // super-admin ne l'a pas activé pour l'entreprise.
    gestionIntrants: { type: Boolean, default: false },
    intrantsServices: { type: [String], default: [] },
    suiviTempsReel: { type: Boolean, default: false },
    suiviServices: { type: [String], default: [] },
    suiviConsentement: {
      par: { type: String, maxlength: 150 },
      le: { type: Date },
    },
    // Opt-in : exige une session de caisse ouverte pour tout encaissement
    caisseSessions: { type: Boolean, default: false },

    // Mode pharmacie : "stock" par défaut pour préserver le comportement
    // des tenants existants.
    pharmacieMode: {
      type: String,
      enum: ["stock", "simple"],
      default: "stock",
    },

    // Licence
    licenceType: {
      type: String,
      enum: ["trial", "paid"],
    },
    licencePlan: { type: String },
    licenceStatus: {
      type: String,
      enum: ["active", "suspended", "resiliated"],
      default: "active",
    },
    licenceStartDate: { type: Date },
    licenceEndDate: { type: Date },
    licensePurchasedAt: { type: Date },
    maintenanceAccepted: { type: Boolean, default: false },
    maintenanceDueDate: { type: Date },
    gracePeriodDays: { type: Number, default: 15, min: 0 },
    modules: {
      type: [String],
      enum: ALL_MODULE_CODES,
      default: [],
    },
    licenceKey: { type: String, maxlength: 2000 },
    // Prix de la maintenance (XOF) configurable par super-admin pour chaque entreprise
    maintenancePrice: { type: Number, default: 0, min: 0 },
    // Prix de la licence (XOF) configurable par super-admin pour chaque entreprise
    licencePrice: { type: Number, default: 0, min: 0 },

    // Compatibilité
    dateExpiration: { type: Date },
    lastAlertShownAt: { type: Date },
  },
  { timestamps: true, collection: "entreprises" }
);

export const Entreprise: Model<IEntreprise> =
  mongoose.models.Entreprise ||
  mongoose.model<IEntreprise>("Entreprise", EntrepriseSchema);
