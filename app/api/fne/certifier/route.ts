import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, certifierFacture } from "@/lib/fneService";

const MAX_LOT = 50;

/**
 * POST - Certifie une ou plusieurs factures auprès de la plateforme FNE.
 * Body : { factureIds: string[] }
 * Traitement séquentiel (un sticker par document) ; chaque facture reçoit son
 * propre résultat, le lot ne s'interrompt pas sur une erreur.
 */
export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "gestion");
  if (denied) return denied;

  try {
    const body = await req.json();
    const ids: unknown[] = Array.isArray(body?.factureIds)
      ? body.factureIds
      : body?.factureId
        ? [body.factureId]
        : [];
    const factureIds = [...new Set(ids.map(String).filter(Boolean))].slice(0, MAX_LOT);
    if (!factureIds.length) {
      return NextResponse.json(
        { success: false, error: "Aucune facture à certifier." },
        { status: 400 }
      );
    }

    const utilisateur =
      req.headers.get("x-user-name") || context.user?.email || "Système";

    const resultats = [];
    for (const id of factureIds) {
      resultats.push(await certifierFacture(context, id, utilisateur));
    }

    const nbOk = resultats.filter((r) => r.success).length;
    return NextResponse.json({
      success: true,
      data: { resultats, total: resultats.length, certifiees: nbOk },
    });
  } catch (error) {
    console.error("Erreur POST certifier FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
