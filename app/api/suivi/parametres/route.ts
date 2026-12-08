import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import {
  evaluerAccesSuivi,
  CODES_SERVICES_SUIVI,
  SERVICES_SUIVI,
} from "@/lib/suiviService";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";

async function lireConfig(entrepriseId?: string) {
  if (!entrepriseId) {
    return { suiviTempsReel: false, suiviServices: [] as string[], suiviConsentement: null };
  }
  await db();
  const entreprise = await Entreprise.findById(entrepriseId)
    .select("suiviTempsReel suiviServices suiviConsentement")
    .lean();
  return {
    suiviTempsReel: entreprise?.suiviTempsReel === true,
    suiviServices: Array.isArray(entreprise?.suiviServices) ? entreprise.suiviServices : [],
    suiviConsentement: (entreprise?.suiviConsentement as any) || null,
  };
}

/**
 * GET - Configuration du suivi temps réel du tenant.
 * Admin toujours ; autres utilisateurs uniquement s'ils ont accès au suivi.
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;

  const acces = await evaluerAccesSuivi(context);
  if (!acces.isAdmin && !acces.autorise) {
    return NextResponse.json(
      { success: false, error: "Accès interdit", code: "SUIVI_ACCES_REFUSE" },
      { status: 403 }
    );
  }

  try {
    const config = await lireConfig(context.entrepriseId);
    return NextResponse.json({
      success: true,
      data: { ...config, isAdmin: acces.isAdmin, catalogueServices: SERVICES_SUIVI },
    });
  } catch (error) {
    console.error("Erreur GET parametres suivi:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

/**
 * PUT - Définit les services acceptés pour le suivi (consentement de
 * l'admin du tenant). Chaque modification est tracée : auteur + date.
 * Body : { services: string[] }
 * Le flag global suiviTempsReel reste géré par le super-admin.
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
      (s: unknown) => typeof s !== "string" || !CODES_SERVICES_SUIVI.includes(s)
    );
    if (invalides.length) {
      return NextResponse.json(
        { success: false, error: `Services invalides : ${invalides.join(", ")}` },
        { status: 400 }
      );
    }

    await db();
    const dbUser = await User.findById(context.user.userId).select("nom prenom name").lean();
    const auteur =
      [dbUser?.prenom, dbUser?.nom].filter(Boolean).join(" ").trim() ||
      dbUser?.name ||
      context.user.email ||
      "Administrateur";
    const misAJour = await Entreprise.findByIdAndUpdate(
      context.entrepriseId,
      {
        $set: {
          suiviServices: [...new Set(services as string[])],
          suiviConsentement: { par: auteur, le: new Date() },
        },
      },
      { new: true, projection: { suiviTempsReel: 1, suiviServices: 1, suiviConsentement: 1 } }
    );
    if (!misAJour) {
      return NextResponse.json({ success: false, error: "Entreprise introuvable" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        suiviTempsReel: misAJour.suiviTempsReel === true,
        suiviServices: misAJour.suiviServices || [],
        suiviConsentement: misAJour.suiviConsentement || null,
      },
    });
  } catch (error) {
    console.error("Erreur PUT parametres suivi:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}
