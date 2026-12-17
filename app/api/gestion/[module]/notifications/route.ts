import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { accesGestion, erreurGestion, lireCorpsGestion } from "@/lib/gestionAcces";
import { getTenantModel } from "@/lib/tenantModels";
import { synchroniserRappels } from "@/lib/gestionRappelsService";
import { estGestionModule } from "@/lib/gestionCatalogue";
import { dateGestion } from "@/lib/gestionProcessusService";
import { ValidationGestionError as Erreur } from "@/lib/gestionValidation";

type Route = { params: Promise<{ module: string }> };
export const runtime = "nodejs";
export async function GET(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    const auth = await accesGestion(req, module, `${module}_lecture`);
    if (!auth.context) return auth.response;
    const scope = { entrepriseId: auth.context.entrepriseId, module };
    const Reglages = getTenantModel<any>(auth.context.connection, "GestionReglages");
    const Notification = getTenantModel<any>(auth.context.connection, "GestionNotification");
    const page = Math.max(1, Math.floor(Number(req.nextUrl.searchParams.get("page"))) || 1);
    const [reglages, data, total] = await Promise.all([Reglages.findOne(scope).lean(), Notification.find(scope).sort({ etat: 1, updatedAt: -1 }).skip((Math.min(page, 10000) - 1) * 25).limit(25).lean(), Notification.countDocuments(scope)]);
    return NextResponse.json({ data, total, page, regles: reglages || { joursOuvres: [1, 2, 3, 4, 5, 6], joursFeries: [], rappelsJours: module === "personnel" ? [15, 7, 0] : [30, 7, 0], delaiValidationJours: 3, emailActif: false, destinataires: [] }, utilisateurId: String(auth.context.userObjectId), peutGerer: auth.peut!(`${module}_gestion`) });
  } catch (e) { return erreurGestion(e); }
}
export async function POST(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    if (!estGestionModule(module)) throw new Erreur("Module invalide.");
    const body = await lireCorpsGestion(req);
    const auth = await accesGestion(req, module, `${module}_${body.action === "lire" ? "lecture" : "gestion"}`);
    if (!auth.context) return auth.response;
    const context = auth.context;
    const scope = { entrepriseId: context.entrepriseId, module };
    const Notification = getTenantModel<any>(context.connection, "GestionNotification");
    if (body.action === "synchroniser") return NextResponse.json(await synchroniserRappels(context.connection, context.entrepriseId!, module, false));
    if (body.action === "lire" || body.action === "reessayer") {
      if (!Types.ObjectId.isValid(body.id)) throw new Erreur("Notification invalide.");
      const update = body.action === "lire" ? { $addToSet: { lusPar: String(context.userObjectId) } } : { $set: { mailStatut: "attente", mailEssais: 0 }, $unset: { mailProchainEssai: 1, mailErreur: 1 } };
      const data = await Notification.findOneAndUpdate({ ...scope, _id: body.id, ...(body.action === "reessayer" ? { mailStatut: "echec", etat: "active" } : {}) }, update, { new: true });
      if (!data) throw new Erreur("Notification indisponible.");
      return NextResponse.json({ data });
    }
    if (body.action !== "reglages") throw new Erreur("Action inconnue.");
    if (!Array.isArray(body.joursOuvres) || !body.joursOuvres.length || body.joursOuvres.length > 7 || body.joursOuvres.some((j: unknown) => typeof j !== "number" || !Number.isInteger(j) || j < 0 || j > 6)) throw new Erreur("Choisissez les jours travaillés (0=dimanche, 1=lundi…).");
    if (!Array.isArray(body.joursFeries) || body.joursFeries.length > 100) throw new Erreur("100 jours fériés maximum.");
    const joursFeries = [...new Set(body.joursFeries.map(dateGestion))];
    if (!Array.isArray(body.rappelsJours) || !body.rappelsJours.length || body.rappelsJours.length > 10 || body.rappelsJours.some((n: unknown) => typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 365)) throw new Erreur("Échéances de rappel invalides.");
    if (!Number.isInteger(body.delaiValidationJours) || body.delaiValidationJours < 1 || body.delaiValidationJours > 365) throw new Erreur("Délai de validation invalide.");
    if (typeof body.emailActif !== "boolean" || !Array.isArray(body.destinataires) || body.destinataires.length > 10 || body.destinataires.some((email: unknown) => typeof email !== "string" || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Erreur("Adresses email invalides (10 maximum).");
    if (body.emailActif && (!body.destinataires.length || body.confirmationEmail !== true)) throw new Erreur("Confirmez les destinataires autorisés pour activer les emails.");
    const data = await getTenantModel<any>(context.connection, "GestionReglages").findOneAndUpdate(scope, {
      $set: { ...scope, joursOuvres: [...new Set(body.joursOuvres)], joursFeries, rappelsJours: [...new Set(body.rappelsJours)], delaiValidationJours: body.delaiValidationJours, emailActif: body.emailActif, destinataires: body.destinataires },
      $inc: { version: 1 }, $push: { historique: { action: "Paramètres de calendrier et rappels", par: String(context.userObjectId), date: new Date(), detail: body.emailActif ? "Emails autorisés par l’administrateur" : "Emails désactivés" } },
    }, { upsert: true, new: true });
    if (body.emailActif) await Notification.updateMany({ ...scope, etat: "active", mailStatut: "desactive" }, { $set: { mailStatut: "attente", mailEssais: 0 } });
    return NextResponse.json({ data });
  } catch (e) { return erreurGestion(e); }
}
