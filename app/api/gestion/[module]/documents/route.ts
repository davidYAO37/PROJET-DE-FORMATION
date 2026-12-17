import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { accesGestion, erreurGestion, lireCorpsGestion } from "@/lib/gestionAcces";
import { texteGestion } from "@/lib/gestionProcessusService";
import { getTenantModel } from "@/lib/tenantModels";
import { ValidationGestionError as Erreur } from "@/lib/gestionValidation";

type Route = { params: Promise<{ module: string }> };
export const runtime = "nodejs";
const prive = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
async function multipartBorne(req: NextRequest) {
  if (!req.body) throw new Erreur("Fichier manquant.");
  const reader = req.body.getReader();
  const chunks: Buffer[] = [];
  let taille = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      taille += value.byteLength;
      if (taille > 3 * 1024 * 1024) { await reader.cancel(); throw new Erreur("Dépôt trop volumineux (fichier de 2 Mo maximum)."); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return new Request(req.url, { method: "POST", headers: { "Content-Type": req.headers.get("content-type") || "" }, body: new Uint8Array(Buffer.concat(chunks)) }).formData();
}
async function traiter(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    const ecriture = req.method === "POST";
    const auth = await accesGestion(req, module, `${module}_${ecriture ? "gestion" : "lecture"}`);
    if (!auth.context) return auth.response;
    if (module === "personnel" && !auth.peut!("personnel_documents")) return NextResponse.json({ error: "Permission d’accès aux documents du personnel requise." }, { status: 403 });
    const context = auth.context;
    const scope: any = { entrepriseId: context.entrepriseId, module };
    const Documents = getTenantModel<any>(context.connection, "GestionDocumentPrive");
    if (!auth.peut!("paie_lecture")) scope.confidentialite = { $ne: "paie" };
    if (!ecriture) {
      const dossierId = req.nextUrl.searchParams.get("dossierId");
      if (!dossierId || !Types.ObjectId.isValid(dossierId)) throw new Erreur("Dossier invalide.");
      const id = req.nextUrl.searchParams.get("id");
      if (id) {
        if (!Types.ObjectId.isValid(id)) throw new Erreur("Document invalide.");
        const doc = await Documents.findOne({ ...scope, dossierId, _id: id }).select("+contenu").lean<any>();
        if (!doc) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
        const contenu = Buffer.from(doc.contenu.value?.() ?? doc.contenu);
        return new NextResponse(new Uint8Array(contenu), { headers: { ...prive, "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${doc.nom}"` } });
      }
      const page = Math.max(1, Math.min(10000, Math.floor(Number(req.nextUrl.searchParams.get("page"))) || 1));
      const filtre = { ...scope, dossierId, ...(req.nextUrl.searchParams.get("archives") === "1" ? {} : { archive: false }) };
      const [data, total] = await Promise.all([Documents.find(filtre).select("-historique").sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean(), Documents.countDocuments(filtre)]);
      return NextResponse.json({ data, total, page, peutDeposer: auth.peut!(`${module}_gestion`), peutPaie: auth.peut!("paie_lecture") }, { headers: prive });
    }
    const par = String(context.userObjectId);
    if (!req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const body = await lireCorpsGestion(req);
      if (!Types.ObjectId.isValid(body.id) || !["archiver", "restaurer"].includes(body.action)) throw new Erreur("Action ou document invalide.");
      const data = await Documents.findOneAndUpdate({ ...scope, _id: body.id }, { $set: { archive: body.action === "archiver" }, $push: { historique: { action: body.action, par, date: new Date() } } }, { new: true });
      if (!data) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
      return NextResponse.json({ data }, { headers: prive });
    }
    const form = await multipartBorne(req);
    const dossierId = String(form.get("dossierId") || "");
    const libelle = texteGestion(form.get("libelle"), 200);
    const confidentialite = form.get("confidentialite") === "paie" ? "paie" : "module";
    if (confidentialite === "paie" && !auth.peut!("paie_lecture")) return NextResponse.json({ error: "Permission paie requise." }, { status: 403 });
    if (confidentialite === "paie" && module !== "personnel") throw new Erreur("Les documents de paie appartiennent au personnel.");
    if (!Types.ObjectId.isValid(dossierId) || !await getTenantModel<any>(context.connection, "GestionDossier").exists({ entrepriseId: context.entrepriseId, module, _id: dossierId })) throw new Erreur("Dossier introuvable.");
    const file = form.get("fichier");
    if (!file || typeof file === "string" || !file.size || file.size > 2 * 1024 * 1024) throw new Erreur("Fichier de 2 Mo maximum obligatoire.");
    const contenu = Buffer.from(await file.arrayBuffer());
    const format = contenu.subarray(0, 5).toString() === "%PDF-" ? { mime: "application/pdf", ext: "pdf" } : contenu.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? { mime: "image/png", ext: "png" } : contenu[0] === 255 && contenu[1] === 216 && contenu[2] === 255 ? { mime: "image/jpeg", ext: "jpg" } : null;
    if (!format) throw new Erreur("Seuls les fichiers PDF, PNG et JPEG sont acceptés.");
    const sha256 = createHash("sha256").update(contenu).digest("hex");
    const data = await Documents.create({ entrepriseId: context.entrepriseId, module, dossierId, libelle, confidentialite, par, contenu, taille: contenu.length, sha256, mime: format.mime, nom: `document-${sha256.slice(0, 12)}.${format.ext}`, historique: [{ action: "Dépôt", par, date: new Date() }] });
    return NextResponse.json({ id: data._id, message: "Document privé enregistré." }, { status: 201, headers: prive });
  } catch (e) { return erreurGestion(e); }
}
export async function GET(req: NextRequest, route: Route) { return traiter(req, route); }
export async function POST(req: NextRequest, route: Route) { return traiter(req, route); }
