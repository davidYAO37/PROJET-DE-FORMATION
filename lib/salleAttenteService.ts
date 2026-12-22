import mongoose, { Connection } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import {
  SERVICE_FILE_LABELS,
  ServiceFile,
  ActionTicket,
  StatutTicket,
  estServiceFile,
  jourCourant,
  POSTES_DEFAUT,
  ECRANS_DEFAUT,
  estModeAnnonce,
  type ModeAnnonce,
  type AnnonceLocale,
  parametresVoix,
  VOIX_DEFAUT,
} from "@/lib/salleAttente";

export class ErreurSalleAttente extends Error {
  status: number;
  code?: string;
  ticket?: unknown;
  constructor(status: number, message: string, code?: string, ticket?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.ticket = ticket;
  }
}

const DELAI_RAPPEL_MS = 10_000;
const HISTORIQUE_MAX = 200;

export function getModels(connection: Connection) {
  return {
    Ticket: getTenantModel<any>(connection, "TicketAttente"),
    Compteur: getTenantModel<any>(connection, "CompteurTicket"),
    Reglages: getTenantModel<any>(connection, "SalleAttenteReglages"),
  };
}

/** Récupère (ou initialise avec les postes/écrans par défaut, sans écrasement) les réglages du tenant. */
export async function lireReglages(connection: Connection, entrepriseId: string) {
  const { Reglages } = getModels(connection);
  return Reglages.findOneAndUpdate(
    { entrepriseId },
    {
      $setOnInsert: {
        entrepriseId,
        postes: POSTES_DEFAUT.map((p) => ({ ...p })),
        ecrans: ECRANS_DEFAUT.map((e) => ({ ...e, services: [...e.services] })),
        annonce: { voix: true, repetitions: 2, carillon: true, mode: "tv", ...VOIX_DEFAUT, elements: [...VOIX_DEFAUT.elements] },
      },
    },
    { upsert: true, new: true }
  ).lean();
}

/** Mode d'annonce effectif (« tv » par défaut pour les réglages antérieurs). */
export function modeAnnonce(reglages: any): ModeAnnonce {
  return estModeAnnonce(reglages?.annonce?.mode) ? reglages.annonce.mode : "tv";
}

/**
 * Paramètres de l'annonce à jouer sur le PC de l'agent après un appel, ou
 * null si l'annonce est réservée aux écrans TV ou désactivée.
 */
export function annonceLocalePour(reglages: any): AnnonceLocale | null {
  const voix = reglages?.annonce?.voix !== false;
  const carillon = reglages?.annonce?.carillon !== false;
  if (modeAnnonce(reglages) === "tv" || (!voix && !carillon)) return null;
  return { voix, carillon, repetitions: reglages?.annonce?.repetitions || 2, ...parametresVoix(reglages?.annonce) };
}

/**
 * Après la prise des constantes, renvoie le ticket de la consultation
 * (s'il est à l'accueil, à l'infirmerie ou en maternité) dans la file du
 * médecin. Sans effet si aucun ticket n'existe (module non utilisé).
 */
export async function orienterApresConstantes(
  connection: Connection,
  entrepriseId: string,
  consultationId: string,
  medecin: { id?: string; nom?: string },
  par: string
) {
  const { Ticket } = getModels(connection);
  const ticket: any = await Ticket.findOne({
    entrepriseId,
    jour: jourCourant(),
    reference: `consultation:${consultationId}`,
    serviceCourant: { $in: ["accueil", "infirmier", "sagefemme"] },
    statut: { $ne: "annule" },
  }).lean();
  if (!ticket) return null;
  return transitionTicket(connection, entrepriseId, String(ticket._id), {
    action: "orienter",
    version: ticket.version,
    service: "medecin",
    medecinId: medecin.id || ticket.medecinId,
    medecinNom: medecin.nom || ticket.medecinNom,
  }, par);
}

/** Réglages exposés au client : jamais de jetonHash, seulement la présence d'un jeton. */
export function reglagesPublics(reglages: any) {
  if (!reglages) return null;
  return {
    _id: reglages._id,
    postes: (reglages.postes || []).map((p: any) => ({ _id: p._id, libelle: p.libelle, service: p.service })),
    ecrans: (reglages.ecrans || []).map((e: any) => ({
      _id: e._id,
      nom: e.nom,
      services: e.services || [],
      actif: e.actif !== false,
      aJeton: !!e.jetonHash,
      jetonCreeLe: e.jetonCreeLe || null,
    })),
    annonce: {
      voix: reglages.annonce?.voix !== false,
      repetitions: reglages.annonce?.repetitions || 2,
      carillon: reglages.annonce?.carillon !== false,
      mode: modeAnnonce(reglages),
      ...parametresVoix(reglages.annonce),
    },
  };
}

const normaliser = (s: string) => s.trim().toLowerCase();

/**
 * Ajoute les postes et écrans par défaut manquants (comparaison sur
 * libellé + service / nom, sans tenir compte de la casse). Ne supprime ni
 * ne modifie rien ; les jetons d'écran existants sont conservés.
 */
export async function appliquerReglagesDefaut(connection: Connection, entrepriseId: string) {
  const { Reglages } = getModels(connection);
  const courant: any = await lireReglages(connection, entrepriseId);
  const postes = POSTES_DEFAUT.filter(
    (d) => !(courant?.postes || []).some((p: any) => p.service === d.service && normaliser(p.libelle) === normaliser(d.libelle))
  );
  const ecrans = ECRANS_DEFAUT.filter(
    (d) => !(courant?.ecrans || []).some((e: any) => normaliser(e.nom) === normaliser(d.nom))
  );
  if (!postes.length && !ecrans.length) return { reglages: courant, ajoutes: { postes: 0, ecrans: 0 } };
  const reglages = await Reglages.findOneAndUpdate(
    { entrepriseId },
    {
      $push: {
        postes: { $each: postes.map((p) => ({ ...p })) },
        ecrans: { $each: ecrans.map((e) => ({ ...e, services: [...e.services] })) },
      },
    },
    { new: true, runValidators: true }
  ).lean();
  return { reglages, ajoutes: { postes: postes.length, ecrans: ecrans.length } };
}

/** Libellé du poste d'appel : poste configuré pour le service, sinon le libellé du service. */
export function resoudrePoste(reglages: any, service: ServiceFile, poste?: string | null): string {
  const postes: any[] = reglages?.postes || [];
  if (poste) {
    const trouve = postes.find((p) => p.service === service && p.libelle === poste);
    if (!trouve) {
      throw new ErreurSalleAttente(400, `Poste inconnu pour le service ${SERVICE_FILE_LABELS[service]}.`);
    }
    return trouve.libelle;
  }
  const premier = postes.find((p) => p.service === service);
  return premier ? premier.libelle : SERVICE_FILE_LABELS[service];
}

export interface CreationTicketInput {
  nomComplet: string;
  IdPatient?: string;
  codeDossier?: string;
  codePrestation?: string;
  consultationId?: string;
  reference?: string;
  service: ServiceFile;
  medecinId?: string;
  medecinNom?: string;
}

/** Crée un ticket du jour ; idempotent sur consultationId (renvoie l'existant). */
export async function creerTicket(
  connection: Connection,
  entrepriseId: string,
  input: CreationTicketInput,
  creePar: string
) {
  const { Ticket, Compteur } = getModels(connection);
  const jour = jourCourant();
  const consultationId = input.consultationId ? String(input.consultationId) : undefined;
  const reference = input.reference ? String(input.reference).slice(0, 120) : undefined;

  if (reference || consultationId) {
    const filtre: any = { entrepriseId, jour };
    if (reference) filtre.reference = reference;
    else filtre.consultationId = consultationId;
    const existant = await Ticket.findOne(filtre).lean();
    if (existant) return { ticket: existant, existant: true };
  }

  const compteur = await Compteur.findOneAndUpdate(
    { _id: `${entrepriseId}:${jour}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );

  const doc = {
    entrepriseId,
    jour,
    numero: compteur.seq,
    nomComplet: String(input.nomComplet || "").trim().slice(0, 120),
    IdPatient: input.IdPatient ? String(input.IdPatient) : undefined,
    codeDossier: input.codeDossier ? String(input.codeDossier).slice(0, 60) : undefined,
    codePrestation: input.codePrestation ? String(input.codePrestation).slice(0, 60) : undefined,
    consultationId,
    reference,
    serviceCourant: input.service,
    medecinId: input.medecinId ? String(input.medecinId) : undefined,
    medecinNom: input.medecinNom ? String(input.medecinNom).slice(0, 120) : undefined,
    statut: "en_attente",
    historique: [{ action: "creation", service: input.service, par: creePar, date: new Date() }],
    version: 0,
    creePar,
  };

  try {
    const ticket = await Ticket.create(doc);
    return { ticket: ticket.toObject(), existant: false };
  } catch (e: any) {
    // Double clic / requête concurrente sur la même source : renvoyer l'existant.
    if (e?.code === 11000 && (reference || consultationId)) {
      const filtre: any = { entrepriseId, jour };
      if (reference) filtre.reference = reference;
      else filtre.consultationId = consultationId;
      const existant = await Ticket.findOne(filtre).lean();
      if (existant) return { ticket: existant, existant: true };
    }
    throw e;
  }
}

const TRANSITIONS: Record<
  ActionTicket,
  { statuts: StatutTicket[] }
> = {
  appeler: { statuts: ["en_attente", "absent"] },
  rappeler: { statuts: ["appele"] },
  present: { statuts: ["appele"] },
  absent: { statuts: ["appele", "en_attente"] },
  remettre: { statuts: ["absent"] },
  // "termine" : le patient peut revenir le même jour vers une autre étape.
  orienter: { statuts: ["en_attente", "appele", "en_service", "absent", "termine"] },
  terminer: { statuts: ["appele", "en_service"] },
  annuler: { statuts: ["en_attente", "absent"] },
};

export interface TransitionInput {
  action: ActionTicket;
  version: number;
  poste?: string;
  service?: ServiceFile;
  medecinId?: string;
  medecinNom?: string;
}

/**
 * Applique une transition de file d'attente. Mise à jour atomique sur
 * {_id, entrepriseId, version, statut ∈ autorisés} ; en cas d'échec 409
 * (code "CONFLIT") avec le ticket courant.
 */
export async function transitionTicket(
  connection: Connection,
  entrepriseId: string,
  id: string,
  input: TransitionInput,
  par: string
) {
  const { Ticket } = getModels(connection);
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ErreurSalleAttente(400, "Identifiant invalide.");
  }
  if (!Number.isSafeInteger(input.version) || input.version < 0) {
    throw new ErreurSalleAttente(400, "Version invalide.");
  }
  const regle = TRANSITIONS[input.action];
  if (!regle) throw new ErreurSalleAttente(400, "Action inconnue.");

  const courant = await Ticket.findOne({ _id: id, entrepriseId }).lean<any>();
  if (!courant) throw new ErreurSalleAttente(404, "Ticket introuvable.");

  const maintenant = new Date();
  const set: Record<string, any> = {};
  const unset: Record<string, string> = {};
  const evenement: any = {
    action: input.action,
    service: courant.serviceCourant,
    par,
    date: maintenant,
  };

  switch (input.action) {
    case "appeler": {
      const reglages = await lireReglages(connection, entrepriseId);
      const poste = resoudrePoste(reglages, courant.serviceCourant, input.poste);
      set.statut = "appele";
      set.dernierAppel = { date: maintenant, poste, nb: 1, par };
      evenement.poste = poste;
      break;
    }
    case "rappeler": {
      const dernier = courant.dernierAppel;
      if (!dernier?.date) throw new ErreurSalleAttente(409, "Aucun appel à relancer.", "CONFLIT", courant);
      if (maintenant.getTime() - new Date(dernier.date).getTime() < DELAI_RAPPEL_MS) {
        throw new ErreurSalleAttente(429, "Patient déjà appelé il y a moins de 10 secondes.", "RAPPEL_TROP_TOT", courant);
      }
      const reglages = await lireReglages(connection, entrepriseId);
      // Sans poste explicite, on réutilise tel quel le poste du dernier appel
      // (qui peut être le libellé du service si aucun poste n'est configuré).
      const poste = input.poste ? resoudrePoste(reglages, courant.serviceCourant, input.poste) : dernier.poste;
      set.dernierAppel = { date: maintenant, poste, nb: (dernier.nb || 1) + 1, par };
      evenement.poste = poste;
      break;
    }
    case "present":
      set.statut = "en_service";
      break;
    case "absent":
      set.statut = "absent";
      break;
    case "remettre":
      set.statut = "en_attente";
      set.dernierAppel = null;
      break;
    case "orienter": {
      if (!estServiceFile(input.service)) {
        throw new ErreurSalleAttente(400, "Service de destination invalide.");
      }
      set.statut = "en_attente";
      set.serviceCourant = input.service;
      set.dernierAppel = null;
      if (input.service === "medecin" && input.medecinId) {
        set.medecinId = String(input.medecinId);
        set.medecinNom = input.medecinNom ? String(input.medecinNom).slice(0, 120) : "";
      } else {
        unset.medecinId = "";
        unset.medecinNom = "";
      }
      evenement.detail = `Orientation vers ${SERVICE_FILE_LABELS[input.service]}`;
      break;
    }
    case "terminer":
      set.statut = "termine";
      break;
    case "annuler":
      set.statut = "annule";
      break;
  }

  const update: any = {
    $set: set,
    $inc: { version: 1 },
    $push: { historique: { $each: [evenement], $slice: -HISTORIQUE_MAX } },
  };
  if (Object.keys(unset).length) update.$unset = unset;

  const filtre = {
    _id: id,
    entrepriseId,
    version: input.version,
    statut: { $in: regle.statuts },
  };

  const maj = await Ticket.findOneAndUpdate(filtre, update, { new: true }).lean();
  if (!maj) {
    const actuel = await Ticket.findOne({ _id: id, entrepriseId }).lean();
    throw new ErreurSalleAttente(409, "Le ticket a changé ou le statut ne permet pas cette action. Rechargez la file.", "CONFLIT", actuel);
  }
  return maj;
}

export interface AppelDirectInput {
  service: ServiceFile;
  reference?: string;
  codePrestation?: string;
  nomComplet: string;
  IdPatient?: string;
  codeDossier?: string;
  consultationId?: string;
  medecinId?: string;
  medecinNom?: string;
  poste?: string;
}

/**
 * Appel direct depuis une liste métier : retrouve le ticket du jour par
 * `reference` (puis par `codePrestation` non clôturé), le crée sinon,
 * l'oriente vers le service demandé si besoin, puis appelle / rappelle.
 * Réessaie borné en cas de conflit de version concurrent.
 */
export async function appelDirect(
  connection: Connection,
  entrepriseId: string,
  input: AppelDirectInput,
  par: string
) {
  const { Ticket } = getModels(connection);
  const jour = jourCourant();

  for (let tentative = 0; tentative < 3; tentative++) {
    try {
      let ticket: any = null;
      if (input.reference) {
        ticket = await Ticket.findOne({ entrepriseId, jour, reference: input.reference }).lean();
      }
      if (!ticket && input.codePrestation) {
        ticket = await Ticket.findOne({
          entrepriseId,
          jour,
          codePrestation: input.codePrestation,
          statut: { $nin: ["termine", "annule"] },
        }).lean();
      }
      if (!ticket) {
        const creation = await creerTicket(connection, entrepriseId, input, par);
        ticket = creation.ticket;
      } else {
        // Resynchronise le nom affiché/annoncé avec la liste métier (corrige un nom mal saisi à la création).
        const nom = String(input.nomComplet || "").trim().slice(0, 120);
        if (nom && nom !== ticket.nomComplet) {
          await Ticket.updateOne({ _id: ticket._id, entrepriseId }, { $set: { nomComplet: nom } });
          ticket = { ...ticket, nomComplet: nom };
        }
      }
      if (ticket.statut === "annule") {
        throw new ErreurSalleAttente(409, "Ce ticket a été annulé pour aujourd'hui.", "TICKET_ANNULE", ticket);
      }
      if (ticket.serviceCourant !== input.service || ["absent", "termine"].includes(ticket.statut)) {
        ticket = await transitionTicket(connection, entrepriseId, String(ticket._id), {
          action: "orienter",
          version: ticket.version,
          service: input.service,
          medecinId: input.medecinId,
          medecinNom: input.medecinNom,
        }, par);
      }
      if (ticket.statut === "en_attente") {
        ticket = await transitionTicket(connection, entrepriseId, String(ticket._id), {
          action: "appeler",
          version: ticket.version,
          poste: input.poste,
        }, par);
      } else if (ticket.statut === "appele") {
        ticket = await transitionTicket(connection, entrepriseId, String(ticket._id), {
          action: "rappeler",
          version: ticket.version,
          poste: input.poste,
        }, par);
      }
      // en_service : le patient est déjà pris en charge, rien à faire.
      return ticket;
    } catch (e) {
      // Conflit de version concurrent : recharger et réessayer (borné).
      if (e instanceof ErreurSalleAttente && e.status === 409 && e.code === "CONFLIT" && tentative < 2) {
        continue;
      }
      throw e;
    }
  }
  throw new ErreurSalleAttente(409, "Trop de conflits concurrents. Réessayez.", "CONFLIT");
}
