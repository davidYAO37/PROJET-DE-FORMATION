import { NextResponse } from 'next/server';
import { db } from '@/db/mongoConnect';
import { Entreprise } from '@/models/entreprise';
import { User } from '@/models/users.model';
import { getTenantModel } from '@/lib/tenantModels';
import { getTenantFilter, type TenantContext } from '@/lib/withTenant';
import type { ISessionCaisse, ITotalSessionCaisse } from '@/models/sessionCaisse';
import type { IEncaissementCaisse } from '@/models/EncaissementCaisse';
import type { IEncaissementCaisseAnnule } from '@/models/EncaissementCaisseAnnule';
import type { IConsultation } from '@/models/consultation';
import type { IFacturation } from '@/models/Facturation';
import type { ICaisse } from '@/models/caisse';
import type { IComptePatient } from '@/models/ComptePatient';
import { filtreConsultationFenetre, filtreFacturationLarge, instantFacturation } from '@/lib/caisseDates';

// Rôles pouvant forcer la fermeture de la session d'un tiers
export const ROLES_FORCE_FERMETURE = ['admin', 'comptable', 'adminsuper'];

export function getSessionCaisseModel(context: TenantContext) {
  return getTenantModel<ISessionCaisse>(context.connection, 'SessionCaisse');
}

/** Le flag entreprise : sessions obligatoires avant tout encaissement. */
export async function caisseSessionsActivees(context: TenantContext): Promise<boolean> {
  if (!context.entrepriseId) return false;
  await db();
  const entreprise = await Entreprise.findById(context.entrepriseId)
    .select('caisseSessions')
    .lean();
  return entreprise?.caisseSessions === true;
}

/** Nom affiché de l'utilisateur courant, lu en base (même format que nom_utilisateur). */
export async function nomCaissierServeur(context: TenantContext): Promise<string> {
  await db();
  const user = await User.findById(context.user.userId).select('nom prenom').lean();
  const nom = `${user?.nom || ''} ${user?.prenom || ''}`.trim();
  return nom || context.user.email || 'Utilisateur';
}

export async function getSessionOuverte(context: TenantContext, userId?: string) {
  const SessionCaisse = getSessionCaisseModel(context);
  return SessionCaisse.findOne({
    userId: userId || context.user.userId,
    statut: 'ouverte',
    ...getTenantFilter(context),
  });
}

/**
 * Garde à appeler dans les routes qui enregistrent de l'argent.
 * Renvoie { session, error } : si `error` est présent, la route doit le retourner.
 * `session` est null quand le flag entreprise est désactivé (aucune obligation)
 * ou pour l'adminsuper (toujours exempté).
 */
export async function requireSessionCaisse(context: TenantContext): Promise<{
  session: ISessionCaisse | null;
  error?: NextResponse;
}> {
  if (context.user.type === 'adminsuper') return { session: null };
  if (!(await caisseSessionsActivees(context))) return { session: null };
  const session = await getSessionOuverte(context);
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        {
          success: false,
          code: 'SESSION_CAISSE_REQUISE',
          message: 'Aucune session de caisse ouverte. Ouvrez votre caisse avant d\'encaisser.',
        },
        { status: 409 }
      ),
    };
  }
  return { session };
}

function echapperRegExp(valeur: string): string {
  return valeur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Correspondance insensible à la casse sur le nom complet de la caissière,
 * tolérante aux espaces multiples ou en bord de champ (« KOUASSI  Marie »).
 */
function filtreNom(nom: string) {
  const tokens = nom.trim().split(/\s+/).filter(Boolean).map(echapperRegExp);
  return new RegExp(`^\\s*${tokens.join('\\s+')}\\s*$`, 'i');
}

/** Compare deux noms affichés en tolérant casse et espaces multiples/bords. */
export function nomsEgaux(a?: string, b?: string): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  return filtreNom(a).test(b);
}

/** Un mode de paiement est « espèces » s'il commence par esp (Espèce, Espèces, ESPECE…). */
export function estModeEspeces(mode?: string): boolean {
  return /^esp/i.test((mode || '').trim());
}

function dansFenetre(date: Date | undefined, debut: Date, fin: Date): boolean {
  if (!date) return false;
  const t = new Date(date).getTime();
  return t >= debut.getTime() && t <= fin.getTime();
}

/** Reconstitue un Date à partir de dAteC + HeureC ("HH:mm") du journal Caisse. */
function dateHeureJournal(dAteC: Date | undefined, heureC?: string): Date | null {
  if (!dAteC) return null;
  const d = new Date(dAteC);
  const m = /^(\d{1,2}):(\d{2})/.exec((heureC || '').trim());
  if (m) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  else d.setHours(12, 0, 0, 0); // heure inconnue : milieu de journée
  return d;
}

/**
 * Recalcule les totaux d'une session sur sa fenêtre
 * [dateOuverture ; dateFermeture ou maintenant], attribués à `caissiere`.
 * Même logique d'agrégation que le point de caisse (EncaissementCaisse +
 * Consultation + Facturation), plus les cautions (ComptePatient) et le
 * journal manuel de caisse (Caisse : bons d'entrée/sortie).
 */
export async function calculerTotauxSession(
  context: TenantContext,
  session: ISessionCaisse
): Promise<ITotalSessionCaisse> {
  const tenantFilter = getTenantFilter(context);
  const debut = new Date(session.dateOuverture || new Date());
  const fin =
    session.statut === 'fermee' && session.dateFermeture
      ? new Date(session.dateFermeture)
      : new Date();
  const nom = session.caissiere || '';
  if (!nom) return {};

  const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, 'EncaissementCaisse');
  const EncaissementCaisseAnnule = getTenantModel<IEncaissementCaisseAnnule>(context.connection, 'EncaissementCaisseAnnule');
  const Consultation = getTenantModel<IConsultation>(context.connection, 'Consultation');
  const Facturation = getTenantModel<IFacturation>(context.connection, 'Facturation');
  const Caisse = getTenantModel<ICaisse>(context.connection, 'Caisse');
  const ComptePatient = getTenantModel<IComptePatient>(context.connection, 'ComptePatient');

  const fenetre = { $gte: debut, $lte: fin };
  const jourDebut = new Date(debut);
  jourDebut.setHours(0, 0, 0, 0);
  const jourFin = new Date(fin);
  jourFin.setHours(23, 59, 59, 999);

  const regexNom = filtreNom(nom);
  const sessionId = String(session._id);

  const [encaissements, encaissementsAnnules, consultations, facturations, journal, cautions] = await Promise.all([
    EncaissementCaisse.find({
      Utilisateur: regexNom,
      DateEncaissement: fenetre,
      ...tenantFilter,
    }).lean(),
    // Encaissements annulés : l'archive sert à la fois à compter la recette
    // d'origine (Utilisateur + DateEncaissement dans la fenêtre) et la sortie
    // physique du remboursement (AnnulerPar/sessionCaisseId + Annulerle).
    EncaissementCaisseAnnule.find({
      typeAnnulation: 'Encaissement',
      $or: [
        { Utilisateur: regexNom, DateEncaissement: fenetre },
        { AnnulerPar: regexNom, Annulerle: fenetre },
        { sessionCaisseId: sessionId, Annulerle: fenetre },
      ],
      ...tenantFilter,
    }).lean(),
    Consultation.find({
      Caissiere: filtreNom(nom),
      ...filtreConsultationFenetre(debut, fin),
      ...tenantFilter,
    }).lean(),
    // Fenêtre élargie aux jours UTC : les ventes pharmacie stockent une date
    // seule (minuit pile), l'instant exact est tranché en JS juste après.
    Facturation.find({
      SaisiPar: filtreNom(nom),
      ...filtreFacturationLarge(debut, fin),
      ...tenantFilter,
    }).lean(),
    Caisse.find({
      AjouterParC: filtreNom(nom),
      dAteC: { $gte: jourDebut, $lte: jourFin },
      annule: { $ne: true },
      ...tenantFilter,
    }).lean(),
    ComptePatient.find({
      RecuPar: filtreNom(nom),
      DateAjout: fenetre,
      ...tenantFilter,
    }).lean(),
  ]);

  const parModeMap = new Map<string, number>();
  const ajouter = (mode: string | undefined, montant: number) => {
    if (!montant) return;
    const cle = (mode || 'Non précisé').trim() || 'Non précisé';
    parModeMap.set(cle, (parModeMap.get(cle) || 0) + montant);
  };

  let nbMouvements = 0;
  for (const e of encaissements) {
    ajouter(e.Modepaiement, Number(e.Montantencaisse) || 0);
    nbMouvements++;
  }
  for (const a of encaissementsAnnules) {
    const montant = Number(a.Montantencaisse) || 0;
    const estEncaisseur = !!a.Utilisateur && regexNom.test(a.Utilisateur);
    const estRembourseur = a.sessionCaisseId
      ? a.sessionCaisseId === sessionId
      : !!a.AnnulerPar && regexNom.test(a.AnnulerPar);
    // Recette d'origine : le doc a quitté EncaissementCaisse mais l'argent a
    // bien été encaissé pendant la session → le recompter depuis l'archive.
    if (estEncaisseur && dansFenetre(a.DateEncaissement, debut, fin)) {
      ajouter(a.Modepaiement, montant);
      nbMouvements++;
    }
    // Remboursement : sortie physique payée par le tiroir de cette session,
    // y compris si l'encaissement datait d'une session précédente.
    if (estRembourseur && dansFenetre(a.Annulerle, debut, fin)) {
      ajouter(a.Modepaiement, -montant);
      nbMouvements++;
    }
  }
  for (const c of consultations) {
    ajouter(c.Modepaiement, Number(c.Montantencaisse) || 0);
    if (Number(c.Montantencaisse) > 0) nbMouvements++;
  }
  for (const f of facturations) {
    if (!dansFenetre(instantFacturation(f) ?? undefined, debut, fin)) continue;
    ajouter(f.Modepaiement, Number(f.MontantRecu) || 0);
    if (Number(f.MontantRecu) > 0) nbMouvements++;
  }
  // Cautions : Paiement = entrée d'espèces, Remboursement = sortie (montant déjà négatif en base)
  let cautionsNettes = 0;
  for (const c of cautions) {
    const montant = Number(c.MontantClient) || 0;
    ajouter(c.ModePaiement, montant);
    cautionsNettes += montant;
    nbMouvements++;
  }

  let entreesJournal = 0;
  let sortiesJournal = 0;
  for (const op of journal) {
    const dt = dateHeureJournal(op.dAteC, op.HeureC);
    if (!dt || !dansFenetre(dt, debut, fin)) continue;
    const montant = Number(op.MOntantC) || 0;
    if ((op.typeC || '').includes('Entrée')) entreesJournal += montant;
    else if ((op.typeC || '').includes('Sortie')) sortiesJournal += montant;
    nbMouvements++;
  }

  const parMode = [...parModeMap.entries()]
    .map(([mode, montant]) => ({ mode, montant }))
    .sort((a, b) => a.mode.localeCompare(b.mode));
  const totalEncaisse = parMode.reduce((s, m) => s + m.montant, 0);
  const especesEncaissees = parMode
    .filter((m) => estModeEspeces(m.mode))
    .reduce((s, m) => s + m.montant, 0);

  return {
    parMode,
    totalEncaisse,
    especesEncaissees,
    cautionsNettes,
    entreesJournal,
    sortiesJournal,
    especesTheorique:
      (Number(session.fondDeCaisse) || 0) + especesEncaissees + entreesJournal - sortiesJournal,
    nbMouvements,
  };
}

export async function ouvrirSession(
  context: TenantContext,
  params: { fondDeCaisse?: number; poste?: string }
): Promise<{ session?: ISessionCaisse; error?: NextResponse }> {
  const SessionCaisse = getSessionCaisseModel(context);
  if (!(await caisseSessionsActivees(context))) {
    return {
      error: NextResponse.json(
        {
          success: false,
          code: 'SESSIONS_DESACTIVEES',
          message: 'Les sessions de caisse ne sont pas activées pour cette entreprise.',
        },
        { status: 403 }
      ),
    };
  }
  const existante = await getSessionOuverte(context);
  if (existante) {
    return {
      error: NextResponse.json(
        {
          success: false,
          code: 'SESSION_DEJA_OUVERTE',
          message: 'Une session de caisse est déjà ouverte pour votre compte.',
          data: existante,
        },
        { status: 409 }
      ),
    };
  }

  const session = await SessionCaisse.create({
    userId: context.user.userId,
    caissiere: await nomCaissierServeur(context),
    poste: (params.poste || '').trim(),
    fondDeCaisse: Math.max(0, Number(params.fondDeCaisse) || 0),
    dateOuverture: new Date(),
    statut: 'ouverte',
    entrepriseId: context.entrepriseId,
  });
  return { session };
}

export async function fermerSession(
  context: TenantContext,
  params: {
    sessionId?: string;
    montantCompteEspeces?: number | null;
    observation?: string;
  }
): Promise<{ session?: ISessionCaisse; totaux?: ITotalSessionCaisse; error?: NextResponse }> {
  const SessionCaisse = getSessionCaisseModel(context);
  const tenantFilter = getTenantFilter(context);

  const session = params.sessionId
    ? await SessionCaisse.findOne({ _id: params.sessionId, statut: 'ouverte', ...tenantFilter })
    : await getSessionOuverte(context);
  if (!session) {
    return {
      error: NextResponse.json(
        { success: false, code: 'SESSION_INTROUVABLE', message: 'Aucune session ouverte trouvée.' },
        { status: 404 }
      ),
    };
  }

  // Fermeture forcée : réservée aux responsables, sur la session d'un tiers
  const estProprietaire = String(session.userId) === String(context.user.userId);
  const forcee = !estProprietaire;
  if (forcee && !ROLES_FORCE_FERMETURE.includes(context.user.type)) {
    return {
      error: NextResponse.json(
        {
          success: false,
          code: 'FERMETURE_INTERDITE',
          message: 'Seul un responsable (admin/comptable) peut fermer la session d\'un tiers.',
        },
        { status: 403 }
      ),
    };
  }

  const montantCompte =
    params.montantCompteEspeces === undefined || params.montantCompteEspeces === null
      ? undefined
      : Number(params.montantCompteEspeces);
  if (montantCompte !== undefined && (Number.isNaN(montantCompte) || montantCompte < 0)) {
    return {
      error: NextResponse.json(
        { success: false, message: 'Le montant compté doit être un nombre positif.' },
        { status: 400 }
      ),
    };
  }
  // Fermeture normale : le comptage physique est obligatoire
  if (!forcee && montantCompte === undefined) {
    return {
      error: NextResponse.json(
        { success: false, message: 'Le comptage des espèces est obligatoire pour fermer la caisse.' },
        { status: 400 }
      ),
    };
  }

  const totaux = await calculerTotauxSession(context, session);
  const ecart =
    montantCompte !== undefined ? montantCompte - (totaux.especesTheorique || 0) : undefined;
  const observation = (params.observation || '').trim();
  if (ecart !== undefined && ecart !== 0 && !observation) {
    return {
      error: NextResponse.json(
        {
          success: false,
          code: 'OBSERVATION_REQUISE',
          message: 'Un écart de caisse a été détecté : une observation est obligatoire.',
          data: { ecart, especesTheorique: totaux.especesTheorique },
        },
        { status: 400 }
      ),
    };
  }

  session.statut = 'fermee';
  session.dateFermeture = new Date();
  session.fermeePar = await nomCaissierServeur(context);
  session.fermeeParId = context.user.userId;
  session.forcee = forcee;
  session.totaux = totaux;
  session.montantCompteEspeces = montantCompte;
  session.ecart = ecart;
  session.observation = observation || session.observation;
  await session.save();

  return { session, totaux };
}
