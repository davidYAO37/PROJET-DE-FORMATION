import { NextRequest, NextResponse } from "next/server";
import { IPatientPrescription } from "@/models/PatientPrescription";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { corpsSecurise } from "@/lib/securiteCorps";

const WRITE_ROLES = ["admin", "medecin", "caisse", "infirmier"];

// PUT /api/patientprescriptionFacture/[id] - Mettre à jour une prescription patient
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(request, WRITE_ROLES);
    if (!context) return response;
    const PatientPrescription = getTenantModel<IPatientPrescription>(context.connection, "PatientPrescription");

    try {
        const { id } = await params;
        const body = await request.json();

        console.log("🔄 PUT /api/patientprescriptionFacture/[id] - ID:", id, "Body:", body);

        // Forcer les montants en entiers
        const montantFields = ["prixUnitaire", "prixTotal", "partAssurance", "partAssure", "priseCharge"];
        for (const field of montantFields) {
            if (body[field] !== undefined && body[field] !== null && body[field] !== "") {
                body[field] = Math.round(Number(body[field]) || 0);
            }
        }

        const updated = await PatientPrescription.findByIdAndUpdate(id, corpsSecurise(body), { new: true });

        if (!updated) {
            console.log("❌ Prescription patient introuvable pour ID:", id);
            return NextResponse.json({
                error: "Prescription patient introuvable"
            }, { status: 404 });
        }

        console.log("✅ Prescription patient mise à jour:", updated);
        return NextResponse.json({
            success: true,
            data: updated,
            message: "Prescription patient mise à jour avec succès"
        });
    } catch (error: any) {
        console.error("Erreur PUT /api/patientprescriptionFacture/[id]:", error);
        return NextResponse.json({
            error: "Erreur lors de la mise à jour de la prescription patient",
            details: error.message
        }, { status: 500 });
    }
}

// DELETE /api/patientprescriptionFacture/[id] - Supprimer une prescription patient
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(request, WRITE_ROLES);
    if (!context) return response;
    const PatientPrescription = getTenantModel<IPatientPrescription>(context.connection, "PatientPrescription");

    try {
        const { id } = await params;

        console.log("🗑️ DELETE /api/patientprescriptionFacture/[id] - ID:", id);

        const deleted = await PatientPrescription.findByIdAndDelete(id);

        if (!deleted) {
            console.log("❌ Prescription patient introuvable pour ID:", id);
            return NextResponse.json({
                error: "Prescription patient introuvable"
            }, { status: 404 });
        }

        console.log("✅ Prescription patient supprimée:", deleted);
        return NextResponse.json({
            success: true,
            data: deleted,
            message: "Prescription patient supprimée avec succès"
        });
    } catch (error: any) {
        console.error("Erreur DELETE /api/patientprescriptionFacture/[id]:", error);
        return NextResponse.json({
            error: "Erreur lors de la suppression de la prescription patient",
            details: error.message
        }, { status: 500 });
    }
}
