import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { seedActesDentaires } from "@/lib/seedDefaultData";
import { accesDentaireRefuse, ROLES_DENTAIRE_GESTION } from "@/lib/dentaire";

/**
 * POST /api/dentaire/seed-actes
 * Insère les actes dentaires types (lettreCle "D", type DENTISTERIE) sur la
 * connexion du tenant — ajoute si absent, n'écrase jamais un acte existant.
 * Utile pour les tenants déjà initialisés avant l'ajout du module dentaire.
 */
export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const result = await seedActesDentaires(context.connection);
  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: 500 });
  }
  return NextResponse.json({
    message:
      result.copied > 0
        ? `${result.copied} acte(s) dentaire(s) inséré(s)`
        : "Les actes dentaires types existent déjà",
    inseres: result.copied,
  });
}
