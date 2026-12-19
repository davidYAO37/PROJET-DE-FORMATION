import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { calculerDPA, METHODES_INTERRUPTION, STATUTS_GROSSESSE } from "@/lib/grossesse";
import { IGrossesse } from "@/models/Grossesse";

const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier"];
const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

const CHAMPS_SCALAIRES = [
  "DDR", "DPA", "Gestite", "Parite", "Antecedents",
  "NiveauRisque", "Notes", "SageFemmeNom",
] as const;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const grossesse = await Grossesse.findOne({ _id: id, ...getTenantFilter(context) })
      .populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient")
      .lean();
    if (!grossesse) {
      return NextResponse.json({ error: "Grossesse introuvable" }, { status: 404 });
    }
    return NextResponse.json(grossesse);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération grossesse" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  try {
    const { id } = await params;
    const body = await req.json();
    const tenantFilter = getTenantFilter(context);

    const set: Record<string, any> = {};
    for (const champ of CHAMPS_SCALAIRES) {
      if (body[champ] !== undefined) set[champ] = body[champ];
    }
    // DPA recalculée depuis la DDR si non fournie explicitement.
    if (body.DDR && body.DPA === undefined) set.DPA = calculerDPA(new Date(body.DDR));

    const historique: Record<string, any> = { action: "modification", par: body.saisiPar, date: new Date() };

    if (body.statut !== undefined) {
      if (!(STATUTS_GROSSESSE as readonly string[]).includes(body.statut)) {
        return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
      }
      set.statut = body.statut;
      if (body.statut !== "en_cours") {
        set.dateFin = body.dateFin ? new Date(body.dateFin) : new Date();
        if (body.motifFin !== undefined) set.motifFin = body.motifFin;
        // Interruption structurée (IVG / fausse couche) : méthode + terme.
        if (body.statut === "interrompue") {
          if (body.methodeInterruption !== undefined) {
            if (!(METHODES_INTERRUPTION as readonly string[]).includes(body.methodeInterruption)) {
              return NextResponse.json({ error: "Méthode d'interruption invalide" }, { status: 400 });
            }
            set.methodeInterruption = body.methodeInterruption;
          }
          if (body.termeSAInterruption !== undefined) {
            set.termeSAInterruption = Number(body.termeSAInterruption);
          }
        }
        historique.action = `cloture_${body.statut}`;
        historique.detail = body.motifFin;
      } else {
        set.dateFin = undefined;
        set.motifFin = undefined;
        set.methodeInterruption = undefined;
        set.termeSAInterruption = undefined;
        historique.action = "reouverture";
      }
    }

    // Version optimiste : si le client fournit la version lue, on refuse les écritures concurrentes.
    const filter: Record<string, any> = { _id: id, ...tenantFilter };
    if (body.version !== undefined) filter.version = body.version;

    const grossesse = await Grossesse.findOneAndUpdate(
      filter,
      { $set: set, $inc: { version: 1 }, $push: { historique } },
      { new: true, runValidators: true }
    ).populate("Patient", "Nom Prenoms Code_dossier sexe Date_naisse Age_partient");

    if (!grossesse) {
      return NextResponse.json(
        { error: "Grossesse introuvable ou modifiée entre-temps", code: "VERSION_CONFLIT" },
        { status: 409 }
      );
    }
    return NextResponse.json(grossesse);
  } catch (error: any) {
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur mise à jour grossesse" }, { status: 500 });
  }
}
