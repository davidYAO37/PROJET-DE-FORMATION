import { NextRequest, NextResponse } from 'next/server';
import { IEncaissementCaisse } from '@/models/EncaissementCaisse';
import { IConsultation } from '@/models/consultation';
import { IFacturation } from '@/models/Facturation';
import { ILignePrestation } from '@/models/lignePrestation';
import { IPatientPrescription } from '@/models/PatientPrescription';
import { ISessionCaisse } from '@/models/sessionCaisse';
import { getTenantFilter, withTenant } from '@/lib/withTenant';
import { getTenantModel } from '@/lib/tenantModels';
import { FILTRE_HORS_EXAMEN_DIRECT } from "@/lib/examenDirect";
import {
  dansFenetre,
  filtreConsultationFenetre,
  filtreFacturationLarge,
  instantConsultation,
  instantFacturation
} from '@/lib/caisseDates';

const READ_ROLES = ["admin", "caisse", "comptable", "accueil"];

export async function GET(request: NextRequest) {
  try {
    const { context, response } = await withTenant(request, READ_ROLES);
    if (!context) return response;
    const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
    const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
    const PatientPrescription = getTenantModel<IPatientPrescription>(context.connection, "PatientPrescription");

    const { searchParams } = new URL(request.url);
    let dateDebut = searchParams.get('dateDebut');
    let dateFin = searchParams.get('dateFin');
    const sessionId = searchParams.get('sessionId') || '';
    const modeAffichage = searchParams.get('modeAffichage') || 'famille';
    const ongletActif = searchParams.get('ongletActif') || 'parCaissiere';
    const modePaiement = searchParams.get('modePaiement') || 'TOUS LES PAIEMENTS';
    const typePatient = searchParams.get('typePatient') || '';
    let caissiere = searchParams.get('caissiere') || '';

    let session: any = null;
    if (sessionId) {
      // Filtrage par session de caisse : la fenêtre [ouverture;fermeture] remplace
      // les dates calendaires et la caissière est celle de la session.
      const SessionCaisse = getTenantModel<ISessionCaisse>(context.connection, 'SessionCaisse');
      session = await SessionCaisse.findOne({ _id: sessionId, ...getTenantFilter(context) }).lean();
      if (!session) {
        return NextResponse.json({ success: false, message: 'Session introuvable' }, { status: 404 });
      }
      dateDebut = new Date(session.dateOuverture || '').toISOString();
      const finSession = session.dateFermeture ? new Date(session.dateFermeture) : new Date();
      dateFin = finSession.toISOString();
      caissiere = session.caissiere || '';
    }

    if (!dateDebut || !dateFin) {
      return NextResponse.json(
        { success: false, message: 'Veuillez fournir dateDebut et dateFin' },
        { status: 400 }
      );
    }

    // Un instant ISO complet (avec "T") est pris tel quel ; "YYYY-MM-DD"
    // reste la journée entière UTC (rétro-compatibilité).
    const parseBorne = (valeur: string, fin: boolean): Date | null => {
      if (valeur.includes('T')) {
        const d = new Date(valeur);
        return Number.isNaN(d.getTime()) ? null : d;
      }
      const d = new Date(`${valeur}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime())) return null;
      if (fin) d.setUTCHours(23, 59, 59, 999);
      return d;
    };

    const debutDate = parseBorne(dateDebut, false);
    const finDate = parseBorne(dateFin, true);
    if (!debutDate || !finDate) {
      return NextResponse.json(
        { success: false, message: 'Dates/heures invalides' },
        { status: 400 }
      );
    }
    if (finDate.getTime() < debutDate.getTime()) {
      return NextResponse.json(
        { success: false, message: 'La date/heure de fin doit être postérieure au début' },
        { status: 400 }
      );
    }

    const normaliser = (valeur?: string) => (valeur || '').trim().toLowerCase();
    const n = (valeur?: any) => Number(valeur) || 0;

    let donneesCompletees: any[] = [];

    // 1. Ajouter les consultations (Le paiement en espèce)
    // Logique WinDev: POUR TOUT CONSULTATION
    const consultations = await Consultation.find({
      ...filtreConsultationFenetre(debutDate, finDate),
      ...FILTRE_HORS_EXAMEN_DIRECT,
      ...getTenantFilter(context)
    });

    for (const consultation of consultations) {      
      
      donneesCompletees.push({
        DateEncaissement: instantConsultation(consultation),
        Patient: consultation.PatientP,
        Assurance: consultation.assurance || '',
        Designation: consultation.designationC,
        Totalacte: n(consultation.PrixClinique),
        Taux: n(consultation.tauxAssurance),
        PartAssurance: n(consultation.PartAssurance),
        PartPatient: n(consultation.montantapayer),
        Montantencaisse: n(consultation.Montantencaisse),
        REMISE: 0,
        Restapayer: n(consultation.Restapayer),
        Medecin: consultation.Medecin || '',
        Modepaiement: consultation.Modepaiement || '',
        Type: 'CONSULTATION',
        TypeActe: 'CONSULTATION',
        Assure: consultation.Assure || 'NON',
        Caissiere: consultation.Caissiere || ''
      });
    }

    // 2. Ajouter les facturations (Le paiement en espèce et caution)
    // Logique WinDev: POUR TOUT FACTURATION
    // Requête élargie aux jours UTC : les ventes pharmacie ont une date seule
    // (minuit pile), l'instant exact est tranché en JS via instantFacturation.
    const facturations = (await Facturation.find({
      ...filtreFacturationLarge(debutDate, finDate),
      ...getTenantFilter(context)
    }).lean()).filter((f) => dansFenetre(instantFacturation(f), debutDate, finDate));

    const formatListeNumerotee = (items: string[]) =>
      items.map((item, index) => `${index + 1}. ${item}`).join('\n');

    const facturationIds = facturations.map((f) => f._id);
    const [lignesPrestation, lignesPrescription] = await Promise.all([
      LignePrestation.find({ idFacturation: { $in: facturationIds } }).lean(),
      PatientPrescription.find({ facturation: { $in: facturationIds } }).lean()
    ]);

    const prestationsParFacturation = new Map<string, string[]>();
    for (const ligne of lignesPrestation) {
      const cle = String(ligne.idFacturation || '');
      if (!cle) continue;
      const items = prestationsParFacturation.get(cle) || [];
      if (ligne.prestation) items.push(ligne.prestation);
      prestationsParFacturation.set(cle, items);
    }

    const prescriptionsParFacturation = new Map<string, string[]>();
    for (const prescription of lignesPrescription) {
      const cle = String(prescription.facturation || '');
      if (!cle) continue;
      const items = prescriptionsParFacturation.get(cle) || [];
      if (prescription.nomMedicament) items.push(prescription.nomMedicament);
      prescriptionsParFacturation.set(cle, items);
    }

    for (const facturation of facturations) {      
      
      let designationDetaillee = facturation.Designationtypeacte || '';
      
      if (modeAffichage === 'detail') {
        const facturationId = String(facturation._id);
        const designationNormalisee = normaliser(designationDetaillee);

        // En mode detail, afficher les lignes liées à la facturation.
        if (designationNormalisee === 'pharmacie') {
          const listeMedicaments = prescriptionsParFacturation.get(facturationId) || [];
          designationDetaillee = listeMedicaments.length
            ? formatListeNumerotee(listeMedicaments)
            : 'PHARMACIE';
        } else if (designationNormalisee === 'prestation') {
          const listePrestations = prestationsParFacturation.get(facturationId) || [];
          designationDetaillee = listePrestations.length
            ? formatListeNumerotee(listePrestations)
            : 'PRESTATION';
        } else {
          // Fallback: tenter d'afficher ce qui existe même si le type est atypique.
          const listeFallback = (prestationsParFacturation.get(facturationId) || [])
            .concat(prescriptionsParFacturation.get(facturationId) || []);
          if (listeFallback.length) {
            designationDetaillee = formatListeNumerotee(listeFallback);
          }
        }
      }

      donneesCompletees.push({
        DateEncaissement: instantFacturation(facturation),
        Patient: facturation.PatientP,
        Assurance: facturation.Assurance,
        Designation: designationDetaillee,
        Totalacte: n(facturation.Montanttotal),
        Taux: n(facturation.Taux),
        PartAssurance: n(facturation.PartAssuranceP),
        PartPatient: n(facturation.TotalapayerPatient),
        Montantencaisse: n(facturation.MontantRecu), // Utiliser MontantRecu (montant encaissé réel)
        REMISE: n(facturation.reduction),
        Restapayer: n(facturation.Restapayer),
        Medecin: facturation.NomMed || '',
        Modepaiement: facturation.Modepaiement || '',
        Type: 'FACTURATION',
        TypeActe: facturation.Designationtypeacte || 'AUTRES',
        Assure: facturation.Assure || 'NON',
        Caissiere: facturation.SaisiPar || ''
      });
    }

    // 3. Ajouter les encaissements existants
    // Logique WinDev: POUR TOUT ENCAISSEMENT_CAISSE
    const encaissements = await EncaissementCaisse.find({
      DateEncaissement: { $gte: debutDate, $lte: finDate },
      ...getTenantFilter(context)
    });

    for (const encaissement of encaissements) {     
      
      donneesCompletees.push({
        DateEncaissement: encaissement.DateEncaissement,
        Patient: encaissement.Patient,
        Assurance: encaissement.Assurance,
        Designation: encaissement.Designation || '',
        Totalacte: n(encaissement.Totalacte),
        Taux: n(encaissement.Taux),
        PartAssurance: n(encaissement.PartAssurance),
        PartPatient: 0, // Champ n'existe pas dans le modèle
        Montantencaisse: n(encaissement.Montantencaisse),
        REMISE: n(encaissement.REMISE),
        Restapayer: n(encaissement.Restapayer),
        Medecin: encaissement.Medecin || '',
        Modepaiement: encaissement.Modepaiement || '',
        Type: 'ENCAISSEMENT',
        // Designation vaut déjà la désignation du type d'acte pour les encaissements
        // liés à une facturation ; ceux liés à une consultation restent CONSULTATION.
        TypeActe: encaissement.IDCONSULTATION ? 'CONSULTATION' : (encaissement.Designation || 'AUTRES'),
        Assure: encaissement.Assure || 'NON',
        Caissiere: encaissement.Utilisateur || '' 
      });
    }

    // Appliquer les filtres selon la logique WinDev
    let donneesFiltrees = donneesCompletees;

    // Logique WinDev: SELON SEL_AFFICHAGE_ACTE
    if (modeAffichage === 'famille') {
      // PAR FAMILLE
      if (ongletActif === 'parCaissiere') {
        // CAS 1 - Par Caissière
        if (modePaiement !== 'TOUS LES PAIEMENTS' && modePaiement !== '') {
          // Logique WinDev: Paiement_par_mode_de_paiement()
          donneesFiltrees = donneesFiltrees.filter(item => 
            normaliser(item.Modepaiement) === normaliser(modePaiement)
          );
        }
        // Sinon: Logique WinDev: TOUS_LES_PAIEMENT_CAISSE()
      } else if (ongletActif === 'statutPatient') {
        // CAS 2 - Par Statut Patient
        // Logique WinDev: Tous_paiement_par_typePatient()
        if (typePatient !== '') {
          donneesFiltrees = donneesFiltrees.filter(item => {
            // Mapper les valeurs du type patient aux valeurs du champ Assure
            if (typePatient === 'NON ASSURE') {
              return normaliser(item.Assure) === 'non' || normaliser(item.Assure) === '';
            } else if (typePatient === 'TARIF MUTUALISTE') {
              return normaliser(item.Assure) === 'mutualiste';
            } else if (typePatient === 'TARIF ASSURE') {
              return normaliser(item.Assure) === 'oui' || normaliser(item.Assure) === 'assure';
            }
            return false;
          });
        }
      }
    } else {
      // PAR DETAIL - même logique que PAR FAMILLE
      if (ongletActif === 'parCaissiere') {
        if (modePaiement !== 'TOUS LES PAIEMENTS' && modePaiement !== '') {
          // Logique WinDev: Paiement_par_mode_de_paiement_detail()
          donneesFiltrees = donneesFiltrees.filter(item => 
            normaliser(item.Modepaiement) === normaliser(modePaiement)
          );
        }
      } else if (ongletActif === 'statutPatient') {
        if (typePatient !== '') {
          // Logique WinDev: Tous_paiement_par_typePatient_detail()
          donneesFiltrees = donneesFiltrees.filter(item => {
            // Mapper les valeurs du type patient aux valeurs du champ Assure
            if (typePatient === 'NON ASSURE') {
              return normaliser(item.Assure) === 'non' || normaliser(item.Assure) === '';
            } else if (typePatient === 'TARIF MUTUALISTE') {
              return normaliser(item.Assure) === 'mutualiste';
            } else if (typePatient === 'TARIF ASSURE') {
              return normaliser(item.Assure) === 'oui' || normaliser(item.Assure) === 'assure';
            }
            return false;
          });
        }
      }
    }

    // Logique WinDev: Filtrer par caissière si spécifiée
    // SI COMBO_Choisir_la_caissière..ValeurAffichée <> "" ALORS
    //   TABLE_ESPECE.SupprimeTout()
    //   Tous_paiement_par_caissière()
    // FIN
    if (caissiere !== '') {
      const caissiereNormalisee = normaliser(caissiere);
      const motsCaissiere = caissiereNormalisee.split(/\s+/).filter(Boolean);
      donneesFiltrees = donneesFiltrees.filter(item => {
        const itemNormalise = normaliser(item.Caissiere);
        return motsCaissiere.every(mot => itemNormalise.includes(mot));
      });
    }

    // Logique WinDev: TableTrie(TABLE_ESPECE,"+COL_DateActe")
    donneesFiltrees.sort((a, b) => 
      new Date(a.DateEncaissement).getTime() - new Date(b.DateEncaissement).getTime()
    );

    // Calculer les totaux
    const totaux = {
      totalActe: donneesFiltrees.reduce((sum, item) => sum + (item.Totalacte || 0), 0),
      totalAssurance: donneesFiltrees.reduce((sum, item) => sum + (item.PartAssurance || 0), 0),
      totalEncaisse: donneesFiltrees.reduce((sum, item) => sum + (item.Montantencaisse || 0), 0),
      totalReste: donneesFiltrees.reduce((sum, item) => sum + (item.Restapayer || 0), 0)
    };

    // Regroupement par type d'acte (fiche suivi de recette par type d'acte) :
    // chaque type garde ses lignes triées par date et cumule ses sous-totaux.
    const creerGroupe = (typeActe: string) => ({
      typeActe,
      nombre: 0,
      totalActe: 0,
      totalAssurance: 0,
      totalPatient: 0,
      totalEncaisse: 0,
      totalRemise: 0,
      totalReste: 0
    });
    const groupesMap = new Map<string, ReturnType<typeof creerGroupe>>();
    for (const item of donneesFiltrees) {
      const libelle = String(item.TypeActe || 'AUTRES').trim().toUpperCase() || 'AUTRES';
      const groupe = groupesMap.get(libelle) || creerGroupe(libelle);
      groupe.nombre += 1;
      groupe.totalActe += n(item.Totalacte);
      groupe.totalAssurance += n(item.PartAssurance);
      groupe.totalPatient += n(item.PartPatient);
      groupe.totalEncaisse += n(item.Montantencaisse);
      groupe.totalRemise += n(item.REMISE);
      groupe.totalReste += n(item.Restapayer);
      groupesMap.set(libelle, groupe);
    }
    const groupes = [...groupesMap.values()]
      .sort((a, b) => a.typeActe.localeCompare(b.typeActe, 'fr'));

    return NextResponse.json({
      success: true,
      data: donneesFiltrees,
      groupes: groupes,
      totaux: totaux,
      count: donneesFiltrees.length,
      session: session || null,
      periode: { debut: debutDate.toISOString(), fin: finDate.toISOString() }
    });

  } catch (error) {
    console.error('Erreur lors de la récupération des données du point de caisse:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: 'Erreur lors de la récupération des données du point de caisse',
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}
