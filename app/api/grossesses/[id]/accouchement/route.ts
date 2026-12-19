import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { MODES_ACCOUCHEMENT } from "@/lib/accouchement";
import { preparerNouveauNes } from "@/lib/accouchementService";
import { IGrossesse } from "@/models/Grossesse";
import { IAccouchement } from "@/models/Accouchement";
import { IPatient } from "@/models/patient";
import { ICompteur } from "@/models/compteur";

const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier"];
const WRITE_ROLES = ["admin", "medecin", "sagefemme"];

type Ctx = { params: Promise<{ id: string }> };

const complet = (Accouchement: any, id: any) =>
  Accouchement.findById(id)
    .populate("Patient", "Nom Prenoms Code_dossier")
    .populate("Grossesse", "DDR DPA statut")
    .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier")
    .lean();

export async function GET(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  try {
    const { id } = await params;
    const accouchement = await Accouchement.findOne({ Grossesse: id, ...getTenantFilter(context) })
      .populate("Patient", "Nom Prenoms Code_dossier")
      .populate("Grossesse", "DDR DPA statut")
      .populate("nouveauNes.Patient", "Nom Prenoms Code_dossier")
      .lean();
    return NextResponse.json(accouchement || null);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération accouchement" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Grossesse = getTenantModel<IGrossesse>(context.connection, "Grossesse");
  const Accouchement = getTenantModel<IAccouchement>(context.connection, "Accouchement");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Compteur = getTenantModel<ICompteur>(context.connection, "Compteur");
  try {
    const { id } = await params;
    const tenantFilter = getTenantFilter(context);
    const body = await req.json();

    const grossesse = await Grossesse.findOne({ _id: id, ...tenantFilter })
      .populate("Patient", "Nom Prenoms Code_dossier Contact");
    if (!grossesse) {
      return NextResponse.json({ error: "Grossesse introuvable" }, { status: 404 });
    }
    if (grossesse.statut !== "en_cours") {
      return NextResponse.json({ error: "Grossesse déjà clôturée" }, { status: 409 });
    }
    if (!(MODES_ACCOUCHEMENT as readonly string[]).includes(body.mode || "eutocique")) {
      return NextResponse.json({ error: "Mode d'accouchement invalide" }, { status: 400 });
    }

    const mere: any = grossesse.Patient;

    // Début du travail : dossier "en_travail" pour les relevés du
    // partogramme ; la grossesse reste en cours jusqu'à la finalisation.
    if (body.debuter === true) {
      const existant = await Accouchement.findOne({ Grossesse: grossesse._id, ...tenantFilter }).select("_id").lean();
      if (existant) {
        return NextResponse.json(
          { error: "Un dossier d'accouchement existe déjà pour cette grossesse", code: "ACCOUCHEMENT_EXISTE" },
          { status: 409 }
        );
      }
      const accouchement = await Accouchement.create({
        Grossesse: grossesse._id,
        Patient: mere?._id,
        Code_dossier: grossesse.Code_dossier,
        statut: "en_travail",
        dateDebutTravail: body.dateDebutTravail ? new Date(body.dateDebutTravail) : new Date(),
        mode: body.mode || "eutocique",
        lieu: body.lieu,
        realisePar: body.realisePar || body.saisiPar,
        CodePrestation: body.CodePrestation || grossesse.Code_dossier,
        Notes: body.Notes,
        entrepriseId: context.entrepriseId,
        historique: [{ action: "debut_travail", par: body.saisiPar, date: new Date() }],
      });
      return NextResponse.json({ accouchement: await complet(Accouchement, accouchement._id) }, { status: 201 });
    }

    if (!body.dateAccouchement) {
      return NextResponse.json({ error: "Date d'accouchement requise" }, { status: 400 });
    }
    const dateAcc = new Date(body.dateAccouchement);

    const resultat = await preparerNouveauNes({
      entrees: body.nouveauNes,
      mere,
      dateAccouchement: dateAcc,
      Patient,
      Compteur,
      tenantFilter,
      entrepriseId: context.entrepriseId,
    });
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.erreur }, { status: 400 });
    }

    const accouchement = await Accouchement.create({
      Grossesse: grossesse._id,
      Patient: mere?._id,
      Code_dossier: grossesse.Code_dossier,
      statut: "termine",
      dateDebutTravail: body.dateDebutTravail ? new Date(body.dateDebutTravail) : undefined,
      dateAccouchement: dateAcc,
      mode: body.mode || "eutocique",
      lieu: body.lieu,
      realisePar: body.realisePar || body.saisiPar,
      assistePar: body.assistePar,
      episiotomie: body.episiotomie,
      dechirure: body.dechirure,
      sutures: body.sutures,
      complications: body.complications,
      dureeTravailMin: body.dureeTravailMin,
      suiviTravail: Array.isArray(body.suiviTravail) ? body.suiviTravail.slice(0, 200) : [],
      nouveauNes: resultat.nouveauNesDoc,
      CodePrestation: body.CodePrestation || grossesse.Code_dossier,
      Notes: body.Notes,
      entrepriseId: context.entrepriseId,
      historique: [{ action: "creation", par: body.saisiPar, date: new Date() }],
    });

    // Clôture de la grossesse associée (conditionnelle : seulement si toujours en cours).
    await Grossesse.updateOne(
      { _id: grossesse._id, ...tenantFilter, statut: "en_cours" },
      {
        $set: {
          statut: "accouchee",
          dateFin: dateAcc,
          motifFin: body.motifFin || `Accouchement ${body.mode || "eutocique"}`,
        },
        $inc: { version: 1 },
        $push: { historique: { action: "cloture_accouchee", par: body.saisiPar, date: new Date(), detail: `Accouchement ${String(accouchement._id)}` } },
      }
    );

    return NextResponse.json(
      { accouchement: await complet(Accouchement, accouchement._id), patientsCrees: resultat.patientsCrees },
      { status: 201 }
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { error: "Un accouchement existe déjà pour cette grossesse", code: "ACCOUCHEMENT_EXISTE" },
        { status: 409 }
      );
    }
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur création accouchement" }, { status: 500 });
  }
}
