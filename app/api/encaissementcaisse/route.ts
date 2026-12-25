import { NextRequest, NextResponse } from 'next/server';
import { getTenantFilter, withTenant } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';
import { IEncaissementCaisse } from '@/models/EncaissementCaisse';
import { IEncaissementCaisseAnnule } from '@/models/EncaissementCaisseAnnule';
import { IFacturation } from '@/models/Facturation';
import { IConsultation } from '@/models/consultation';
import { IPatient } from '@/models/patient';
import { nomCaissierServeur, requireSessionCaisse } from '@/lib/sessionCaisseService';
import { accentInsensitiveRegex } from '@/lib/searchText';

export const dynamic = 'force-dynamic';

const ROLES = ["admin", "caisse", "comptable", "accueil"];

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, ROLES);
  if (!context) return response;
  const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
  const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const tenantFilter = getTenantFilter(context);
  const body = await req.json();
  try {
    // Sessions de caisse : exige une session ouverte si le flag entreprise est actif
    const { session, error: sessionError } = await requireSessionCaisse(context);
    if (sessionError) return sessionError;
    const caissiereServeur = session?.caissiere;
    const sessionCaisseId = session?._id ? String(session._id) : undefined;

    // Logique WinDev : vérifier le type et actualiser en conséquence
    let nMoncompteur = 1;
    let gnDejapaye = 0;
    let encaissementCree: IEncaissementCaisse | null = null;

    if (body.type === "consultation") {
      // CAS "consultation"
      // On actualise le compte client

      const consultation = await Consultation.findOne({ _id: body.IDCONSULTATION, ...tenantFilter });

      if (consultation) {
        // On cherche le nombre et le montant déjà encaissé pour la consultation
        const encaissementsExistants = await EncaissementCaisse.find({ IDCONSULTATION: String(body.IDCONSULTATION), ...tenantFilter });
        nMoncompteur = encaissementsExistants.length + 1;
        gnDejapaye = encaissementsExistants.reduce((sum, enc) => sum + (enc.Montantencaisse || 0), 0);

        // On ne modifie pas Restapayer ici : le reste reel est calcule en affichage
        // (Restapayer - somme des encaissements lies).
        const resteAPayer = body.TotalapayerPatient || 0;
        const montantClient = body.Montantencaisse || 0;
        const resteReel = Math.max(0, (consultation.Restapayer || 0) - gnDejapaye - montantClient);

        // Marquer comme totalement encaissee si le reste calcule est nul
        consultation.Toutencaisse = resteReel === 0;
        await consultation.save();

        // Créer l'encaissement selon la logique WinDev
        const nouvelEncaissement = new EncaissementCaisse({
          DatePrest: consultation.Date_consulation,
          Patient: `${consultation.PatientP} --Encaissement-- Consultation du ${new Date(consultation.Date_consulation).toLocaleDateString()} N°${nMoncompteur}`,
          Assurance: consultation.assurance,
          Designation: consultation.designationC,
          Restapayer: -montantClient,
          Medecin: consultation.Medecin,
          Utilisateur: caissiereServeur || body.Utilisateur || 'Utilisateur',
          sessionCaisseId,
          IDCONSULTATION: String(consultation._id),
          DateEncaissement: new Date(),
          Montantencaisse: montantClient,
          HeureEncaissement: new Date().toTimeString(),
          Modepaiement: body.Modepaiement,
          TotalapayerPatient: resteAPayer,
          restapayerBilan: String(resteReel),
          Assure: consultation.Assure,
          IdPatient: consultation.PatientP,
          AnnulationOrdonneLe: '',
          annulationOrdonnepar: '',
          entrepriseId: context.entrepriseId
        });

        await nouvelEncaissement.save();
        encaissementCree = nouvelEncaissement;

        // Gestion de la caution du patient : déduire directement le montant encaissé du compte provision
        if (body.Modepaiement === "Caution" && consultation.IdPatient) {
          const patientCaution = await Patient.findOne({ _id: consultation.IdPatient, ...tenantFilter });
          if (patientCaution) {
            const montant = Number(montantClient) || 0;
            const provisionActuelle = Number(patientCaution.ProvisionClient) || 0;
            const depenseActuelle = Number(patientCaution.DepenseProvision) || 0;
            patientCaution.ProvisionClient = provisionActuelle - montant;
            patientCaution.DepenseProvision = depenseActuelle + montant;
            await patientCaution.save();
          }
        }
      }
    } else {
      // AUTRE CAS (facturation)
      // On actualise le compte client

      const facturation = await Facturation.findOne({ _id: body.IDFACTURATION, ...tenantFilter });



      if (facturation) {


        // On cherche le nombre et le montant déjà encaissé pour la facturation
        const encaissementsExistants = await EncaissementCaisse.find({ IDFACTURATION: String(body.IDFACTURATION), ...tenantFilter });
        nMoncompteur = encaissementsExistants.length + 1;
        gnDejapaye = encaissementsExistants.reduce((sum, enc) => sum + (enc.Montantencaisse || 0), 0);

        const montantEncaisse = Number(body.Montantencaisse) || 0;
        const resteAvant = Number(facturation.Restapayer) || 0;
        // On ne modifie pas Restapayer ici : le reste reel est calcule en affichage
        // (Restapayer - somme des encaissements lies).
        const resteReel = Math.max(0, resteAvant - gnDejapaye - montantEncaisse);

        // Créer l'encaissement selon la logique WinDev
        const nouvelEncaissement = new EncaissementCaisse({
          DatePrest: facturation.DatePres || facturation.DateFacturation || new Date(),
          Patient: `${facturation.PatientP} --Encaissement-- Prestation du ${new Date(facturation.DateFacturation || new Date()).toLocaleDateString()} N°${nMoncompteur}`,
          Assurance: facturation.Assurance,
          Designation: facturation.Designationtypeacte,
          Restapayer: -montantEncaisse,
          Medecin: facturation.NomMed,
          Utilisateur: caissiereServeur || body.Utilisateur || 'Utilisateur',
          sessionCaisseId,
          IDFACTURATION: String(facturation._id),
          DateEncaissement: new Date(),
          Montantencaisse: montantEncaisse,
          HeureEncaissement: new Date().toTimeString(),
          Modepaiement: body.Modepaiement,
          TotalapayerPatient: body.TotalapayerPatient || 0,
          restapayerBilan: String(resteReel),
          Assure: facturation.Assure,
          IdPatient: facturation.PatientP,
          AnnulationOrdonneLe: '',
          annulationOrdonnepar: '',
          entrepriseId: context.entrepriseId
        });

        await nouvelEncaissement.save();
        encaissementCree = nouvelEncaissement;

        // Gestion de la caution du patient : déduire directement le montant encaissé du compte provision
        if (body.Modepaiement === "Caution" && facturation.IdPatient) {
          const patientCaution = await Patient.findOne({ _id: facturation.IdPatient, ...tenantFilter });
          if (patientCaution) {
            const provisionActuelle = Number(patientCaution.ProvisionClient) || 0;
            const depenseActuelle = Number(patientCaution.DepenseProvision) || 0;
            patientCaution.ProvisionClient = provisionActuelle - montantEncaisse;
            patientCaution.DepenseProvision = depenseActuelle + montantEncaisse;
            await patientCaution.save();
          }
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Encaissement enregistré avec succès selon la logique WinDev',
        data: { nMoncompteur, gnDejapaye, encaissement: encaissementCree ? encaissementCree.toJSON() : null }
      },
      { status: 201 }
    );

  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de l\'encaissement:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Erreur lors de l\'enregistrement de l\'encaissement',
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { context, response } = await withTenant(request, ROLES);
    if (!context) return response;
    const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
    const tenantFilter = getTenantFilter(context);

    const { searchParams } = new URL(request.url);
    const idFacturation = searchParams.get('idFacturation');
    const idConsultation = searchParams.get('idConsultation');
    const idFacturations = searchParams.get('idFacturations');
    const idConsultations = searchParams.get('idConsultations');
    const all = searchParams.get('all');
    const patient = searchParams.get('patient');

    let encaissements: IEncaissementCaisse[] = [];

    if (all === '1' || all === 'true') {
      encaissements = await EncaissementCaisse.find(tenantFilter).sort({ DateEncaissement: -1 });
    } else if (patient && patient.trim() !== '') {
      // Équivalent de : POUR TOUT ENCAISSEMENT_CAISSE AVEC Nompatient=SAI_SAISIE_PATIENT
      encaissements = await EncaissementCaisse.find({ 
        Patient: accentInsensitiveRegex(patient),
        ...tenantFilter
      }).sort({ DateEncaissement: -1 });
    } else if ((idConsultations && idConsultations.trim() !== '') || (idFacturations && idFacturations.trim() !== '')) {
      const consultationIdsList = idConsultations ? idConsultations.split(',').map(s => s.trim()).filter(Boolean) : [];
      const facturationIdsList = idFacturations ? idFacturations.split(',').map(s => s.trim()).filter(Boolean) : [];
      const orConditions: Record<string, any>[] = [];
      if (consultationIdsList.length) {
        orConditions.push({ IDCONSULTATION: { $in: consultationIdsList } });
      }
      if (facturationIdsList.length) {
        orConditions.push({ IDFACTURATION: { $in: facturationIdsList } });
      }
      if (orConditions.length) {
        encaissements = await EncaissementCaisse.find({ $or: orConditions, ...tenantFilter }).sort({ DateEncaissement: -1 });
      }
    } else if (idConsultation && idConsultation.trim() !== '') {
      encaissements = await EncaissementCaisse.find({ IDCONSULTATION: idConsultation.trim(), ...tenantFilter }).sort({ DateEncaissement: -1 });
    } else if (idFacturation && idFacturation.trim() !== '') {
      encaissements = await EncaissementCaisse.find({ IDFACTURATION: idFacturation.trim(), ...tenantFilter }).sort({ DateEncaissement: -1 });
    }

    return NextResponse.json(
      {
        success: true,
        data: encaissements,
        count: encaissements.length
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          Vary: '*'
        }
      }
    );

  } catch (error) {
    console.error('Erreur lors de la récupération des encaissements:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Erreur lors de la récupération des encaissements',
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { context, response } = await withTenant(request, ROLES);
    if (!context) return response;
    const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
    const tenantFilter = getTenantFilter(context);

    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');
    const body = await request.json().catch(() => ({}));

    if (!id) {
      id = body?.id;
    }

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID d\'encaissement requis' }, { status: 400 });
    }

    // Équivalent de HLitRecherche(ENCAISSEMENT_CAISSE,IDPOINT_CAISSE,TABLE_ENCAISSEMENT_CAISSE.COL_IDPOINT_CAISSE)
    const encaissement = await EncaissementCaisse.findOne({ _id: id, ...tenantFilter });

    if (!encaissement) {
      return NextResponse.json({ success: false, message: 'Encaissement introuvable' }, { status: 404 });
    }

    // Équivalent de votre logique Windev :
    // ENCAISSEMENT_CAISSE.annulationOrdonnepar=gsUtilisateur
    // ENCAISSEMENT_CAISSE.AnnulationOrdonneLe=DateSys()
    // HModifie(ENCAISSEMENT_CAISSE)
    
    if (body?.action === 'cancel-order') {
      encaissement.annulationOrdonnepar = "";
      encaissement.AnnulationOrdonneLe = undefined;
      encaissement.Ordonnerlannulation = false;
      encaissement.StatutOrdonner = 0;
      encaissement.StatutAnnulation = undefined;
    } else if (body?.action === 'reject' || body?.Ordonnerlannulation === false) {
      encaissement.annulationOrdonnepar = "";
      encaissement.AnnulationOrdonneLe = undefined;
      encaissement.Ordonnerlannulation = false;
      encaissement.StatutOrdonner = 1;
      encaissement.StatutAnnulation = 'refusee';
    } else {
      encaissement.annulationOrdonnepar = await nomCaissierServeur(context);
      encaissement.AnnulationOrdonneLe = new Date();
      encaissement.Ordonnerlannulation = true;
      encaissement.StatutOrdonner = 1;
      encaissement.StatutAnnulation = 'en_cours';
    }

    await encaissement.save();

    return NextResponse.json({ 
      success: true, 
      message: body?.action === 'cancel-order'
        ? 'Ordonnancement d’annulation annulé avec succès'
        : body?.action === 'reject' || body?.Ordonnerlannulation === false
          ? 'Annulation refusée avec succès'
          : 'Annulation ordonnée avec succès',
      data: encaissement
    });
  } catch (error) {
    console.error('Erreur lors de l\'ordonnancement de l\'annulation:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Erreur lors de l\'ordonnancement de l\'annulation',
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}

// Garder DELETE pour l'annulation effective si nécessaire plus tard
export async function DELETE(request: NextRequest) {
  try {
    const { context, response } = await withTenant(request, ["admin", "caisse", "comptable"]);
    if (!context) return response;
    const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
    const EncaissementCaisseAnnule = getTenantModel<IEncaissementCaisseAnnule>(context.connection, "EncaissementCaisseAnnule");
    const tenantFilter = getTenantFilter(context);

    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');
    const body = await request.json().catch(() => ({}));

    if (!id) {
      id = body?.id;
    }

    if (!id) {
      return NextResponse.json({ success: false, message: 'ID d\'encaissement requis' }, { status: 400 });
    }

    const encaissement = await EncaissementCaisse.findOne({ _id: id, ...tenantFilter });

    if (!encaissement) {
      return NextResponse.json({ success: false, message: 'Encaissement introuvable' }, { status: 404 });
    }

    // Le remboursement sort physiquement du tiroir : il est imputé à la
    // session ouverte de la caissière qui l'exécute (même si l'encaissement
    // d'origine datait d'une session précédente).
    const { session, error: sessionError } = await requireSessionCaisse(context);
    if (sessionError) return sessionError;
    const rembourseur = await nomCaissierServeur(context);

    const annuler = new EncaissementCaisseAnnule({
      DatePrest: encaissement.DatePrest,
      Patient: encaissement.Patient,
      ACTE: encaissement.Designation,
      Designation: encaissement.Designation,
      typeAnnulation: 'Encaissement',
      sourceId: String(encaissement._id),
      Taux: encaissement.Taux,
      Restapayer: encaissement.Restapayer,
      Medecin: encaissement.Medecin,
      Utilisateur: encaissement.Utilisateur,
      DateEncaissement: encaissement.DateEncaissement,
      Montantencaisse: encaissement.Montantencaisse,
      HeureEncaissement: encaissement.HeureEncaissement,
      Modepaiement: encaissement.Modepaiement,
      Facturation: encaissement.IDFACTURATION,
      Consultation: encaissement.IDCONSULTATION,
      restapayerBilan: encaissement.restapayerBilan,
      TotalapayerPatient: encaissement.TotalapayerPatient,
      Annulerle: new Date(),
      AnnulerPar: rembourseur,
      sessionCaisseId: session?._id ? String(session._id) : undefined,
      motifAnnulation: body?.motifAnnulation || 'Annulé depuis Liste encaissement',
      AnnulationOrdonneLe: new Date(),
      annulationOrdonnepar: rembourseur,
      entrepriseId: encaissement.entrepriseId
    });

    await annuler.save();
    await EncaissementCaisse.findOneAndDelete({ _id: id, ...tenantFilter });

    return NextResponse.json({ success: true, message: 'Encaissement annulé avec succès' });
  } catch (error) {
    console.error('Erreur lors de l\'annulation de l\'encaissement:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Erreur lors de l\'annulation de l\'encaissement',
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}
