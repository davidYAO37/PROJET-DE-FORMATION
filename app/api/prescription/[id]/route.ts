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

// GET /api/prescriptionMedecin/[id] - Récupérer une prescription par ID
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(request, READ_ROLES);
    if (!context) return response;
    const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");

    try {
        const { id } = await params;
        const prescription = await Prescription.findById(id).lean();

        if (!prescription) {
            return NextResponse.json({ error: "Prescription non trouvée" }, { status: 404 });
        }

        return NextResponse.json(prescription);
    } catch (error: any) {
        console.error("Erreur GET /api/prescriptionMedecin/[id]:", error);
        return NextResponse.json({
            error: "Erreur lors de la récupération de la prescription",
            details: error.message
        }, { status: 500 });
    }
}

// PUT /api/prescriptionMedecin/[id] - Mettre à jour une prescription
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(request, WRITE_ROLES);
    if (!context) return response;
    const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");

    try {
        const { id } = await params;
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
            CodePrestation: body.CodePrestation || body.CodePrestation,
            PatientP: body.PatientP,
            DatePres: body.DatePres ? new Date(body.DatePres) : body.DatePres,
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
            StatutFacture: body.StatutFacture !== undefined ? body.StatutFacture : true,
            Numfacture: body.Numfacture,
            NumBon: body.NumBon || body.Numcarte,
            Modepaiement: body.Modepaiement,
            // Les champs exclus de la facturation ne sont pas mappés ici. Cela évite que
            // des valeurs parasites soient enregistrées lors du passage en caisse.
            // Document: body.Document,
            // ExtensionF: body.ExtensionF,
            Souscripteur: body.Souscripteur,
            StatutPaiement: body.StatutPaiement || (payee ? "Facture payée" : "En cours de Paiement"),
            // Ordonnerlannulation: body.Ordonnerlannulation,
            // AnnulationOrdonneLe: body.AnnulationOrdonneLe,
            // AnnulationOrdonnePar: body.AnnulationOrdonnePar,
            SOCIETE_PATIENT: body.SOCIETE_PATIENT,

            // Champs supplémentaires pour la pharmacie
            StatuPrescriptionMedecin: body.StatuPrescriptionMedecin || body.statutPrescriptionMedecin,
            Payéoupas: body.Payéoupas,
            Payele: payee ? new Date().toISOString() : body.Payele,
            Heure: payee ? new Date().toLocaleTimeString('fr-FR') : body.Heure,
            TotalapayerPatient: toInt(body.TotalapayerPatient),
            IDpriseCharge: body.IDpriseCharge,
            Caissiere: nomServeur
        };

       // console.log("📋 prescriptionData.StatuPrescriptionMedecin:", prescriptionData.StatuPrescriptionMedecin);

        // Gérer les champs ObjectId - ne les inclure que s'ils sont valides
        if (body.IdPatient && body.IdPatient.trim() !== "") {
            prescriptionData.IdPatient = body.IdPatient;
        } else if (body.IDPARTIENT && body.IDPARTIENT.trim() !== "") {
            prescriptionData.IdPatient = body.IDPARTIENT;
        }
        
        if (body.IDASSURANCE && body.IDASSURANCE.trim() !== "") {
            prescriptionData.IDASSURANCE = body.IDASSURANCE;
        }

        if (body.IDMEDECIN && body.IDMEDECIN.trim() !== "") {
            prescriptionData.idMedecin = body.IDMEDECIN;
        }

        // IdPatient déjà mappé ci-dessus avec fallback, pas de vérification supplémentaire nécessaire

        if (body.IDSOCIETEASSURANCE && body.IDSOCIETEASSURANCE.trim() !== "") {
            prescriptionData.IDSOCIETEASSURANCE = body.IDSOCIETEASSURANCE;
        } else if (body.IDASSURANCE && body.IDASSURANCE.trim() !== "") {
            prescriptionData.IDSOCIETEASSURANCE = body.IDASSURANCE;
        }

        const updated = await Prescription.findByIdAndUpdate(id, prescriptionData, { new: true });

        if (!updated) {
            return NextResponse.json({
                error: "Prescription introuvable"
            }, { status: 404 });
        }

        //console.log("✅ Prescription mise à jour - StatuPrescriptionMedecin:", updated.StatuPrescriptionMedecin);

        return NextResponse.json({
            success: true,
            data: updated,
            message: "Prescription mise à jour avec succès"
        });
    } catch (error: any) {
        console.error("Erreur PUT /api/prescriptionMedecin/[id]:", error);
        return NextResponse.json({
            error: "Erreur lors de la mise à jour de la prescription",
            details: error.message
        }, { status: 500 });
    }
}

