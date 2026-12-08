import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { evaluerAccesSuivi, SERVICES_SUIVI } from "@/lib/suiviService";

/**
 * GET - État d'accès au suivi temps réel pour l'utilisateur courant.
 * Renvoie les flags (actif, services suivis, services visibles) et le
 * consentement enregistré. Utilisé par la page de suivi et les menus.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  try {
    const acces = await evaluerAccesSuivi(context);
    return NextResponse.json({
      success: true,
      data: {
        actif: acces.actif,
        services: acces.services,
        servicesVisibles: acces.servicesVisibles,
        autorise: acces.autorise,
        motif: acces.motif,
        isAdmin: acces.isAdmin,
        consentement: acces.consentement || null,
        catalogueServices: SERVICES_SUIVI,
      },
    });
  } catch (error) {
    console.error("Erreur GET statut suivi:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
