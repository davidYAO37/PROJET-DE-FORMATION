import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IPrescription } from "@/models/Prescription";
import { IPatientPrescription } from "@/models/PatientPrescription";
import { IPatient } from "@/models/patient";
import { IPharmacie } from "@/models/Pharmacie";
import { ICompteur } from "@/models/compteur";
import { nomCaissierServeur } from "@/lib/sessionCaisseService";

// Ordonnance ambulatoire : prescription sans consultation ni hospitalisation,
// facturée ensuite à la caisse comme toute prescription (StatuPrescriptionMedecin=2,
// Payéoupas=false → visible dans prescriptionAttentePaiement).
const READ_ROLES = ["admin", "medecin", "accueil", "sagefemme", "infirmier", "pharmacien", "caisse", "comptable"];
const WRITE_ROLES = ["admin", "medecin", "sagefemme"];
const SCOPE = "ORDONNANCE_AMBULATOIRE";
const PREFIX = "ORSF";
const MAX_LIGNES = 50;
const toInt = (v: any) => Math.round(Number(v) || 0);

async function prochainCode(Compteur: any, tenantId: string) {
  const filter = { tenantId, scope: SCOPE };
  const counter = await Compteur.findOneAndUpdate(
    filter,
    { $inc: { seq: 1 }, $setOnInsert: { tenantId, scope: SCOPE } },
    { new: true, upsert: true }
  );
  return `${PREFIX}${String(counter?.seq ?? 1).padStart(4, "0")}`;
}

// GET /api/prescription-ambulatoire?patientId=xxx
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");
  try {
    const { searchParams } = new URL(req.url);

    // Détail d'une ordonnance (ordonnance + lignes) pour l'impression
    const id = searchParams.get("id");
    if (id) {
      const prescription = await Prescription.findOne({ _id: id, CodePrestation: { $regex: `^${PREFIX}` }, ...getTenantFilter(context) }).lean();
      if (!prescription) return NextResponse.json({ error: "Ordonnance introuvable" }, { status: 404 });
      const PatientPrescription = getTenantModel<IPatientPrescription>(context.connection, "PatientPrescription");
      const lignes = await PatientPrescription.find({ IDPRESCRIPTION: id, ...getTenantFilter(context) }).lean();
      return NextResponse.json({ prescription, lignes });
    }

    const filter: Record<string, any> = { CodePrestation: { $regex: `^${PREFIX}` }, ...getTenantFilter(context) };
    if (searchParams.get("patientId")) filter.IdPatient = searchParams.get("patientId");

    const ordonnances = await Prescription.find(filter)
      .sort({ DatePres: -1 })
      .limit(100)
      .lean();
    return NextResponse.json(ordonnances);
  } catch (error) {
    return NextResponse.json({ error: "Erreur récupération ordonnances" }, { status: 500 });
  }
}

// POST /api/prescription-ambulatoire
// { patientId, lignes: [{ medicament, quantite, posologie }], Rclinique?, saisiPar }
export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, WRITE_ROLES);
  if (!context) return response;
  const Prescription = getTenantModel<IPrescription>(context.connection, "Prescription");
  const PatientPrescription = getTenantModel<IPatientPrescription>(context.connection, "PatientPrescription");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Pharmacie = getTenantModel<IPharmacie>(context.connection, "Pharmacie");
  const Compteur = getTenantModel<ICompteur>(context.connection, "Compteur");

  try {
    const tenantFilter = getTenantFilter(context);
    const body = await req.json();

    if (!body.patientId) {
      return NextResponse.json({ error: "Patiente requise" }, { status: 400 });
    }
    const patient = await Patient.findOne({ _id: body.patientId, ...tenantFilter }).lean();
    if (!patient) {
      return NextResponse.json({ error: "Patiente introuvable" }, { status: 404 });
    }

    const lignes = Array.isArray(body.lignes) ? body.lignes.slice(0, MAX_LIGNES) : [];
    if (lignes.length === 0) {
      return NextResponse.json({ error: "Au moins un médicament est requis" }, { status: 400 });
    }

    // Chaque médicament doit exister dans le catalogue ; le prix est repris
    // du PrixVente au moment de la prescription.
    const ids = lignes.map((l: any) => l.medicament).filter(Boolean);
    const meds = await Pharmacie.find({ _id: { $in: ids }, ...tenantFilter }).lean();
    const parId = new Map(meds.map((m: any) => [String(m._id), m]));

    const lignesDoc: any[] = [];
    for (const l of lignes) {
      const med = parId.get(String(l.medicament));
      if (!med) {
        return NextResponse.json({ error: `Médicament introuvable (${l.medicament})` }, { status: 400 });
      }
      const quantite = Math.round(Number(l.quantite) || 0);
      if (quantite < 1 || quantite > 999) {
        return NextResponse.json({ error: `Quantité invalide pour ${med.Designation}` }, { status: 400 });
      }
      const prixUnitaire = toInt(med.PrixVente ?? med.PrixVenteUnite ?? 0);
      lignesDoc.push({
        medicament: med._id,
        nomMedicament: med.Designation,
        QteP: quantite,
        prixUnitaire,
        prixTotal: prixUnitaire * quantite,
        posologie: l.posologie || "",
      });
    }

    const montantTotal = lignesDoc.reduce((s, l) => s + l.prixTotal, 0);
    const codePrestation = await prochainCode(Compteur, context.entrepriseId || "");
    const patientP = `${patient.Nom || ""} ${patient.Prenoms || ""}`.trim();
    const maintenant = new Date();
    const nomServeur = await nomCaissierServeur(context);

    const prescription = await Prescription.create({
      Designation: "PHARMACIE",
      CodePrestation: codePrestation,
      PatientP: patientP,
      IdPatient: patient._id,
      DatePres: maintenant,
      SaisiPar: nomServeur,
      Rclinique: body.Rclinique || "",
      NomMed: body.saisiPar || "",
      Montanttotal: montantTotal,
      PartAssurance: 0,
      PartAssure: montantTotal,
      Remise: 0,
      MontantRecu: montantTotal,
      StatutFacture: true,
      StatutPaiement: "En cours de Paiement",
      StatuPrescriptionMedecin: 2,
      Payéoupas: false,
      Payele: maintenant.toISOString(),
      Heure: maintenant.toTimeString().split(" ")[0],
      TotalapayerPatient: montantTotal,
      Caissiere: nomServeur,
      entrepriseId: context.entrepriseId,
    });

    const lignesCreees = await Promise.all(
      lignesDoc.map((l) =>
        PatientPrescription.create({
          ...l,
          IDPRESCRIPTION: String(prescription._id),
          PatientP: patientP,
          IdPatient: String(patient._id),
          CodePrestation: codePrestation,
          DatePres: maintenant,
          partAssurance: 0,
          partAssure: l.prixTotal,
          exclusionActe: "NON",
          StatutPrescriptionMedecin: 2,
          entrepriseId: context.entrepriseId,
        })
      )
    );

    return NextResponse.json({ prescription, lignes: lignesCreees }, { status: 201 });
  } catch (error: any) {
    if (error?.name === "ValidationError" || error?.name === "StrictModeError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur création ordonnance" }, { status: 500 });
  }
}
