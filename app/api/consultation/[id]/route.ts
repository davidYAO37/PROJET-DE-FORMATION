import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IConsultation } from "@/models/consultation";
import { IPatient } from "@/models/patient";
import { IAssurance } from "@/models/assurance";
import { IMedecin } from "@/models/medecin";

const ROLES = ["admin","medecin","accueil","infirmier","caisse","biologiste","technicienlabo","comptable","facturation"];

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
        console.error('Erreur API GET /api/consultation/[id]:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");

    try {
        const { id } = await params;
        const data = await req.json();

        const consultation = await Consultation.findById(id);
        if (!consultation) {
            return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });
        }

        // Mise à jour partielle des champs fournis
        Object.keys(data).forEach(key => {
            if (data[key] !== undefined) {
                (consultation as any)[key] = data[key];
            }
        });

        await consultation.save();

        return NextResponse.json({
            success: true,
            consultation,
            message: "Consultation mise à jour avec succès"
        });
    } catch (error: any) {
        console.error('Erreur API PATCH /api/consultation/[id]:', error);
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
        const medecinExterne = (data.medecinExterne || "").toString().trim();
        const hasInternalMedecin =
            data.selectedMedecin &&
            data.selectedMedecin !== "__EXTERNE__" &&
            mongoose.isValidObjectId(data.selectedMedecin);
        if (!hasInternalMedecin && !medecinExterne) return NextResponse.json({ error: "Merci de préciser le médecin prescripteur" }, { status: 400 });

        const consultation = await Consultation.findById(id);
        if (!consultation) return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });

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
        let montantActe = data.montantClinique || 0;
        const tauxNum = Number(data.taux) || 0;
        let partAssurance = 0;
        let Partassure = 0;
        let surplus = 0;

        if (data.assure === "mutualiste" || data.assure === "assure") {
            montantActe = data.montantAssurance || montantActe;
        }
        if ((data.montantClinique || 0) > montantActe) {
            surplus = (data.montantClinique || 0) - montantActe;
        }

        partAssurance = (tauxNum * montantActe) / 100;
        Partassure = montantActe - partAssurance;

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
        const addCouvert = actesSupp.reduce((s: number, a: any) => s + (Number(a.montantAssurance) || 0) * (Number(a.qte) || 1), 0);
        partAssurance += actesSupp.reduce((s: number, a: any) => s + (Number(a.partAssurance) || 0), 0);
        Partassure += actesSupp.reduce((s: number, a: any) => s + (Number(a.partAssure) || 0), 0);
        surplus += actesSupp.reduce((s: number, a: any) => s + (Number(a.surplus) || 0), 0);

        const totalPatient = Partassure + surplus;

        // Mise à jour consultation
        consultation.designationC = data.selectedActeDesignation;
        consultation.assurance = assurance?.designationassurance || "NON ASSURE";
        consultation.Assure = data.assure === "non" ? "NON ASSURE" : data.assure === "mutualiste" ? "TARIF MUTUALISTE" : "TARIF ASSURE";

        consultation.IDASSURANCE = assurance?._id ? new mongoose.Types.ObjectId(String(assurance._id)) : undefined;
        consultation.IdPatient = patient?._id ? new mongoose.Types.ObjectId(String(patient._id)) : undefined;
        consultation.IDMEDECIN = medecin?._id ? new mongoose.Types.ObjectId(String(medecin._id)) : undefined;

        consultation.actesSupplementaires = actesSupp;
        consultation.Prix_Assurance = montantActe + addCouvert;
        consultation.PrixClinique = (data.montantClinique || 0) + addClinique;
        consultation.Restapayer = totalPatient;
        consultation.montantapayer = totalPatient; // Partassure + surplus = tiket_moderateur + ReliquatPatient
        consultation.ReliquatPatient = surplus;

        consultation.Code_dossier = data.Code_dossier;
        consultation.CodePrestation = data.CodePrestation;
        consultation.Date_consulation = data.Date_consulation || consultation.Date_consulation;
        consultation.Heure_Consultation = data.Heure_Consultation || consultation.Heure_Consultation;

        consultation.tauxAssurance = tauxNum;
        consultation.PartAssurance = partAssurance;
        consultation.tiket_moderateur = Partassure;
        consultation.numero_carte = data.matricule;
        consultation.NumBon = data.NumBon;
        consultation.Recupar = data.Recupar;
        consultation.IDACTE = data.selectedActe;
        consultation.PatientP = patient?.Nom + " " + patient?.Prenoms || "";
        consultation.Medecin = medecin ? `${medecin.nom} ${medecin.prenoms}` : medecinExterne;
        consultation.MedecinExterne = !medecin && !!medecinExterne;

        // Ajouter le champ sexe depuis le patient
        consultation.Sexe = patient?.sexe || "";

        await consultation.save();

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
            medecinPrescripteur: medecin?.nom || "",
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
        const consultation = await Consultation.findByIdAndDelete(id);

        if (!consultation) {
            return NextResponse.json({ error: "Consultation non trouvée" }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: "Consultation supprimée" });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

