import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import {
  IOdontogramme,
  ETATS_DENT,
  DENTS_FDI,
} from "@/models/dentaire/Odontogramme";
import { IPatient } from "@/models/patient";
import {
  accesDentaireRefuse,
  ROLES_DENTAIRE_LECTURE,
  ROLES_DENTAIRE_GESTION,
} from "@/lib/dentaire";

const estIdPatient = (v: unknown): v is string =>
  typeof v === "string" && mongoose.Types.ObjectId.isValid(v);

/**
 * GET /api/dentaire/odontogramme?patientId=
 * Retourne l'odontogramme du patient (null s'il n'existe pas encore).
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_LECTURE);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const Odontogramme = getTenantModel<IOdontogramme>(context.connection, "Odontogramme");

  const patientId = new URL(req.url).searchParams.get("patientId");
  if (!estIdPatient(patientId)) {
    return NextResponse.json({ message: "patientId invalide" }, { status: 400 });
  }

  const odontogramme = await Odontogramme.findOne({
    IdPatient: patientId,
    ...getTenantFilter(context),
  }).lean();

  return NextResponse.json(odontogramme);
}

/**
 * PUT /api/dentaire/odontogramme
 * Body : { patientId, dents: [{ numero, etat, note? }] }
 * Upsert de l'odontogramme du patient (un seul par patient/entreprise).
 */
export async function PUT(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const Odontogramme = getTenantModel<IOdontogramme>(context.connection, "Odontogramme");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");

  const body = await req.json();
  const patientId = body?.patientId;
  if (!estIdPatient(patientId)) {
    return NextResponse.json({ message: "patientId invalide" }, { status: 400 });
  }
  if (!Array.isArray(body?.dents)) {
    return NextResponse.json({ message: "dents doit être un tableau" }, { status: 400 });
  }

  const dents = [];
  for (const d of body.dents) {
    const numero = Number(d?.numero);
    const etat = String(d?.etat ?? "");
    if (!DENTS_FDI.includes(numero)) {
      return NextResponse.json({ message: `Numéro de dent invalide: ${d?.numero}` }, { status: 400 });
    }
    if (!ETATS_DENT.includes(etat as any)) {
      return NextResponse.json({ message: `État de dent invalide: ${etat}` }, { status: 400 });
    }
    dents.push({ numero, etat, note: typeof d?.note === "string" ? d.note.slice(0, 200) : undefined });
  }

  const patient = await Patient.findOne({
    _id: patientId,
    ...getTenantFilter(context),
  })
    .select("Code_dossier")
    .lean<{ Code_dossier?: string } | null>();
  if (!patient) {
    return NextResponse.json({ message: "Patient introuvable" }, { status: 404 });
  }

  const filtre = { IdPatient: patientId, ...getTenantFilter(context) };
  const odontogramme = await Odontogramme.findOneAndUpdate(
    filtre,
    {
      $set: {
        dents,
        Code_dossier: patient.Code_dossier,
        ModifiePar: context.user.email,
        ...(context.isSharedConnection ? { entrepriseId: context.entrepriseId } : {}),
      },
      $setOnInsert: { IdPatient: patientId },
    },
    { new: true, upsert: true }
  ).lean();

  return NextResponse.json(odontogramme);
}
