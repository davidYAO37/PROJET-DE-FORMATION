import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { accesGestion, erreurGestion, lireCorpsGestion } from "@/lib/gestionAcces";
import { executerProcessus } from "@/lib/gestionProcessusService";
import { getTenantModel } from "@/lib/tenantModels";
import { PARCOURS_GESTION } from "@/lib/gestionParcours";
import { estGestionModule } from "@/lib/gestionCatalogue";
import { documentGestionPDF } from "@/lib/gestionDocuments";
import { ValidationGestionError } from "@/lib/gestionValidation";

type Route = { params: Promise<{ module: string }> };
export async function GET(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    const auth = await accesGestion(req, module, `${module}_lecture`);
    if (!auth.context) return auth.response;
    const id = req.nextUrl.searchParams.get("dossierId");
    if (!id || !Types.ObjectId.isValid(id)) throw new ValidationGestionError("Fiche invalide.");
    const Dossier = getTenantModel<any>(auth.context.connection, "GestionDossier");
    const dossier = await Dossier.findOne({ entrepriseId: auth.context.entrepriseId, module, _id: id, archive: false }).lean();
    if (!dossier) return NextResponse.json({ error: "Fiche introuvable." }, { status: 404 });
    const processusId = req.nextUrl.searchParams.get("processusId");
    if (req.nextUrl.searchParams.get("format") === "pdf") {
      const fiche: any = dossier;
      const op = fiche.processus?.find((p: any) => p.id === processusId);
      if (!op) throw new ValidationGestionError("Parcours introuvable.");
      return documentGestionPDF(PARCOURS_GESTION[op.type]?.label || "Fiche de suivi", [
        { titre: `${fiche.reference} — ${fiche.designation}`, lignes: [`Référence : ${op.id}`, `État : ${op.statut}`, `Créé le : ${op.creeLe}`, ...Object.entries(op.donnees).map(([cle, valeur]) => `${cle} : ${typeof valeur === "object" ? JSON.stringify(valeur) : valeur}`)] },
        { titre: "Historique des décisions", lignes: (op.historique || []).map((h: any) => `${h.date} · ${h.action} · ${h.par} · ${JSON.stringify(h.data)}`) },
        { titre: "Vérification et signatures", lignes: ["Les références de PV et noms saisis constituent une traçabilité déclarative, pas une signature électronique certifiée.", "Signature du responsable : ____________________", "Signature du bénéficiaire : ____________________"] },
      ], `${op.type}-${fiche.reference}.pdf`);
    }
    const salaries = module === "parc_informatique" && auth.entreprise?.modules?.includes("personnel") ? await Dossier.find({ entrepriseId: auth.context.entrepriseId, module: "personnel", statut: { $ne: "Sorti" }, archive: false }).select("designation reference").sort({ designation: 1 }).limit(1000).lean() : [];
    return NextResponse.json({ data: dossier, salaries, permissions: { gestion: auth.peut!(`${module}_gestion`), validation: auth.peut!(`${module}_validation`), paie: auth.peut!("paie_lecture"), documents: module !== "personnel" || auth.peut!("personnel_documents") } });
  } catch (e) { return erreurGestion(e); }
}
export async function POST(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    if (!estGestionModule(module)) throw new ValidationGestionError("Module inconnu.");
    const body = await lireCorpsGestion(req);
    const lecture = await accesGestion(req, module, `${module}_gestion`);
    if (!lecture.context) return lecture.response;
    let validation = false;
    if (body.action !== "creer") {
      const dossier = await getTenantModel<any>(lecture.context.connection, "GestionDossier").findOne({ entrepriseId: lecture.context.entrepriseId, module, _id: Types.ObjectId.isValid(body.dossierId) ? body.dossierId : null }).select("processus").lean<any>();
      const op = dossier?.processus?.find((p: any) => p.id === body.processusId);
      validation = !!PARCOURS_GESTION[op?.type]?.actions.find(a => a.code === body.action)?.validation;
    }
    if (validation && !lecture.peut!(`${module}_validation`)) return NextResponse.json({ error: "Permission de validation requise." }, { status: 403 });
    return NextResponse.json(await executerProcessus(lecture.context, module, body));
  } catch (e) { return erreurGestion(e); }
}
