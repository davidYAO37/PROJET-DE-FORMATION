import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { User } from "@/models/users.model";
import { db } from "@/db/mongoConnect";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { hasServiceAccess, hasActionPermission } from "@/lib/permissions";
import { estGestionModule, GESTION_MODULES, PARAMETRES_GESTION, limiteAlerteContrat } from "@/lib/gestionCatalogue";
import { validerDossier, ValidationGestionError } from "@/lib/gestionValidation";

type RouteContext = { params: Promise<{ module: string }> };
export async function GET(req: NextRequest, route: RouteContext) { return traiter(req, route); }
export async function POST(req: NextRequest, route: RouteContext) { return traiter(req, route); }

async function traiter(req: NextRequest, route: RouteContext) {
  const { module } = await route.params;
  if (!estGestionModule(module)) return NextResponse.json({ error: "Module inconnu" }, { status: 404 });
  const ecriture = req.method === "POST";
  const { context, response } = await withTenant(req, ["admin"], { actions: [`${module}_${ecriture ? "gestion" : "lecture"}`] });
  if (!context) return response;
  if (!context.entrepriseId) return NextResponse.json({ error: "Sélectionnez une entreprise." }, { status: 403 });
  await db();
  const entreprise = await Entreprise.findById(context.entrepriseId).lean<IEntreprise | null>();
  if (!entreprise?.modules?.includes(module) || !hasModuleAccess(entreprise, module)) return NextResponse.json({ error: "Module non inclus dans la licence." }, { status: 403 });
  const utilisateur = await User.findById(context.userObjectId).select("type permissions").lean();
  if (!utilisateur || !hasServiceAccess(utilisateur as any, module)) return NextResponse.json({ error: "Service non autorisé." }, { status: 403 });
  const Dossier = getTenantModel<any>(context.connection, "GestionDossier");
  const Parametres = getTenantModel<any>(context.connection, "GestionParametres");
  const scope = { entrepriseId: context.entrepriseId, module };
  const audit = (action: string, detail = "") => ({ action, detail, par: String(context.userObjectId), date: new Date() });
  try {
    if (!ecriture) {
      const page = Math.max(1, Math.min(100000, Math.floor(Number(req.nextUrl.searchParams.get("page"))) || 1));
      const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
      const filtre: any = { ...scope, archive: false };
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filtre.$or = ["reference", "designation", "categorie", "service"].map((key) => ({ [key]: regex }));
      }
      const id = req.nextUrl.searchParams.get("id");
      if (id) {
        if (!Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
        const dossier = await Dossier.findOne({ ...scope, _id: id }).lean();
        return dossier ? NextResponse.json({ data: dossier }) : NextResponse.json({ error: "Introuvable" }, { status: 404 });
      }
      const maintenant = new Date();
      const contrats = limiteAlerteContrat(maintenant);
      const alerte = module === "personnel" ? { statut: { $ne: "Sorti" }, fin: { $lte: contrats, $ne: null } }
        : module === "parc_informatique" ? { statut: { $nin: ["Réformé", "Perdu", "Volé"] }, prochaineMaintenance: { $lte: new Date(Date.now() + 30 * 86400000), $ne: null } }
        : { statut: "Actif", $expr: { $lte: ["$stock", "$seuil"] } };
      const [data, total, totalGlobal, alertes, parametres, repartition, alertesTotal] = await Promise.all([
        Dossier.find(filtre).select("-historique -mouvements -processus -clesOperations").sort({ designation: 1, _id: 1 }).skip((page - 1) * 25).limit(25).lean(),
        Dossier.countDocuments(filtre), Dossier.countDocuments({ ...scope, archive: false }),
        Dossier.find({ ...scope, archive: false, ...alerte }).select("reference designation fin prochaineMaintenance stock seuil").sort({ fin: 1, prochaineMaintenance: 1, designation: 1 }).limit(50).lean(),
        Parametres.findOne(scope).lean(),
        Dossier.aggregate([{ $match: { ...scope, archive: false } }, { $facet: { statuts: [{ $group: { _id: "$statut", total: { $sum: 1 } } }], categories: [{ $group: { _id: "$categorie", total: { $sum: 1 } } }, { $sort: { total: -1, _id: 1 } }, { $limit: 5 }], categoriesTotal: [{ $group: { _id: "$categorie" } }, { $count: "total" }] } }]),
        Dossier.countDocuments({ ...scope, archive: false, ...alerte }),
      ]);
      const statistiques = { ...repartition[0], alertesTotal };
      return NextResponse.json({ data, total, totalGlobal, page, alertes, parametres, statistiques, droits: { paie: module === "personnel" && hasActionPermission(utilisateur as any, "paie_lecture") } });
    }
    const text = await req.text();
    if (text.length > 16000) return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
    let body: any;
    try { body = JSON.parse(text); } catch { throw new ValidationGestionError("Requête JSON invalide."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ValidationGestionError("Requête invalide.");
    if (body.action === "defaut") {
      await getTenantModel<any>(context.connection, "GestionReglages").findOneAndUpdate(scope, { $setOnInsert: { ...scope, joursOuvres: [1, 2, 3, 4, 5, 6], joursFeries: [], rappelsJours: module === "personnel" ? [15, 7, 0] : [30, 7, 0], delaiValidationJours: 3, emailActif: false, destinataires: [], historique: [audit("Initialisation des réglages CI", "Calendrier et rappels ; emails désactivés par défaut")] } }, { upsert: true });
      const parametres = await Parametres.findOneAndUpdate(scope, { $setOnInsert: {
        ...scope, ...PARAMETRES_GESTION, categories: [...GESTION_MODULES[module].categories],
        initialisePar: String(context.userObjectId), versionDefaut: "CI-1",
      } }, { upsert: true, new: true });
      return NextResponse.json({ data: parametres, message: "Paramètres CI initialisés. Les réglages existants sont conservés." });
    }
    if (body.action === "parametres") {
      if (typeof body.site !== "string" || !body.site.trim() || body.site.length > 100) throw new ValidationGestionError("Site invalide.");
      if (!Array.isArray(body.categories) || !body.categories.length || body.categories.length > 50 || body.categories.some((c: unknown) => typeof c !== "string" || !c.trim() || c.length > 100)) throw new ValidationGestionError("Indiquez entre 1 et 50 catégories valides.");
      const data = await Parametres.findOneAndUpdate(scope, { $set: { site: body.site.trim(), categories: [...new Set(body.categories.map((c: string) => c.trim()))] } }, { new: true, runValidators: true });
      if (!data) throw new ValidationGestionError("Initialisez d’abord les paramètres par défaut.");
      return NextResponse.json({ data });
    }
    if (body.action === "creer") {
      const champs = validerDossier(module, body.data || {});
      const data = await Dossier.create({ ...scope, ...champs, historique: [audit("Création")] });
      return NextResponse.json({ data }, { status: 201 });
    }
    if (!Types.ObjectId.isValid(body.id) || !Number.isSafeInteger(body.version)) throw new ValidationGestionError("Identifiant ou version invalide.");
    const filtre: any = { ...scope, _id: body.id, version: body.version, archive: false };
    let update: any;
    if (body.action === "modifier") {
      const champs = validerDossier(module, body.data || {});
      const avant = await Dossier.findOne(filtre).lean<any>();
      if (!avant) return NextResponse.json({ error: "La fiche a changé. Rechargez les données." }, { status: 409 });
      if (module === "consommables" && champs.unite !== avant.unite && (avant.stock || avant.mouvements?.length || avant.processus?.length)) throw new ValidationGestionError("L’unité de base ne peut plus changer après un mouvement ou un parcours. Créez un autre article pour préserver les conversions et l’historique.");
      if (module === "personnel" && champs.statut === "Sorti" && avant.statut !== "Sorti") throw new ValidationGestionError("Utilisez le parcours Départ et sa checklist pour enregistrer la sortie.");
      if (module === "personnel" && avant.processus?.some((p: any) => p.type === "avenant" && ["applique", "planifie"].includes(p.statut)) && ["contrat", "fin", "poste", "service"].some(k => String(champs[k] instanceof Date ? (champs[k] as Date).toISOString().slice(0, 10) : champs[k] ?? "") !== String(avant[k] instanceof Date ? avant[k].toISOString().slice(0, 10) : avant[k] ?? ""))) throw new ValidationGestionError("Un avenant existe : utilisez le parcours Avenant pour modifier le contrat, le poste ou le service.");
      if (module === "parc_informatique" && avant.processus?.some((p: any) => p.type === "remise" && p.statut === "actif") && (champs.detenteur !== avant.detenteur || champs.statut === "Disponible")) throw new ValidationGestionError("Utilisez le parcours Restitution pour libérer cet équipement.");
      const normaliser = (value: unknown) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "");
      const changements = Object.entries(champs).filter(([key, value]) => normaliser(avant[key]) !== normaliser(value)).map(([key, value]) => key === "notes" ? "Notes modifiées" : `${key} : ${normaliser(avant[key]) || "—"} → ${normaliser(value) || "—"}`);
      update = { $set: champs, $inc: { version: 1 }, $push: { historique: audit("Modification", changements.join(" ; ").slice(0, 2000) || "Fiche contrôlée, sans changement") } };
    } else if (body.action === "maintenance" && module === "parc_informatique") {
      if (typeof body.compteRendu !== "string" || !body.compteRendu.trim() || body.compteRendu.length > 1800) throw new ValidationGestionError("Compte-rendu obligatoire (1800 caractères maximum).");
      const prochaine = String(body.prochaine || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(prochaine) || !Number.isFinite(Date.parse(prochaine)) || new Date(prochaine) <= new Date()) throw new ValidationGestionError("Prochaine échéance future obligatoire.");
      update = { $set: { prochaineMaintenance: new Date(prochaine) }, $inc: { version: 1 }, $push: { historique: audit("Entretien réalisé", body.compteRendu.trim()) } };
    } else if (body.action === "mouvement" && module === "consommables") {
      if (!Number.isSafeInteger(body.quantite) || body.quantite === 0 || Math.abs(body.quantite) > 1000000) throw new ValidationGestionError("Quantité entière non nulle requise (maximum 1 000 000).");
      if (typeof body.motif !== "string" || !body.motif.trim() || body.motif.length > 500) throw new ValidationGestionError("Motif obligatoire (500 caractères maximum).");
      if (typeof body.cle !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(body.cle)) throw new ValidationGestionError("Clé de mouvement invalide.");
      if (typeof body.beneficiaire !== "string" || body.beneficiaire.length > 200 || (body.quantite < 0 && !body.beneficiaire.trim())) throw new ValidationGestionError("Bénéficiaire obligatoire pour une sortie.");
      const deja = await Dossier.exists({ ...scope, _id: body.id, "mouvements.cle": body.cle });
      if (deja) return NextResponse.json({ message: "Mouvement déjà enregistré." });
      filtre.statut = "Actif";
      filtre["mouvements.cle"] = { $ne: body.cle };
      if (body.quantite < 0) filtre.stock = { $gte: -body.quantite };
      else filtre.stock = { $lte: Number.MAX_SAFE_INTEGER - body.quantite };
      update = { $inc: { stock: body.quantite, version: 1 }, $push: {
        mouvements: { cle: body.cle, quantite: body.quantite, motif: body.motif.trim(), beneficiaire: body.beneficiaire.trim(), par: String(context.userObjectId), date: new Date() },
        historique: audit(body.quantite > 0 ? "Entrée de stock" : "Sortie de stock", `${body.quantite} : ${body.motif.trim()}`),
      } };
    } else throw new ValidationGestionError("Action non autorisée.");
    const data = await Dossier.findOneAndUpdate(filtre, update, { new: true, runValidators: true });
    if (!data) return NextResponse.json({ error: "Modification concurrente, stock insuffisant ou fiche indisponible. Rechargez les données." }, { status: 409 });
    return NextResponse.json({ data });
  } catch (error: any) {
    if (error.code === 11000) return NextResponse.json({ error: "Cette référence existe déjà dans ce module." }, { status: 409 });
    if (error.name === "ValidationError" || error.name === "StrictModeError") return NextResponse.json({ error: "Champs invalides : vérifiez la fiche." }, { status: 400 });
    if (error instanceof ValidationGestionError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("gestion", error.name);
    return NextResponse.json({ error: "Impossible de traiter cette opération." }, { status: 500 });
  }
}
