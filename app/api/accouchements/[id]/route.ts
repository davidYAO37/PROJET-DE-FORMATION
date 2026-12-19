import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { MODES_ACCOUCHEMENT } from "@/lib/accouchement";
import { preparerNouveauNes } from "@/lib/accouchementService";
import { IAccouchement } from "@/models/Accouchement";
import { IGrossesse } from "@/models/Grossesse";
import { IPatient } from "@/models/patient";
import { ICompteur } from "@/models/compteur";

const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier", "caisse", "comptable"];
const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

const CHAMPS_SCALAIRES = [
  "mode", "lieu", "realisePar", "assistePar",
  "episiotomie", "dechirure", "sutures", "complications",
  "dureeTravailMin", "CodePrestation", "Notes",
] as const;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  try {
    const { id } = await params;
    const accouchement = await Accouchement.findOne({ _id: id, ...getTenantFilter(context) })
      .populate("Patient", "Nom Prenoms Code_dossier")
      .populate("Grossesse", "DDR DPA statut")
      .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier")
      .lean();
    if (!accouchement) {
      return NextResponse.json({ error: "Accouchement introuvable" }, { status: 404 });
    }
    return NextResponse.json(accouchement);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération accouchement" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Compteur = getTenantModel<ICompteur>(context.connection, "Compteur");
  try {
    const { id } = await params;
    const body = await req.json();
    const tenantFilter = getTenantFilter(context);

    // Finalisation d'un travail en cours : nouveau-nés + clôture grossesse.
    if (body.finaliser === true) {
      const courant = await Accouchement.findOne({ _id: id, ...tenantFilter })
        .populate("Patient", "Nom Prenoms Code_dossier Contact");
      if (!courant) {
        return NextResponse.json({ error: "Accouchement introuvable" }, { status: 404 });
      }
      if (courant.statut !== "en_travail") {
        return NextResponse.json({ error: "Accouchement déjà finalisé", code: "DEJA_FINALISE" }, { status: 409 });
      }
      const grossesse = await Grossesse.findOne({ _id: courant.Grossesse, ...tenantFilter });
      if (!grossesse) {
        return NextResponse.json({ error: "Grossesse introuvable" }, { status: 404 });
      }
      if (grossesse.statut !== "en_cours") {
        return NextResponse.json({ error: "Grossesse déjà clôturée" }, { status: 409 });
      }
      if (!body.dateAccouchement) {
        return NextResponse.json({ error: "Date d'accouchement requise" }, { status: 400 });
      }
      if (!(MODES_ACCOUCHEMENT as readonly string[]).includes(body.mode || courant.mode)) {
        return NextResponse.json({ error: "Mode d'accouchement invalide" }, { status: 400 });
      }

      const dateAcc = new Date(body.dateAccouchement);
      const resultat = await preparerNouveauNes({
        entrees: body.nouveauNes,
        mere: courant.Patient,
        dateAccouchement: dateAcc,
        Patient,
        Compteur,
        tenantFilter,
        entrepriseId: context.entrepriseId,
      });
      if (!resultat.ok) {
        return NextResponse.json({ error: resultat.erreur }, { status: 400 });
      }

      const set: Record<string, any> = {
        statut: "termine",
        dateAccouchement: dateAcc,
        nouveauNes: resultat.nouveauNesDoc,
      };
      for (const champ of CHAMPS_SCALAIRES) {
        if (body[champ] !== undefined) set[champ] = body[champ];
      }
      if (body.dateDebutTravail !== undefined) set.dateDebutTravail = new Date(body.dateDebutTravail);

      const finalise = await Accouchement.findOneAndUpdate(
        { _id: id, ...tenantFilter, statut: "en_travail" },
        {
          $set: set,
          $inc: { version: 1 },
          $push: { historique: { action: "finalisation", par: body.saisiPar, date: new Date() } },
        },
        { new: true, runValidators: true }
      )
        .populate("Patient", "Nom Prenoms Code_dossier")
        .populate("Grossesse", "DDR DPA statut")
        .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier");

      if (!finalise) {
        return NextResponse.json({ error: "Accouchement modifié entre-temps", code: "VERSION_CONFLIT" }, { status: 409 });
      }

      await Grossesse.updateOne(
        { _id: grossesse._id, ...tenantFilter, statut: "en_cours" },
        {
          $set: {
            statut: "accouchee",
            dateFin: dateAcc,
            motifFin: body.motifFin || `Accouchement ${body.mode || courant.mode}`,
          },
          $inc: { version: 1 },
          $push: { historique: { action: "cloture_accouchee", par: body.saisiPar, date: new Date(), detail: `Accouchement ${String(finalise._id)}` } },
        }
      );

      return NextResponse.json({ accouchement: finalise, patientsCrees: resultat.patientsCrees });
    }

    const set: Record<string, any> = {};
    for (const champ of CHAMPS_SCALAIRES) {
      if (body[champ] !== undefined) set[champ] = body[champ];
    }
    if (body.dateAccouchement !== undefined) set.dateAccouchement = new Date(body.dateAccouchement);
    if (body.dateDebutTravail !== undefined) set.dateDebutTravail = new Date(body.dateDebutTravail);

    const filter: Record<string, any> = { _id: id, ...tenantFilter };
    if (body.version !== undefined) filter.version = body.version;

    const accouchement = await Accouchement.findOneAndUpdate(
      filter,
      { $set: set, $inc: { version: 1 }, $push: { historique: { action: "modification", par: body.saisiPar, date: new Date() } } },
      { new: true, runValidators: true }
    )
      .populate("Patient", "Nom Prenoms Code_dossier")
      .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier");

    if (!accouchement) {
      return NextResponse.json(
        { error: "Accouchement introuvable ou modifié entre-temps", code: "VERSION_CONFLIT" },
        { status: 409 }
      );
    }
    return NextResponse.json(accouchement);
  } catch (error: any) {
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur mise à jour accouchement" }, { status: 500 });
  }
}
