import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IConsultation } from "@/models/consultation";
import { IPatient } from "@/models/patient";
import { IAssurance } from "@/models/assurance";
import { IMedecin } from "@/models/medecin";
import { IApporteur } from "@/models/Apporteur";
import { IActeClinique } from "@/models/acteclinique";
import { checkApporteurActif, verifierModificationsConsultationsApporteur } from "@/lib/apporteurService";
import { requireSessionCaisse } from "@/lib/sessionCaisseService";

const ROLES = ["admin", "medecin", "accueil", "infirmier", "caisse"];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");

    try {
        const { id } = await params;
        const consultation = await Consultation.findById(id);

        if (!consultation) {
            return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });
        }

        return NextResponse.json(consultation, { status: 200 });
    } catch (error: any) {
        console.error('Erreur API GET /api/consultationFacture/[id]:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Patient = getTenantModel<IPatient>(context.connection, "Patient");
    const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");
    const Medecin = getTenantModel<IMedecin>(context.connection, "Medecin");

    try {
        const { id } = await params;
        const data = await req.json();

        // Validation minimale
        if (!data.selectedActe) return NextResponse.json({ error: "Merci de préciser l'acte de consultation" }, { status: 400 });

        const consultation = await Consultation.findById(id);
        if (!consultation) return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });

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
            const memeApporteur = String(consultation.idApporteur || "") === String(apporteur._id);
            if (apporteur.actif === false && !memeApporteur) {
                return NextResponse.json({ error: "Cet apporteur est inactif" }, { status: 400 });
            }
        }

        const medecinExterne = (data.medecinExterne || "").toString().trim()
            || (apporteur?.nom || "");
        const hasInternalMedecin =
            data.selectedMedecin &&
            data.selectedMedecin !== "__EXTERNE__" &&
            mongoose.isValidObjectId(data.selectedMedecin);
        if (!hasInternalMedecin && !medecinExterne) return NextResponse.json({ error: "Merci de préciser le médecin prescripteur" }, { status: 400 });

        const reduction = Number(data.reduction) || 0;
        if (reduction > 0 && !(data.MotifRemise || "").trim()) {
            return NextResponse.json({ error: "Veuillez saisir le motif de la remise SVP" }, { status: 400 });
        }

        // Récupération patient, assurance, médecin
        const patient = data.IdPatient ? await Patient.findById(
            typeof data.IdPatient === "string" ? new mongoose.Types.ObjectId(data.IdPatient) : data.IdPatient
        ) : null;

        const assurance = data.selectedAssurance ? await Assurance.findById(
            typeof data.selectedAssurance === "string" ? new mongoose.Types.ObjectId(data.selectedAssurance) : data.selectedAssurance
        ) : null;

        const medecin = hasInternalMedecin ? await Medecin.findById(
            typeof data.selectedMedecin === "string" ? new mongoose.Types.ObjectId(data.selectedMedecin) : data.selectedMedecin
        ) : null;

        // Calcul montants
        const montantClinique = Math.max(0, Number(data.montantClinique) || 0);
        const montantAssurance = Math.max(0, Number(data.montantAssurance) || 0);
        const tauxNum = Number(data.taux) || 0;
        let partAssurance = 0;
        let Partassure = 0;
        let surplus = 0;

        if (data.assure === "non") {
            Partassure = montantClinique;
        } else {
            const montantCouvert = montantAssurance || montantClinique;
            partAssurance = Math.round((tauxNum * montantCouvert) / 100);
            Partassure = montantCouvert - partAssurance;
            surplus = Math.max(0, montantClinique - montantCouvert);
        }

        // Actes supplémentaires : la liste envoyée remplace celle enregistrée
        // (même normalisation qu'à la création, POST /api/consultation).
        const actesSupp = (Array.isArray(data.actesSupplementaires) ? data.actesSupplementaires : [])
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
        const addClinique = actesSupp.reduce((s: number, a: any) => s + (Number(a.prixClinique) || 0) * (Number(a.qte) || 1), 0);
        const addCouvert = data.assure === "non"
            ? 0
            : actesSupp.reduce((s: number, a: any) => s + (Number(a.montantAssurance) || 0) * (Number(a.qte) || 1), 0);
        const addPartAssur = actesSupp.reduce((s: number, a: any) => s + (Number(a.partAssurance) || 0), 0);
        const addPartAssure = actesSupp.reduce((s: number, a: any) => s + (Number(a.partAssure) || 0), 0);
        const addSurplus = actesSupp.reduce((s: number, a: any) => s + (Number(a.surplus) || 0), 0);
        partAssurance += addPartAssur;
        Partassure += addPartAssure;
        surplus += addSurplus;

        // Accord partiel : l'assurance accorde un montant global inférieur à la
        // part théorique — l'écart est reporté sur le ticket modérateur patient.
        let montantAccorde: number | undefined = undefined;
        if (data.MontantAccordeAssurance !== undefined && data.MontantAccordeAssurance !== null && data.MontantAccordeAssurance !== "") {
            montantAccorde = Math.min(Math.max(0, Math.round(Number(data.MontantAccordeAssurance) || 0)), partAssurance);
            Partassure += partAssurance - montantAccorde;
            partAssurance = montantAccorde;
        }

        const totalPatientBase = Partassure + surplus;
        const montantRegle = Math.max(0, totalPatientBase - reduction);
        const montantEncaisse = Math.min(Number(data.Montantencaisse) || 0, montantRegle);
        const resteAPayer = Math.max(0, montantRegle - montantEncaisse);

        // Sessions de caisse : un encaissement exige une session ouverte si le flag est actif
        let sessionCaisse: any = null;
        if (montantEncaisse > 0) {
            const { session, error: sessionError } = await requireSessionCaisse(context);
            if (sessionError) return sessionError;
            sessionCaisse = session;
        }

        // Mise à jour consultation
        consultation.designationC = data.selectedActeDesignation;
        consultation.assurance = assurance?.designationassurance || "NON ASSURE";
        consultation.Assure = data.assure === "non" ? "NON ASSURE" : data.assure === "mutualiste" ? "TARIF MUTUALISTE" : "TARIF ASSURE";

        consultation.IDASSURANCE = assurance?._id ? new mongoose.Types.ObjectId(String(assurance._id)) : undefined;
        consultation.IdPatient = patient?._id ? new mongoose.Types.ObjectId(String(patient._id)) : undefined;
        consultation.IDMEDECIN = medecin?._id ? new mongoose.Types.ObjectId(String(medecin._id)) : undefined;

        consultation.actesSupplementaires = actesSupp;
        consultation.Prix_Assurance = data.assure === "non" ? 0 : (montantAssurance || montantClinique) + addCouvert;
        consultation.PrixClinique = montantClinique + addClinique;

        consultation.montantapayer = totalPatientBase;
        consultation.ReliquatPatient = surplus;

        consultation.Code_dossier = data.Code_dossier;
        consultation.CodePrestation = data.CodePrestation;
        consultation.Date_consulation = data.Date_consulation || consultation.Date_consulation;
        consultation.Heure_Consultation = data.Heure_Consultation || consultation.Heure_Consultation;

        consultation.tauxAssurance = tauxNum;
        consultation.PartAssurance = partAssurance;
        consultation.MontantAccordeAssurance = montantAccorde;
        consultation.tiket_moderateur = Partassure;
        consultation.numero_carte = data.matricule;
        consultation.NumBon = data.NumBon;
        consultation.reduction = reduction;
        consultation.MotifRemise = (data.MotifRemise || "").trim();
        consultation.Recupar = data.Recupar;
        consultation.IDACTE = data.selectedActe;
        consultation.PatientP = patient?.Nom + " " + patient?.Prenoms || "";
        consultation.Medecin = medecin ? `${medecin.nom} ${medecin.prenoms}` : medecinExterne;
        consultation.MedecinExterne = !medecin && !!medecinExterne;

        consultation.Restapayer = resteAPayer;
        const toutEncaisse = resteAPayer === 0;

        // Mise à jour consultation apres paiement
        consultation.Toutencaisse = toutEncaisse; // True si Restapayer = 0
        consultation.statutPrescriptionMedecin = 3;
        consultation.DateFacturation = data.DateFacturation || new Date();
        consultation.Caissiere = sessionCaisse?.caissiere || data.Caissiere || data.Recupar || "";
        if (sessionCaisse) consultation.sessionCaisseId = String(sessionCaisse._id);
        consultation.Modepaiement = data.Modepaiement || "Espèce";
        consultation.Montantencaisse = montantEncaisse;
        consultation.StatutPaiement = toutEncaisse ? "En cours de Paiement" : "Pas facturé";
        consultation.StatutC = true;

        // Commission apporteur : snapshot du taux (conservé si même apporteur)
        if (apporteur) {
            const memeApporteur = String(consultation.idApporteur || "") === String(apporteur._id);
            const tauxApporteur = memeApporteur && consultation.tauxApporteur != null
                ? consultation.tauxApporteur
                : Number(apporteur.taux || 0);
            consultation.idApporteur = apporteur._id;
            consultation.acteApporteur = "OUI";
            consultation.tauxApporteur = tauxApporteur;
            consultation.montantApporteur = Math.round((consultation.PrixClinique || 0) * tauxApporteur / 100);
        } else {
            consultation.idApporteur = undefined;
            consultation.acteApporteur = "NON";
            consultation.tauxApporteur = 0;
            consultation.montantApporteur = 0;
            consultation.apporteurPaye = false;
        }

        // Verrouillée tant qu'elle est incluse dans un bordereau d'honoraires apporteur
        const verrou = await verifierModificationsConsultationsApporteur(context.connection, [{
            id: String(consultation._id),
            doc: {
                PrixClinique: consultation.PrixClinique,
                idApporteur: consultation.idApporteur,
                acteApporteur: consultation.acteApporteur,
                tauxApporteur: consultation.tauxApporteur,
                montantApporteur: consultation.montantApporteur,
                StatutC: consultation.StatutC,
            },
        }]);
        if (verrou) return verrou;

        await consultation.save();

        // Gestion de la caution du patient : déduire directement le montant encaissé du compte provision
        if (consultation.Modepaiement === "Caution" && consultation.IdPatient) {
            const patientCaution = await Patient.findById(
                typeof consultation.IdPatient === "string" ? new mongoose.Types.ObjectId(consultation.IdPatient) : consultation.IdPatient
            );
            if (patientCaution) {
                const montantCaution = Number(consultation.Montantencaisse) || 0;
                const provisionActuelle = Number(patientCaution.ProvisionClient) || 0;
                const depenseActuelle = Number(patientCaution.DepenseProvision) || 0;
                patientCaution.ProvisionClient = provisionActuelle - montantCaution;
                patientCaution.DepenseProvision = depenseActuelle + montantCaution;
                await patientCaution.save();
            }
        }

        // ✅ Réponse structurée pour React
        return NextResponse.json({
            success: true,
            consultation,
            assure: consultation.Assure,          // Type visiteur
            patient: {
                _id: patient?._id,
                Nom: patient?.Nom,
                Prenoms: patient?.Prenoms || "",
            },
            medecinPrescripteur: medecin?.nom || medecinExterne || "",
            idAssurance: assurance?._id || "",
            matricule: data.matricule || "",
            societe: assurance?.societes || "",
            numeroBon: data.NumBon || "",
            taux: tauxNum,
            info: `Patient trouvé : ${patient?.Nom || patient?.Prenoms || ""}`,
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");

    try {
        const { id } = await params; // ✅ récupération correcte de l'ID
        const verrou = await verifierModificationsConsultationsApporteur(context.connection, [{ id, suppression: true }]);
        if (verrou) return verrou;
        const consultation = await Consultation.findByIdAndDelete(id);

        if (!consultation) {
            return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: "Consultation supprimée" });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

