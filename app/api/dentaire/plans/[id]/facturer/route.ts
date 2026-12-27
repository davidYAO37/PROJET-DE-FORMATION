import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IPlanTraitementDentaire } from "@/models/dentaire/PlanTraitementDentaire";
import { IConsultation } from "@/models/consultation";
import { IPatient } from "@/models/patient";
import { IMedecin } from "@/models/medecin";
import { IActeClinique } from "@/models/acteclinique";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ILignePrestation } from "@/models/lignePrestation";
import { accesDentaireRefuse, ROLES_DENTAIRE_GESTION } from "@/lib/dentaire";
import { champsForcage, lireForcage, messagePassageEnCours, passagePayload, trouverPassageEnCours } from "@/lib/passagePatient";

const estId = (v: unknown): v is string =>
  typeof v === "string" && mongoose.Types.ObjectId.isValid(v);
const toInt = (v: unknown) => Math.round(Number(v) || 0);

const TYPE_DENTISTERIE = "DENTISTERIE";

/**
 * POST /api/dentaire/plans/[id]/facturer
 * Body :
 *   - { codePrestation }                    → rattache à une consultation existante (accueil)
 *   - { selectedActe, selectedMedecin? | medecinExterne?, montantClinique? }
 *                                           → crée une nouvelle consultation (flux non assuré)
 *
 * Les lignes "accepte" du plan deviennent des LignePrestation sous un
 * ExamenHospitalisation { CodePrestation, Designationtypeacte: "DENTISTERIE" }
 * — le même mécanisme que les examens/hospitalisations de l'accueil — visibles
 * à la caisse dans la liste des prestations en attente de paiement.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES_DENTAIRE_GESTION);
  if (!context) return response;
  const refuse = await accesDentaireRefuse(context);
  if (refuse) return refuse;

  const PlanTraitementDentaire = getTenantModel<IPlanTraitementDentaire>(
    context.connection,
    "PlanTraitementDentaire"
  );
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Medecin = getTenantModel<IMedecin>(context.connection, "Medecin");
  const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
  const TypeActe = getTenantModel<any>(context.connection, "TypeActe");
  const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(
    context.connection,
    "ExamenHospitalisation"
  );
  const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");

  const { id } = await params;
  if (!estId(id)) {
    return NextResponse.json({ message: "Identifiant de plan invalide" }, { status: 400 });
  }

  const body = await req.json();
  const tenantFilter = getTenantFilter(context);

  const plan = await PlanTraitementDentaire.findOne({ _id: id, ...tenantFilter });
  if (!plan) return NextResponse.json({ message: "Plan introuvable" }, { status: 404 });
  if (plan.statut === "annule") {
    return NextResponse.json({ message: "Impossible de facturer un plan annulé" }, { status: 400 });
  }
  if (plan.consultationId) {
    return NextResponse.json(
      { message: `Ce plan a déjà été facturé (${plan.CodePrestation || "consultation existante"})` },
      { status: 409 }
    );
  }

  const lignesFacturables = plan.lignes.filter(
    (l: any) => l.statut === "accepte" && !l.consultationId
  );
  if (lignesFacturables.length === 0) {
    return NextResponse.json(
      { message: "Aucune ligne « accepte » à facturer (passez les lignes concernées à ce statut)" },
      { status: 400 }
    );
  }

  const patient = await Patient.findOne({ _id: plan.IdPatient, ...tenantFilter });
  if (!patient || !patient.Code_dossier) {
    return NextResponse.json({ message: "Patient introuvable" }, { status: 404 });
  }

  // ---------- Résolution du CodePrestation ----------
  let consultation: any = null;

  if (body?.codePrestation) {
    // Option 1 : consultation déjà créée à l'accueil
    const code = String(body.codePrestation).trim();
    consultation = await Consultation.findOne({ CodePrestation: code, ...tenantFilter }).lean();
    if (!consultation) {
      return NextResponse.json(
        { message: `Consultation introuvable pour le code ${code}` },
        { status: 404 }
      );
    }
    if (String(consultation.IdPatient) !== String(plan.IdPatient)) {
      return NextResponse.json(
        { message: "Cette consultation appartient à un autre patient" },
        { status: 400 }
      );
    }
  } else {
    // Option 2 : nouvelle consultation (flux non assuré, comme POST /api/consultation)
    if (!estId(body?.selectedActe)) {
      return NextResponse.json({ message: "Merci de préciser l'acte de consultation" }, { status: 400 });
    }
    const acte = await ActeClinique.findById(body.selectedActe).lean<IActeClinique | null>();
    if (!acte) {
      return NextResponse.json({ message: "Acte de consultation introuvable" }, { status: 404 });
    }
    const medecinExterne = String(body?.medecinExterne || "").trim();
    const hasInternalMedecin = estId(body?.selectedMedecin);
    if (!hasInternalMedecin && !medecinExterne) {
      return NextResponse.json({ message: "Merci de préciser le médecin prescripteur" }, { status: 400 });
    }
    const medecin = hasInternalMedecin ? await Medecin.findById(body.selectedMedecin).lean<any>() : null;

    // Un seul N° prestation par passage : tant qu'un passage est ouvert, la
    // création d'une nouvelle consultation est refusée sauf forçage motivé.
    const forcage = lireForcage(body);
    if (forcage.erreur) {
      return NextResponse.json({ message: forcage.erreur }, { status: 400 });
    }
    const passage = await trouverPassageEnCours(context.connection, context, plan.IdPatient);
    if (passage && !forcage.force) {
      const message = messagePassageEnCours(passage);
      return NextResponse.json(
        { message, error: message, code: "PASSAGE_EN_COURS", passage: passagePayload(passage) },
        { status: 409 }
      );
    }

    const montantClinique = toInt(body?.montantClinique) || toInt(acte.prixClinique);
    const nouvelle = new Consultation({
      designationC: acte.designationacte,
      assurance: "NON ASSURE",
      Assure: "NON ASSURE",

      Prix_Assurance: 0,
      PrixClinique: montantClinique,
      Restapayer: montantClinique,
      montantapayer: montantClinique,
      ReliquatPatient: 0,
      accepteSurplus: true,
      actesSupplementaires: [],
      IDSOCIETEASSURANCE: patient?.IDSOCIETEASSURANCE,

      Code_dossier: patient.Code_dossier,
      Date_consulation: new Date(),
      Heure_Consultation: new Date().toLocaleTimeString(),

      StatutC: montantClinique === 0,
      StatutPaiement: montantClinique === 0 ? "Pas facturé" : "En cours de Paiement",
      Toutencaisse: montantClinique === 0,

      tauxAssurance: 0,
      PartAssurance: 0,
      tiket_moderateur: montantClinique,

      Recupar: context.user.email || context.user.userId,
      IDACTE: body.selectedActe,
      IdPatient: patient._id,
      Souscripteur: patient?.Souscripteur,
      PatientP: `${patient?.Nom ?? ""} ${patient?.Prenoms ?? ""}`.trim(),
      SOCIETE_PATIENT: patient?.SOCIETE_PATIENT,

      Medecin: medecin ? `${medecin.nom} ${medecin.prenoms}` : medecinExterne,
      IDMEDECIN: medecin?._id,
      MedecinExterne: !medecin && !!medecinExterne,

      Sexe: patient?.sexe || "",
      ...champsForcage(forcage, passage, body?.Recupar || context.user.email || context.user.userId),
      statutPrescriptionMedecin: 2,
      AttenteAccueil: 0,
      attenteMedecin: 0,
      entrepriseId: context.entrepriseId,
    });
    await nouvelle.save();
    consultation = nouvelle.toObject();
  }

  const codePrestation = consultation.CodePrestation as string;
  const nomPatient = `${patient?.Nom ?? ""} ${patient?.Prenoms ?? ""}`.trim();
  const prescripteur = consultation.Medecin || "";
  const typeDentisterie: any = await TypeActe.findOne({ Designation: TYPE_DENTISTERIE }).lean()
    ?? await TypeActe.create({ Designation: TYPE_DENTISTERIE });

  // ---------- Lignes → LignePrestation ----------
  const docsLignes: any[] = [];
  for (const l of lignesFacturables as any[]) {
    const qte = Math.max(1, Math.round(l.qte));
    const prixUnitaire = toInt(l.prix);
    const prixTotal = prixUnitaire * qte;
    const designation = l.dent ? `${l.designation} (dent ${l.dent})` : String(l.designation);

    // Une ligne sans acte du catalogue devient un acte DENTISTERIE créé à la volée
    let idActe = estId(l.idActe) ? new mongoose.Types.ObjectId(l.idActe) : null;
    if (!idActe) {
      const acteCree = await ActeClinique.findOneAndUpdate(
        { designationacte: l.designation },
        {
          $setOnInsert: {
            designationacte: String(l.designation).slice(0, 200),
            lettreCle: "D",
            coefficient: 1,
            prixClinique: prixUnitaire,
            IDTYPE_ACTE: typeDentisterie._id,
            TYPEACTE: TYPE_DENTISTERIE,
          },
        },
        { new: true, upsert: true }
      ).lean();
      idActe = acteCree?._id ?? null;
      if (!idActe) {
        return NextResponse.json(
          { message: `Impossible de créer l'acte pour « ${l.designation} »` },
          { status: 500 }
        );
      }
    }

    docsLignes.push({
      CodePrestation: codePrestation,
      dateLignePrestation: new Date(),
      prestation: designation,
      qte,
      prix: prixUnitaire,
      prixTotal,
      partAssurance: 0,
      tauxAssurance: 0,
      IdPatient: patient._id,
      partAssure: prixTotal,
      coefficientActe: 1,
      reliquatCoefAssurance: 0,
      lettreCle: "D",
      idTypeActe: typeDentisterie._id,
      idActe,
      prixClinique: prixUnitaire,
      prixAccepte: prixUnitaire,
      prixRefuse: 0,
      exclusionActe: "Accepter",
      reliquatPatient: 0,
      totalCoefficient: 0,
      totalSurplus: 0,
      montantTotalAPayer: prixTotal,
      statutPrescriptionMedecin: 2,
      nomPatient,
      sexe: patient?.sexe || "",
      medecinPrescripteur: prescripteur,
      medecinExecutant: prescripteur,
      provenanceExamen: "Cabinet dentaire",
      acteExecuter: false,
      acteFacture: false,
      Code_dossier: patient.Code_dossier,
      SOCIETE_PATIENT: patient?.SOCIETE_PATIENT || "",
      entrepriseId: context.entrepriseId,
      _lignePlan: l, // référence interne, retirée avant insertion
    });
  }

  // ---------- Examen DENTISTERIE (en-tête prestations) ----------
  const totalPrestations = docsLignes.reduce((s, d) => s + d.montantTotalAPayer, 0);
  const examen = await ExamenHospitalisation.findOneAndUpdate(
    { CodePrestation: codePrestation, Designationtypeacte: TYPE_DENTISTERIE },
    {
      $set: {
        IdPatient: patient._id,
        PatientP: nomPatient.slice(0, 50),
        Code_dossier: patient.Code_dossier,
        NomMed: prescripteur.slice(0, 50),
        idMedecin: consultation.IDMEDECIN || null,
        sexe: patient?.sexe || "",
        Assurance: consultation.assurance || "NON ASSURE",
        Assure: consultation.Assure || "NON ASSURE",
        Taux: "0",
        PartAssuranceP: 0,
        Partassure: totalPrestations,
        Montanttotal: totalPrestations,
        TotalapayerPatient: totalPrestations,
        Restapayer: totalPrestations,
        TotalReliquatPatient: 0,
        Payeoupas: false,
        statutPrescriptionMedecin: 2,
        ProvenanceExamen: "Cabinet dentaire",
        SaisiPar: (context.user.email || context.user.userId).slice(0, 60),
        consultationId: consultation._id,
        IDTYPE_ACTE: String(typeDentisterie._id),
        entrepriseId: context.entrepriseId,
      },
      $setOnInsert: {
        CodePrestation: codePrestation,
        Designationtypeacte: TYPE_DENTISTERIE,
        DatePres: new Date(),
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // ---------- Insertion des LignePrestation ----------
  const lignesCreees = [];
  for (const doc of docsLignes) {
    const { _lignePlan, ...data } = doc;
    const cree = await LignePrestation.create({ ...data, idHospitalisation: examen._id });
    lignesCreees.push({ lignePrestation: cree, lignePlan: _lignePlan });
  }

  // ---------- Marquage du plan ----------
  plan.consultationId = consultation._id as any;
  plan.examenId = examen._id as any;
  plan.CodePrestation = codePrestation;
  for (const { lignePrestation, lignePlan } of lignesCreees) {
    lignePlan.consultationId = consultation._id;
    lignePlan.idLignePrestation = lignePrestation._id;
  }
  await plan.save();

  return NextResponse.json(
    { success: true, consultation, examen, plan },
    { status: 201 }
  );
}
