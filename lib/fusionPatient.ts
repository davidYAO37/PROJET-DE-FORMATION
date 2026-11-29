import type { Connection } from "mongoose";
import mongoose from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";

type RegleFusion = {
  model: string;
  champ: string;
  type: "objectId" | "string";
};

const REGLES: RegleFusion[] = [
  // --- Références ObjectId → _id du patient conservé ---
  { model: "Consultation", champ: "IdPatient", type: "objectId" },
  { model: "LignePrestation", champ: "IdPatient", type: "objectId" },
  { model: "ExamenHospitalisation", champ: "IdPatient", type: "objectId" },
  { model: "Facturation", champ: "IdPatient", type: "objectId" },
  { model: "RendezVous", champ: "IdPatient", type: "objectId" },
  { model: "Prescription", champ: "IdPatient", type: "objectId" },
  { model: "SortieStock", champ: "Patient", type: "objectId" },
  { model: "ObservationHospit", champ: "Patient", type: "objectId" },
  { model: "AvisHospit", champ: "IDPARTIENT", type: "objectId" },
  { model: "Lit", champ: "patientId", type: "objectId" },
  { model: "ComptePatient", champ: "IDPARTIENT", type: "objectId" },
  { model: "FeuilleSoins", champ: "Patient", type: "objectId" },
  { model: "ArretTravail", champ: "patientId", type: "objectId" },
  { model: "CertificatDeces", champ: "patientId", type: "objectId" },
  { model: "DocumentPatient", champ: "patient", type: "objectId" },
  { model: "DocumentFichePatient", champ: "Patient", type: "objectId" },
  { model: "EncaissementCaisseAnnule", champ: "PatientRef", type: "objectId" },
  { model: "ConstanteHospitalisation", champ: "patientId", type: "objectId" },
  { model: "SoinHospitalisation", champ: "patientId", type: "objectId" },
  { model: "PrescriptionHospitalisation", champ: "patientId", type: "objectId" },
  { model: "MouvementHospitalisation", champ: "patientId", type: "objectId" },
  { model: "FactureHospitalisation", champ: "patientId", type: "objectId" },
  { model: "EvolutionMedicaleHospitalisation", champ: "patientId", type: "objectId" },
  { model: "DocumentHospitalisation", champ: "patientId", type: "objectId" },

  // --- Champs string : double passe (code dossier OU id sous forme string) ---
  { model: "Consultation", champ: "PatientP", type: "string" },
  { model: "Consultation", champ: "Code_dossier", type: "string" },
  { model: "Facturation", champ: "PatientP", type: "string" },
  { model: "Facturation", champ: "Code_dossier", type: "string" },
  { model: "ExamenHospitalisation", champ: "Code_dossier", type: "string" },
  { model: "LignePrestation", champ: "Code_dossier", type: "string" },
  { model: "ObservationHospit", champ: "Code_dossier", type: "string" },
  { model: "FeuilleSoins", champ: "Code_dossier", type: "string" },
  { model: "Prescription", champ: "PatientP", type: "string" },
  { model: "NfsTraitement", champ: "PatientP", type: "string" },
  { model: "NfsTraitement", champ: "Patient_numDossier", type: "string" },
  { model: "EncaissementCaisse", champ: "IdPatient", type: "string" },
  { model: "PatientPrescription", champ: "IdPatient", type: "string" },
  { model: "DocumentPatient", champ: "idPatient", type: "string" },
  { model: "DocumentFichePatient", champ: "PatientP", type: "string" },
  { model: "RapportHospitalisation", champ: "patientId", type: "string" },
  { model: "CompteRenduOperatoire", champ: "patientId", type: "string" },
];

export interface ResultatFusion {
  transferts: Record<string, number>;
  erreurs: string[];
}

export async function fusionnerPatients(params: {
  connection: Connection;
  tenantFilter: Record<string, unknown>;
  sourceId: string;
  cibleId: string;
  sourceCode: string;
  cibleCode: string;
}): Promise<ResultatFusion> {
  const { connection, tenantFilter, sourceId, cibleId, sourceCode, cibleCode } = params;
  const sourceObjectId = new mongoose.Types.ObjectId(sourceId);
  const cibleObjectId = new mongoose.Types.ObjectId(cibleId);
  const transferts: Record<string, number> = {};
  const erreurs: string[] = [];

  for (const regle of REGLES) {
    const cle = `${regle.model}.${regle.champ}`;
    try {
      const Model = getTenantModel<any>(connection, regle.model);

      if (regle.type === "objectId") {
        const res = await Model.updateMany(
          { [regle.champ]: sourceObjectId, ...tenantFilter },
          { $set: { [regle.champ]: cibleObjectId } }
        );
        if (res.modifiedCount > 0) transferts[cle] = res.modifiedCount;
      } else {
        const resCode = await Model.updateMany(
          { [regle.champ]: sourceCode, ...tenantFilter },
          { $set: { [regle.champ]: cibleCode } }
        );
        const resId = await Model.updateMany(
          { [regle.champ]: sourceId, ...tenantFilter },
          { $set: { [regle.champ]: cibleId } }
        );
        const total = (resCode.modifiedCount || 0) + (resId.modifiedCount || 0);
        if (total > 0) transferts[cle] = total;
      }
    } catch (error) {
      erreurs.push(`${cle}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return { transferts, erreurs };
}
