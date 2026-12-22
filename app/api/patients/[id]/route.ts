import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import mongoose from "mongoose";
import { IPatient } from "@/models/patient";
import { IConsultation } from "@/models/consultation";
import { cleDoublonPatient, trouverDoublonsPatient } from "@/lib/doublonPatient";
import { normaliserChampObjectId } from "@/lib/objectId";
import { avecTenant, corpsSecurise } from "@/lib/securiteCorps";

const ROLES = ["admin","medecin","accueil","infirmier","caisse","comptable","facturation","radiologue","biologiste","technicienlabo","pharmacien"];

export async function GET(
  req: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const { id } = await routeContext.params;

  try {
    const patient = await Patient.findOne({ _id: id, ...getTenantFilter(context) });
    if (!patient) {
      return NextResponse.json({ message: "Patient non trouvé" }, { status: 404 });
    }
    return NextResponse.json(patient, { status: 200 });
  } catch (error) {
    console.error('Erreur API GET /api/patients/[id]:', error);
    return NextResponse.json({ message: "Erreur lors de la récupération", error: String(error) }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const { id } = await routeContext.params;
  try {
    // Vérifier si le patient existe
    const patient = await Patient.findOne({ _id: id, ...getTenantFilter(context) });
    if (!patient) {
      return NextResponse.json({ message: "Patient non trouvé" }, { status: 404 });
    }

    // Vérifier si le patient a des consultations
    const consultationsCount = await Consultation.countDocuments({
      $or: [
        { IdPatient: id },
        { PatientP: patient.Code_dossier }
      ]
    });

    if (consultationsCount > 0) {
      return NextResponse.json({ 
        message: "Impossible de supprimer ce patient car il a des consultations associées",
        consultationsCount: consultationsCount
      }, { status: 400 });
    }

    // Si aucune consultation, procéder à la suppression
    const deleted = await Patient.findOneAndDelete({ _id: id, ...getTenantFilter(context) });
    return NextResponse.json({ message: "Patient supprimé" }, { status: 200 });
  } catch (error) {
    console.error('Erreur API DELETE /api/patients/[id]:', error);
    return NextResponse.json({ message: "Erreur lors de la suppression", error: String(error) }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const { id } = await routeContext.params;

  try {
    const body = await req.json();
    const confirmerDoublon = body.confirmerDoublon === true;
    delete body.confirmerDoublon;

    if (!confirmerDoublon) {
      const actuel = await Patient.findOne({ _id: id, ...getTenantFilter(context) })
        .select("Nom Prenoms Contact Date_naisse Code_dossier")
        .lean();
      if (!actuel) {
        return NextResponse.json({ message: "Patient non trouvé" }, { status: 404 });
      }
      const valeur = (champ: "Nom" | "Prenoms" | "Contact" | "Date_naisse") =>
        champ in body ? body[champ] : actuel[champ];
      const identite = {
        nom: valeur("Nom"),
        prenoms: valeur("Prenoms"),
        contact: valeur("Contact"),
        dateNaissance: valeur("Date_naisse"),
      };
      // Contrôle uniquement si l'identité change : un ancien doublon reste modifiable sur ses autres champs
      const identiteModifiee =
        cleDoublonPatient(identite) !==
        cleDoublonPatient({ nom: actuel.Nom, prenoms: actuel.Prenoms, contact: actuel.Contact, dateNaissance: actuel.Date_naisse });
      const doublons = identiteModifiee
        ? (await trouverDoublonsPatient({ Patient, tenantFilter: getTenantFilter(context), ...identite }))
            .filter((d) => d.Code_dossier !== actuel.Code_dossier)
        : [];
      if (doublons.length > 0) {
        return NextResponse.json(
          {
            code: "DOUBLON_PATIENT",
            error: "Un autre patient avec le même nom, prénom, contact et date de naissance existe déjà.",
            doublons,
          },
          { status: 409 }
        );
      }
    }

    // Gestion robuste des champs de relation (assurance / société)
    normaliserChampObjectId(body, "assurance");
    normaliserChampObjectId(body, "IDASSURANCE");
    normaliserChampObjectId(body, "IDSOCIETEASSURANCE");

    // Nettoyage des champs optionnels si Non Assuré
    const nonAssure = body.TarifPatient === 'Non Assuré';
    if (nonAssure) {
      delete body.IDASSURANCE;
      delete body.IDSOCIETEASSURANCE;
      delete body.Taux;
      body.Matricule = '';
      body.SOCIETE_PATIENT = '';
      body.Souscripteur = '';
      delete body.tauxassurance;
      body.matriculepatient = '';
    }

    const miseAJour: Record<string, unknown> = { $set: avecTenant(corpsSecurise(body), context) };
    if (nonAssure) {
      miseAJour.$unset = { IDASSURANCE: "", IDSOCIETEASSURANCE: "", Taux: "" };
    }

    const updatedPatient = await Patient.findOneAndUpdate({ _id: id, ...getTenantFilter(context) }, miseAJour, {
      new: true,
      runValidators: true,
    });

    if (!updatedPatient) {
      return NextResponse.json(
        { message: "Patient non trouvé" },
        { status: 404 }
      );
    }

    return NextResponse.json(updatedPatient, { status: 200 });
  } catch (error: any) {
    console.error('Erreur API PUT /api/patients/[id]:', error);
    return NextResponse.json(
      { message: "Erreur lors de la mise à jour", error: error?.message || String(error) },
      { status: 500 }
    );
  }
}
