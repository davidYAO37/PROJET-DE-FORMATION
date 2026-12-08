import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";
import { getUserPermissions } from "@/lib/permissions";
import {
  withTenant,
  type TenantContext,
  type WithTenantOptions,
  type WithTenantResult,
} from "@/lib/withTenant";

/**
 * Suivi d'activité en temps réel (opt-in à 2 niveaux, comme les intrants) :
 * - `Entreprise.suiviTempsReel` : activé par le super-admin seulement ;
 * - `Entreprise.suiviServices` : services que l'admin du tenant accepte de
 *   suivre (le consentement est tracé dans `suiviConsentement`).
 *
 * Portée des données : l'admin voit tous les services suivis ; un autre
 * utilisateur ne voit que l'intersection entre SES services et les services
 * suivis. Si l'intersection est vide, aucune donnée n'est exposée.
 */

export const SERVICES_SUIVI = [
  { code: "accueil", label: "Accueil / Rendez-vous" },
  { code: "caisse", label: "Caisse / Encaissements" },
  { code: "laboratoire", label: "Laboratoire" },
  { code: "pharmacie", label: "Pharmacie" },
  { code: "medecin", label: "Médecin / Consultations" },
] as const;

export const CODES_SERVICES_SUIVI: string[] = SERVICES_SUIVI.map((s) => s.code);

export type MotifSuivi = "desactive" | "non_configure" | "service";

export interface SuiviAcces {
  /** suiviTempsReel activé par le super-admin. */
  actif: boolean;
  /** Services que l'admin du tenant a accepté de suivre. */
  services: string[];
  /** Services réellement visibles par l'utilisateur courant. */
  servicesVisibles: string[];
  autorise: boolean;
  isAdmin: boolean;
  motif: MotifSuivi | null;
  consentement?: { par?: string; le?: Date } | null;
}

export async function evaluerAccesSuivi(context: TenantContext): Promise<SuiviAcces> {
  let actif = false;
  let services: string[] = [];
  let consentement: { par?: string; le?: Date } | null = null;

  if (context.entrepriseId) {
    await db();
    const entreprise = await Entreprise.findById(context.entrepriseId)
      .select("suiviTempsReel suiviServices suiviConsentement")
      .lean();
    actif = entreprise?.suiviTempsReel === true;
    services = Array.isArray(entreprise?.suiviServices) ? entreprise.suiviServices : [];
    consentement = (entreprise?.suiviConsentement as any) || null;
  }

  const type = context.user?.type || "";
  const isAdmin = type === "admin" || type === "adminsuper";

  if (!actif) {
    return { actif, services, servicesVisibles: [], autorise: false, isAdmin, motif: "desactive", consentement };
  }
  if (!services.length) {
    return { actif, services, servicesVisibles: [], autorise: false, isAdmin, motif: "non_configure", consentement };
  }

  if (isAdmin) {
    return { actif, services, servicesVisibles: services, autorise: true, isAdmin, motif: null, consentement };
  }

  await db();
  const dbUser = await User.findById(context.user.userId).select("type permissions").lean();
  const perms = getUserPermissions(dbUser || {});
  const servicesVisibles = perms.services.filter((s) => services.includes(s));
  if (!servicesVisibles.length) {
    return { actif, services, servicesVisibles: [], autorise: false, isAdmin, motif: "service", consentement };
  }
  return { actif, services, servicesVisibles, autorise: true, isAdmin, motif: null, consentement };
}

/** Renvoie une réponse 403 ou null si l'accès au suivi est accordé. */
export async function checkAccesSuivi(context: TenantContext): Promise<{
  denied: NextResponse | null;
  acces: SuiviAcces;
}> {
  const acces = await evaluerAccesSuivi(context);
  if (!acces.autorise) {
    const message =
      acces.motif === "desactive"
        ? "Le suivi d'activité en temps réel n'est pas activé pour cette entreprise."
        : acces.motif === "non_configure"
          ? "Aucun service n'est encore accepté pour le suivi (voir Paramètres)."
          : "Votre service n'est pas concerné par le suivi en temps réel.";
    return {
      denied: NextResponse.json(
        { success: false, error: message, code: "SUIVI_ACCES_REFUSE", motif: acces.motif },
        { status: 403 }
      ),
      acces,
    };
  }
  return { denied: null, acces };
}

/** withTenant + contrôle d'accès au suivi temps réel. */
export async function withSuivi(
  req: NextRequest,
  allowedRoles?: string[],
  options?: WithTenantOptions
): Promise<WithTenantResult & { acces: SuiviAcces | null }> {
  const { context, response } = await withTenant(req, allowedRoles, options);
  if (!context) return { context: null, response, acces: null };
  const { denied, acces } = await checkAccesSuivi(context);
  if (denied) return { context: null, response: denied, acces };
  return { context, response: null, acces };
}
