import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { db } from "@/db/mongoConnect";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { hasActionPermission, hasServiceAccess } from "@/lib/permissions";
import { estGestionModule } from "@/lib/gestionCatalogue";
import { ValidationGestionError, ConflitGestionError } from "@/lib/gestionValidation";

export async function accesGestion(req: NextRequest, module: string, action: string) {
  if (!estGestionModule(module)) return { response: NextResponse.json({ error: "Module inconnu" }, { status: 404 }), context: null };
  const auth = await withTenant(req, ["admin"], { actions: [action] });
  if (!auth.context) return { response: auth.response!, context: null };
  const context = auth.context;
  if (!context.entrepriseId) return { response: NextResponse.json({ error: "Sélectionnez une entreprise." }, { status: 403 }), context: null };
  await db();
  const entreprise = await Entreprise.findById(context.entrepriseId).lean<IEntreprise | null>();
  const user = await User.findById(context.userObjectId).select("type permissions").lean();
  if (!entreprise?.modules?.includes(module) || !hasModuleAccess(entreprise, module) || !user || !hasServiceAccess(user as any, module)) {
    return { response: NextResponse.json({ error: "Module ou service non autorisé." }, { status: 403 }), context: null };
  }
  return { response: null, context, entreprise, peut: (code: string) => hasActionPermission(user as any, code) };
}
export async function lireCorpsGestion(req: NextRequest) {
  if (!req.body) throw new ValidationGestionError("Requête JSON manquante.");
  const reader = req.body.getReader();
  const chunks: Buffer[] = [];
  let taille = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      taille += value.byteLength;
      if (taille > 64000) { await reader.cancel(); throw new ValidationGestionError("Requête trop volumineuse (64 Ko maximum)."); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  const text = Buffer.concat(chunks).toString("utf8");
  let value;
  try { value = JSON.parse(text); } catch { throw new ValidationGestionError("Requête JSON invalide."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ValidationGestionError("Requête invalide.");
  return value as Record<string, any>;
}
export function erreurGestion(error: unknown) {
  if (error instanceof ConflitGestionError) return NextResponse.json({ error: error.message, code: error.code }, { status: 409 });
  if (error instanceof ValidationGestionError) return NextResponse.json({ error: error.message }, { status: 400 });
  const e = error as { code?: number; name?: string };
  if (e?.code === 11000) return NextResponse.json({ error: "Cet enregistrement existe déjà. Actualisez la liste." }, { status: 409 });
  if (e?.name === "ValidationError") return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  console.error("Gestion administrative :", e?.name || "Erreur inconnue");
  return NextResponse.json({ error: "L’opération n’a pas pu être effectuée." }, { status: 500 });
}
