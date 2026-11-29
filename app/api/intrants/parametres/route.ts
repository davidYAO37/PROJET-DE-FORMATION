import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { evaluerAccesIntrants } from "@/lib/intrantsService";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";

/** Services proposés pour l'accès aux intrants. */
const SERVICES_INTRANTS = ["laboratoire", "biologiste"] as const;

async function lireConfig(entrepriseId?: string) {
  if (!entrepriseId) return { gestionIntrants: false, intrantsServices: [] as string[] };
  await db();
  const entreprise = await Entreprise.findById(entrepriseId)
    .select("gestionIntrants intrantsServices")
    .lean();
  return {
    gestionIntrants: entreprise?.gestionIntrants === true,
    intrantsServices: Array.isArray(entreprise?.intrantsServices) ? entreprise.intrantsServices : [],
  };
}

/**
 * GET - Configuration intrants du tenant.
 * Admin toujours ; autres utilisateurs uniquement s'ils ont accès au module.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  const type = context.user?.type || "";
  const isAdmin = type === "admin" || type === "adminsuper";
  if (!isAdmin) {
    const acces = await evaluerAccesIntrants(context);
    if (!acces.autorise) {
      return NextResponse.json(
        { success: false, error: "Accès interdit", code: "INTRANTS_ACCES_REFUSE" },
        { status: 403 }
      );
    }
  }

  try {
    const config = await lireConfig(context.entrepriseId);
    return NextResponse.json({ success: true, data: { ...config, isAdmin } });
  } catch (error) {
    console.error("Erreur GET parametres intrants:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

/**
 * PUT - Définit les services autorisés aux intrants (admin du tenant uniquement).
 * Body : { services: ("laboratoire" | "biologiste")[] }
 * Le flag global gestionIntrants reste géré par le super-admin.
 */
export async function PUT(req: NextRequest) {
  const { context, response } = await withTenant(req, ["admin", "adminsuper"]);
  if (!context) return response;
  if (!context.entrepriseId) {
    return NextResponse.json({ success: false, error: "Aucune entreprise associée" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const services = Array.isArray(body?.services) ? body.services : null;
    if (!services) {
      return NextResponse.json({ success: false, error: "Liste de services requise." }, { status: 400 });
    }
    const invalides = services.filter(
      (s: unknown) => typeof s !== "string" || !SERVICES_INTRANTS.includes(s as any)
    );
    if (invalides.length) {
      return NextResponse.json(
        { success: false, error: `Services invalides : ${invalides.join(", ")}` },
        { status: 400 }
      );
    }

    await db();
    const misAJour = await Entreprise.findByIdAndUpdate(
      context.entrepriseId,
      { $set: { intrantsServices: [...new Set(services as string[])] } },
      { new: true, projection: { gestionIntrants: 1, intrantsServices: 1 } }
    );
    if (!misAJour) {
      return NextResponse.json({ success: false, error: "Entreprise introuvable" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        gestionIntrants: misAJour.gestionIntrants === true,
        intrantsServices: misAJour.intrantsServices || [],
      },
    });
  } catch (error) {
    console.error("Erreur PUT parametres intrants:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
