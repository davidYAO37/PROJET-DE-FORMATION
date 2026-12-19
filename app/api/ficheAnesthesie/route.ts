import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import '@/models/ficheAnesthesie';
import { IFicheAnesthesie } from '@/models/ficheAnesthesie';
import { IPatient } from '@/models/patient';
import { ANESTHESIE_TYPES, ANESTHESIE_CLASSES_ASA } from '@/types/documentsMedicaux';
import { withTenant, getTenantFilter } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';

const READ_ROLES = ['admin', 'medecin', 'sagefemme', 'infirmier'];
const WRITE_ROLES = ['admin', 'medecin', 'sagefemme'];

export async function GET(request: NextRequest) {
  const { context, response } = await withTenant(request, READ_ROLES);
  if (!context) return response;
  const patientId = request.nextUrl.searchParams.get('patientId');
  if (!patientId || !mongoose.isValidObjectId(patientId)) return NextResponse.json({ error: 'Patient invalide' }, { status: 400 });
  try {
    const Model = getTenantModel<IFicheAnesthesie>(context.connection, 'FicheAnesthesie');
    const data = await Model.find({ ...getTenantFilter(context), patientId }).sort({ dateActe: -1 }).limit(100);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: 'Impossible de charger les fiches' }, { status: 500 });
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
    if (!(ANESTHESIE_TYPES as readonly string[]).includes(body.typeAnesthesie)) {
      return NextResponse.json({ error: "Type d'anesthésie invalide" }, { status: 400 });
    }
    if (body.classeASA && !(ANESTHESIE_CLASSES_ASA as readonly string[]).includes(body.classeASA)) {
      return NextResponse.json({ error: 'Classe ASA invalide' }, { status: 400 });
    }
    const dateActe = new Date(body.dateActe);
    if (Number.isNaN(dateActe.getTime())) {
      return NextResponse.json({ error: 'Date du geste invalide' }, { status: 400 });
    }
    const fields = ['intervention', 'chirurgien', 'anesthesiste', 'jeune', 'produits', 'monitorage', 'incidents', 'reveilPostOp'] as const;
    const values = Object.fromEntries(fields.map(key => [key, typeof body[key] === 'string' ? body[key].trim() : '']));
    if (!values.intervention || !values.anesthesiste || fields.some(key => values[key].length > 20000)) {
      return NextResponse.json({ error: 'Intervention et anesthésiste obligatoires' }, { status: 400 });
    }
    const filter = getTenantFilter(context);
    const Patient = getTenantModel<IPatient>(context.connection, 'Patient');
    const patient = await Patient.findOne({ ...filter, _id: body.patientId });
    if (!patient) return NextResponse.json({ error: 'Patient introuvable' }, { status: 404 });
    const Model = getTenantModel<IFicheAnesthesie>(context.connection, 'FicheAnesthesie');
    const status = body.statut === 'valide' ? 'valide' : 'brouillon';
    const data = {
      typeAnesthesie: body.typeAnesthesie,
      classeASA: body.classeASA || '',
      dateActe,
      ...values,
      ...(mongoose.isValidObjectId(body.hospitalisationId) ? { hospitalisationId: body.hospitalisationId } : { hospitalisationId: undefined }),
      statut: status,
    };
    if (updating) {
      const saved = await Model.findOneAndUpdate({ ...filter, _id: body._id, patientId: body.patientId, statut: 'brouillon' }, { $set: data }, { new: true, runValidators: true });
      if (!saved) return NextResponse.json({ error: 'Fiche introuvable ou déjà validée (non modifiable)' }, { status: 409 });
      return NextResponse.json({ data: saved });
    }
    const saved = await Model.create({
      ...data, entrepriseId: context.entrepriseId, patientId: patient._id,
      patientNom: patient.Nom, patientPrenoms: patient.Prenoms,
      patientNumeroDossier: patient.Code_dossier,
      patientSexe: patient.sexe, auteurId: context.user.userId,
    });
    return NextResponse.json({ data: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Impossible d’enregistrer la fiche' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) { return save(request, false); }
export async function PUT(request: NextRequest) { return save(request, true); }
