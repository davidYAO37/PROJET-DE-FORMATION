import { NextRequest, NextResponse } from 'next/server';
import { getTenantFilter, withTenant } from '@/lib/withTenant';
import { refuserSiSansCaisseCompta } from "@/lib/caisseComptaAccess";
import {
  caisseSessionsActivees,
  calculerTotauxSession,
  fermerSession,
  getSessionCaisseModel,
  getSessionOuverte,
  ouvrirSession,
  ROLES_FORCE_FERMETURE,
} from '@/lib/sessionCaisseService';

const ROLES = ['admin', 'caisse', 'comptable', 'accueil'];

// GET /api/sessioncaisse          → flag + session ouverte de l'utilisateur (+ totaux live)
// GET /api/sessioncaisse?id=...   → détail d'une session (+ totaux live si ouverte)
// GET /api/sessioncaisse?liste=1&debut=YYYY-MM-DD&fin=YYYY-MM-DD → historique
export async function GET(request: NextRequest) {
  const { context, response } = await withTenant(request, ROLES);
  if (!context) return response;
  const refuse = await refuserSiSansCaisseCompta(context);
  if (refuse) return refuse;
  const SessionCaisse = getSessionCaisseModel(context);

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    const liste = searchParams.get('liste') === '1' || searchParams.get('liste') === 'true';
    const active = await caisseSessionsActivees(context);
    const peutVoirTout =
      ROLES_FORCE_FERMETURE.includes(context.user.type) || context.user.type === 'adminsuper';

    if (id) {
      const session = await SessionCaisse.findOne({ _id: id, ...getTenantFilter(context) }).lean();
      if (!session) {
        return NextResponse.json({ success: false, message: 'Session introuvable' }, { status: 404 });
      }
      if (!peutVoirTout && String(session.userId) !== String(context.user.userId)) {
        return NextResponse.json({ success: false, message: 'Accès interdit' }, { status: 403 });
      }
      const totaux =
        session.statut === 'ouverte'
          ? await calculerTotauxSession(context, session as any)
          : session.totaux;
      return NextResponse.json({ success: true, active, data: session, totaux });
    }

    if (liste) {
      const filtre: any = { ...getTenantFilter(context) };
      if (!peutVoirTout) filtre.userId = context.user.userId;
      const debut = searchParams.get('debut');
      const fin = searchParams.get('fin');
      if (debut && fin) {
        const d = new Date(debut);
        const f = new Date(fin);
        f.setHours(23, 59, 59, 999);
        filtre.dateOuverture = { $gte: d, $lte: f };
      }
      const sessions = await SessionCaisse.find(filtre).sort({ dateOuverture: -1 }).limit(500).lean();
      return NextResponse.json({ success: true, active, data: sessions, count: sessions.length });
    }

    const session = await getSessionOuverte(context);
    const totaux = session ? await calculerTotauxSession(context, session) : null;
    return NextResponse.json({ success: true, active, data: session, totaux });
  } catch (error) {
    console.error('Erreur sessioncaisse GET:', error);
    return NextResponse.json({ success: false, message: 'Erreur serveur' }, { status: 500 });
  }
}

// POST /api/sessioncaisse
// { action: 'ouvrir', fondDeCaisse?, poste? }
// { action: 'fermer', montantCompteEspeces, observation? }
// { action: 'force-fermer', sessionId, montantCompteEspeces?, observation? }  (admin/comptable)
export async function POST(request: NextRequest) {
  const { context, response } = await withTenant(request, ROLES);
  if (!context) return response;
  const refuse = await refuserSiSansCaisseCompta(context);
  if (refuse) return refuse;

  try {
    const body = await request.json();
    const action = body?.action;

    if (action === 'ouvrir') {
      const { session, error } = await ouvrirSession(context, {
        fondDeCaisse: body.fondDeCaisse,
        poste: body.poste,
      });
      if (error) return error;
      return NextResponse.json(
        { success: true, message: 'Session de caisse ouverte', data: session },
        { status: 201 }
      );
    }

    if (action === 'fermer' || action === 'force-fermer') {
      if (action === 'force-fermer' && !ROLES_FORCE_FERMETURE.includes(context.user.type)) {
        return NextResponse.json(
          { success: false, message: 'Réservé aux responsables (admin/comptable).' },
          { status: 403 }
        );
      }
      const { session, totaux, error } = await fermerSession(context, {
        sessionId: action === 'force-fermer' ? body.sessionId : undefined,
        montantCompteEspeces: body.montantCompteEspeces,
        observation: body.observation,
      });
      if (error) return error;
      return NextResponse.json({
        success: true,
        message: 'Session de caisse fermée',
        data: session,
        totaux,
      });
    }

    return NextResponse.json({ success: false, message: 'Action inconnue' }, { status: 400 });
  } catch (error) {
    console.error('Erreur sessioncaisse POST:', error);
    return NextResponse.json({ success: false, message: 'Erreur serveur' }, { status: 500 });
  }
}
