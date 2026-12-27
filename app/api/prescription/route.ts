import { NextRequest, NextResponse } from "next/server";
import { IPrescription } from "@/models/Prescription";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { nomCaissierServeur, requireSessionCaisse } from "@/lib/sessionCaisseService";

const READ_ROLES = ["admin", "medecin", "accueil", "caisse", "comptable", "infirmier", "pharmacien"];
// "accueil" et "pharmacien" : la fiche pharmacie (PharmacieModalPharmAccueil)
// crée/modifie la prescription d'en-tête depuis l'accueil et le service pharmacie.
const WRITE_ROLES = ["admin", "medecin", "caisse", "infirmier", "accueil", "pharmacien"];

// Tous les montants doivent être des entiers
const toInt = (v: any) => Math.round(Number(v) || 0);

export async function GET(request: NextRequest) {
    const { context, response } = await withTenant(request, READ_ROLES);
    if (!context) return response;
    const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");

    const { searchParams } = new URL(request.url);
    const CodePrestation = searchParams.get("CodePrestation");

    try {
        // Recherche la prescription par CodePrestation, en excluant les champs
        // que la caisse n'a pas besoin de voir (documents/annulations).
        const prescription = await Prescription.findOne({ CodePrestation: CodePrestation })
            .select('-Document -ExtensionF -Ordonnerlannulation -AnnulationOrdonneLe -AnnulationOrdonnePar')
            .lean();

        if (!prescription) {
            return NextResponse.json({}, { status: 200 }); // Retourner un objet vide si non trouvé
        }

        return NextResponse.json(prescription);
    } catch (error) {
        console.error("Erreur API prescriptionMedecin:", error);
        return NextResponse.json({ error: "Erreur lors de la récupération de la prescription" }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    const { context, response } = await withTenant(request, WRITE_ROLES);
    if (!context) return response;
    const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");

    try {
        const body = await request.json();

        // Marquer une prescription « payée » = encaissement : session exigée
        // quand le flag entreprise est actif, identité fixée côté serveur.
        const nomServeur = await nomCaissierServeur(context);
        if (body.Payéoupas === true) {
            const { error: sessionError } = await requireSessionCaisse(context);
            if (sessionError) return sessionError;
        }
        const payee = body.Payéoupas === true;

        // Mapper les champs du composant vers le modèle
        const prescriptionData: any = {
            Designation: body.Designation || "PHARMACIE",
            CodePrestation: body.CodePrestation,
            PatientP: body.PatientP,
            DatePres: body.DatePres ? new Date(body.DatePres) : new Date(),
            SaisiPar: nomServeur,
            Rclinique: body.Rclinique || "",
            Montanttotal: toInt(body.Montanttotal),
            Taux: body.Taux,
            PartAssurance: toInt(body.PartAssuranceP || body.PartAssurance),
            MontantAccordeAssurance: body.MontantAccordeAssurance !== undefined && body.MontantAccordeAssurance !== null
                ? toInt(body.MontantAccordeAssurance)
                : undefined,
            PartAssure: toInt(body.Partassuré || body.PartAssure),
            Remise: toInt(body.REMISE || body.Remise),
            MotifRemise: body.MotifRemise,
            Assurance: body.Assurance,
            MontantRecu: toInt(body.MontantRecu || body.Montanttotal),
            Restapayer: toInt(body.Restapayer),
            NomMed: body.NomMed,
            StatutFacture: true,
            //Numfacture: body.Numfacture,
            NumBon: body.NumBon || body.Numcarte,
            Modepaiement: body.Modepaiement,

            Souscripteur: body.Souscripteur,
            StatutPaiement: body.StatutPaiement || (payee ? "Facture payée" : "En cours de Paiement"),
            SOCIETE_PATIENT: body.SOCIETE_PATIENT,
            IDSOCIEPATASSUANCE: body.IDSOCIETEASSURANCE,
            // Champs supplémentaires pour la pharmacie

            // Champs supplémentaires pour la pharmacie
            StatuPrescriptionMedecin: body.StatuPrescriptionMedecin,
            Payéoupas: body.Payéoupas,
            Payele: payee ? new Date().toISOString() : body.Payele,
            Heure: payee ? new Date().toLocaleTimeString('fr-FR') : body.Heure,
            TotalapayerPatient: toInt(body.TotalapayerPatient),
            IDpriseCharge: body.IDpriseCharge,
            Caissiere: nomServeur
        };

        // Gérer les champs ObjectId - ne les inclure que s'ils sont valides
        if (body.IDASSURANCE && body.IDASSURANCE.trim() !== "") {
            prescriptionData.IDASSURANCE = body.IDASSURANCE;
        }

        if (body.IDMEDECIN && body.IDMEDECIN.trim() !== "") {
            prescriptionData.IDMEDECIN = body.IDMEDECIN;
        }

        if (body.IdPatient && body.IdPatient.trim() !== "") {
            prescriptionData.IdPatient = body.IdPatient;
        } else if (body.IDPARTIENT && body.IDPARTIENT.trim() !== "") {
            prescriptionData.IdPatient = body.IDPARTIENT;
        }

        if (body.IDSOCIETEASSURANCE && body.IDSOCIETEASSURANCE.trim() !== "") {
            prescriptionData.IDSOCIETEASSURANCE = body.IDSOCIETEASSURANCE;
        } else if (body.IDASSURANCE && body.IDASSURANCE.trim() !== "") {
            prescriptionData.IDSOCIETEASSURANCE = body.IDASSURANCE;
        }

        // Créer une nouvelle prescription
        const newPrescription = await Prescription.create(prescriptionData);

        return NextResponse.json({
            success: true,
            data: newPrescription,
            message: "Prescription créée avec succès"
        });
    } catch (error: any) {
        console.error("Erreur création prescription:", error);
        return NextResponse.json({
            error: "Erreur lors de la création de la prescription",
            details: error.message
        }, { status: 500 });
    }
}
