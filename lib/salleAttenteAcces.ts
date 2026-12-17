import { NextRequest, NextResponse } from "next/server";
import { withTenant, TenantContext } from "@/lib/withTenant";
import { db } from "@/db/mongoConnect";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { hasServiceAccess } from "@/lib/permissions";
import { ServiceFile } from "@/lib/salleAttente";
import { ErreurSalleAttente } from "@/lib/salleAttenteService";
import crypto from "crypto";

export const MODULE_SALLE_ATTENTE = "salle_attente";

export function hashJetonSalleAttente(jeton: string): string {
  return crypto.createHash("sha256").update(jeton).digest("hex");
}

export function erreurSalleAttente(error: unknown) {
  if (error instanceof ErreurSalleAttente) {
    return NextResponse.json(
      { error: error.message, code: error.code, ticket: error.ticket },
      { status: error.status }
    );
  }
  const e = error as { code?: number };
  if (e?.code === 11000) {
    return NextResponse.json({ error: "Cet enregistrement existe déjà.", code: "CONFLIT" }, { status: 409 });
  }
  console.error("Salle d'attente :", error);
  return NextResponse.json({ error: "L'opération n'a pas pu être effectuée." }, { status: 500 });
}

export const ROLES_SALLE_ATTENTE = [
  "admin",
  "accueil",
  "caisse",
  "accueil-caisse",
  "medecin",
  "radiologue",
  "biologiste",
  "technicienlabo",
  "infirmier",
  "sagefemme",
];

export interface AccesSalleAttente {
  context: TenantContext;
  entreprise: IEntreprise;
  user: { type?: string; permissions?: { services?: string[]; actions?: string[]; customized?: boolean } };
  /** admin/adminsuper : tous les services ; sinon services personnalisés du rôle. */
  peutService: (service: ServiceFile) => boolean;
}

type AccesResult =
  | { acces: AccesSalleAttente; response: null }
  | { acces: null; response: NextResponse };

/**
 * withTenant + entreprise effective + inclusion explicite du module
 * `salle_attente` (aucun repli « modules vides = tout », admin compris) +
 * licence non bloquée.
 */
export async function accesSalleAttente(req: NextRequest): Promise<AccesResult> {
  const auth = await withTenant(req, ROLES_SALLE_ATTENTE);
  if (!auth.context) return { acces: null, response: auth.response! };
  const context = auth.context;
  if (!context.entrepriseId) {
    return { acces: null, response: NextResponse.json({ error: "Sélectionnez une entreprise." }, { status: 403 }) };
  }
  await db();
  const entreprise = await Entreprise.findById(context.entrepriseId).lean<IEntreprise | null>();
  if (!entreprise?.modules?.includes(MODULE_SALLE_ATTENTE) || !hasModuleAccess(entreprise, MODULE_SALLE_ATTENTE)) {
    return { acces: null, response: NextResponse.json({ error: "Module salle d'attente non inclus dans la licence." }, { status: 403 }) };
  }
  const user = await User.findById(context.userObjectId).select("type permissions").lean();
  if (!user) {
    return { acces: null, response: NextResponse.json({ error: "Utilisateur introuvable." }, { status: 401 }) };
  }
  const admin = user.type === "admin" || user.type === "adminsuper";
  return {
    acces: {
      context,
      entreprise,
      user,
      peutService: (service: ServiceFile) => admin || hasServiceAccess(user as any, service),
    },
    response: null,
  };
}
