import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { calculerDPA } from "@/lib/grossesse";
import { IGrossesse } from "@/models/Grossesse";
import { IPatient } from "@/models/patient";

const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier"];
const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get("patientId");
    const statut = searchParams.get("statut");
    const codeDossier = searchParams.get("codeDossier");

    const filter: Record<string, any> = { ...getTenantFilter(context) };
    if (patientId) filter.Patient = patientId;
    if (statut) filter.statut = statut;
    if (codeDossier) filter.Code_dossier = codeDossier;

    const grossesses = await Grossesse.find(filter)
      .populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient")
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json(grossesses);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération grossesses" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  try {
    const body = await req.json();
    const patientId = body.Patient || body.patientId;
    if (!patientId) {
      return NextResponse.json({ error: "Patiente requise" }, { status: 400 });
    }

    const patient = await Patient.findOne({ _id: patientId, ...getTenantFilter(context) })
      .select("Code_dossier sexe")
      .lean();
    if (!patient) {
      return NextResponse.json({ error: "Patiente introuvable" }, { status: 404 });
    }

    const ddr = body.DDR ? new Date(body.DDR) : undefined;
    const dpa = body.DPA ? new Date(body.DPA) : ddr ? calculerDPA(ddr) : undefined;

    const grossesse = await Grossesse.create({
      Patient: patientId,
      Code_dossier: patient.Code_dossier,
      statut: "en_cours",
      DDR: ddr,
      DPA: dpa,
      Gestite: body.Gestite,
      Parite: body.Parite,
      Antecedents: body.Antecedents,
      NiveauRisque: body.NiveauRisque || "normal",
      Notes: body.Notes,
      SageFemmeNom: body.SageFemmeNom,
      entrepriseId: context.entrepriseId,
      historique: [{ action: "creation", par: body.SageFemmeNom, date: new Date() }],
    });
    return NextResponse.json(grossesse, { status: 201 });
  } catch (error: any) {
    // Index unique partiel : une seule grossesse en cours par patiente.
    if (error?.code === 11000) {
      return NextResponse.json(
        { error: "Une grossesse est déjà en cours pour cette patiente", code: "GROSSESSE_EN_COURS" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Erreur création grossesse" }, { status: 500 });
  }
}
