import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { MAX_PREPARATIONS, THEMES_PREPARATION } from "@/lib/grossesse";
import { IGrossesse } from "@/models/Grossesse";

const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

type Ctx = { params: Promise<{ id: string }> };

// POST /api/grossesses/[id]/preparations — séance de préparation à la naissance.
export async function POST(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const body = await req.json();
    const tenantFilter = getTenantFilter(context);

    const grossesse = await Grossesse.findOne({ _id: id, ...tenantFilter }).select("statut preparations version");
    if (!grossesse) {
      return NextResponse.json({ error: "Grossesse introuvable" }, { status: 404 });
    }
    if (grossesse.statut !== "en_cours") {
      return NextResponse.json({ error: "Grossesse clôturée : impossible d'ajouter une séance" }, { status: 409 });
    }
    if ((grossesse.preparations?.length || 0) >= MAX_PREPARATIONS) {
      return NextResponse.json({ error: "Nombre maximal de séances atteint" }, { status: 409 });
    }
    if (!body.date) {
      return NextResponse.json({ error: "Date de séance requise" }, { status: 400 });
    }
    if (body.theme !== undefined && !(THEMES_PREPARATION as readonly string[]).includes(body.theme)) {
      return NextResponse.json({ error: "Thème de séance invalide" }, { status: 400 });
    }

    const maj = await Grossesse.findOneAndUpdate(
      { _id: id, ...tenantFilter, version: grossesse.version },
      {
        $push: {
          preparations: {
            date: new Date(body.date),
            theme: body.theme,
            dureeMin: body.dureeMin,
            notes: body.notes,
            saisiPar: body.saisiPar,
          },
          historique: { action: "preparation", par: body.saisiPar, date: new Date(), detail: `Séance du ${new Date(body.date).toLocaleDateString("fr-FR")}` },
        },
        $inc: { version: 1 },
      },
      { new: true, runValidators: true }
    ).populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient");

    if (!maj) {
      return NextResponse.json({ error: "Grossesse modifiée entre-temps", code: "VERSION_CONFLIT" }, { status: 409 });
    }
    return NextResponse.json(maj, { status: 201 });
  } catch (error: any) {
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur ajout séance" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const seanceId = new URL(req.url).searchParams.get("seanceId");
    const saisiPar = new URL(req.url).searchParams.get("saisiPar");
    if (!seanceId) {
      return NextResponse.json({ error: "seanceId requis" }, { status: 400 });
    }

    const maj = await Grossesse.findOneAndUpdate(
      { _id: id, ...getTenantFilter(context), statut: "en_cours" },
      {
        $pull: { preparations: { _id: seanceId } },
        $push: { historique: { action: "suppression_preparation", par: saisiPar, date: new Date(), detail: seanceId } },
        $inc: { version: 1 },
      },
      { new: true }
    ).populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient");

    if (!maj) {
      return NextResponse.json({ error: "Grossesse introuvable ou clôturée" }, { status: 404 });
    }
    return NextResponse.json(maj);
  } catch (error) {
    return NextResponse.json({ error: "Erreur suppression séance" }, { status: 500 });
  }
}
