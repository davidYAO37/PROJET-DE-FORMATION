import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IConsultation } from "@/models/consultation";
import { IPatient } from "@/models/patient";
import { IAssurance } from "@/models/assurance";
import { IMedecin } from "@/models/medecin";
import { IApporteur } from "@/models/Apporteur";
import { IActeClinique } from "@/models/acteclinique";
import { checkApporteurActif } from "@/lib/apporteurService";
import { TYPE_EXAMEN_DIRECT, creerPassageExamenDirect } from "@/lib/examenDirect";
import {
    CODE_ACTE_FACTURABLE_15J,
    champsForcage,
    lireForcage,
    passagePayload,
    reponsePassageEnCours,
    trouverPassageEnCours,
} from "@/lib/passagePatient";

const ROLES = ["admin","medecin","accueil","infirmier","biologiste","technicienlabo","caisse","comptable","facturation"];

export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    getTenantModel(context.connection, "Patient");
    getTenantModel(context.connection, "Assurance");
    getTenantModel(context.connection, "Medecin");
    try {
        const { searchParams } = new URL(req.url);
        const patientId = searchParams.get("patientId");
        const consultationId = searchParams.get("consultationId");
        const codePrestation = searchParams.get("codePrestation");
        const visiteExamenJour = searchParams.get("visiteExamenJour") === "1";
        const passageEnCours = searchParams.get("passageEnCours") === "1";

        // Passage ouvert du patient (hospitalisation en cours ou consultation
        // du jour non annulée) : utilisé pour réutiliser le N° prestation du
        // passage au lieu d'en générer un nouveau.
        if (visiteExamenJour && patientId) {
            const passage = await trouverPassageEnCours(context.connection, context, patientId);
            return NextResponse.json(passage?.consultation || null);
        }
        if (passageEnCours && patientId) {
            const passage = await trouverPassageEnCours(context.connection, context, patientId);
            return NextResponse.json({ passage: passage ? passagePayload(passage) : null });
        }

        let query: any = { ...getTenantFilter(context) };
        
        if (patientId) {
            query = { $or: [{ IdPatient: patientId }, { PatientP: patientId }], ...getTenantFilter(context) };
        }
        
        if (consultationId) {
            query._id = consultationId;
        }

        if (codePrestation) {
            query.CodePrestation = codePrestation;
        }

        const consultations = await Consultation.find(query)
            .populate("IDASSURANCE", "designationassurance")
            .populate("IdPatient", "Nom Prenoms Date_naisse sexe Contact Code_dossier Situationgeo Assurance Matricule")
            .populate("IDMEDECIN", "nom prenoms");

        return NextResponse.json(consultations);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}


export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES, { actions: ["consultation_ajout"] });
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Patient = getTenantModel<IPatient>(context.connection, "Patient");
    const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");
    const Medecin = getTenantModel<IMedecin>(context.connection, "Medecin");

    try {
        const data = await req.json();

        // Passage « examen direct » : pas de consultation facturée, seul le
        // CodePrestation compte. L'envoyeur est médecin interne, prescripteur
        // externe (registre ou nom libre) ou apporteur.
        if (data.typePassage === TYPE_EXAMEN_DIRECT) {
            const resultat = await creerPassageExamenDirect(context.connection, context, data);
            if ("erreur" in resultat) {
                return NextResponse.json({ error: resultat.erreur.message }, { status: resultat.erreur.statut });
            }
            return NextResponse.json({ success: true, consultation: resultat.consultation });
        }

        // ✅ Validation (selon WLangage)
        if (!data.selectedActe || data.selectedActe === "") {
            return NextResponse.json({ error: "Merci de préciser l'acte de consultation" }, { status: 400 });
        }
        // Apporteur : un acte « pour apporteur » exige un apporteur valide,
        // qui fait alors office de prescripteur externe
        const apporteurActif = await checkApporteurActif(context.entrepriseId);
        const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
        const Apporteur = getTenantModel<IApporteur>(context.connection, "Apporteur");
        const acte = await ActeClinique.findById(data.selectedActe).lean<any>();
        const actePourApporteur = apporteurActif && !!acte && [true, 1, "1", "OUI"].includes(acte.ActePourApporteur);
        let apporteur: any = null;
        if (actePourApporteur) {
            if (!mongoose.isValidObjectId(data.apporteurId)) {
                return NextResponse.json({ error: "Un apporteur valide est obligatoire pour cet acte" }, { status: 400 });
            }
            apporteur = await Apporteur.findById(data.apporteurId).lean<any>();
            if (!apporteur) {
                return NextResponse.json({ error: "Un apporteur valide est obligatoire pour cet acte" }, { status: 400 });
            }
            if (apporteur.actif === false) {
                return NextResponse.json({ error: "Cet apporteur est inactif" }, { status: 400 });
            }
        }

        const medecinExterne = (data.medecinExterne || "").toString().trim()
            || (apporteur?.nom || "");
        const hasInternalMedecin =
            data.selectedMedecin &&
            data.selectedMedecin !== "__EXTERNE__" &&
            mongoose.isValidObjectId(data.selectedMedecin);
        if (!hasInternalMedecin && !medecinExterne) {
            return NextResponse.json({ error: "Merci de préciser le médecin prescripteur" }, { status: 400 });
        }

        if (data.assure !== "non") {
            if (!data.taux || data.taux === 0) {
                return NextResponse.json({ error: "Merci de préciser le taux de couverture SVP" }, { status: 400 });
            }
            if (!data.matricule || data.matricule === "") {
                return NextResponse.json({ error: "Merci de préciser le matricule du patient SVP" }, { status: 400 });
            }
            if (data.selectedAssurance === "" || !data.selectedAssurance) {
                return NextResponse.json({ error: "Merci de préciser l'assurance du patient SVP" }, { status: 400 });
            }
        }
        // ✅ Préparation de la consultation
        const patient = await Patient.findById(data.IdPatient);
        const assurance = data.selectedAssurance ? await Assurance.findById(data.selectedAssurance) : null;
        const medecin = hasInternalMedecin ? await Medecin.findById(data.selectedMedecin) : null;

        // Montants et calculs (tous en entiers)
        const tauxNum = Number(data.taux) || 0;
        const montantClinique = Math.round(data.montantClinique || 0);
        const montantAssur = Math.round(data.montantAssurance || montantClinique || 0);
        const accepteSurplus = data.accepteSurplus !== false; // défaut true

        const montantCouvert = accepteSurplus ? montantAssur : montantAssur;
        const surplus = accepteSurplus && montantClinique > montantAssur
            ? Math.round(montantClinique - montantAssur)
            : 0;

        const partAssurance = Math.round((tauxNum * montantCouvert) / 100);
        const Partassure = montantCouvert - partAssurance;
        const totalPatient = Partassure + surplus;

        // ✅ Actes supplémentaires (facturés avec la consultation)
        // Leur montant s'applique intégralement à la part patient :
        // pas de couverture assurance, pas de surplus.
        const actesSupplementaires = (Array.isArray(data.actesSupplementaires) ? data.actesSupplementaires : [])
            .map((a: any) => {
                const qte = Math.max(1, Math.round(Number(a.qte) || 1));
                const prixUnit = Math.round(Number(a.prixClinique) || 0);
                return {
                    idActe: String(a.idActe || ""),
                    designation: String(a.designation || ""),
                    qte,
                    prixClinique: prixUnit,
                    montantAssurance: 0,
                    partAssurance: 0,
                    partAssure: prixUnit * qte,
                    surplus: 0,
                };
            })
            .filter((a: any) => a.idActe && a.designation);

        const totalActesClinique = actesSupplementaires.reduce((s: number, a: any) => s + a.prixClinique * a.qte, 0);
        const totalActesCouvert = actesSupplementaires.reduce((s: number, a: any) => s + a.montantAssurance * a.qte, 0);
        const totalActesPartAssurance = actesSupplementaires.reduce((s: number, a: any) => s + a.partAssurance, 0);
        const totalActesPartAssure = actesSupplementaires.reduce((s: number, a: any) => s + a.partAssure, 0);
        const totalActesSurplus = actesSupplementaires.reduce((s: number, a: any) => s + a.surplus, 0);

        const totalCliniqueGlobal = montantClinique + totalActesClinique;
        const partAssuranceGlobale = partAssurance + totalActesPartAssurance;
        const surplusGlobal = surplus + totalActesSurplus;
        const totalPatientGlobal = totalPatient + totalActesPartAssure + totalActesSurplus;

        // Commission apporteur : snapshot du taux sur le prix clinique total
        // (même règle que la facturation caisse — consultationFacture/[id])
        let champsApporteur: Record<string, any> = {
            idApporteur: undefined,
            acteApporteur: "NON",
            tauxApporteur: 0,
            montantApporteur: 0,
            apporteurPaye: false,
        };
        if (apporteur) {
            const tauxApporteur = Number(apporteur.taux || 0);
            champsApporteur = {
                idApporteur: apporteur._id,
                acteApporteur: "OUI",
                tauxApporteur,
                montantApporteur: Math.round(totalCliniqueGlobal * tauxApporteur / 100),
                apporteurPaye: false,
            };
        }

        // Correction des champs obligatoires
        if (!patient || !patient.Code_dossier) {
            return NextResponse.json({ error: "Impossible de trouver le code dossier du patient." }, { status: 400 });
        }
        if (!data.Recupar || data.Recupar === "") {
            return NextResponse.json({ error: "Utilisateur (Recupar) manquant. Veuillez vous reconnecter." }, { status: 400 });
        }

        // Un seul N° prestation par passage : tant qu'un passage est ouvert
        // (hospitalisation en cours ou consultation du jour), la création est
        // refusée sauf forçage explicite avec motif.
        const forcage = lireForcage(data);
        if (forcage.erreur) {
            return NextResponse.json({ error: forcage.erreur }, { status: 400 });
        }
        const passage = await trouverPassageEnCours(context.connection, context, data.IdPatient);
        if (passage && !forcage.force) {
            return reponsePassageEnCours(passage);
        }

        // Règle des 15 jours : un acte facturable déjà fait depuis moins de
        // 15 jours impose une prestation non facturable (pas de contournement
        // par le forçage).
        if (acte && acte.ActeNonFacturable !== true) {
            const il15Jours = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
            const dejaFaite = await Consultation.findOne({
                ...getTenantFilter(context),
                IdPatient: patient._id,
                StatutAnnulation: { $ne: "validee" },
                Date_consulation: { $gte: il15Jours },
                $or: [
                    { IDACTE: String(acte._id) },
                    { designationC: acte.designationacte },
                ],
            }).sort({ Date_consulation: -1 }).lean<any>();
            if (dejaFaite) {
                const dateActe = new Date(dejaFaite.Date_consulation);
                const jours = Math.max(0, Math.floor((Date.now() - dateActe.getTime()) / (24 * 60 * 60 * 1000)));
                return NextResponse.json(
                    {
                        error: `Ce patient a déjà bénéficié de la prestation « ${acte.designationacte} » le ${dateActe.toLocaleDateString("fr-FR")} (il y a ${jours} jour${jours > 1 ? "s" : ""}). Veuillez choisir une prestation non facturable.`,
                        code: CODE_ACTE_FACTURABLE_15J,
                    },
                    { status: 409 }
                );
            }
        }

        const consultation = new Consultation({
            designationC: data.selectedActeDesignation,
            assurance: assurance?.designationassurance || "NON ASSURE",
            Assure: data.assure === "non" ? "NON ASSURE" : data.assure === "mutualiste" ? "TARIF MUTUALISTE" : "TARIF ASSURE",
            IDASSURANCE: assurance?._id,


            Prix_Assurance: Math.round(montantAssur + totalActesCouvert),
            PrixClinique: Math.round(totalCliniqueGlobal),
            Restapayer: Math.round(totalPatientGlobal),
            montantapayer: Math.round(totalPatientGlobal),
            ReliquatPatient: Math.round(surplusGlobal),
            accepteSurplus,
            actesSupplementaires,
            IDSOCIETEASSURANCE: data.idSocieteAssurance || patient?.IDSOCIETEASSURANCE || data.selectedAssurance,

            Code_dossier: patient.Code_dossier, // Toujours le code dossier du patient
            // CodePrestation: généré automatiquement par le modèle
            Date_consulation: data.Date_consultation || data.Date_consulation || new Date(),
            Heure_Consultation: data.Heure_Consultation || new Date().toLocaleTimeString(),

            ...champsForcage(forcage, passage, data.Recupar),

            StatutC: totalCliniqueGlobal === 0 ? true : false,
            StatutPaiement: totalCliniqueGlobal === 0 ? "Pas facturé" : "En cours de Paiement",
            Toutencaisse: totalCliniqueGlobal === 0 ? true : false,

            tauxAssurance: tauxNum,
            PartAssurance: Math.round(partAssuranceGlobale),
            tiket_moderateur: Math.round(Partassure + totalActesPartAssure),
            numero_carte: data.matricule,
            NumBon: data.NumBon,

            Recupar: data.Recupar, // Nom de l'utilisateur connecté
            IDACTE: data.selectedActe,
            IdPatient: patient?._id,
            Souscripteur: patient?.Souscripteur,
            PatientP: patient?.Nom + " " + patient?.Prenoms,
            SOCIETE_PATIENT: patient?.SOCIETE_PATIENT || data.societePatient,

            Medecin: medecin ? `${medecin.nom} ${medecin.prenoms}` : medecinExterne,
            IDMEDECIN: medecin?._id,
            MedecinExterne: !medecin && !!medecinExterne,

            // Ajouter le champ sexe depuis le patient
            Sexe: patient?.sexe || "",

            ...champsApporteur,

            statutPrescriptionMedecin: 2, // pour afficher l'acte dans la liste des actes prescrits
            AttenteAccueil: false, // Par défaut, le patient est en attente d'accueil
            attenteMedecin: 0, // Par défaut, le patient n'a pas encore vu le médecin
            entrepriseId: context.entrepriseId,
        });
        await consultation.save();

        return NextResponse.json({ success: true, consultation });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
