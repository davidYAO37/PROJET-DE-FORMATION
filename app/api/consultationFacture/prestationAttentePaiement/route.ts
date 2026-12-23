import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IExamenHospitalisation } from "@/models/examenHospit";

const ROLES = ["admin", "medecin", "accueil", "infirmier", "biologiste", "technicienlabo", "caisse", "comptable"];

export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
    getTenantModel(context.connection, "Patient");
    getTenantModel(context.connection, "Medecin");
    getTenantModel(context.connection, "AvisHospit");
    getTenantModel(context.connection, "Consultation");

    try {
        const { searchParams } = new URL(req.url);
        const statut = searchParams.get('statut');

        // Filtre initial : non payé et statut 2 (non facturé)
        const filter: any = {
            Payeoupas: false,
            statutPrescriptionMedecin: 2 // Statut 2 = non facturé
        };

        // Si un statut spécifique est fourni dans la requête
        if (statut) {
            filter.statutPrescriptionMedecin = parseInt(statut);
        }

        const prestations = await ExamenHospitalisation.find(filter)
            .populate({
                path: 'IdPatient',
                select: 'Nom Prenoms Code_dossier',
                model: 'Patient'
            })
            .populate({
                path: 'idMedecin',
                select: 'nom',
                model: 'Medecin'
            })
            .populate({
                path: 'avisHospitId',
                select: 'codePrestation',
                model: 'AvisHospit'
            })
            .populate({
                path: 'consultationId',
                select: 'CodePrestation',
                model: 'Consultation'
            })
            .sort({ DatePres: -1 })
            .lean();

        const result = prestations.map((p: any) => ({
    id: p._id,
    code: p.CodePrestation || "N/A",
    // Code lisible de la consultation / de l'avis d'origine (les admissions
    // portent un code séjour autonome HOSP-<id>, sans signification métier).
    codeOrigine: p.avisHospitId?.codePrestation || p.consultationId?.CodePrestation || "",
    codeDossier: p.Code_dossier || p.IdPatient?.Code_dossier || "",
    patient: p.PatientP || (p.IdPatient ? `${p.IdPatient.Nom || ''} ${p.IdPatient.Prenoms || ''}`.trim() : "Patient inconnu"),
    designation: p.Designationtypeacte || "Prestation sans désignation",
    montant: Number((p.Partassure || 0) + (p.TotalReliquatPatient || 0)),
    medecin: p.NomMed || (p.idMedecin ? p.idMedecin.nom : ""),
    assure: p.Assure || "Non assuré",
    statut: p.statutPrescriptionMedecin || 0,
    date: p.DatePres && Number.isFinite(new Date(p.DatePres).getTime())
        ? new Date(p.DatePres).toLocaleDateString('fr-FR')
        : "Date inconnue",
    // Ajout des champs manquants
    Entrele: p.Entrele ? new Date(p.Entrele).toISOString() : null,
    SortieLe: p.SortieLe ? new Date(p.SortieLe).toISOString() : null,
    Rclinique: p.Rclinique || "",
    nombreDeJours: p.nombreDeJours || 1
}));

        return NextResponse.json(result);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
        console.error("Erreur lors du chargement des prestations:", error);
        return NextResponse.json(
            {
                error: "Une erreur est survenue lors du chargement des prestations",
                details: process.env.NODE_ENV === 'development' ? errorMessage : undefined
            },
            { status: 500 }
        );
    }
}