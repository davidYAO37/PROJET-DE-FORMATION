import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getTenantModel } from "@/lib/tenantModels";
import {
  getTenantFilter,
  withTenant,
  type TenantContext,
  type WithTenantOptions,
  type WithTenantResult,
} from "@/lib/withTenant";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";
import { getUserPermissions } from "@/lib/permissions";
import { getLicenceStatus } from "@/lib/licence";
import { normalizeText } from "@/lib/searchText";
import {
  fneSignInvoice,
  fneRefundInvoice,
  type FneInvoicePayload,
  type FneItemPayload,
  type FneSignResult,
} from "@/lib/fne";
import type { IFacturation } from "@/models/Facturation";
import type { IEncaissementCaisse } from "@/models/EncaissementCaisse";
import type { ILigneFacture } from "@/models/ligneFacture";
import type { IPatient } from "@/models/patient";
import type { IFneParametres } from "@/models/fne/FneParametres";
import type { IFneDocument } from "@/models/fne/FneDocument";

/** Consultation de la file FNE (listes, statuts, QR). */
export const ROLES_FNE_LECTURE = ["admin", "adminsuper", "comptable", "facturation", "caisse"];
/** Certification, avoirs et paramétrage du module. */
export const ROLES_FNE_GESTION = ["admin", "adminsuper", "comptable", "facturation"];

export type NiveauFne = "admin" | "gestion" | "lecture";

export interface FneAcces {
  /** Module "fne" inclus dans la licence de l'entreprise (explicite, même si la liste est vide). */
  actif: boolean;
  autorise: boolean;
  niveau: NiveauFne | null;
  motif: "desactive" | "licence" | "action" | null;
}

/**
 * Évalue l'accès au module FNE sans bloquer (GET /api/fne/statut).
 * Règles (convention des nouveaux modules) :
 * - inclusion explicite "fne" dans Entreprise.modules requise, même pour
 *   l'admin et même si la liste est vide ; licence bloquée -> refus ;
 * - admin / adminsuper : niveau "admin" quand le module est actif ;
 * - sinon : action "fne_lecture" (lecture) ou "fne_gestion" (certification).
 */
export async function evaluerAccesFne(context: TenantContext): Promise<FneAcces> {
  let actif = false;
  let bloque = false;
  if (context.entrepriseId) {
    await db();
    const entreprise = await Entreprise.findById(context.entrepriseId)
      .select("modules statut isActive licenceType licenceStatus licenceStartDate licenceEndDate maintenanceAccepted maintenanceDueDate gracePeriodDays dateExpiration")
      .lean();
    actif = Array.isArray(entreprise?.modules) && entreprise.modules.includes("fne");
    if (actif && entreprise) {
      bloque = getLicenceStatus(entreprise as any).isBlocked;
    }
  }

  const type = context.user?.type || "";
  const isAdmin = type === "admin" || type === "adminsuper";
  if (isAdmin) {
    const autorise = actif && !bloque;
    return {
      actif,
      autorise,
      niveau: autorise ? "admin" : null,
      motif: !actif ? "desactive" : bloque ? "licence" : null,
    };
  }
  if (!actif) return { actif, autorise: false, niveau: null, motif: "desactive" };
  if (bloque) return { actif, autorise: false, niveau: null, motif: "licence" };

  await db();
  const dbUser = await User.findById(context.user.userId).select("type permissions").lean();
  const actions = getUserPermissions(dbUser || {}).actions;
  const gestion = actions.includes("*") || actions.includes("fne_gestion");
  const lecture = gestion || actions.includes("fne_lecture");
  if (!lecture) return { actif, autorise: false, niveau: null, motif: "action" };
  return { actif, autorise: true, niveau: gestion ? "gestion" : "lecture", motif: null };
}

/**
 * Variante bloquante : 403 ou null si l'accès est accordé au niveau demandé.
 */
export async function checkAccesFne(
  context: TenantContext,
  niveauRequis: "lecture" | "gestion" = "lecture"
): Promise<NextResponse | null> {
  const acces = await evaluerAccesFne(context);
  if (!acces.autorise) {
    const message =
      acces.motif === "desactive"
        ? "Le module FNE n'est pas inclus dans la licence de cette entreprise."
        : acces.motif === "licence"
          ? "La licence de l'entreprise est bloquée."
          : "Vous n'êtes pas autorisé à accéder au module FNE.";
    return NextResponse.json(
      { success: false, error: message, code: "FNE_ACCES_REFUSE", motif: acces.motif },
      { status: 403 }
    );
  }
  if (niveauRequis === "gestion" && acces.niveau !== "gestion" && acces.niveau !== "admin") {
    return NextResponse.json(
      {
        success: false,
        error: "Certification réservée au niveau gestion (lecture seule pour votre compte).",
        code: "FNE_ACCES_REFUSE",
        motif: "lecture_seule",
      },
      { status: 403 }
    );
  }
  return null;
}

/** withTenant + contrôle d'accès FNE, pour toutes les routes /api/fne/*. */
export async function withFne(
  req: NextRequest,
  niveauRequis: "lecture" | "gestion" = "lecture",
  options?: WithTenantOptions
): Promise<WithTenantResult> {
  const roles = niveauRequis === "gestion" ? ROLES_FNE_GESTION : ROLES_FNE_LECTURE;
  const { context, response } = await withTenant(req, roles, options);
  if (!context) return { context: null, response };
  const denied = await checkAccesFne(context, niveauRequis);
  if (denied) return { context: null, response: denied };
  return { context, response: null };
}

export function getFneModels(context: TenantContext) {
  return {
    FneParametres: getTenantModel<IFneParametres>(context.connection, "FneParametres"),
    FneDocument: getTenantModel<IFneDocument>(context.connection, "FneDocument"),
    Facturation: getTenantModel<IFacturation>(context.connection, "Facturation"),
    EncaissementCaisse: getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse"),
    LigneFacture: getTenantModel<ILigneFacture>(context.connection, "LigneFacture"),
    Patient: getTenantModel<IPatient>(context.connection, "Patient"),
    Assurance: getTenantModel<any>(context.connection, "Assurance"),
    filter: getTenantFilter(context),
  };
}

/** Paramètres du tenant, créés sans écrasement ($setOnInsert). */
export async function lireParametresFne(context: TenantContext) {
  const { FneParametres, filter } = getFneModels(context);
  const params = await FneParametres.findOneAndUpdate(
    { ...filter },
    { $setOnInsert: { environnement: "sandbox", codeTaxeDefaut: "TVA", ...filter } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  return params;
}

export function fneErrorResponse(err: any) {
  const message = err?.message || "Erreur FNE";
  const status = err?.statusCode || 400;
  return NextResponse.json({ success: false, error: message }, { status });
}

// ---------------------------------------------------------------------------
// Mapping Facturation -> payload FNE
// ---------------------------------------------------------------------------

/** Normalise le mode de paiement métier vers le code FNE. */
export function mapperModePaiement(mode?: string): FneInvoicePayload["paymentMethod"] {
  const m = normalizeText(mode);
  if (!m) return "cash";
  if (m.includes("espece") || m.includes("cash")) return "cash";
  if (m.includes("carte") || m.includes("visa")) return "card";
  if (m.includes("cheque")) return "check";
  if (m.includes("mobile") || m.includes("money") || m.includes("wave") || m.includes("orange") || m.includes("mtn") || m.includes("moov")) return "mobile-money";
  if (m.includes("virement")) return "transfer";
  if (m.includes("caution") || m.includes("credit") || m.includes("differe") || m.includes("terme")) return "deferred";
  return "cash";
}

/** Téléphone FNE : 10 chiffres ivoiriens, sans +225 ni espaces. */
export function normaliserTelephoneFne(tel?: string): string | undefined {
  if (!tel) return undefined;
  let digits = String(tel).replace(/\D/g, "");
  if (digits.startsWith("225")) digits = digits.slice(3);
  digits = digits.replace(/^0+/, "");
  if (digits.length === 10) return digits;
  if (digits.length === 8) return digits; // ancien format, transmis tel quel
  return digits || undefined;
}

/**
 * Construit le payload FNE d'une facture.
 * - Société/assurance connue avec NCC -> template B2B (NCC obligatoire) ;
 * - société connue sans NCC -> erreur explicite (à renseigner) ;
 * - sinon B2C sur le patient.
 */
export async function construirePayloadFne(
  context: TenantContext,
  facture: any
): Promise<{ payload: FneInvoicePayload; template: string }> {
  const { LigneFacture, Patient, Assurance } = getFneModels(context);
  const params = await lireParametresFne(context);
  const codeTaxe = params?.codeTaxeDefaut || "TVA";

  const lignes = await LigneFacture.find({ IDFACTURATION: facture._id })
    .select("ACTEF Totalacte TotalHT Matricule")
    .lean();

  const items: FneItemPayload[] = (lignes || [])
    .map((l: any) => ({
      reference: l.Matricule || undefined,
      description: String(l.ACTEF || "Prestation").slice(0, 200),
      quantity: 1,
      amount: Number(l.Totalacte ?? l.TotalHT ?? 0),
      taxes: [codeTaxe],
    }))
    .filter((i: FneItemPayload) => i.amount > 0);

  if (!items.length) {
    const total = Number(facture.TotalapayerPatient ?? facture.Montanttotal ?? 0);
    if (total > 0) {
      items.push({
        description: `Facture ${facture.Numfacture || facture.CodePrestation || "prestations"}`,
        quantity: 1,
        amount: total,
        taxes: [codeTaxe],
      });
    }
  }

  const societeFacturee = Boolean(
    facture.IDSOCIETEASSURANCE || facture.IDASSURANCE || facture.SOCIETE_PATIENT || facture.SocieteP
  );

  const payload: FneInvoicePayload = {
    invoiceType: "sale",
    paymentMethod: mapperModePaiement(facture.Modepaiement),
    template: "B2C",
    clientCompanyName: facture.PatientP || undefined,
    pointOfSale: params?.pointOfSale || undefined,
    establishment: params?.establishment || undefined,
    items,
  };

  if (societeFacturee) {
    let assurance: any = null;
    if (facture.IDASSURANCE) {
      assurance = await Assurance.findById(facture.IDASSURANCE)
        .select("NCC designationassurance telephone email")
        .lean();
    }
    const ncc = assurance?.NCC;
    if (!ncc) {
      const nomSociete = facture.SOCIETE_PATIENT || facture.SocieteP || facture.Assurance || "la société";
      const err: any = new Error(
        `NCC du client requis pour une facture B2B : renseignez le NCC de ${nomSociete} dans le paramétrage des assurances/sociétés.`
      );
      err.statusCode = 422;
      throw err;
    }
    payload.template = "B2B";
    payload.clientNcc = String(ncc).toUpperCase();
    payload.clientCompanyName =
      assurance?.designationassurance || facture.SOCIETE_PATIENT || facture.SocieteP || undefined;
    payload.clientPhone = normaliserTelephoneFne(assurance?.telephone);
    payload.clientEmail = assurance?.email || undefined;
    return { payload, template: "B2B" };
  }

  if (facture.IdPatient) {
    const patient = await Patient.findById(facture.IdPatient).select("Contact Nom Prenoms").lean();
    if (patient) {
      payload.clientPhone = normaliserTelephoneFne((patient as any).Contact);
      payload.clientCompanyName =
        [ (patient as any).Nom, (patient as any).Prenoms ].filter(Boolean).join(" ") || facture.PatientP;
    }
  }
  return { payload, template: "B2C" };
}

// ---------------------------------------------------------------------------
// Solde de la facture (reste à payer réel)
// ---------------------------------------------------------------------------

export interface SoldeFacture {
  /** Montant restant à encaisser au moment de la facturation (Restapayer, jamais décrémenté). */
  du: number;
  /** Somme des encaissements de caisse liés (les annulés sont supprimés de la collection). */
  encaisse: number;
  /** Reste réel = du - encaisse (planché à 0). */
  reste: number;
  soldee: boolean;
}

/**
 * Reste à payer réel d'une facture, selon la convention de l'application :
 * `Facturation.Restapayer` n'est jamais décrémenté par la caisse — le reste
 * réel se calcule en retranchant la somme des `EncaissementCaisse` liés
 * (`IDFACTURATION`). Les encaissements annulés sont supprimés/archivés, ils ne
 * doivent donc pas être exclus ici.
 * `StatutFacture` n'est PAS un indicateur de règlement (il marque la
 * numérotation/intégration à un bordereau) : ne pas s'y fier.
 */
export async function calculerSoldeFacture(
  context: TenantContext,
  facture: any
): Promise<SoldeFacture> {
  const { EncaissementCaisse, filter } = getFneModels(context);
  const du = Number(
    facture.Restapayer ?? facture.TotalapayerPatient ?? facture.Montanttotal ?? 0
  );
  const [agg] = await EncaissementCaisse.aggregate([
    { $match: { IDFACTURATION: String(facture._id), ...filter } },
    { $group: { _id: null, total: { $sum: { $ifNull: ["$Montantencaisse", 0] } } } },
  ]);
  const encaisse = Number(agg?.total ?? 0);
  const reste = Math.max(0, du - encaisse);
  return { du, encaisse, reste, soldee: reste <= 0.5 };
}

// ---------------------------------------------------------------------------
// Certification idempotente
// ---------------------------------------------------------------------------

export interface CertificationResultat {
  factureId: string;
  numfacture?: string;
  success: boolean;
  referenceFne?: string;
  simulateur?: boolean;
  error?: string;
}

/**
 * Certifie une facture auprès de la plateforme FNE.
 * Réservation atomique (a_certifier|erreur -> en_cours) avant l'appel : un
 * double clic ou un retry concurrent ne consomme pas deux stickers.
 */
export async function certifierFacture(
  context: TenantContext,
  factureId: string,
  utilisateur: string
): Promise<CertificationResultat> {
  const { FneDocument, Facturation, filter } = getFneModels(context);
  if (!mongoose.Types.ObjectId.isValid(factureId)) {
    return { factureId, success: false, error: "Identifiant de facture invalide." };
  }

  const facture = await Facturation.findOne({ _id: factureId, ...filter }).lean();
  if (!facture) {
    return { factureId, success: false, error: "Facture introuvable." };
  }
  if ((facture as any).factureannule === true) {
    return { factureId, numfacture: (facture as any).Numfacture, success: false, error: "Facture annulée : certification impossible." };
  }
  // Les délivrances pharmacie sont dispensées de FNE (LPF art. 145).
  const designation = String((facture as any).Designationtypeacte || "").toUpperCase();
  if (designation === "PHARMACIE" || (facture as any).IDPRESCRIPTION) {
    return {
      factureId,
      numfacture: (facture as any).Numfacture,
      success: false,
      error: "Facture de délivrance pharmacie : dispensée de la facturation normalisée (LPF art. 145).",
    };
  }
  const solde = await calculerSoldeFacture(context, facture);
  if (!solde.soldee) {
    return {
      factureId,
      numfacture: (facture as any).Numfacture,
      success: false,
      error: `Facture non soldée : il reste ${solde.reste.toLocaleString("fr-FR")} F à encaisser avant certification FNE.`,
    };
  }

  // Réservation : a_certifier/erreur -> en_cours ; un en_cours abandonné
  // depuis plus de 5 min (crash entre réservation et réponse) est repris.
  const blocage = new Date(Date.now() - 5 * 60 * 1000);
  const reserve = await FneDocument.findOneAndUpdate(
    {
      cleIdempotence: String(factureId),
      $or: [
        { statut: { $in: ["a_certifier", "erreur"] } },
        { statut: "en_cours", modifieLe: { $lt: blocage } },
      ],
      ...filter,
    },
    {
      $set: { statut: "en_cours", modifieLe: new Date(), erreur: undefined },
      $inc: { tentatives: 1 },
      $setOnInsert: {
        factureId: new mongoose.Types.ObjectId(factureId),
        typeDocument: "vente",
        certifiePar: utilisateur,
        ...filter,
      },
    },
    { new: true, upsert: true }
  ).lean();

  if (!reserve) {
    const existant = await FneDocument.findOne({ cleIdempotence: String(factureId), ...filter }).lean();
    if (existant?.statut === "certifiee" || existant?.statut === "avoir_emis") {
      return {
        factureId,
        numfacture: (facture as any).Numfacture,
        success: false,
        error: `Facture déjà certifiée (réf. ${existant.referenceFne || "—"}) : impossible de la certifier une seconde fois.`,
      };
    }
    return { factureId, numfacture: (facture as any).Numfacture, success: false, error: "Certification déjà en cours." };
  }

  try {
    const { payload, template } = await construirePayloadFne(context, facture);
    const params = await lireParametresFne(context);
    const resultat: FneSignResult = await fneSignInvoice(
      {
        environnement: params?.environnement || "sandbox",
        apiToken: params?.apiToken,
        urlProduction: params?.urlProduction,
      },
      payload
    );

    if (!resultat.success) {
      await FneDocument.findByIdAndUpdate(reserve._id, {
        $set: {
          statut: "erreur",
          erreur: resultat.error || "Erreur de certification",
          payloadEnvoye: payload,
          reponseFne: resultat.raw,
          modifieLe: new Date(),
        },
      });
      return { factureId, numfacture: (facture as any).Numfacture, success: false, error: resultat.error };
    }

    await FneDocument.findByIdAndUpdate(reserve._id, {
      $set: {
        statut: "certifiee",
        fneId: resultat.fneId,
        referenceFne: resultat.reference,
        tokenQr: resultat.tokenQr,
        soldeStickers: resultat.soldeStickers,
        montant: Number((facture as any).TotalapayerPatient ?? (facture as any).Montanttotal ?? 0),
        template,
        payloadEnvoye: payload,
        reponseFne: resultat.raw,
        erreur: undefined,
        certifieLe: new Date(),
        certifiePar: utilisateur,
        modifieLe: new Date(),
      },
    });

    if (typeof resultat.soldeStickers === "number") {
      const { FneParametres } = getFneModels(context);
      await FneParametres.updateOne(
        { ...filter },
        { $set: { dernierSoldeStickers: resultat.soldeStickers } }
      );
    }

    return {
      factureId,
      numfacture: (facture as any).Numfacture,
      success: true,
      referenceFne: resultat.reference,
      simulateur: resultat.simulateur,
    };
  } catch (err: any) {
    await FneDocument.findByIdAndUpdate(reserve._id, {
      $set: { statut: "erreur", erreur: err?.message || "Erreur interne", modifieLe: new Date() },
    });
    return { factureId, numfacture: (facture as any).Numfacture, success: false, error: err?.message };
  }
}

/**
 * Émet un avoir certifié sur un document FNE. La DGI n'accepte pas de valeurs
 * négatives : l'avoir reprend les lignes de la facture d'origine.
 */
export async function creerAvoirFne(
  context: TenantContext,
  fneDocumentId: string,
  motif: string,
  utilisateur: string
): Promise<{ success: boolean; referenceFne?: string; error?: string }> {
  const { FneDocument, filter } = getFneModels(context);
  const doc = await FneDocument.findOne({ _id: fneDocumentId, ...filter });
  if (!doc) return { success: false, error: "Document FNE introuvable." };
  if (doc.statut !== "certifiee" && doc.statut !== "avoir_emis") {
    return { success: false, error: "Seules les factures certifiées peuvent donner lieu à un avoir." };
  }
  if (!doc.fneId) {
    return { success: false, error: "Document sans identifiant FNE : avoir impossible." };
  }

  const lignes = ((doc.payloadEnvoye as any)?.items || []) as FneItemPayload[];
  const params = await lireParametresFne(context);
  const resultat = await fneRefundInvoice(
    {
      environnement: params?.environnement || "sandbox",
      apiToken: params?.apiToken,
      urlProduction: params?.urlProduction,
    },
    doc.fneId,
    lignes
  );

  if (!resultat.success) {
    return { success: false, error: resultat.error || "Erreur lors de l'émission de l'avoir." };
  }

  doc.statut = "avoir_emis";
  if (typeof resultat.soldeStickers === "number") doc.soldeStickers = resultat.soldeStickers;
  doc.avoirs = [
    ...(doc.avoirs || []),
    {
      referenceFne: resultat.reference,
      emisLe: new Date(),
      emisPar: utilisateur,
      motif,
      montant: doc.montant,
      reponse: resultat.raw,
    },
  ];
  doc.modifieLe = new Date();
  await doc.save();

  return { success: true, referenceFne: resultat.reference };
}
