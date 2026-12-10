import { NextResponse } from "next/server";
import { db } from "@/db/mongoConnect";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { hasModuleAccess } from "@/lib/moduleAccess";
import type { TenantContext } from "@/lib/withTenant";

export const ROLES_DENTAIRE_LECTURE = ["admin", "medecin", "accueil"];
export const ROLES_DENTAIRE_GESTION = ["admin", "medecin"];

/**
 * Vérifie que le module "dentaire" est inclus dans la licence du tenant.
 * Retourne une réponse 403 si refusé, null sinon.
 * Sans entreprise associée (adminsuper hors impersonation), l'accès est libre.
 */
export async function accesDentaireRefuse(
  context: TenantContext
): Promise<NextResponse | null> {
  if (!context.entrepriseId) return null;

  await db();
  const entreprise = await Entreprise.findById(context.entrepriseId).lean<IEntreprise | null>();
  if (!entreprise || !hasModuleAccess(entreprise, "dentaire")) {
    return NextResponse.json(
      { message: "Module Cabinet dentaire non inclus dans la licence" },
      { status: 403 }
    );
  }
  return null;
}
