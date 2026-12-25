import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IFacturation } from "@/models/Facturation";
import { IPatient } from "@/models/patient";
import { requireSessionCaisse } from "@/lib/sessionCaisseService";
import mongoose from "mongoose";

const ROLES = ['admin', 'medecin', 'accueil', 'infirmier', 'facturation', 'caisse'];

// GET /api/facturation?hospitalId=XXX
// Récupère les facturations liées à une hospitalisation donnée
export async function GET(req: NextRequest) {
    const { context, response: tenantErrorResponse } = await withTenant(req, ROLES);
    if (!context) return tenantErrorResponse;
    const Facturation = getTenantModel<IFacturation>(context.connection, 'Facturation');

    try {
        const { searchParams } = new URL(req.url);
        const hospitalId = searchParams.get("hospitalId") || searchParams.get("idHospitalisation");
        const id = searchParams.get("id");

        // Si un ID est fourni, récupérer une seule facturation
        if (id) {
            const facturation = await Facturation.findById(id).lean();

            if (!facturation) {
                return NextResponse.json(
                    { error: "Facturation non trouvée", message: "La facturation n'existe pas" },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                data: facturation,
                message: "Facturation trouvée",
            });
        }

        // Si hospitalId est fourni, récupérer les facturations par hospitalisation
        if (hospitalId) {
            const facturations = await Facturation.find({ idHospitalisation: hospitalId }).lean();

            return NextResponse.json({
                success: true,
                data: facturations,
                total: facturations.length,
                message: `${facturations.length} facturation(s) trouvée(s)`,
            });
        }

        return NextResponse.json(
            { error: "Paramètre manquant", message: "L'ID ou l'hospitalId est requis" },
            { status: 400 }
        );
    } catch (e: any) {
        console.error("Erreur GET /api/facturation:", e);
        return NextResponse.json(
            { error: "Erreur serveur", message: e.message || "Impossible de récupérer les facturations" },
            { status: 500 }
        );
    }
}

// POST /api/facturation - Créer une nouvelle facturation
export async function POST(req: NextRequest) {
    const { context, response: tenantErrorResponse } = await withTenant(req, ROLES);
    if (!context) return tenantErrorResponse;
    const Facturation = getTenantModel<IFacturation>(context.connection, 'Facturation');
    const Patient = getTenantModel<IPatient>(context.connection, 'Patient');

    try {
        const body = await req.json();

        // Sessions de caisse : une facture encaissée exige une session ouverte si le flag est actif
        let sessionCaisse: any = null;
        if (Number(body.MontantRecu) > 0) {
            const { session, error: sessionError } = await requireSessionCaisse(context);
            if (sessionError) return sessionError;
            sessionCaisse = session;
        }

        // Mapper les champs et gérer les ObjectId
        const facturationData: any = {
            ...body
        };
        if (sessionCaisse) {
            facturationData.SaisiPar = sessionCaisse.caissiere;
            facturationData.Caissiere = sessionCaisse.caissiere;
            facturationData.sessionCaisseId = String(sessionCaisse._id);
        }

        // Gérer les champs ObjectId - ne les inclure que s'ils sont valides
        if (body.IDASSURANCE && body.IDASSURANCE.trim() !== "") {
            facturationData.IDASSURANCE = body.IDASSURANCE;
        } else {
            delete facturationData.IDASSURANCE;
        }

        if (body.IDMEDECIN && body.IDMEDECIN.trim() !== "") {
            facturationData.IDMEDECIN = body.IDMEDECIN;
        } else {
            delete facturationData.IDMEDECIN;
        }

        if (body.IDSOCIETEASSURANCE && body.IDSOCIETEASSURANCE.trim() !== "") {
            facturationData.IDSOCIETEASSURANCE = body.IDSOCIETEASSURANCE;
        } else {
            delete facturationData.IDSOCIETEASSURANCE;
        }

        if (body.IDPRESCRIPTION && body.IDPRESCRIPTION.trim() !== "") {
            facturationData.IDPRESCRIPTION = body.IDPRESCRIPTION;
        } else {
            delete facturationData.IDPRESCRIPTION;
        }

        if (body.IdPatient && body.IdPatient.trim() !== "") {
            facturationData.IdPatient = body.IdPatient;
        } else {
            delete facturationData.IdPatient;
        }

        // Créer la facturation
        const newFacturation = await Facturation.create(facturationData);

        // Gestion de la caution du patient : déduire directement le montant reçu du compte provision
        if (newFacturation.Modepaiement === "Caution" && newFacturation.IdPatient) {
            const patientCaution = await Patient.findById(
                typeof newFacturation.IdPatient === "string" ? new mongoose.Types.ObjectId(newFacturation.IdPatient) : newFacturation.IdPatient
            );
            if (patientCaution) {
                const montantCaution = Number(newFacturation.MontantRecu || newFacturation.TotalapayerPatient || 0);
                const provisionActuelle = Number(patientCaution.ProvisionClient) || 0;
                const depenseActuelle = Number(patientCaution.DepenseProvision) || 0;
                patientCaution.ProvisionClient = provisionActuelle - montantCaution;
                patientCaution.DepenseProvision = depenseActuelle + montantCaution;
                await patientCaution.save();
            }
        }

        return NextResponse.json({
            success: true,
            message: "Facturation créée avec succès",
            data: newFacturation,
        }, { status: 201 });
    } catch (e: any) {
        console.error("Erreur POST /api/facturation:", e);
        return NextResponse.json(
            { error: "Erreur serveur", message: e.message || "Impossible de créer la facturation" },
            { status: 500 }
        );
    }
}

// PUT /api/facturation - Mettre à jour une facturation
export async function PUT(req: NextRequest) {
    const { context, response: tenantErrorResponse } = await withTenant(req, ROLES);
    if (!context) return tenantErrorResponse;
    const Facturation = getTenantModel<IFacturation>(context.connection, 'Facturation');

    try {
        const body = await req.json();
        const { _id, ...updateData } = body;

        // Sessions de caisse : un montant encaissé exige une session ouverte si le flag est actif
        if (Number(updateData.MontantRecu) > 0) {
            const { session, error: sessionError } = await requireSessionCaisse(context);
            if (sessionError) return sessionError;
            if (session) {
                updateData.SaisiPar = session.caissiere;
                updateData.sessionCaisseId = String(session._id);
            }
        }

        if (!_id) {
            return NextResponse.json(
                { error: "ID manquant", message: "L'identifiant de la facturation est requis" },
                { status: 400 }
            );
        }

        const updated = await Facturation.findByIdAndUpdate(_id, updateData, { new: true });

        if (!updated) {
            return NextResponse.json(
                { error: "Facturation introuvable", message: "La facturation à mettre à jour n'existe pas" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Facturation mise à jour avec succès",
            data: updated,
        });
    } catch (e: any) {
        console.error("Erreur PUT /api/facturation:", e);
        return NextResponse.json(
            { error: "Erreur serveur", message: e.message || "Impossible de mettre à jour la facturation" },
            { status: 500 }
        );
    }
}

// DELETE /api/facturation?id=XXX - Supprimer une facturation
export async function DELETE(req: NextRequest) {
    const { context, response: tenantErrorResponse } = await withTenant(req, ROLES, { actions: ["annulation_encaissement"] });
    if (!context) return tenantErrorResponse;
    const Facturation = getTenantModel<IFacturation>(context.connection, 'Facturation');

    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json(
                { error: "ID manquant", message: "L'identifiant de la facturation est requis" },
                { status: 400 }
            );
        }

        const deleted = await Facturation.findByIdAndDelete(id);

        if (!deleted) {
            return NextResponse.json(
                { error: "Facturation introuvable", message: "La facturation à supprimer n'existe pas" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Facturation supprimée avec succès",
            data: deleted,
        });
    } catch (e: any) {
        console.error("Erreur DELETE /api/facturation:", e);
        return NextResponse.json(
            { error: "Erreur serveur", message: e.message || "Impossible de supprimer la facturation" },
            { status: 500 }
        );
    }
}
