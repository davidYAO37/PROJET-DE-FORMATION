import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { fusionnerPatients } from "@/lib/fusionPatient";
import { IPatient } from "@/models/patient";

const ROLES = ["admin"];

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;

  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const tenantFilter = getTenantFilter(context);

  try {
    const body = await req.json();
    const { sourceId, cibleId } = body || {};

    if (
      typeof sourceId !== "string" || typeof cibleId !== "string" ||
      !mongoose.Types.ObjectId.isValid(sourceId) || !mongoose.Types.ObjectId.isValid(cibleId) ||
      sourceId === cibleId
    ) {
      return NextResponse.json(
        { error: "sourceId et cibleId doivent être deux identifiants de patients différents et valides." },
        { status: 400 }
      );
    }

    const [source, cible] = await Promise.all([
      Patient.findOne({ _id: sourceId, ...tenantFilter }).lean(),
      Patient.findOne({ _id: cibleId, ...tenantFilter }).lean(),
    ]);

    if (!source || !cible) {
      return NextResponse.json({ error: "Patient source ou cible introuvable." }, { status: 404 });
    }

    const resultat = await fusionnerPatients({
      connection: context.connection,
      tenantFilter,
      sourceId,
      cibleId,
      sourceCode: source.Code_dossier,
      cibleCode: cible.Code_dossier,
    });

    await Patient.findOneAndDelete({ _id: sourceId, ...tenantFilter });

    return NextResponse.json({
      message: `Dossier ${source.Code_dossier} fusionné dans ${cible.Code_dossier} et supprimé.`,
      ...resultat,
    });
  } catch (error) {
    console.error("Erreur API /api/patients/fusionner:", error);
    return NextResponse.json({ error: "Erreur lors de la fusion des dossiers" }, { status: 500 });
  }
}
