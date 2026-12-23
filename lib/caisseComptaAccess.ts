import { NextResponse } from "next/server";
import { db } from "@/db/mongoConnect";
import { User } from "@/models/users.model";
import { accesCaisseComptabilite } from "@/lib/permissions";
import type { TenantContext } from "@/lib/withTenant";

/**
 * Section Trésorerie de la comptabilité : pour un utilisateur de type
 * "comptable" dont les services sont personnalisés sans le module "caisse",
 * renvoie une réponse 403. Les autres rôles conservent leur contrôle
 * historique par rôle : rien à vérifier ici (le type suffit déjà dans
 * withTenant).
 */
export async function refuserSiSansCaisseCompta(
  context: TenantContext
): Promise<NextResponse | null> {
  if (context.user.type !== "comptable") return null;
  await db();
  const dbUser = await User.findById(context.userObjectId)
    .select("type permissions")
    .lean();
  if (!dbUser || !accesCaisseComptabilite(dbUser)) {
    return NextResponse.json({ message: "Accès interdit" }, { status: 403 });
  }
  return null;
}
