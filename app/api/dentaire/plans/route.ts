import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import {
  IPlanTraitementDentaire,
  ILignePlanTraitement,
  STATUTS_LIGNE_PLAN,
} from "@/models/dentaire/PlanTraitementDentaire";
import { DENTS_FDI } from "@/models/dentaire/Odontogramme";
import { IPatient } from "@/models/patient";
import {
  accesDentaireRefuse,
  ROLES_DENTAIRE_LECTURE,
  ROLES_DENTAIRE_GESTION,
} from "@/lib/dentaire";

const estId = (v: unknown): v is string =>
  typeof v === "string" && mongoose.Types.ObjectId.isValid(v);

/** Valide et normalise les lignes d'un plan de traitement. */
function normaliserLignes(input: unknown): { lignes?: ILignePlanTraitement[]; erreur?: string } {
  if (!Array.isArray(input)) return { lignes: [] };
  const lignes: ILignePlanTraitement[] = [];
  for (const l of input) {
    const designation = String(l?.designation ?? "").trim();
    if (!designation) return { erreur: "Chaque ligne doit avoir une désignation" };
    const qte = Number(l?.qte ?? 1);
    const prix = Number(l?.prix ?? 0);
    if (!Number.isFinite(qte) || qte < 1) return { erreur: `Quantité invalide pour "${designation}"` };
    if (!Number.isFinite(prix) || prix < 0) return { erreur: `Prix invalide pour "${designation}"` };
    const statut = STATUTS_LIGNE_PLAN.includes(l?.statut) ? l.statut : "propose";
    const dent = l?.dent === undefined || l?.dent === null ? undefined : Number(l.dent);
    if (dent !== undefined && !DENTS_FDI.includes(dent)) {
      return { erreur: `Numéro de dent invalide: ${l.dent}` };
    }
    lignes.push({
      designation: designation.slice(0, 200),
      qte,
      prix,
      statut,
      dent,
      idActe: estId(l?.idActe) ? new mongoose.Types.ObjectId(l.idActe) : undefined,
      consultationId: estId(l?.consultationId) ? new mongoose.Types.ObjectId(l.consultationId) : undefined,
      idLignePrestation: estId(l?.idLignePrestation) ? new mongoose.Types.ObjectId(l.idLignePrestation) : undefined,
    });
  }
  return { lignes };
}

/**
 * GET /api/dentaire/plans?patientId=
 * Avec patientId : plans du patient. Sans patientId : historique de tous les
 * devis du tenant (200 plus récents), du plus récent au plus ancien.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_LECTURE);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );

  const patientId = new URL(req.url).searchParams.get("patientId");
  if (patientId && !estId(patientId)) {
    return NextResponse.json({ message: "patientId invalide" }, { status: 400 });
  }

  const filtre = {
    ...(patientId ? { IdPatient: patientId } : {}),
    ...getTenantFilter(context),
  };

  const plans = await PlanTraitementDentaire.find(filtre)
    .sort({ createdAt: -1 })
    .limit(patientId ? 100 : 200)
    .lean();

  return NextResponse.json(plans);
}

/**
 * POST /api/dentaire/plans
 * Body : { patientId, titre, lignes?: [{ dent?, idActe?, designation, qte?, prix?, statut? }] }
 */
export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");

  const body = await req.json();
  const patientId = body?.patientId;
  const titre = String(body?.titre ?? "").trim();
  if (!estId(patientId)) {
    return NextResponse.json({ message: "patientId invalide" }, { status: 400 });
  }
  if (!titre) {
    return NextResponse.json({ message: "Le titre du plan est requis" }, { status: 400 });
  }

  const { lignes, erreur } = normaliserLignes(body?.lignes);
  if (erreur) return NextResponse.json({ message: erreur }, { status: 400 });

  const patient = await Patient.findOne({
    _id: patientId,
    ...getTenantFilter(context),
  })
    .select("Code_dossier Nom Prenoms")
    .lean<{ Code_dossier?: string; Nom?: string; Prenoms?: string } | null>();
  if (!patient) {
    return NextResponse.json({ message: "Patient introuvable" }, { status: 404 });
  }

  const plan = await PlanTraitementDentaire.create({
    IdPatient: patientId,
    Code_dossier: patient.Code_dossier,
    PatientNom: patient.Nom,
    PatientPrenoms: patient.Prenoms,
    titre: titre.slice(0, 200),
    lignes,
    CreePar: context.user.email,
    ...(context.isSharedConnection ? { entrepriseId: context.entrepriseId } : {}),
  });

  return NextResponse.json(plan, { status: 201 });
}
