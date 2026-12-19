import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, getFneModels, lireParametresFne } from "@/lib/fneService";

const ENVIRONNEMENTS = ["sandbox", "production"];
const CODES_TAXE = ["TVA", "TVAB", "TVAC", "TVAD"];

/** Le token n'est jamais renvoyé en clair : on expose seulement sa présence. */
function parametresPublics(params: any) {
  return {
    environnement: params?.environnement || "sandbox",
    urlProduction: params?.urlProduction || "",
    pointOfSale: params?.pointOfSale || "",
    establishment: params?.establishment || "",
    codeTaxeDefaut: params?.codeTaxeDefaut || "TVA",
    tokenRenseigne: Boolean(params?.apiToken),
    tokenMasque: params?.apiToken ? `••••${String(params.apiToken).slice(-4)}` : "",
    dernierSoldeStickers: params?.dernierSoldeStickers ?? null,
  };
}

/** GET - Paramètres FNE du tenant (token masqué). */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "lecture");
  if (denied) return denied;

  try {
    const params = await lireParametresFne(context);
    return NextResponse.json({ success: true, data: parametresPublics(params) });
  } catch (error) {
    console.error("Erreur GET parametres FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

/**
 * PUT - Met à jour les paramètres FNE (niveau gestion requis).
 * Le token n'est modifié que si un champ `apiToken` non vide est transmis.
 */
export async function PUT(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "gestion");
  if (denied) return denied;

  try {
    const body = await req.json();
    const set: Record<string, unknown> = {};

    if (body.environnement !== undefined) {
      if (!ENVIRONNEMENTS.includes(body.environnement)) {
        return NextResponse.json({ success: false, error: "Environnement invalide." }, { status: 400 });
      }
      set.environnement = body.environnement;
    }
    if (body.codeTaxeDefaut !== undefined) {
      if (!CODES_TAXE.includes(body.codeTaxeDefaut)) {
        return NextResponse.json({ success: false, error: "Code taxe invalide." }, { status: 400 });
      }
      set.codeTaxeDefaut = body.codeTaxeDefaut;
    }
    for (const champ of ["urlProduction", "pointOfSale", "establishment"] as const) {
      if (body[champ] !== undefined) set[champ] = String(body[champ] || "").trim();
    }
    if (typeof body.apiToken === "string" && body.apiToken.trim()) {
      set.apiToken = body.apiToken.trim();
    }

    const { FneParametres, filter } = getFneModels(context);
    const params = await FneParametres.findOneAndUpdate(
      { ...filter },
      { $set: set, $setOnInsert: { environnement: "sandbox", codeTaxeDefaut: "TVA", ...filter } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    return NextResponse.json({ success: true, data: parametresPublics(params) });
  } catch (error) {
    console.error("Erreur PUT parametres FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
