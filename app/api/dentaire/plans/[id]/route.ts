import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import {
  IPlanTraitementDentaire,
  ILignePlanTraitement,
  STATUTS_LIGNE_PLAN,
  STATUTS_PLAN,
} from "@/models/dentaire/PlanTraitementDentaire";
import { DENTS_FDI } from "@/models/dentaire/Odontogramme";
import { accesDentaireRefuse, ROLES_DENTAIRE_GESTION } from "@/lib/dentaire";

const estId = (v: unknown): v is string =>
  typeof v === "string" && mongoose.Types.ObjectId.isValid(v);

function normaliserLignes(input: unknown): { lignes?: ILignePlanTraitement[]; erreur?: string } {
  if (!Array.isArray(input)) return { erreur: "lignes doit être un tableau" };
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
 * PUT /api/dentaire/plans/[id]
 * Body : { titre?, statut?, lignes? } — mise à jour du plan de traitement.
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );

  const { id } = await params;
  if (!estId(id)) {
    return NextResponse.json({ message: "Identifiant invalide" }, { status: 400 });
  }

  const body = await req.json();
  const maj: Record<string, unknown> = {};

  if (body?.titre !== undefined) {
    const titre = String(body.titre).trim();
    if (!titre) return NextResponse.json({ message: "Le titre ne peut pas être vide" }, { status: 400 });
    maj.titre = titre.slice(0, 200);
  }
  if (body?.statut !== undefined) {
    if (!STATUTS_PLAN.includes(body.statut)) {
      return NextResponse.json({ message: "Statut de plan invalide" }, { status: 400 });
    }
    maj.statut = body.statut;
  }
  if (body?.lignes !== undefined) {
    const { lignes, erreur } = normaliserLignes(body.lignes);
    if (erreur) return NextResponse.json({ message: erreur }, { status: 400 });
    maj.lignes = lignes;
  }

  const plan = await PlanTraitementDentaire.findOneAndUpdate(
    { _id: id, ...getTenantFilter(context) },
    { $set: maj },
    { new: true }
  ).lean();

  if (!plan) return NextResponse.json({ message: "Plan introuvable" }, { status: 404 });
  return NextResponse.json(plan);
}

/**
 * DELETE /api/dentaire/plans/[id]
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );

  const { id } = await params;
  if (!estId(id)) {
    return NextResponse.json({ message: "Identifiant invalide" }, { status: 400 });
  }

  const plan = await PlanTraitementDentaire.findOneAndDelete({
    _id: id,
    ...getTenantFilter(context),
  }).lean();

  if (!plan) return NextResponse.json({ message: "Plan introuvable" }, { status: 404 });
  return NextResponse.json({ message: "Plan supprimé" });
}
