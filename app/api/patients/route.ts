import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { genererCodeDossierPatient } from "@/lib/codeDossier";
import { trouverDoublonsPatient } from "@/lib/doublonPatient";
import { IPatient } from "@/models/patient";
import { IConsultation } from "@/models/consultation";
import { ICompteur } from "@/models/compteur";
import { corpsCreation } from "@/lib/securiteCorps";
import { normaliserChampObjectId } from "@/lib/objectId";

const ROLES = ["admin","medecin","accueil","infirmier","biologiste","caisse","technicienlabo","facturation","radiologue","pharmacien"];

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const tenantFilter = getTenantFilter(context);
  try {
    const { searchParams } = new URL(req.url);
    const Code_dossier = searchParams.get("Code_dossier");
    const duJour = searchParams.get("duJour") === "1";

    if (Code_dossier) {
      // Permet de vérifier existence d’un code
      const patient = await Patient.findOne({ Code_dossier, ...tenantFilter });
      return NextResponse.json(patient ? [patient] : []);
    }

    if (duJour) {
      // Patients du jour : ayant reçu au moins une consultation aujourd'hui.
      // Attention : le champ historique du schéma s'écrit « Date_consulation ».
      const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
      const debutJour = new Date(); debutJour.setHours(0, 0, 0, 0);
      const finJour = new Date(); finJour.setHours(23, 59, 59, 999);
      const idsPatients = await Consultation.distinct("IdPatient", {
        ...tenantFilter,
        IdPatient: { $ne: null },
        Date_consulation: { $gte: debutJour, $lte: finJour },
      });
      const patients = await Patient.find({
        ...tenantFilter,
        _id: { $in: idsPatients },
      }).sort({ _id: -1 });
      return NextResponse.json(patients);
    }

    const patients = await Patient.find(tenantFilter).sort({ _id: -1 });
    return NextResponse.json(patients);

  } catch (error) {
    return NextResponse.json({ error: "Erreur lors de la récupération" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const Compteur = getTenantModel<ICompteur>(context.connection, "Compteur");
  const tenantFilter = getTenantFilter(context);
  try {
    const body = await req.json();
    const confirmerDoublon = body.confirmerDoublon === true;
    delete body.confirmerDoublon;
    const codeSaisi = typeof body.Code_dossier === "string" ? body.Code_dossier.trim() : "";
    const codeManuel = codeSaisi.length > 0;

    if (!confirmerDoublon) {
      const doublons = await trouverDoublonsPatient({
        Patient,
        tenantFilter,
        nom: body.Nom,
        prenoms: body.Prenoms,
        contact: body.Contact,
        dateNaissance: body.Date_naisse,
      });
      if (doublons.length > 0) {
        return NextResponse.json(
          {
            code: "DOUBLON_PATIENT",
            error: "Un patient avec le même nom, prénom, contact et date de naissance existe déjà.",
            doublons,
          },
          { status: 409 }
        );
      }
    }

    if (codeManuel) {
      const existing = await Patient.findOne({ Code_dossier: codeSaisi, ...tenantFilter });
      if (existing) {
        return NextResponse.json(
          { error: "Ce code dossier existe déjà. Veuillez en choisir un autre." },
          { status: 409 }
        );
      }
    }

    const paramsCode = {
      Patient,
      Compteur,
      tenantFilter,
      tenantId: context.entrepriseId || "principal",
      nom: typeof body.Nom === "string" ? body.Nom : undefined,
      prenoms: typeof body.Prenoms === "string" ? body.Prenoms : undefined,
    };
    body.Code_dossier = codeManuel ? codeSaisi : await genererCodeDossierPatient(paramsCode);
    body.entrepriseId = context.entrepriseId;

    // Nettoyage des champs optionnels
    normaliserChampObjectId(body, "IDASSURANCE");
    normaliserChampObjectId(body, "IDSOCIETEASSURANCE");

    if (body.TarifPatient === "Non Assuré") {
      body.IDASSURANCE = undefined;
      body.IDSOCIETEASSURANCE = undefined;
      body.Taux = undefined;
      body.Matricule = "";
      body.SOCIETE_PATIENT = "";
      body.Souscripteur = "";
    }

    // Nettoyage des champs undefined ou vides
    Object.keys(body).forEach((k) => {
      if (
        body[k] === undefined ||
        body[k] === null ||
        (typeof body[k] === "string" && body[k].trim() === "")
      ) {
        delete body[k];
      }
    });

    let newPatient = null;
    const maxTentatives = codeManuel ? 1 : 10;
    for (let tentative = 0; tentative < maxTentatives; tentative++) {
      try {
        newPatient = await Patient.create(corpsCreation(body, context));
        break;
      } catch (err) {
        const isDoublon = (err as { code?: number })?.code === 11000;
        if (!isDoublon) throw err;
        if (codeManuel) {
          return NextResponse.json(
            { error: "Ce code dossier existe déjà. Veuillez en choisir un autre." },
            { status: 409 }
          );
        }
        body.Code_dossier = await genererCodeDossierPatient(paramsCode);
      }
    }
    if (!newPatient) {
      return NextResponse.json(
        { error: "Impossible de générer un code dossier unique. Réessayez." },
        { status: 409 }
      );
    }
    return NextResponse.json(newPatient, { status: 201 });
  } catch (error) {
    console.error("Erreur API /api/patients:", error);
    return NextResponse.json({ error: "Erreur lors de l'ajout" }, { status: 500 });
  }
}



