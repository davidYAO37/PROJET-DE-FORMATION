import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, getFneModels } from "@/lib/fneService";

/**
 * GET - Options des filtres de la file FNE : toutes les assurances du tenant
 * et les médecins présents dans les factures.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "lecture");
  if (denied) return denied;

  try {
    const { Facturation, Assurance, filter } = getFneModels(context);
    const [assurances, medecins] = await Promise.all([
      Assurance.find({ ...filter })
        .select("designationassurance codeassurance")
        .sort({ designationassurance: 1 })
        .lean(),
      Facturation.distinct("NomMed", {
        ...filter,
        factureannule: { $ne: true },
        NomMed: { $nin: [null, ""] },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        assurances: (assurances || []).map((a: any) => ({
          id: String(a._id),
          nom: a.designationassurance || a.codeassurance || "",
        })),
        medecins: (medecins || []).filter(Boolean).sort(),
      },
    });
  } catch (error) {
    console.error("Erreur GET filtres FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
