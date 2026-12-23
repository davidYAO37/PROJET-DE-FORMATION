import mongoose from "mongoose";
import { normalizeText } from "@/lib/searchText";
import { avecTenant } from "@/lib/securiteCorps";
import { getTenantModel } from "@/lib/tenantModels";
import { getTenantFilter, type TenantContext } from "@/lib/withTenant";
import { checkApporteurActif } from "@/lib/apporteurService";
import type { IApporteur } from "@/models/Apporteur";
import type { IPrescripteurExterne } from "@/models/PrescripteurExterne";
import type { IActeClinique } from "@/models/acteclinique";
import type { IConsultation } from "@/models/consultation";
import type { IPatient } from "@/models/patient";
import type { IAssurance } from "@/models/assurance";
import type { IMedecin } from "@/models/medecin";

export const TYPE_EXAMEN_DIRECT = "EXAMEN_DIRECT";

// Filtre à appliquer aux requêtes qui comptent/listent les consultations
// EN TANT QUE consultations : les passages « examen direct » n'en sont pas.
export const FILTRE_HORS_EXAMEN_DIRECT = { typePassage: { $ne: TYPE_EXAMEN_DIRECT } };

export function estDesignationVisiteExamen(d: unknown): boolean {
    return normalizeText(d).replace(/[^a-z]/g, "") === "visitedexamen";
}

// Variante plus large pour la détection des passages existants :
// reconnaît « VISITE D'EXAMEN », « visite pour examen », etc.
export function estVisiteExamen(d: unknown): boolean {
    const n = normalizeText(d).replace(/[^a-z]/g, "");
    return n.includes("visit") && n.includes("examen");
}

// Résout l'acte clinique « VISITE D'EXAMEN » du tenant (s'il existe).
export async function trouverActeVisiteExamen(connection: mongoose.Connection) {
    const ActeClinique = getTenantModel<IActeClinique>(connection, "ActeClinique");
    const actes = await ActeClinique.find({}).lean<any[]>();
    return actes.find((a) => estDesignationVisiteExamen(a.designationacte)) || null;
}

// Règle 3 : un apporteur médecin est automatiquement enregistré/lié comme
// PrescripteurExterne. Retourne l'id du prescripteur ou null.
export async function lierPrescripteurExterneApporteur(
    connection: mongoose.Connection,
    apporteur: any,
    context: TenantContext
): Promise<mongoose.Types.ObjectId | null> {
    if (!apporteur || !normalizeText(apporteur.typeApporteur || "").includes("medecin")) {
        return null;
    }

    const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(connection, "PrescripteurExterne");
    const Apporteur = getTenantModel<IApporteur>(connection, "Apporteur");
    const tenantFilter = getTenantFilter(context);

    if (apporteur.idPrescripteurExterne && mongoose.isValidObjectId(apporteur.idPrescripteurExterne)) {
        const lie = await PrescripteurExterne.findOne({ _id: apporteur.idPrescripteurExterne, ...tenantFilter }).lean();
        if (lie) return new mongoose.Types.ObjectId(String(lie._id));
    }

    const nomRecherche = normalizeText(apporteur.nom);
    const candidats = await PrescripteurExterne.find({ ...tenantFilter }).lean();
    let prescripteur: any = candidats.find((p: any) =>
        normalizeText(`${p.nom || ""} ${p.prenoms || ""}`) === nomRecherche ||
        normalizeText(p.nom) === nomRecherche
    );

    if (!prescripteur) {
        prescripteur = await PrescripteurExterne.create(avecTenant({
            nom: apporteur.nom,
            telephone: apporteur.telephone,
            actif: true,
        }, context) as any);
    }

    const id = new mongoose.Types.ObjectId(String(prescripteur._id));
    await Apporteur.updateOne({ _id: apporteur._id }, { $set: { idPrescripteurExterne: id } });
    return id;
}

export type EntreePassageExamenDirect = {
    IdPatient?: string;
    Recupar?: string;
    assure?: string;
    selectedAssurance?: string;
    taux?: number | string;
    matricule?: string;
    NumBon?: string;
    idSocieteAssurance?: string;
    societePatient?: string;
    Souscripteur?: string;
    Date_consultation?: Date | string;
    Heure_Consultation?: string;
    selectedMedecin?: string;
    prescripteurExterneId?: string;
    medecinExterne?: string;
    apporteurPassageId?: string;
    Sexe?: string;
};

type ResultatPassageExamenDirect =
    // cree : vrai quand la visite vient d'être créée par cette requête ;
    // faux quand une visite du jour est réutilisée (à ne jamais supprimer
    // en cas d'échec de la suite de l'enregistrement).
    | { consultation: IConsultation; cree: boolean }
    | { erreur: { message: string; statut: number } };

// Crée le passage « VISITE D'EXAMEN » (consultation à 0 F) d'un examen direct.
// Utilisé par POST /api/consultation (typePassage EXAMEN_DIRECT) et par
// POST /api/examenhospitalisationFacture quand l'examen est enregistré sans
// CodePrestation : le passage est créé au vol dans la même requête.
export async function creerPassageExamenDirect(
    connection: mongoose.Connection,
    context: TenantContext,
    entree: EntreePassageExamenDirect
): Promise<ResultatPassageExamenDirect> {
    const Consultation = getTenantModel<IConsultation>(connection, "Consultation");
    const Patient = getTenantModel<IPatient>(connection, "Patient");
    const Assurance = getTenantModel<IAssurance>(connection, "Assurance");
    const Medecin = getTenantModel<IMedecin>(connection, "Medecin");

    const erreur = (message: string, statut = 400): ResultatPassageExamenDirect => ({
        erreur: { message, statut },
    });

    if (entree.assure !== "non") {
        if (!entree.taux || Number(entree.taux) === 0) {
            return erreur("Merci de préciser le taux de couverture SVP");
        }
        if (!entree.matricule || entree.matricule === "") {
            return erreur("Merci de préciser le matricule du patient SVP");
        }
        if (entree.selectedAssurance === "" || !entree.selectedAssurance) {
            return erreur("Merci de préciser l'assurance du patient SVP");
        }
    }

    const patientED = await Patient.findById(entree.IdPatient);
    if (!patientED || !patientED.Code_dossier) {
        return erreur("Impossible de trouver le code dossier du patient.");
    }
    if (!entree.Recupar || entree.Recupar === "") {
        return erreur("Utilisateur (Recupar) manquant. Veuillez vous reconnecter.");
    }

    // Déduplication : un seul N° prestation par patient et par jour. Si le
    // patient a déjà une visite d'examen aujourd'hui (passage examen direct
    // ou consultation « visite pour examen »), on réutilise son code au lieu
    // d'en générer un nouveau.
    const journee = entree.Date_consultation ? new Date(entree.Date_consultation) : new Date();
    const debutJour = new Date(journee); debutJour.setHours(0, 0, 0, 0);
    const finJour = new Date(journee); finJour.setHours(23, 59, 59, 999);
    const duJour = await Consultation.find({
        ...getTenantFilter(context),
        IdPatient: patientED._id,
        Date_consultation: { $gte: debutJour, $lte: finJour },
    }).sort({ _id: -1 }).lean<any[]>();
    const visiteExistante = duJour.find((c: any) =>
        c.typePassage === TYPE_EXAMEN_DIRECT || estVisiteExamen(c.designationC)
    );
    if (visiteExistante?.CodePrestation) {
        return { consultation: visiteExistante as IConsultation, cree: false };
    }

    const apporteurActifED = await checkApporteurActif(context.entrepriseId);
    const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(connection, "PrescripteurExterne");
    const ApporteurED = getTenantModel<IApporteur>(connection, "Apporteur");

    const hasInternalMedecinED =
        entree.selectedMedecin &&
        entree.selectedMedecin !== "__EXTERNE__" &&
        mongoose.isValidObjectId(entree.selectedMedecin);
    const medecinED = hasInternalMedecinED ? await Medecin.findById(entree.selectedMedecin) : null;

    let prescripteurED: any = null;
    if (mongoose.isValidObjectId(entree.prescripteurExterneId)) {
        prescripteurED = await PrescripteurExterne.findById(entree.prescripteurExterneId).lean<any>();
        if (!prescripteurED) {
            return erreur("Prescripteur externe introuvable");
        }
    }

    const medecinExterneLibre = (entree.medecinExterne || "").toString().trim();

    let apporteurPassage: any = null;
    if (mongoose.isValidObjectId(entree.apporteurPassageId)) {
        if (!apporteurActifED) {
            return erreur("La gestion des apporteurs n'est pas activée");
        }
        apporteurPassage = await ApporteurED.findById(entree.apporteurPassageId).lean<any>();
        if (!apporteurPassage) {
            return erreur("Apporteur introuvable");
        }
        if (apporteurPassage.actif === false) {
            return erreur("Cet apporteur est inactif");
        }
    }

    if (!medecinED && !prescripteurED && !medecinExterneLibre && !apporteurPassage) {
        return erreur("Merci de préciser qui envoie le patient (médecin, prescripteur externe ou apporteur)");
    }

    let idPrescripteurExterneED = prescripteurED ? prescripteurED._id : undefined;
    let medecinNomED = medecinED ? `${medecinED.nom} ${medecinED.prenoms}` : "";
    let medecinExterneFlagED = false;
    if (!medecinED) {
        medecinExterneFlagED = true;
        if (prescripteurED) {
            medecinNomED = `${prescripteurED.nom} ${prescripteurED.prenoms || ""}`.trim();
        } else if (medecinExterneLibre) {
            medecinNomED = medecinExterneLibre;
        } else if (apporteurPassage) {
            medecinNomED = apporteurPassage.nom;
        }
    }
    if (!idPrescripteurExterneED && apporteurPassage) {
        idPrescripteurExterneED = await lierPrescripteurExterneApporteur(
            connection, apporteurPassage, context
        ) || undefined;
    }

    const acteVisite = await trouverActeVisiteExamen(connection);
    const assuranceED = entree.selectedAssurance ? await Assurance.findById(entree.selectedAssurance) : null;

    const consultationED = new Consultation({
        designationC: "VISITE D'EXAMEN",
        typePassage: TYPE_EXAMEN_DIRECT,
        assurance: assuranceED?.designationassurance || "NON ASSURE",
        Assure: entree.assure === "non" ? "NON ASSURE" : entree.assure === "mutualiste" ? "TARIF MUTUALISTE" : "TARIF ASSURE",
        IDASSURANCE: assuranceED?._id,

        Prix_Assurance: 0,
        PrixClinique: 0,
        Restapayer: 0,
        montantapayer: 0,
        ReliquatPatient: 0,
        actesSupplementaires: [],
        IDSOCIETEASSURANCE: entree.idSocieteAssurance || patientED?.IDSOCIETEASSURANCE || entree.selectedAssurance,

        Code_dossier: patientED.Code_dossier,
        Date_consultation: entree.Date_consultation || new Date(),
        Heure_Consultation: entree.Heure_Consultation || new Date().toLocaleTimeString(),

        StatutC: true,
        StatutPaiement: "Pas facturé",
        Toutencaisse: true,

        tauxAssurance: Number(entree.taux) || 0,
        PartAssurance: 0,
        tiket_moderateur: 0,
        numero_carte: entree.matricule,
        NumBon: entree.NumBon,

        Recupar: entree.Recupar,
        IDACTE: acteVisite ? String(acteVisite._id) : "VISITE D'EXAMEN",
        IdPatient: patientED._id,
        Souscripteur: patientED?.Souscripteur,
        PatientP: patientED?.Nom + " " + patientED?.Prenoms,
        SOCIETE_PATIENT: patientED?.SOCIETE_PATIENT || entree.societePatient,

        Medecin: medecinNomED,
        IDMEDECIN: medecinED?._id,
        MedecinExterne: medecinExterneFlagED,
        idPrescripteurExterne: idPrescripteurExterneED,
        idApporteurPassage: apporteurPassage?._id,

        Sexe: patientED?.sexe || "",

        idApporteur: undefined,
        acteApporteur: "NON",
        tauxApporteur: 0,
        montantApporteur: 0,
        apporteurPaye: false,

        statutPrescriptionMedecin: 2,
        AttenteAccueil: false,
        attenteMedecin: 0,
        entrepriseId: context.entrepriseId,
    });
    await consultationED.save();

    return { consultation: consultationED, cree: true };
}
