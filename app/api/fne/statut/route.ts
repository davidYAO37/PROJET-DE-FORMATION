import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { evaluerAccesFne, lireParametresFne } from "@/lib/fneService";
import { fneEstConfigure } from "@/lib/fne";

/**
 * GET - État d'accès au module FNE pour l'utilisateur courant + indicateurs
 * de configuration (module actif, token renseigné, solde de stickers connu).
 * Utilisé par useFneAcces (sidebars, guards) et par l'écran du module.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  try {
    const acces = await evaluerAccesFne(context);
    let configure = false;
    let soldeStickers: number | null = null;
    let environnement: string | null = null;
    if (acces.autorise) {
      const params = await lireParametresFne(context);
      configure = fneEstConfigure({
        environnement: params?.environnement || "sandbox",
        apiToken: params?.apiToken,
        urlProduction: params?.urlProduction,
      });
      soldeStickers = typeof params?.dernierSoldeStickers === "number" ? params.dernierSoldeStickers : null;
      environnement = params?.environnement || "sandbox";
    }
    const type = context.user?.type || "";
    return NextResponse.json({
      success: true,
      data: {
        actif: acces.actif,
        autorise: acces.autorise,
        niveau: acces.niveau,
        motif: acces.motif,
        configure,
        environnement,
        soldeStickers,
        isAdmin: type === "admin" || type === "adminsuper",
      },
    });
  } catch (error) {
    console.error("Erreur GET statut FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
