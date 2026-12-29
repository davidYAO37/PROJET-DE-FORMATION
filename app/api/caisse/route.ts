import { NextRequest, NextResponse } from 'next/server';
import { getTenantFilter, withTenant } from '@/lib/withTenant';
import { refuserSiSansCaisseCompta } from "@/lib/caisseComptaAccess";
import { hasActionPermission } from "@/lib/permissions";
import { db } from "@/db/mongoConnect";
import { User } from "@/models/users.model";
import { getTenantModel } from '@/lib/tenantModels';
import { ICaisse } from '@/models/caisse';
import {
  getSessionCaisseModel,
  nomCaissierServeur,
  nomsEgaux,
  requireSessionCaisse,
  ROLES_FORCE_FERMETURE,
} from '@/lib/sessionCaisseService';

const ROLES = ['admin', 'medecin', 'accueil', 'infirmier', 'caisse', 'comptable'];

export async function GET(request: NextRequest) {
  const { context, response } = await withTenant(request, ROLES);
  if (!context) return response;
  const refuse = await refuserSiSansCaisseCompta(context);
  if (refuse) return refuse;
  const caisse = getTenantModel<ICaisse>(context.connection, 'Caisse');

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    const tenantFilter = getTenantFilter(context);
    const dateDebut = searchParams.get('dateDebut') || '';
    const dateFin = searchParams.get('dateFin') || '';
    const typeC = searchParams.get('typeC') || '';

    if (id) {
      const doc = await caisse.findOne({ _id: id, ...tenantFilter }).lean();
      if (!doc) return NextResponse.json({ success: false, message: 'Introuvable' }, { status: 404 });
      return NextResponse.json({ success: true, data: doc });
    }

    const filtre: any = { ...tenantFilter };
    // Les bons annulés sont conservés en base (audit) mais masqués par défaut
    if (searchParams.get('inclureAnnules') !== '1') filtre.annule = { $ne: true };
    if (typeC) filtre.typeC = typeC;
    if (dateDebut && dateFin) {
      const debut = new Date(dateDebut);
      const fin = new Date(dateFin);
      fin.setHours(23, 59, 59, 999);
      filtre.dAteC = { $gte: debut, $lte: fin };
    }

    const docs = await caisse.find(filtre).sort({ dAteC: -1, HeureC: -1 }).lean();
    return NextResponse.json({ success: true, data: docs, count: docs.length });
  } catch (error) {
    console.error('Erreur caisse GET:', error);
    return NextResponse.json({ success: false, message: 'Erreur serveur' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { context, response } = await withTenant(request, ROLES);
  if (!context) return response;
  const refuse = await refuserSiSansCaisseCompta(context);
  if (refuse) return refuse;
  const caisse = getTenantModel<ICaisse>(context.connection, 'Caisse');
  const tenantFilter = getTenantFilter(context);

  // Écriture (création / modification / annulation d'un bon) : action
  // "caisse_operations" requise. Le rôle ne suffit plus — une caissière peut
  // recevoir ce droit par utilisateur (permissions personnalisées), un
  // médecin/infirmier ne l'a pas par défaut.
  await db();
  const dbUser = await User.findById(context.userObjectId)
    .select("type permissions")
    .lean();
  if (!dbUser || !hasActionPermission(dbUser, "caisse_operations")) {
    return NextResponse.json(
      { success: false, code: "CAISSE_OPERATIONS_REQUISE", message: "Droit « Opérations de caisse » requis." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'creer') {
      // Sessions de caisse : un bon d'entrée/sortie est un mouvement d'espèces
      const { session, error: sessionError } = await requireSessionCaisse(context);
      if (sessionError) return sessionError;

      const {
        typeC, Operation, MOtif, MOntantC,
        dAteC, HeureC, NomPrenoms, Contact, serviceC,
        FonctionC,
      } = body;

      const doc = new caisse({
        typeC,
        Operation,
        MOtif,
        MOntantC: Number(MOntantC) || 0,
        dAteC: dAteC ? new Date(dAteC) : new Date(),
        HeureC,
        NomPrenoms,
        Contact,
        serviceC,
        AjouterParC: session?.caissiere || (await nomCaissierServeur(context)),
        FonctionC,
        sessionCaisseId: session?._id ? String(session._id) : undefined,
        entrepriseId: context.entrepriseId,
      });

      await doc.save();
      return NextResponse.json({ success: true, message: 'Enregistrement créé', data: doc });
    }

    if (action === 'modifier' || action === 'supprimer') {
      const { id } = body;
      const bon = await caisse.findOne({ _id: id, ...tenantFilter });
      if (!bon || bon.annule) {
        return NextResponse.json({ success: false, message: 'Introuvable' }, { status: 404 });
      }

      // Responsables (admin/comptable/adminsuper) : peuvent corriger tout bon,
      // y compris ceux des sessions clôturées. Les autres utilisateurs :
      // session ouverte exigée (flag actif) + uniquement leurs propres bons
      // + bon gelé s'il appartient à une session fermée.
      const estResponsable = ROLES_FORCE_FERMETURE.includes(context.user.type);
      const nomServeur = await nomCaissierServeur(context);
      if (!estResponsable) {
        const { error: sessionError } = await requireSessionCaisse(context);
        if (sessionError) return sessionError;
        if (!nomsEgaux(bon.AjouterParC, nomServeur)) {
          return NextResponse.json(
            {
              success: false,
              code: 'BON_NON_AUTORISE',
              message: 'Vous ne pouvez agir que sur vos propres bons.',
            },
            { status: 403 }
          );
        }
        if (bon.sessionCaisseId) {
          const SessionCaisse = getSessionCaisseModel(context);
          const liee = await SessionCaisse.findById(bon.sessionCaisseId).select('statut').lean();
          if (liee?.statut === 'fermee') {
            return NextResponse.json(
              {
                success: false,
                code: 'BON_SESSION_FERMEE',
                message: 'Ce bon appartient à une session clôturée : seul un responsable peut le corriger.',
              },
              { status: 409 }
            );
          }
        }
      }

      if (action === 'modifier') {
        const {
          typeC, Operation, MOtif, MOntantC,
          dAteC, HeureC, NomPrenoms, Contact, serviceC, FonctionC,
        } = body;

        bon.typeC = typeC;
        bon.Operation = Operation;
        bon.MOtif = MOtif;
        bon.MOntantC = Number(MOntantC) || 0;
        if (dAteC) bon.dAteC = new Date(dAteC);
        bon.HeureC = HeureC;
        bon.NomPrenoms = NomPrenoms;
        bon.Contact = Contact;
        bon.serviceC = serviceC;
        bon.FonctionC = FonctionC;
        bon.MODifieParC = nomServeur;
        bon.MODifLe = new Date();
        await bon.save();
        return NextResponse.json({ success: true, message: 'Modifié', data: bon });
      }

      // Suppression = annulation tracée : le bon reste en base pour l'audit
      bon.annule = true;
      bon.annulePar = nomServeur;
      bon.annuleLe = new Date();
      await bon.save();
      return NextResponse.json({ success: true, message: 'Bon annulé' });
    }

    return NextResponse.json({ success: false, message: 'Action inconnue' }, { status: 400 });
  } catch (error) {
    console.error('Erreur caisse POST:', error);
    return NextResponse.json({ success: false, message: 'Erreur serveur' }, { status: 500 });
  }
}
