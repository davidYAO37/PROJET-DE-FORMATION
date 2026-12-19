import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, creerAvoirFne } from "@/lib/fneService";

/**
 * POST - Émet un avoir (remboursement) sur un document FNE certifié.
 * Body : { fneDocumentId: string, motif: string }
 */
export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "gestion");
  if (denied) return denied;

  try {
    const body = await req.json();
    const fneDocumentId = String(body?.fneDocumentId || "");
    const motif = String(body?.motif || "").trim();
    if (!fneDocumentId || !motif) {
      return NextResponse.json(
        { success: false, error: "Document et motif requis." },
        { status: 400 }
      );
    }

    const utilisateur =
      req.headers.get("x-user-name") || context.user?.email || "Système";

    const resultat = await creerAvoirFne(context, fneDocumentId, motif, utilisateur);
    if (!resultat.success) {
      return NextResponse.json(
        { success: false, error: resultat.error },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true, data: resultat });
  } catch (error) {
    console.error("Erreur POST avoir FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
