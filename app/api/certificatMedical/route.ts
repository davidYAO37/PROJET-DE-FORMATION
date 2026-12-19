import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import '@/models/certificatMedical';
import { ICertificatMedical } from '@/models/certificatMedical';
import { IPatient } from '@/models/patient';
import { CERTIFICAT_TYPES } from '@/types/documentsMedicaux';
import { withTenant, getTenantFilter } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';

const READ_ROLES = ['admin', 'medecin', 'sagefemme', 'accueil'];
const WRITE_ROLES = ['admin', 'medecin', 'sagefemme'];

export async function GET(request: NextRequest) {
  const { context, response } = await withTenant(request, READ_ROLES);
  if (!context) return response;
  const patientId = request.nextUrl.searchParams.get('patientId');
  if (!patientId || !mongoose.isValidObjectId(patientId)) return NextResponse.json({ error: 'Patient invalide' }, { status: 400 });
  try {
    const Model = getTenantModel<ICertificatMedical>(context.connection, 'CertificatMedical');
    const data = await Model.find({ ...getTenantFilter(context), patientId }).sort({ createdAt: -1 }).limit(100);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: 'Impossible de charger les certificats' }, { status: 500 });
  }
}

async function save(request: NextRequest, updating: boolean) {
  const { context, response } = await withTenant(request, WRITE_ROLES);
  if (!context) return response;
  try {
    const body = await request.json();
    if (!mongoose.isValidObjectId(body.patientId) || (updating && !mongoose.isValidObjectId(body._id))) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    if (!(CERTIFICAT_TYPES as readonly string[]).includes(body.typeCertificat)) {
      return NextResponse.json({ error: 'Type de certificat invalide' }, { status: 400 });
    }
    const fields = ['corps', 'medecin', 'numeroOrdre', 'lieuEtablissement'] as const;
    const values = Object.fromEntries(fields.map(key => [key, typeof body[key] === 'string' ? body[key].trim() : '']));
    if (['corps', 'medecin', 'lieuEtablissement'].some(key => !values[key]) || fields.some(key => values[key].length > 20000)) {
      return NextResponse.json({ error: 'Renseignez tous les champs obligatoires (20 000 caractères maximum)' }, { status: 400 });
    }
    const filter = getTenantFilter(context);
    const Patient = getTenantModel<IPatient>(context.connection, 'Patient');
    const patient = await Patient.findOne({ ...filter, _id: body.patientId });
    if (!patient) return NextResponse.json({ error: 'Patient introuvable' }, { status: 404 });
    const Model = getTenantModel<ICertificatMedical>(context.connection, 'CertificatMedical');
    const status = body.statut === 'valide' ? 'valide' : 'brouillon';
    const data = {
      typeCertificat: body.typeCertificat,
      ...values,
      ...(mongoose.isValidObjectId(body.grossesseId) ? { grossesseId: body.grossesseId } : { grossesseId: undefined }),
      ...(mongoose.isValidObjectId(body.accouchementId) ? { accouchementId: body.accouchementId } : { accouchementId: undefined }),
      ...(mongoose.isValidObjectId(body.hospitalisationId) ? { hospitalisationId: body.hospitalisationId } : { hospitalisationId: undefined }),
      statut: status,
      ...(status === 'valide' ? { validePar: context.user.userId, dateValidation: new Date() } : {}),
    };
    if (updating) {
      const saved = await Model.findOneAndUpdate({ ...filter, _id: body._id, patientId: body.patientId, statut: 'brouillon' }, { $set: data }, { new: true, runValidators: true });
      if (!saved) return NextResponse.json({ error: 'Certificat introuvable ou déjà validé (non modifiable)' }, { status: 409 });
      return NextResponse.json({ data: saved });
    }
    const saved = await Model.create({
      ...data, entrepriseId: context.entrepriseId, patientId: patient._id,
      patientNom: patient.Nom, patientPrenoms: patient.Prenoms,
      patientNumeroDossier: patient.Code_dossier, patientDateNaissance: patient.Date_naisse,
      patientSexe: patient.sexe, auteurId: context.user.userId,
    });
    return NextResponse.json({ data: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Impossible d’enregistrer le certificat' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) { return save(request, false); }
export async function PUT(request: NextRequest) { return save(request, true); }
