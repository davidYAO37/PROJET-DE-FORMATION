import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import {
  cibleDepuisEntreprise,
  executerJobSauvegarde,
  resoudreDossierSauvegarde,
} from "@/lib/sauvegardeBd";

export const runtime = "nodejs";

// Restaure un dossier de sauvegarde dans la base de l'entreprise choisie.
// La base cible est entièrement remplacée : le nom de la base doit être
// ressaisi dans `confirmation` pour autoriser l'opération.
export async function POST(req: NextRequest) {
  const { user, error } = await requireAuth(req, ["adminsuper"]);
  if (error) return error;
  if (user!.type !== "adminsuper") {
    return NextResponse.json({ message: "Accès interdit" }, { status: 403 });
  }

  const { entrepriseId, dossier, confirmation } = await req.json().catch(() => ({}));
  if (!entrepriseId || !mongoose.isValidObjectId(entrepriseId)) {
    return NextResponse.json({ message: "Entreprise invalide" }, { status: 400 });
  }
  if (!dossier || typeof dossier !== "string" || !resoudreDossierSauvegarde(dossier)) {
    return NextResponse.json({ message: "Sauvegarde introuvable" }, { status: 404 });
  }

  await db();
  const entreprise = await Entreprise.findById(entrepriseId)
    .select("NomSociete dbName mongoUri")
    .lean();
  const cible = entreprise && cibleDepuisEntreprise(entreprise);
  if (!cible) {
    return NextResponse.json({ message: "Entreprise ou base introuvable" }, { status: 404 });
  }

  if (confirmation !== cible.dbName) {
    return NextResponse.json(
      { message: `Saisissez le nom de la base (${cible.dbName}) pour confirmer` },
      { status: 400 }
    );
  }

  try {
    const resultat = await executerJobSauvegarde({
      action: "restore",
      mongoUri: cible.mongoUri,
      dbName: cible.dbName,
      dossier,
    }) as { base: string; collections: number; totalDocuments: number };
    return NextResponse.json({
      message: `Base ${resultat.base} restaurée : ${resultat.collections} collection(s), ${resultat.totalDocuments} document(s)`,
      ...resultat,
    });
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Échec de la restauration" },
      { status: 500 }
    );
  }
}
