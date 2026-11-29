import type { Model } from "mongoose";
import type { TenantDocument } from "@/lib/tenantModels";
import type { IPatient } from "@/models/patient";
import type { ICompteur } from "@/models/compteur";

const SCOPE_CODE_DOSSIER = "PATIENT";
const REGEX_CODE_NUMERIQUE = /^P[A-Z]{0,3}\d{1,6}$/;

type PatientModel = Model<TenantDocument<IPatient>>;
type CompteurModel = Model<TenantDocument<ICompteur>>;

function initiale(value?: string): string {
  if (!value) return "X";
  const clean = value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase();
  const match = clean.match(/[A-Z]/);
  return match ? match[0] : "X";
}

export function formaterCodeDossier(seq: number, nom?: string, prenoms?: string): string {
  return `P${initiale(nom)}${initiale(prenoms)}${String(seq).padStart(3, "0")}`;
}

async function seedInitial(
  Patient: PatientModel,
  tenantFilter: Record<string, unknown>
): Promise<number> {
  const [nbPatients, agg] = await Promise.all([
    Patient.countDocuments(tenantFilter),
    Patient.aggregate([
      { $match: { ...tenantFilter, Code_dossier: REGEX_CODE_NUMERIQUE } },
      {
        $project: {
          seq: {
            $let: {
              vars: {
                found: { $regexFind: { input: "$Code_dossier", regex: "^P[A-Z]{0,3}(\\d{1,6})$" } },
              },
              in: {
                $convert: {
                  input: { $arrayElemAt: ["$$found.captures", 0] },
                  to: "int",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
        },
      },
      { $group: { _id: null, max: { $max: "$seq" } } },
    ]),
  ]);
  const maxSeq = agg[0]?.max ?? 0;
  return Math.max(nbPatients, maxSeq);
}

export async function genererCodeDossierPatient(params: {
  Patient: PatientModel;
  Compteur: CompteurModel;
  tenantFilter: Record<string, unknown>;
  tenantId: string;
  nom?: string;
  prenoms?: string;
}): Promise<string> {
  const { Patient, Compteur, tenantFilter, tenantId, nom, prenoms } = params;
  const filter = { tenantId, scope: SCOPE_CODE_DOSSIER };

  const exists = await Compteur.findOne(filter).select("_id").lean();
  if (!exists) {
    const seed = await seedInitial(Patient, tenantFilter);
    await Compteur.updateOne(
      filter,
      { $setOnInsert: { tenantId, scope: SCOPE_CODE_DOSSIER, seq: seed } },
      { upsert: true }
    );
  }

  const counter = await Compteur.findOneAndUpdate(
    filter,
    { $inc: { seq: 1 } },
    { new: true }
  );
  return formaterCodeDossier(counter?.seq ?? 1, nom, prenoms);
}
