import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import {
  SAUVEGARDE_DIR,
  cibleDepuisEntreprise,
  executerJobSauvegarde,
  listerSauvegardes,
} from "@/lib/sauvegardeBd";

export const runtime = "nodejs";

// Liste des sauvegardes présentes sur le disque du serveur.
export async function GET(req: NextRequest) {
  const { user, error } = await requireAuth(req, ["adminsuper"]);
  if (error) return error;
  if (user!.type !== "adminsuper") {
    return NextResponse.json({ message: "Accès interdit" }, { status: 403 });
  }

  return NextResponse.json({
    dossierRacine: SAUVEGARDE_DIR,
    sauvegardes: listerSauvegardes(),
  });
}

// Lance la sauvegarde de la base de l'entreprise choisie.
export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, ["adminsuper"]);
  if (error) return error;
  if (user!.type !== "adminsuper") {
    return NextResponse.json({ message: "Accès interdit" }, { status: 403 });
  }

  const { entrepriseId } = await req.json().catch(() => ({}));
  if (!entrepriseId || !mongoose.isValidObjectId(entrepriseId)) {
    return NextResponse.json({ message: "Entreprise invalide" }, { status: 400 });
  }

  await db();
  const entreprise = await Entreprise.findById(entrepriseId)
    .select("NomSociete dbName mongoUri")
    .lean();
  const cible = entreprise && cibleDepuisEntreprise(entreprise);
  if (!cible) {
    return NextResponse.json({ message: "Entreprise ou base introuvable" }, { status: 404 });
  }

  try {
    const resultat = await executerJobSauvegarde({
      action: "backup",
      mongoUri: cible.mongoUri,
      dbName: cible.dbName,
    }) as { dossier: string; chemin: string; base: string; collections: number; totalDocuments: number };
    return NextResponse.json({
      message: `Sauvegarde de ${resultat.base} terminée : ${resultat.collections} collection(s), ${resultat.totalDocuments} document(s)`,
      ...resultat,
    });
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Échec de la sauvegarde" },
      { status: 500 }
    );
  }
}
