import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import '@/models/consentementMedical';
import { IConsentementMedical } from '@/models/consentementMedical';
import { IPatient } from '@/models/patient';
import { CONSENTEMENT_TYPES } from '@/types/documentsMedicaux';
import { withTenant, getTenantFilter } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';

const READ_ROLES = ['admin', 'medecin', 'sagefemme', 'infirmier', 'accueil'];
const WRITE_ROLES = ['admin', 'medecin', 'sagefemme'];

export async function GET(request: NextRequest) {
  const { context, response } = await withTenant(request, READ_ROLES);
  if (!context) return response;
  const patientId = request.nextUrl.searchParams.get('patientId');
  if (!patientId || !mongoose.isValidObjectId(patientId)) return NextResponse.json({ error: 'Patient invalide' }, { status: 400 });
  try {
    const Model = getTenantModel<IConsentementMedical>(context.connection, 'ConsentementMedical');
    const data = await Model.find({ ...getTenantFilter(context), patientId }).sort({ createdAt: -1 }).limit(100);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: 'Impossible de charger les consentements' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { context, response } = await withTenant(request, WRITE_ROLES);
  if (!context) return response;
  try {
    const body = await request.json();
    if (!mongoose.isValidObjectId(body.patientId)) {
      return NextResponse.json({ error: 'Patient invalide' }, { status: 400 });
    }
    if (!(CONSENTEMENT_TYPES as readonly string[]).includes(body.typeConsentement)) {
      return NextResponse.json({ error: 'Type de consentement invalide' }, { status: 400 });
    }
    const fields = ['acte', 'risques', 'consentantNom', 'consentantLien', 'praticien'] as const;
    const values = Object.fromEntries(fields.map(key => [key, typeof body[key] === 'string' ? body[key].trim() : '']));
    if (!values.acte || !values.praticien || fields.some(key => values[key].length > 20000)) {
      return NextResponse.json({ error: 'Acte et praticien obligatoires' }, { status: 400 });
    }
    const filter = getTenantFilter(context);
    const Patient = getTenantModel<IPatient>(context.connection, 'Patient');
    const patient = await Patient.findOne({ ...filter, _id: body.patientId });
    if (!patient) return NextResponse.json({ error: 'Patient introuvable' }, { status: 404 });
    const Model = getTenantModel<IConsentementMedical>(context.connection, 'ConsentementMedical');
    const saved = await Model.create({
      typeConsentement: body.typeConsentement,
      ...values,
      entrepriseId: context.entrepriseId, patientId: patient._id,
      patientNom: patient.Nom, patientPrenoms: patient.Prenoms,
      patientNumeroDossier: patient.Code_dossier, patientDateNaissance: patient.Date_naisse,
      patientSexe: patient.sexe, auteurId: context.user.userId,
      statut: body.statut === 'brouillon' ? 'brouillon' : 'valide',
    });
    return NextResponse.json({ data: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Impossible d’enregistrer le consentement' }, { status: 500 });
  }
}
