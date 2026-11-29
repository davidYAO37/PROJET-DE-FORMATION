import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { evaluerAccesIntrants } from "@/lib/intrantsService";

/**
 * GET - État d'accès aux intrants pour l'utilisateur courant.
 * Accessible à tout utilisateur authentifié du tenant : renvoie les flags
 * (actif, services autorisés) et si l'utilisateur peut utiliser le module.
 * Utilisé par le hook useIntrantsAcces (sidebars, guards de pages).
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  try {
    const acces = await evaluerAccesIntrants(context);
    const type = context.user?.type || "";
    return NextResponse.json({
      success: true,
      data: {
        actif: acces.actif,
        services: acces.services,
        autorise: acces.autorise,
        niveau: acces.niveau,
        motif: acces.motif,
        isAdmin: type === "admin" || type === "adminsuper",
      },
    });
  } catch (error) {
    console.error("Erreur GET statut intrants:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
