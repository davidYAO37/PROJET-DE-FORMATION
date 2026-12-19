import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IAccouchement } from "@/models/Accouchement";

const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier", "caisse", "comptable"];

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  try {
    const { searchParams } = new URL(req.url);
    const filter: Record<string, any> = { ...getTenantFilter(context) };
    if (searchParams.get("patientId")) filter.Patient = searchParams.get("patientId");
    if (searchParams.get("grossesseId")) filter.Grossesse = searchParams.get("grossesseId");
    if (searchParams.get("codeDossier")) filter.Code_dossier = searchParams.get("codeDossier");
    if (searchParams.get("statut")) filter.statut = searchParams.get("statut");

    const accouchements = await Accouchement.find(filter)
      .populate("Patient", "Nom Prenoms Code_dossier")
      .populate("Grossesse", "DDR DPA statut")
      .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier")
      .sort({ dateDebutTravail: -1, dateAccouchement: -1 })
      .limit(200)
      .lean();
    return NextResponse.json(accouchements);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération accouchements" }, { status: 500 });
  }
}
