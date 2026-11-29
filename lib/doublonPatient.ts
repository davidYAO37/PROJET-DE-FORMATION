import type { Model } from "mongoose";
import type { TenantDocument } from "@/lib/tenantModels";
import type { IPatient } from "@/models/patient";

type PatientModel = Model<TenantDocument<IPatient>>;

export interface DoublonPatient {
  Code_dossier: string;
  Nom: string;
  Prenoms: string;
  Contact: string;
  Date_naisse: Date | string;
}

function normText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function normTel(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\D/g, "");
}

function jourUtc(value: unknown): string | null {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return null;
}

export function cleDoublonPatient(params: {
  nom?: unknown;
  prenoms?: unknown;
  contact?: unknown;
  dateNaissance?: unknown;
}): string | null {
  const nom = normText(params.nom);
  const prenoms = normText(params.prenoms);
  const tel = normTel(params.contact);
  const jour = jourUtc(params.dateNaissance);

  if (!nom || !prenoms || tel.length < 6 || !jour) return null;
  return `${nom}|${prenoms}|${tel}|${jour}`;
}

export async function trouverDoublonsPatient(params: {
  Patient: PatientModel;
  tenantFilter: Record<string, unknown>;
  nom?: unknown;
  prenoms?: unknown;
  contact?: unknown;
  dateNaissance?: unknown;
}): Promise<DoublonPatient[]> {
  const { Patient, tenantFilter } = params;
  const cle = cleDoublonPatient(params);
  if (!cle) return [];

  const jour = cle.split("|")[3];
  const debut = new Date(`${jour}T00:00:00.000Z`);
  const fin = new Date(debut.getTime() + 24 * 60 * 60 * 1000);

  const candidats = await Patient.find({
    ...tenantFilter,
    Date_naisse: { $gte: debut, $lt: fin },
  })
    .select("Nom Prenoms Contact Code_dossier Date_naisse")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  return candidats
    .filter(
      (p) =>
        cleDoublonPatient({
          nom: p.Nom,
          prenoms: p.Prenoms,
          contact: p.Contact,
          dateNaissance: p.Date_naisse,
        }) === cle
    )
    .map((p) => ({
      Code_dossier: p.Code_dossier,
      Nom: p.Nom,
      Prenoms: p.Prenoms,
      Contact: p.Contact,
      Date_naisse: p.Date_naisse,
    }));
}
