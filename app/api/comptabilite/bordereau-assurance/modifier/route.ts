import { NextRequest, NextResponse } from 'next/server';
import { getTenantFilter, withTenant } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';
import { IFacturation } from '@/models/Facturation';
import { IConsultation } from '@/models/consultation';
import { IPrescription } from '@/models/Prescription';
import { IExamenHospitalisation } from '@/models/examenHospit';
import { IAssurance } from '@/models/assurance';
import { ILignePrestation } from '@/models/lignePrestation';
import { IPatientPrescription } from '@/models/PatientPrescription';
import mongoose from 'mongoose';

const ROLES = ['admin', 'medecin', 'accueil', 'infirmier', 'comptable', 'facturation'];

export async function PUT(request: NextRequest) {
  const { context, response: tenantErrorResponse } = await withTenant(request, ROLES, { actions: ["export_comptable"] });
  if (!context) return tenantErrorResponse;
  const { connection } = context;
  const Facturation = getTenantModel<IFacturation>(connection, 'Facturation');
  const Consultation = getTenantModel<IConsultation>(connection, 'Consultation');
  const Prescription = getTenantModel<IPrescription>(connection, 'Prescription');
  const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(connection, 'ExamenHospitalisation');
  const LignePrestation = getTenantModel<ILignePrestation>(connection, 'LignePrestation');
  const PatientPrescription = getTenantModel<IPatientPrescription>(connection, 'PatientPrescription');

  try {
    const body = await request.json();
    const {
      idConsultation,
      idPrescription,
      idHospitalisation,
      idFacturation,
      assuranceId,
      nomAssurance,
      societePatient,
      idSocieteAssurance,
      matricule,
      numBon,
    } = body;

    const hasData = assuranceId || (nomAssurance !== undefined && nomAssurance !== '') ||
      (societePatient !== undefined && societePatient !== '') ||
      (idSocieteAssurance !== undefined && idSocieteAssurance !== '') ||
      (matricule !== undefined && matricule !== '') ||
      (numBon !== undefined && numBon !== '');
    if (!hasData) {
      return NextResponse.json({ success: false, message: 'Aucune donnée à modifier' }, { status: 400 });
    }

    // StatutFacture exclu : une ligne déjà intégrée à un bordereau ne doit plus
    // être modifiée (le snapshot LigneFacture divergerait du document source)
    const nonFacture = { StatutFacture: { $ne: true } };
    const dejaBordereau = () => NextResponse.json(
      { success: false, message: 'Cette ligne est déjà intégrée à un bordereau et ne peut plus être modifiée' },
      { status: 409 }
    );

    // Changement d'assurance → recalcul des parts avec le taux de la nouvelle
    // assurance (mêmes formules qu'à la facturation). Un accord partiel
    // (MontantAccordeAssurance / PartAssuranceAccordee, lignes « Partielle »)
    // était propre à l'ancienne assurance : il est annulé, les lignes
    // repassent au taux et les lignes exclues gardent une part nulle.
    let nouvelleAssurance: any = null;
    if (assuranceId) {
      const Assurance = getTenantModel<IAssurance>(connection, 'Assurance');
      nouvelleAssurance = await Assurance.findById(assuranceId).lean();
      if (!nouvelleAssurance) {
        return NextResponse.json({ success: false, message: 'Assurance introuvable' }, { status: 404 });
      }
    }
    const nouveauTaux = nouvelleAssurance ? Number(nouvelleAssurance.Taux) || 0 : null;
    const nomAssuranceEffectif = (nomAssurance !== undefined && nomAssurance !== '')
      ? nomAssurance
      : nouvelleAssurance?.designationassurance;
    const arrondiMod = (n: number) => Math.round(n || 0);
    const EXCLUSIONS_LIGNE = ["Refuser", "OUI"];

    // Recalcule chaque ligne au nouveau taux (part sur la base couverte,
    // hors surplus patient) et retourne les totaux de la facture.
    const recalculerLignes = async (lignes: any[], modele: any, exclusionNormale: string) => {
      let partAssurance = 0, partAssure = 0, totalPatient = 0;
      for (const l of lignes) {
        const prixTotal = Number(l.prixTotal) || 0;
        const surplusL = Number(l.totalSurplus) || ((Number(l.reliquatPatient) || 0) + (Number(l.totalCoefficient) || 0));
        const exclu = EXCLUSIONS_LIGNE.includes(l.exclusionActe);
        const base = exclu ? prixTotal : Math.max(0, prixTotal - surplusL);
        const part = exclu ? 0 : arrondiMod(base * (nouveauTaux as number) / 100);
        partAssurance += part;
        partAssure += base - part;
        totalPatient += prixTotal - part;
        const champs: Record<string, any> = {
          partAssurance: part,
          partAssure: base - part,
          tauxAssurance: nouveauTaux,
        };
        if (l.exclusionActe === "Partielle") champs.exclusionActe = exclusionNormale;
        await modele.updateOne({ _id: l._id, ...getTenantFilter(context) }, { $set: champs });
      }
      return { partAssurance, partAssure, totalPatient };
    };

    // Recalcul partagé Facturation / ExamenHospitalisation (mêmes champs) :
    // la part assurance vient des lignes recalculées quand elles existent
    // (exclusions et surplus respectés), sinon montantTotal × taux.
    const recalculFacturation = (doc: any, totauxLignes: { partAssurance: number; partAssure: number; totalPatient: number } | null) => {
      if (nouveauTaux === null) return {};
      const montantTotal = Number(doc.Montanttotal) || 0;
      const remise = (Number(doc.reduction) || 0) + arrondiMod(montantTotal * (Number(doc.tauxreduction) || 0) / 100);
      const apresRemise = Math.max(0, montantTotal - remise);
      const partAssurance = totauxLignes ? totauxLignes.partAssurance : arrondiMod(montantTotal * nouveauTaux / 100);
      const partAssure = totauxLignes ? Math.max(0, totauxLignes.partAssure - remise) : apresRemise - partAssurance;
      const totalPatient = totauxLignes ? Math.max(0, totauxLignes.totalPatient - remise) : partAssure;
      return {
        Taux: String(nouveauTaux),
        PartAssuranceP: partAssurance,
        Partassure: partAssure,
        TotalapayerPatient: totalPatient,
        Restapayer: Math.max(0, totalPatient - (Number(doc.MontantRecu) || 0)),
      };
    };
    const unsetAccord = nouveauTaux !== null
      ? { $unset: { MontantAccordeAssurance: "", PartAssuranceAccordee: "" } }
      : {};

    // 1. Consultation
    if (idConsultation) {
      const consData: Record<string, any> = {};
      if (assuranceId) consData.IDASSURANCE = new mongoose.Types.ObjectId(assuranceId);
      if (nomAssuranceEffectif) consData.assurance = nomAssuranceEffectif;
      if (societePatient !== undefined && societePatient !== '') consData.SOCIETE_PATIENT = societePatient;
      if (idSocieteAssurance !== undefined && idSocieteAssurance !== '') consData.IDSOCIETEASSURANCE = idSocieteAssurance;
      if (matricule !== undefined && matricule !== '') consData.numero_carte = matricule;
      if (numBon !== undefined && numBon !== '') consData.NumBon = numBon;
      const doc = await Consultation.findOne({ _id: idConsultation, ...nonFacture, ...getTenantFilter(context) }).lean();
      if (!doc) return dejaBordereau();
      if (nouveauTaux !== null) {
        const base = Number((doc as any).Prix_Assurance) || Number((doc as any).PrixClinique) || 0;
        const partAssurance = arrondiMod(base * nouveauTaux / 100);
        const partAssure = base - partAssurance;
        const aPayer = partAssure + (Number((doc as any).ReliquatPatient) || 0);
        consData.tauxAssurance = nouveauTaux;
        consData.PartAssurance = partAssurance;
        consData.tiket_moderateur = partAssure;
        consData.montantapayer = aPayer;
        consData.Restapayer = aPayer;
      }
      await Consultation.updateOne({ _id: idConsultation, ...getTenantFilter(context) }, { $set: consData, ...unsetAccord });
    }

    // 2. Facturation (prestation / hospitalisation / pharmacie)
    if (idFacturation) {
      const factData: Record<string, any> = {};
      if (assuranceId) factData.IDASSURANCE = new mongoose.Types.ObjectId(assuranceId);
      if (nomAssuranceEffectif) factData.Assurance = nomAssuranceEffectif;
      if (societePatient !== undefined && societePatient !== '') factData.SOCIETE_PATIENT = societePatient;
      if (idSocieteAssurance !== undefined && idSocieteAssurance !== '') factData.IDSOCIETEASSURANCE = new mongoose.Types.ObjectId(idSocieteAssurance);
      if (matricule !== undefined && matricule !== '') factData.Numcarte = matricule;
      if (numBon !== undefined && numBon !== '') factData.NumBon = numBon;
      const doc = await Facturation.findOne({ _id: idFacturation, ...nonFacture, ...getTenantFilter(context) }).lean();
      if (!doc) return dejaBordereau();
      let totauxLignes: { partAssurance: number; partAssure: number; totalPatient: number } | null = null;
      if (nouveauTaux !== null) {
        const [lignesPharm, lignesExam] = await Promise.all([
          PatientPrescription.find({ facturation: doc._id, ...getTenantFilter(context) }).lean(),
          LignePrestation.find({ idFacturation: doc._id, ...getTenantFilter(context) }).lean(),
        ]);
        if (lignesPharm.length || lignesExam.length) {
          const tP = lignesPharm.length ? await recalculerLignes(lignesPharm, PatientPrescription, "NON") : { partAssurance: 0, partAssure: 0, totalPatient: 0 };
          const tE = lignesExam.length ? await recalculerLignes(lignesExam, LignePrestation, "Accepter") : { partAssurance: 0, partAssure: 0, totalPatient: 0 };
          totauxLignes = {
            partAssurance: tP.partAssurance + tE.partAssurance,
            partAssure: tP.partAssure + tE.partAssure,
            totalPatient: tP.totalPatient + tE.totalPatient,
          };
        }
      }
      Object.assign(factData, recalculFacturation(doc, totauxLignes));
      await Facturation.updateOne({ _id: idFacturation, ...getTenantFilter(context) }, { $set: factData, ...unsetAccord });
    }

    // 3. Prescription
    if (idPrescription) {
      const presData: Record<string, any> = {};
      if (assuranceId) presData.IDASSURANCE = new mongoose.Types.ObjectId(assuranceId);
      if (nomAssuranceEffectif) presData.Assurance = nomAssuranceEffectif;
      if (societePatient !== undefined && societePatient !== '') presData.SOCIETE_PATIENT = societePatient;
      if (idSocieteAssurance !== undefined && idSocieteAssurance !== '') presData.IDSOCIETEASSURANCE = idSocieteAssurance;
      if (matricule !== undefined && matricule !== '') presData.Numcarte = matricule;
      if (numBon !== undefined && numBon !== '') presData.NumBon = numBon;
      const doc = await Prescription.findOne({ _id: idPrescription, ...nonFacture, ...getTenantFilter(context) }).lean();
      if (!doc) return dejaBordereau();
      if (nouveauTaux !== null) {
        const lignes = await PatientPrescription.find({ IDPRESCRIPTION: String(doc._id), ...getTenantFilter(context) }).lean();
        const montantTotal = Number((doc as any).Montanttotal) || 0;
        const totaux = lignes.length ? await recalculerLignes(lignes, PatientPrescription, "NON") : null;
        const partAssurance = totaux ? totaux.partAssurance : arrondiMod(montantTotal * nouveauTaux / 100);
        const partPatient = Math.max(0, (totaux ? totaux.partAssure : montantTotal - partAssurance) - (Number((doc as any).Remise) || 0));
        presData.Taux = nouveauTaux;
        presData.PartAssurance = partAssurance;
        presData.PartAssure = partPatient;
        presData.TotalapayerPatient = partPatient;
        presData.Restapayer = Math.max(0, partPatient - (Number((doc as any).MontantRecu) || 0));
      }
      await Prescription.updateOne({ _id: idPrescription, ...getTenantFilter(context) }, { $set: presData, ...unsetAccord });
    }

    // 4. ExamenHospitalisation
    if (idHospitalisation) {
      const hospData: Record<string, any> = {};
      if (assuranceId) hospData.IDASSURANCE = new mongoose.Types.ObjectId(assuranceId);
      if (nomAssuranceEffectif) hospData.Assurance = nomAssuranceEffectif;
      if (societePatient !== undefined && societePatient !== '') hospData.SOCIETE_PATIENT = societePatient;
      if (idSocieteAssurance !== undefined && idSocieteAssurance !== '') hospData.IDSOCIETEASSURANCE = new mongoose.Types.ObjectId(idSocieteAssurance);
      if (matricule !== undefined && matricule !== '') hospData.Numcarte = matricule;
      if (numBon !== undefined && numBon !== '') hospData.NumBon = numBon;
      const doc = await ExamenHospitalisation.findOne({ _id: idHospitalisation, ...nonFacture, ...getTenantFilter(context) }).lean();
      if (!doc) return dejaBordereau();
      let totauxLignes: { partAssurance: number; partAssure: number; totalPatient: number } | null = null;
      if (nouveauTaux !== null) {
        const lignes = await LignePrestation.find({ idHospitalisation: doc._id, ...getTenantFilter(context) }).lean();
        if (lignes.length) totauxLignes = await recalculerLignes(lignes, LignePrestation, "Accepter");
      }
      Object.assign(hospData, recalculFacturation(doc, totauxLignes));
      await ExamenHospitalisation.updateOne({ _id: idHospitalisation, ...getTenantFilter(context) }, { $set: hospData, ...unsetAccord });
    }

    return NextResponse.json({ success: true, message: 'Ligne modifiée avec succès' });
  } catch (error) {
    console.error('Erreur modification ligne bordereau assurance:', error);
    return NextResponse.json(
      { success: false, message: 'Erreur serveur', error: error instanceof Error ? error.message : 'Erreur' },
      { status: 500 }
    );
  }
}
