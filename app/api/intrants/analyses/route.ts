import { NextRequest, NextResponse } from "next/server";
import { getTenantModel } from "@/lib/tenantModels";
import { withIntrants, ROLES_INTRANTS_LECTURE } from "@/lib/intrantsService";
import type { IActeClinique } from "@/models/acteclinique";
import type { IFamilleActe } from "@/models/familleActe";

/**
 * GET - Sources pour les règles de comparaison :
 *  - analyses : actes cliniques biologiques (lettreCle "B") du catalogue.
 *  - familles : familles d'actes biologiques (FamilleActe.Description).
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withIntrants(req, ROLES_INTRANTS_LECTURE);
  if (!context) return response;
  const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
  const FamilleActe = getTenantModel<IFamilleActe>(context.connection, "FamilleActe");

  try {
    const [actes, familles] = await Promise.all([
      ActeClinique.find({ lettreCle: "B" }).select("designationacte").sort({ designationacte: 1 }).lean(),
      FamilleActe.find({}).select("Description").sort({ Description: 1 }).lean(),
    ]);

    const analyses = actes
      .map((a: any) => ({ idActe: String(a._id), libelle: String(a.designationacte || "").trim() }))
      .filter((a) => a.libelle)
      .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));

    const famillesTri = familles
      .map((f: any) => String(f.Description || "").trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "fr"));

    return NextResponse.json({ success: true, data: { analyses, familles: famillesTri } });
  } catch (error) {
    console.error("Erreur GET intrants analyses:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
