import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { MAX_VISITES_GROSSESSE, termeSA } from "@/lib/grossesse";
import { IGrossesse } from "@/models/Grossesse";

const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const body = await req.json();
    const tenantFilter = getTenantFilter(context);

    const grossesse = await Grossesse.findOne({ _id: id, ...tenantFilter }).select("statut DDR visites version");
    if (!grossesse) {
      return NextResponse.json({ error: "Grossesse introuvable" }, { status: 404 });
    }
    if (grossesse.statut !== "en_cours") {
      return NextResponse.json({ error: "Grossesse clôturée : impossible d'ajouter une visite" }, { status: 409 });
    }
    if ((grossesse.visites?.length || 0) >= MAX_VISITES_GROSSESSE) {
      return NextResponse.json({ error: "Nombre maximal de visites atteint" }, { status: 409 });
    }
    if (!body.date) {
      return NextResponse.json({ error: "Date de visite requise" }, { status: 400 });
    }

    const visite = {
      date: new Date(body.date),
      termeSA: body.termeSA ?? (grossesse.DDR ? termeSA(grossesse.DDR, new Date(body.date)) : undefined),
      poids: body.poids,
      tensionArterielle: body.tensionArterielle,
      hauteurUterine: body.hauteurUterine,
      rcf: body.rcf,
      maf: body.maf,
      presentation: body.presentation,
      oedemes: body.oedemes,
      albuminurie: body.albuminurie,
      notes: body.notes,
      saisiPar: body.saisiPar,
    };

    const maj = await Grossesse.findOneAndUpdate(
      { _id: id, ...tenantFilter, version: grossesse.version },
      {
        $push: {
          visites: visite,
          historique: { action: "visite", par: body.saisiPar, date: new Date(), detail: `Visite du ${new Date(body.date).toLocaleDateString("fr-FR")}` },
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
    return NextResponse.json({ error: "Erreur ajout visite" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const visiteId = new URL(req.url).searchParams.get("visiteId");
    const saisiPar = new URL(req.url).searchParams.get("saisiPar");
    if (!visiteId) {
      return NextResponse.json({ error: "visiteId requis" }, { status: 400 });
    }

    const maj = await Grossesse.findOneAndUpdate(
      { _id: id, ...getTenantFilter(context), statut: "en_cours" },
      {
        $pull: { visites: { _id: visiteId } },
        $push: { historique: { action: "suppression_visite", par: saisiPar, date: new Date(), detail: visiteId } },
        $inc: { version: 1 },
      },
      { new: true }
    ).populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient");

    if (!maj) {
      return NextResponse.json({ error: "Grossesse introuvable ou clôturée" }, { status: 404 });
    }
    return NextResponse.json(maj);
  } catch (error) {
    return NextResponse.json({ error: "Erreur suppression visite" }, { status: 500 });
  }
}
