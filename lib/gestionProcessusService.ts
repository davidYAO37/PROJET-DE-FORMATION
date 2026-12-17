import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import type { TenantContext } from "@/lib/withTenant";
import type { GestionModule } from "@/lib/gestionCatalogue";
import { PARCOURS_GESTION, type ChampParcours } from "@/lib/gestionParcours";
import { ValidationGestionError as Erreur, ConflitGestionError as Conflit } from "@/lib/gestionValidation";

export function nombreGestion(value: unknown, min = 0, max = 1000000000) {
  const n = typeof value === "number" || typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new Erreur(`Nombre attendu entre ${min} et ${max}.`);
  return n;
}
export function dateGestion(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Erreur("Date invalide.");
  return value;
}
export function texteGestion(value: unknown, max = 2000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Erreur(`Texte obligatoire (${max} caractères maximum).`);
  return value.trim();
}
export function cleGestion(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(value)) throw new Erreur("Clé d’opération invalide.");
  return value;
}
function champsValides(champs: ChampParcours[], source: Record<string, any>) {
  const result: Record<string, any> = {};
  for (const champ of champs) {
    const v = source[champ.cle];
    if (champ.facultatif && (v === "" || v == null)) { result[champ.cle] = ""; continue; }
    if (champ.type === "checkbox") {
      if (v !== true) throw new Erreur(`Veuillez confirmer : ${champ.label}.`);
      result[champ.cle] = true;
    } else if (champ.type === "number") result[champ.cle] = nombreGestion(v);
    else if (champ.type === "date") result[champ.cle] = dateGestion(v);
    else if (champ.type === "salarie") {
      if (!Types.ObjectId.isValid(v)) throw new Erreur("Salarié invalide.");
      result[champ.cle] = String(v);
    } else result[champ.cle] = texteGestion(v, champ.type === "textarea" ? 2000 : 200);
    if (champ.options && !champ.options.includes(result[champ.cle])) throw new Erreur(`Choix invalide : ${champ.label}.`);
  }
  return result;
}
export function compterJoursConges(debut: string, fin: string, joursOuvres = [1, 2, 3, 4, 5, 6], feries: string[] = []) {
  const d = new Date(dateGestion(debut));
  const f = new Date(dateGestion(fin));
  if (f < d || f.getTime() - d.getTime() > 366 * 86400000) throw new Erreur("Le congé doit durer entre 1 et 367 jours calendaires.");
  let jours = 0;
  for (; d <= f; d.setUTCDate(d.getUTCDate() + 1)) if (joursOuvres.includes(d.getUTCDay()) && !feries.includes(d.toISOString().slice(0, 10))) jours++;
  if (!jours) throw new Erreur("La période ne contient aucun jour travaillé.");
  return jours;
}
export function convertirQuantite(quantite: unknown, facteur: number) {
  const n = nombreGestion(quantite, 0.000001, 1000000) * facteur;
  const arrondi = Math.round(n);
  if (!Number.isSafeInteger(arrondi) || arrondi < 1 || arrondi > 1000000000 || Math.abs(n - arrondi) > 1e-7) throw new Erreur("La conversion doit produire un nombre entier d’unités de base.");
  return arrondi;
}
export async function executerProcessus(context: TenantContext, module: GestionModule, body: Record<string, any>) {
  if (!Types.ObjectId.isValid(body.dossierId) || !Number.isSafeInteger(body.version)) throw new Erreur("Fiche ou version invalide.");
  const cle = cleGestion(body.cle);
  const Dossier = getTenantModel<any>(context.connection, "GestionDossier");
  const Reglages = getTenantModel<any>(context.connection, "GestionReglages");
  const scope = { entrepriseId: context.entrepriseId, module, _id: body.dossierId, archive: false };
  const dossier = await Dossier.findOne(scope).lean<any>();
  if (!dossier) throw new Erreur("Fiche introuvable.");
  if ((dossier.clesOperations || []).includes(cle)) return { dejaEffectue: true };
  if (dossier.version !== body.version) throw new Conflit("La fiche a changé. Actualisez avant de poursuivre.");
  const processus: any[] = structuredClone(dossier.processus || []);
  const maintenant = new Date();
  const aujourdHui = maintenant.toISOString().slice(0, 10);
  const par = String(context.userObjectId);
  const fields: Record<string, any> = {};
  let mouvement: any;
  let op: any;
  let action = String(body.action);
  if (action === "creer") {
    if (processus.length >= 1000) throw new Erreur("La limite de 1000 parcours pour cette fiche est atteinte. Contactez l’administrateur pour archivage.");
    const definition = Object.hasOwn(PARCOURS_GESTION, body.type) ? PARCOURS_GESTION[body.type] : null;
    if (!definition || definition.module !== module) throw new Erreur("Parcours inconnu pour ce module.");
    const donnees = champsValides(definition.champs, body.data || {});
    op = { id: randomUUID(), type: body.type, statut: "demande", donnees, creeLe: maintenant.toISOString(), creePar: par, historique: [] };
    if (module === "personnel" && dossier.statut === "Sorti") throw new Erreur("Le salarié est déjà sorti.");
    if (op.type === "conge") {
      const regles = await Reglages.findOne({ entrepriseId: context.entrepriseId, module }).lean<any>();
      donnees.jours = compterJoursConges(donnees.debut, donnees.fin, regles?.joursOuvres, regles?.joursFeries);
      if (processus.some(p => p.type === "conge" && ["demande", "approuve"].includes(p.statut) && p.donnees.debut <= donnees.fin && p.donnees.fin >= donnees.debut)) throw new Erreur("Un congé existe déjà sur cette période.");
    }
    if (op.type === "credit_conges" && (donnees.jours <= 0 || !Number.isInteger(donnees.jours * 2))) throw new Erreur("Le crédit doit être positif, par demi-journées.");
    if (op.type === "absence" && donnees.heures <= 0) throw new Erreur("Le nombre d’heures doit être positif.");
    if (op.type === "avenant") {
      if (donnees.contrat !== "CDI" && !donnees.fin || donnees.fin && donnees.fin < donnees.effet) throw new Erreur("Fin d’avenant invalide.");
      if (processus.some(p => p.type === "avenant" && ["demande", "planifie"].includes(p.statut))) throw new Erreur("Traitez l’avenant en attente avant d’en créer un autre.");
      donnees.avant = { contrat: dossier.contrat, fin: dossier.fin, poste: dossier.poste, service: dossier.service };
    }
    if (op.type === "depart" && processus.some(p => p.type === "depart" && ["demande", "approuve"].includes(p.statut))) throw new Erreur("Un départ est déjà en cours.");
    if (op.type === "incident") fields.statut = "En panne";
    if (op.type === "remise") {
      if (processus.some(p => p.type === "remise" && ["demande", "approuve", "actif"].includes(p.statut))) throw new Erreur("Une remise existe déjà pour cet équipement.");
      const reprise = ["Affecté", "En panne", "En maintenance"].includes(dossier.statut) && dossier.detenteur && donnees.beneficiaire === dossier.detenteur;
      if (!reprise && (dossier.statut !== "Disponible" || dossier.detenteur)) throw new Erreur("Équipement indisponible. Pour reprendre une ancienne affectation, indiquez le détenteur actuel à l’identique.");
      if (reprise) { op.statut = "actif"; donnees.repriseExistant = true; fields.salarieId = donnees.salarieId || ""; }
      if (donnees.salarieId && !await Dossier.exists({ entrepriseId: context.entrepriseId, module: "personnel", _id: donnees.salarieId, statut: { $ne: "Sorti" }, archive: false })) throw new Erreur("Salarié indisponible.");
    }
    if (["achat", "demande"].includes(op.type)) {
      const facteur = donnees.conditionnement === "base" ? 1 : (dossier.conditionnements || []).find((c: any) => c.nom === donnees.conditionnement)?.facteur;
      if (!facteur) throw new Erreur("Conditionnement inconnu. Choisissez l’unité de base ou configurez une conversion.");
      donnees.facteur = facteur;
      donnees.quantiteBase = convertirQuantite(donnees.quantite, facteur);
      donnees.traiteBase = 0;
      if (op.type === "achat") donnees.totalCommande = Math.round(donnees.prixUnitaire * donnees.quantite);
    }
    if (op.type === "inventaire") {
      if (!Number.isSafeInteger(donnees.quantiteComptee)) throw new Erreur("L’inventaire doit compter des unités entières.");
      donnees.stockTheorique = dossier.stock;
      donnees.ecart = donnees.quantiteComptee - dossier.stock;
    }
    if (op.type === "conditionnement" && (!Number.isSafeInteger(donnees.facteur) || donnees.facteur < 1 || donnees.nom === "base")) throw new Erreur("Facteur entier positif et nom distinct de « base » requis.");
    processus.push(op);
  } else {
    op = processus.find(p => p.id === body.processusId);
    if (!op) throw new Erreur("Parcours introuvable.");
    const definition = PARCOURS_GESTION[op.type];
    const transition = definition?.actions.find(a => a.code === action && a.depuis.includes(op.statut));
    if (!transition) throw new Erreur("Transition interdite depuis cet état.");
    const data = champsValides(transition.champs || [], body.data || {});
    const d = op.donnees;
    if (module === "personnel" && dossier.statut === "Sorti" && !["refuser", "annuler"].includes(action)) throw new Erreur("Le salarié est sorti : seules les annulations de demandes en attente sont autorisées.");
    if (action === "refuser" || action === "annuler") {
      if (op.type === "conge" && op.statut === "approuve") {
        if (d.debut <= aujourdHui) throw new Erreur("Un congé commencé ne peut plus être annulé. Utilisez un crédit motivé pour une régularisation.");
        fields.soldeConges = (dossier.soldeConges || 0) + d.jours;
      }
      op.statut = action === "refuser" ? "refuse" : "annule";
    } else if (op.type === "conge") {
      if ((dossier.soldeConges || 0) < d.jours) throw new Erreur("Solde de congés insuffisant.");
      fields.soldeConges = dossier.soldeConges - d.jours;
      op.statut = "approuve";
    } else if (op.type === "credit_conges") {
      fields.soldeConges = (dossier.soldeConges || 0) + d.jours;
      op.statut = "termine";
    } else if (op.type === "absence") op.statut = "approuve";
    else if (op.type === "avenant") {
      if (action === "appliquer" && d.effet > aujourdHui) throw new Erreur("La date d’effet n’est pas encore atteinte.");
      op.statut = d.effet > aujourdHui ? "planifie" : "applique";
      if (op.statut === "applique") Object.assign(fields, { contrat: d.contrat, fin: d.fin ? new Date(d.fin) : null, poste: d.poste, service: d.service });
    } else if (op.type === "depart") {
      op.statut = action === "valider" ? "approuve" : "cloture";
      if (action === "cloturer") {
        if (d.date > aujourdHui) throw new Erreur("Le départ ne peut être clôturé avant sa date effective.");
        if (await Dossier.exists({ entrepriseId: context.entrepriseId, module: "parc_informatique", salarieId: String(dossier._id), statut: { $nin: ["Réformé", "Perdu", "Volé"] }, archive: false })) throw new Erreur("Du matériel est encore affecté à ce salarié. Enregistrez sa restitution.");
        Object.assign(fields, { statut: "Sorti", fin: new Date(d.date) });
      }
    } else if (op.type === "incident") {
      op.statut = action === "prendre" ? "en_cours" : action === "resoudre" ? "resolu" : "cloture";
      Object.assign(d, data);
      if (action === "cloturer" && ["En panne", "En maintenance"].includes(dossier.statut) && !processus.some(p => p.id !== op.id && p.type === "incident" && ["demande", "en_cours", "resolu"].includes(p.statut))) fields.statut = dossier.detenteur ? "Affecté" : "Disponible";
    } else if (op.type === "remise") {
      if (action === "valider") op.statut = "approuve";
      if (action === "remettre") {
        if (dossier.statut !== "Disponible" || dossier.detenteur) throw new Erreur("Équipement indisponible.");
        if (d.date > aujourdHui) throw new Erreur("La remise ne peut être enregistrée avant la date prévue.");
        if (d.salarieId && !await Dossier.exists({ entrepriseId: context.entrepriseId, module: "personnel", _id: d.salarieId, statut: { $ne: "Sorti" }, archive: false })) throw new Erreur("Le salarié est sorti.");
        Object.assign(fields, { statut: "Affecté", detenteur: d.beneficiaire, salarieId: d.salarieId || "" });
        op.statut = "actif";
      }
      if (action === "restituer") { Object.assign(fields, { statut: data.etatRetour, detenteur: "", salarieId: "" }); op.statut = "restitue"; }
    } else if (["achat", "demande"].includes(op.type)) {
      if (action === "valider") op.statut = "approuve";
      if (action === "commander") { op.statut = "commande"; d.referenceFournisseur = data.reference; }
      if (["recevoir", "distribuer"].includes(action)) {
        if (dossier.statut !== "Actif") throw new Erreur("Article inactif.");
        const quantiteBase = convertirQuantite(data.quantite, d.facteur);
        if (quantiteBase > d.quantiteBase - d.traiteBase) throw new Erreur("Quantité supérieure au reliquat.");
        const delta = action === "recevoir" ? quantiteBase : -quantiteBase;
        if (dossier.stock + delta < 0) throw new Conflit("Stock insuffisant.", "STOCK_INSUFFISANT");
        if (!Number.isSafeInteger(dossier.stock + delta)) throw new Erreur("Quantité trop grande.");
        fields.stock = dossier.stock + delta;
        d.traiteBase += quantiteBase;
        op.statut = d.traiteBase === d.quantiteBase ? "termine" : "partiel";
        mouvement = { cle, quantite: delta, motif: `${definition.label} ${op.id} : ${data.reference}`, beneficiaire: d.beneficiaire || d.fournisseur, par, date: maintenant };
      }
    } else if (op.type === "inventaire") {
      if (dossier.stock !== d.stockTheorique) throw new Conflit("Des mouvements ont eu lieu depuis le comptage. Refusez ce relevé et recommencez l’inventaire.");
      fields.stock = d.quantiteComptee;
      mouvement = { cle, quantite: d.ecart, motif: `Inventaire ${op.id} : ${d.motif}`, beneficiaire: "Inventaire", par, date: maintenant };
      op.statut = "termine";
    } else if (op.type === "conditionnement") {
      const existants = (dossier.conditionnements || []).filter((c: any) => c.nom !== d.nom).map((c: any) => ({ nom: c.nom, facteur: c.facteur }));
      if (existants.length >= 20) throw new Erreur("20 conditionnements maximum par article.");
      fields.conditionnements = [...existants, { nom: d.nom, facteur: d.facteur }];
      op.statut = "termine";
    }
    op.historique.push({ date: maintenant.toISOString(), par, action, data });
  }
  if ((dossier.clesOperations || []).length >= 10000) throw new Erreur("La limite d’opérations de cette fiche est atteinte. Archivage technique nécessaire.");
  const historique = { action: `${PARCOURS_GESTION[op.type].label} : ${action}`, detail: `${op.id} — ${op.statut}`, par, date: maintenant };
  const push: any = { historique, clesOperations: cle };
  if (mouvement) push.mouvements = mouvement;
  const result = await Dossier.findOneAndUpdate({ ...scope, version: body.version, clesOperations: { $ne: cle } }, { $set: { ...fields, processus }, $push: push, $inc: { version: 1 } }, { new: true, runValidators: true }).lean<any>();
  if (!result) throw new Conflit("Modification concurrente : actualisez puis réessayez.");
  return { data: result, processus: op };
}
