import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { accesGestion, erreurGestion, lireCorpsGestion } from "@/lib/gestionAcces";
import { getTenantModel } from "@/lib/tenantModels";
import { BAREME_CI_PROPOSE, SOURCES_PAIE_CI, calculerPaie, calculerJoursPaie, validerReglesPaie } from "@/lib/gestionPaieCalcul";
import { cleGestion, dateGestion, nombreGestion, texteGestion } from "@/lib/gestionProcessusService";
import { ValidationGestionError as Erreur } from "@/lib/gestionValidation";
import { documentGestionPDF, reponseGestionPDF, sectionsBulletin } from "@/lib/gestionDocuments";

type Route = { params: Promise<{ module: string }> };
export const runtime = "nodejs";
export async function GET(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    if (module !== "personnel") throw new Erreur("La paie appartient au module personnel.");
    const auth = await accesGestion(req, module, "paie_lecture");
    if (!auth.context) return auth.response;
    const scope: any = { entrepriseId: auth.context.entrepriseId };
    const Paie = getTenantModel<any>(auth.context.connection, "GestionPaie");
    const Bareme = getTenantModel<any>(auth.context.connection, "GestionBaremePaie");
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      if (!Types.ObjectId.isValid(id)) throw new Erreur("Bulletin invalide.");
      const data = await Paie.findOne({ ...scope, _id: id }).select("+pdfValide").lean<any>();
      if (!data) return NextResponse.json({ error: "Bulletin introuvable." }, { status: 404 });
      const format = req.nextUrl.searchParams.get("format");
      if (format === "pdf") {
        if (data.pdfValide) return reponseGestionPDF(Buffer.from(data.pdfValide.value?.() ?? data.pdfValide), `${data.numero}.pdf`);
        if (data.statut !== "brouillon" && data.statut !== "annulee") throw new Erreur("L’original PDF de ce bulletin validé est indisponible. Contactez l’administrateur.");
        return documentGestionPDF(data.statut === "annulee" ? "Projet annulé" : "Projet de bulletin de paie", sectionsBulletin(data), `${data.numero}.pdf`);
      }
      if (format === "paiements") return documentGestionPDF("Journal de paiements de salaire", [{ titre: `${data.numero} · ${data.salarie.designation}`, lignes: [`État : ${data.statut}`, `Net à payer : ${data.calcul.net} XOF · Payé : ${data.totalPaye} XOF · Reste : ${data.calcul.net - data.totalPaye} XOF`, ...data.paiements.map((p: any) => `${new Date(p.date).toISOString().slice(0, 10)} · ${p.montant} XOF · ${p.mode} · ${p.reference}`), "Ce document retrace des paiements déclarés. Il ne déclenche aucun transfert d’argent."] }], `paiements-${data.numero}.pdf`);
      delete data.pdfValide;
      return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const salarieId = req.nextUrl.searchParams.get("salarieId");
    if (salarieId && !Types.ObjectId.isValid(salarieId)) throw new Erreur("Salarié invalide.");
    if (salarieId) scope.salarieId = salarieId;
    const periode = req.nextUrl.searchParams.get("periode");
    if (periode) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periode)) throw new Erreur("Période invalide."); scope.periode = periode; }
    const page = Math.max(1, Math.min(10000, Math.floor(Number(req.nextUrl.searchParams.get("page"))) || 1));
    const [data, total, baremes] = await Promise.all([
      Paie.find(scope).sort({ periode: -1, createdAt: -1 }).skip((page - 1) * 25).limit(25).lean(), Paie.countDocuments(scope),
      Bareme.find({ entrepriseId: auth.context.entrepriseId }).sort({ debut: -1 }).limit(100).lean(),
    ]);
    return NextResponse.json({ data, total, page, baremes, proposition: BAREME_CI_PROPOSE, sources: SOURCES_PAIE_CI,
      permissions: Object.fromEntries(["paie_preparation", "paie_validation", "paie_paiement", "paie_parametrage", "personnel_documents"].map(c => [c, auth.peut!(c)])) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) { return erreurGestion(e); }
}
export async function POST(req: NextRequest, route: Route) {
  try {
    const { module } = await route.params;
    if (module !== "personnel") throw new Erreur("Module invalide.");
    const body = await lireCorpsGestion(req);
    const permission = ["bareme", "modifier_bareme", "approuver_bareme"].includes(body.action) ? "paie_parametrage" : body.action === "preparer" ? "paie_preparation" : body.action === "payer" ? "paie_paiement" : "paie_validation";
    const auth = await accesGestion(req, module, permission);
    if (!auth.context) return auth.response;
    const context = auth.context;
    const scope = { entrepriseId: context.entrepriseId };
    const par = String(context.userObjectId);
    const audit = (action: string, detail = "") => ({ date: new Date(), par, action, detail });
    const Bareme = getTenantModel<any>(context.connection, "GestionBaremePaie");
    const Paie = getTenantModel<any>(context.connection, "GestionPaie");
    if (body.action === "bareme" || body.action === "modifier_bareme") {
      const debut = dateGestion(body.debut);
      const fin = dateGestion(body.fin);
      if (fin < debut) throw new Erreur("Période de barème invalide.");
      const regles = validerReglesPaie(body.regles || {});
      const champs = { reference: texteGestion(body.reference, 100), debut: new Date(debut), fin: new Date(fin), sources: texteGestion(body.sources, 4000), regles };
      if (body.action === "modifier_bareme") {
        if (!Types.ObjectId.isValid(body.id) || !Number.isSafeInteger(body.version)) throw new Erreur("Barème ou version invalide.");
        const data = await Bareme.findOneAndUpdate({ ...scope, _id: body.id, statut: "brouillon", version: body.version }, { $set: champs, $inc: { version: 1 }, $push: { historique: audit("Modification du barème avant approbation") } }, { new: true, runValidators: true });
        if (!data) return NextResponse.json({ error: "Le barème est validé ou a changé. Un barème validé doit être dupliqué pour être modifié." }, { status: 409 });
        return NextResponse.json({ data });
      }
      const data = await Bareme.create({ ...scope, ...champs, historique: [audit("Création du barème")] });
      return NextResponse.json({ data }, { status: 201 });
    }
    if (body.action === "approuver_bareme") {
      if (!Types.ObjectId.isValid(body.id) || !Number.isSafeInteger(body.version) || body.confirmation !== true) throw new Erreur("Confirmez la vérification réglementaire du barème et actualisez sa version.");
      const data = await Bareme.findOneAndUpdate({ ...scope, _id: body.id, version: body.version, statut: "brouillon" }, { $set: { statut: "valide", validePar: par, valideLe: new Date() }, $push: { historique: audit("Barème vérifié et approuvé") }, $inc: { version: 1 } }, { new: true });
      if (!data) throw new Erreur("Barème introuvable ou déjà validé. Un barème validé est immuable.");
      return NextResponse.json({ data });
    }
    if (body.action === "preparer") {
      if (!Types.ObjectId.isValid(body.salarieId) || !Types.ObjectId.isValid(body.baremeId) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(body.periode)) throw new Erreur("Salarié, barème ou période invalide.");
      const debut = new Date(`${body.periode}-01T00:00:00.000Z`);
      const fin = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + 1, 0));
      const dossier = await getTenantModel<any>(context.connection, "GestionDossier").findOne({ ...scope, module: "personnel", _id: body.salarieId, archive: false }).lean<any>();
      if (!dossier || new Date(dossier.debut) > fin || dossier.fin && new Date(dossier.fin) < debut) throw new Erreur("Salarié hors période contractuelle.");
      const bareme = await Bareme.findOne({ ...scope, _id: body.baremeId, statut: "valide", debut: { $lte: debut }, fin: { $gte: fin } }).lean<any>();
      if (!bareme) throw new Erreur("Un barème approuvé couvrant tout le mois est requis.");
      const saisie = { ...(body.saisie || {}) };
      const automatique = saisie.automatiserJours !== false;
      const prorata = calculerJoursPaie(body.periode, dossier.debut, dossier.fin, dossier.processus || [], saisie.joursReference, saisie.heuresParJour ?? 8);
      if (automatique) saisie.joursPayes = prorata.joursPayes;
      else texteGestion(saisie.motifProrata, 500);
      const calcul = calculerPaie(saisie, bareme.regles);
      const precedent = await Paie.findOne({ ...scope, salarieId: body.salarieId, periode: body.periode }).sort({ revision: -1 }).lean<any>();
      if (precedent && precedent.statut !== "annulee") throw new Erreur("Un bulletin existe déjà pour ce salarié et ce mois. Annulez le bulletin non payé avant de le remplacer.");
      const revision = (precedent?.revision || 0) + 1;
      const id = new Types.ObjectId();
      const data = await Paie.create({ ...scope, _id: id, salarieId: String(dossier._id), periode: body.periode, revision,
        numero: `PAIE-${body.periode}-${dossier.reference.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 30)}-${revision}-${String(id).slice(-6)}`,
        employeur: { nom: auth.entreprise?.NomSociete || "Entreprise", adresse: auth.entreprise?.adresse, ncc: (auth.entreprise as any)?.NCC || "" },
        salarie: { reference: dossier.reference, designation: dossier.designation, poste: dossier.poste, service: dossier.service, contrat: dossier.contrat },
        bareme: { id: String(bareme._id), reference: bareme.reference, debut: bareme.debut, fin: bareme.fin, regles: bareme.regles, sources: bareme.sources, validePar: bareme.validePar },
        saisie: { salaireBase: calcul.salaireBase, joursReference: calcul.joursReference, joursPayes: calcul.joursPayes, parts: saisie.parts, personnesCMU: saisie.personnesCMU, lignes: calcul.lignes, automatiserJours: automatique, prorata, motifProrata: automatique ? "" : saisie.motifProrata }, calcul, preparePar: par, historique: [audit("Préparation du bulletin")] });
      return NextResponse.json({ data }, { status: 201 });
    }
    if (!Types.ObjectId.isValid(body.id) || !Number.isSafeInteger(body.version)) throw new Erreur("Bulletin ou version invalide.");
    const filtre: any = { ...scope, _id: body.id, version: body.version };
    let update: any;
    if (body.action === "valider") {
      filtre.statut = "brouillon";
      const bulletin = await Paie.findOne(filtre).lean<any>();
      if (!bulletin) throw new Erreur("Bulletin indisponible.");
      const verifie = await Bareme.exists({ ...scope, _id: bulletin.bareme.id, statut: "valide" });
      if (!verifie) throw new Erreur("Le barème utilisé n’est plus disponible.");
      const valideLe = new Date();
      const statut = bulletin.calcul.net === 0 ? "payee" : "validee";
      const pdf = await documentGestionPDF("Bulletin de paie", sectionsBulletin({ ...bulletin, statut, validePar: par, valideLe }), `${bulletin.numero}.pdf`);
      update = { $set: { statut, validePar: par, valideLe, pdfValide: Buffer.from(await pdf.arrayBuffer()) }, $push: { historique: audit("Validation du bulletin") }, $inc: { version: 1 } };
    } else if (body.action === "annuler") {
      filtre.statut = { $in: ["brouillon", "validee", "payee"] }; filtre.totalPaye = 0;
      update = { $set: { statut: "annulee" }, $push: { historique: audit("Annulation", texteGestion(body.motif)) }, $inc: { version: 1 } };
    } else if (body.action === "payer") {
      const cle = cleGestion(body.cle);
      if (await Paie.exists({ ...scope, _id: body.id, "paiements.cle": cle })) return NextResponse.json({ message: "Paiement déjà enregistré." });
      const montant = nombreGestion(body.montant, 1);
      if (!Number.isSafeInteger(montant)) throw new Erreur("Montant entier XOF requis.");
      const date = dateGestion(body.date);
      if (date > new Date().toISOString().slice(0, 10)) throw new Erreur("La date de paiement ne peut pas être future.");
      if (!["Virement", "Espèces", "Mobile money", "Chèque"].includes(body.mode)) throw new Erreur("Mode de paiement invalide.");
      const reference = texteGestion(body.reference, 200);
      const bulletin = await Paie.findOne({ ...filtre, statut: { $in: ["validee", "partielle"] } }).lean<any>();
      if (!bulletin || montant > bulletin.calcul.net - bulletin.totalPaye) throw new Erreur("Montant supérieur au reste à payer ou bulletin non validé.");
      if (bulletin.paiements.some((p: any) => p.mode === body.mode && String(p.reference).toUpperCase() === reference.toUpperCase())) return NextResponse.json({ error: "Cette référence de paiement est déjà enregistrée pour ce bulletin." }, { status: 409 });
      filtre.statut = { $in: ["validee", "partielle"] }; filtre["paiements.cle"] = { $ne: cle };
      update = { $inc: { totalPaye: montant, version: 1 }, $set: { statut: montant + bulletin.totalPaye === bulletin.calcul.net ? "payee" : "partielle" }, $push: { paiements: { cle, montant, date: new Date(date), mode: body.mode, reference, par }, historique: audit("Paiement enregistré", `${montant} XOF · ${body.mode} · ${reference}`) } };
    } else if (body.action === "cloturer") {
      filtre.statut = "payee";
      update = { $set: { statut: "cloturee" }, $inc: { version: 1 }, $push: { historique: audit("Clôture de la paie") } };
    } else throw new Erreur("Action inconnue.");
    const data = await Paie.findOneAndUpdate(filtre, update, { new: true, runValidators: true });
    if (!data) return NextResponse.json({ error: "État ou version modifié. Actualisez le bulletin." }, { status: 409 });
    return NextResponse.json({ data });
  } catch (e) { return erreurGestion(e); }
}
