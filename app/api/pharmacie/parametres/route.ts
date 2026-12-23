import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";

const MODES_PHARMACIE = ["stock", "simple"] as const;
type ModePharmacie = (typeof MODES_PHARMACIE)[number];

async function lireConfig(entrepriseId?: string) {
  if (!entrepriseId) return { pharmacieMode: "stock" as ModePharmacie };
  await db();
  const entreprise = await Entreprise.findById(entrepriseId)
    .select("pharmacieMode")
    .lean();
  return {
    pharmacieMode: (entreprise?.pharmacieMode === "simple" ? "simple" : "stock") as ModePharmacie,
  };
}

/**
 * GET - Mode de gestion de la pharmacie du tenant.
 * Tout utilisateur authentifié du tenant peut le lire (la caisse en a
 * besoin pour adapter son écran de vente).
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  try {
    const config = await lireConfig(context.entrepriseId);
    const type = context.user?.type || "";
    return NextResponse.json({
      success: true,
      data: { ...config, isAdmin: type === "admin" || type === "adminsuper" },
    });
  } catch (error) {
    console.error("Erreur GET parametres pharmacie:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

/**
 * PUT - Définit le mode de gestion de la pharmacie (admin du tenant uniquement).
 * Body : { pharmacieMode: "stock" | "simple" }
 *   "stock"  : la caisse ne vend que les médicaments en stock et chaque
 *              vente payée écrit une sortie de stock ;
 *   "simple" : la caisse vend tout médicament (catalogue ou saisie libre),
 *              sans contrôle ni mouvement de stock.
 */
export async function PUT(req: NextRequest) {
  const { context, response } = await withTenant(req, ["admin", "adminsuper"]);
  if (!context) return response;
  if (!context.entrepriseId) {
    return NextResponse.json({ success: false, error: "Aucune entreprise associée" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const mode = body?.pharmacieMode;
    if (!MODES_PHARMACIE.includes(mode)) {
      return NextResponse.json(
        { success: false, error: "Mode invalide : « stock » ou « simple » attendu." },
        { status: 400 }
      );
    }

    await db();
    const misAJour = await Entreprise.findByIdAndUpdate(
      context.entrepriseId,
      { $set: { pharmacieMode: mode } },
      { new: true, projection: { pharmacieMode: 1 } }
    );
    if (!misAJour) {
      return NextResponse.json({ success: false, error: "Entreprise introuvable" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: { pharmacieMode: misAJour.pharmacieMode || "stock" },
    });
  } catch (error) {
    console.error("Erreur PUT parametres pharmacie:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
