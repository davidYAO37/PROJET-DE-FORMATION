import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import mongoose from "mongoose";
import { accesSalleAttente, hashJetonSalleAttente } from "@/lib/salleAttenteAcces";
import { getModels } from "@/lib/salleAttenteService";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Génère (régénère) le jeton d'un écran : `${entrepriseId}.${secret base64url}`.
 * Seul le hash sha256 est stocké ; le jeton n'est renvoyé qu'une fois.
 * Régénérer révoque l'ancien jeton.
 */
export async function POST(req: NextRequest, route: RouteContext) {
  const { id } = await route.params;
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  if (acces.user.type !== "admin" && acces.user.type !== "adminsuper") {
    return NextResponse.json({ error: "Réservé à l'administrateur." }, { status: 403 });
  }
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  }
  const entrepriseId = acces.context.entrepriseId!;
  const secret = crypto.randomBytes(32).toString("base64url");
  const jeton = `${entrepriseId}.${secret}`;
  const { Reglages } = getModels(acces.context.connection);
  const maj = await Reglages.findOneAndUpdate(
    { entrepriseId, "ecrans._id": id },
    { $set: { "ecrans.$.jetonHash": hashJetonSalleAttente(jeton), "ecrans.$.jetonCreeLe": new Date() } },
    { new: true }
  ).lean<any>();
  if (!maj) return NextResponse.json({ error: "Écran introuvable." }, { status: 404 });
  return NextResponse.json({ jeton }, { status: 201 });
}
