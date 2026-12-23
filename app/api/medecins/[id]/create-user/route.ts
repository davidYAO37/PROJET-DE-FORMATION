import { NextRequest, NextResponse } from 'next/server';
import { withTenant } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';
import { IMedecin } from '@/models/medecin';
import { servicePraticien } from '@/lib/medecin';
import { assurerComptePraticien } from '@/lib/praticienService';

const WRITE_ROLES = ['admin'];
const WRITE_OPTIONS = { actions: ["gestion_utilisateurs"] };

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
  if (!context) return response;

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "ID du médecin requis" }, { status: 400 });
  }

  const Medecin = getTenantModel<IMedecin>(context.connection, 'Medecin');

  try {
    const medecin = await Medecin.findById(id);
    if (!medecin) {
      return NextResponse.json({ error: "Médecin non trouvé" }, { status: 404 });
    }

    const medecinEntrepriseId = medecin.entrepriseId ? String(medecin.entrepriseId) : undefined;
    const connectedEntrepriseId = context.user.entrepriseId ? String(context.user.entrepriseId) : undefined;

    // Sécurité tenant : le médecin doit appartenir au tenant de l'utilisateur connecté
    if (context.user.type !== 'adminsuper' && medecinEntrepriseId && medecinEntrepriseId !== connectedEntrepriseId) {
      return NextResponse.json({ error: "Ce médecin n'appartient pas à votre tenant" }, { status: 403 });
    }

    if (medecin.userId) {
      return NextResponse.json({ error: "Ce médecin a déjà un utilisateur" }, { status: 400 });
    }

    const effectiveEntrepriseId = medecinEntrepriseId || connectedEntrepriseId;
    if (!effectiveEntrepriseId) {
      return NextResponse.json({ error: "Aucune entreprise identifiée" }, { status: 400 });
    }

    const email = medecin.EmailMed ? medecin.EmailMed.trim().toLowerCase() : '';
    if (!email) {
      return NextResponse.json({ error: "Le praticien doit avoir un email pour créer son utilisateur" }, { status: 400 });
    }

    try {
      const resultat = await assurerComptePraticien({
        medecinId: String(id),
        nom: medecin.nom,
        prenoms: medecin.prenoms,
        email,
        service: servicePraticien(medecin.service),
        specialite: medecin.specialite,
        entrepriseId: effectiveEntrepriseId,
      });

      await Medecin.findByIdAndUpdate(id, { userId: resultat.userId });
      const cree = !!resultat.defaultPassword;

      return NextResponse.json({
        message: resultat.message,
        userId: resultat.userId,
        email: resultat.email,
        ...(resultat.defaultPassword ? { defaultPassword: resultat.defaultPassword } : {}),
      }, { status: cree ? 201 : 200 });
    } catch (e: any) {
      if (e?.message?.includes("identifiant existe déjà")) {
        return NextResponse.json({ error: e.message }, { status: 409 });
      }
      throw e;
    }

  } catch (error: any) {
    console.error("Erreur création utilisateur médecin:", error);
    return NextResponse.json({
      error: "Erreur lors de la création de l'utilisateur",
      details: error.message
    }, { status: 500 });
  }
}
