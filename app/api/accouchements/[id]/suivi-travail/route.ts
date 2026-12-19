import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { MAX_SUIVI_TRAVAIL } from "@/lib/accouchement";
import { IAccouchement } from "@/models/Accouchement";

const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  try {
    const { id } = await params;
    const body = await req.json();
    const tenantFilter = getTenantFilter(context);

    const courant = await Accouchement.findOne({ _id: id, ...tenantFilter }).select("suiviTravail version");
    if (!courant) {
      return NextResponse.json({ error: "Accouchement introuvable" }, { status: 404 });
    }
    if ((courant.suiviTravail?.length || 0) >= MAX_SUIVI_TRAVAIL) {
      return NextResponse.json({ error: "Nombre maximal de relevés atteint" }, { status: 409 });
    }
    if (!body.date) {
      return NextResponse.json({ error: "Heure du relevé requise" }, { status: 400 });
    }

    const maj = await Accouchement.findOneAndUpdate(
      { _id: id, ...tenantFilter, version: courant.version },
      {
        $push: {
          suiviTravail: {
            date: new Date(body.date),
            dilatation: body.dilatation,
            rcf: body.rcf,
            notes: body.notes,
            saisiPar: body.saisiPar,
          },
          historique: { action: "suivi_travail", par: body.saisiPar, date: new Date() },
        },
        $inc: { version: 1 },
      },
      { new: true, runValidators: true }
    )
      .populate("Patient", "Nom Prenoms Code_dossier")
      .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier");

    if (!maj) {
      return NextResponse.json({ error: "Accouchement modifié entre-temps", code: "VERSION_CONFLIT" }, { status: 409 });
    }
    return NextResponse.json(maj, { status: 201 });
  } catch (error: any) {
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur ajout relevé" }, { status: 500 });
  }
}
