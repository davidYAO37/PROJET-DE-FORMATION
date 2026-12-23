'use client';

import { useState, useEffect } from 'react';
import { Modal, Form, Button, Table, Card, Tabs, Tab, Dropdown } from 'react-bootstrap';
import { FaCalendarAlt, FaFilter, FaPrint, FaUser, FaCreditCard, FaLayerGroup, FaCalendarDay, FaCalendarCheck, FaEye, FaUserTie } from 'react-icons/fa';
import { generatePrintHeader, generatePrintFooter, createPrintWindow, createPrintWindowWithoutHeader, extractContentWithoutHeaderAndFooter } from '@/utils/printRecu';
import { useEntreprise } from '@/hooks/useEntreprise';

interface PointCaisseModalProps {
  show: boolean;
  onHide: () => void;
}

interface Encaissement {
  _id: string;
  DateEncaissement: string | Date;
  Type: string;
  Patient: string;
  Assurance: string;
  Designation: string;
  Totalacte: number;
  Taux: number;
  PartAssurance: number;
  PartPatient: number;
  Montantencaisse: number;
  REMISE: number;
  Restapayer: number;
  Medecin: string;
  Caissiere: string;
  TypeActe?: string;
}

interface GroupeTypeActe {
  typeActe: string;
  nombre: number;
  totalActe: number;
  totalAssurance: number;
  totalPatient: number;
  totalEncaisse: number;
  totalRemise: number;
  totalReste: number;
}

/** Affiche la partie date calendaire sans décalage fuseau (préfixe YYYY-MM-DD des ISO Mongo). */
function formaterDateColonne(valeur: string | Date | undefined | null): string {
  if (valeur === undefined || valeur === null || valeur === '') return '';
  if (valeur instanceof Date) {
    if (Number.isNaN(valeur.getTime())) return '';
    return valeur.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }
  const s = String(valeur).trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const [, y, m, d] = ymd;
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }
  return s;
}

const PointCaisseModal: React.FC<PointCaisseModalProps> = ({ show, onHide }) => {
  const [encaissements, setEncaissements] = useState<Encaissement[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [modeAffichage, setModeAffichage] = useState<'famille' | 'detail'>('famille');
  const [ongletActif, setOngletActif] = useState<'parCaissiere' | 'statutPatient'>('parCaissiere');
  const [modePaiement, setModePaiement] = useState('TOUS LES PAIEMENTS');
  const [typePatient, setTypePatient] = useState('');
  const [caissiere, setCaissiere] = useState('');
  const [modesPaiement, setModesPaiement] = useState<string[]>([]);
  const [caissieres, setCaissieres] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionId, setSessionId] = useState('');
  const { entreprise } = useEntreprise();

  // Initialiser les dates avec le mois actuel
  useEffect(() => {
    const now = new Date();
    const premierJour = new Date(now.getFullYear(), now.getMonth(), 1);
    const dernierJour = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    setDateDebut(premierJour.toISOString().split('T')[0]);
    setDateFin(dernierJour.toISOString().split('T')[0]);
  }, []);

  // Charger les modes de paiement depuis le modèle
  useEffect(() => {
    const chargerModesPaiement = async () => {
      try {
        const response = await fetch('/api/modepaiement');
        if (response.ok) {
          const data = await response.json();
          setModesPaiement(data.data || []);
        }
      } catch (error) {
        console.error('Erreur lors du chargement des modes de paiement:', error);
      }
    };

    chargerModesPaiement();
  }, []);

  // Charger les caissières de la même société
  useEffect(() => {
    const chargerCaissieres = async () => {
      try {
        // Identifier l'utilisateur courant pour le sélectionner par défaut
        const uidUtilisateur = localStorage.getItem('uid');

        {
          const response = await fetch('/api/utilisateurs');
          if (response.ok) {
            const data = await response.json();
            const tous = data.data || [];
            // Ne garder que les rôles pouvant encaisser à la caisse
            const caissiereRoles = ['caisse', 'accueil-caisse', 'accueil', 'admin'];
            const filtres = tous.filter((user: any) => caissiereRoles.includes(user.type));
            const liste = filtres.length > 0 ? filtres : tous;
            setCaissieres(liste);

            // Sélectionner l'utilisateur actuel par défaut
            if (uidUtilisateur) {
              const utilisateurActuel = liste.find((user: any) =>
                user.uid === uidUtilisateur
              );
              if (utilisateurActuel) {
                setCaissiere(`${utilisateurActuel.nom} ${utilisateurActuel.prenom}`);
              }
            }
          }
        }
      } catch (error) {
        console.error('Erreur lors du chargement des caissières:', error);
      }
    };

    chargerCaissieres();
  }, []);

  // Charger les sessions de caisse (visibles selon le rôle : ses propres sessions ou toutes)
  useEffect(() => {
    const chargerSessions = async () => {
      try {
        const response = await fetch('/api/sessioncaisse?liste=1');
        if (response.ok) {
          const data = await response.json();
          setSessions(data.data || []);
        }
      } catch (error) {
        console.error('Erreur lors du chargement des sessions de caisse:', error);
      }
    };
    chargerSessions();
  }, []);

  // Charger les encaissements selon les filtres
  const chargerEncaissements = async (overrides?: Partial<{
    dateDebut: string;
    dateFin: string;
    modeAffichage: 'famille' | 'detail';
    ongletActif: 'parCaissiere' | 'statutPatient';
    modePaiement: string;
    typePatient: string;
    caissiere: string;
    sessionId: string;
  }>): Promise<Encaissement[]> => {
    const filtres = {
      dateDebut,
      dateFin,
      modeAffichage,
      ongletActif,
      modePaiement,
      typePatient,
      caissiere,
      sessionId,
      ...overrides
    };

    if (!filtres.sessionId && (!filtres.dateDebut || !filtres.dateFin)) {
      alert('Veuillez sélectionner une période');
      return [];
    }

    setLoading(true);
    try {
      // Construire l'URL avec les paramètres de filtre
      const params = new URLSearchParams({
        dateDebut: filtres.dateDebut,
        dateFin: filtres.dateFin,
        modeAffichage: filtres.modeAffichage,
        ongletActif: filtres.ongletActif,
        modePaiement: filtres.modePaiement,
        typePatient: filtres.typePatient,
        caissiere: filtres.caissiere
      });
      if (filtres.sessionId) params.set('sessionId', filtres.sessionId);

      const response = await fetch(`/api/pointcaisse?${params}`);

      if (response.ok) {
        const data = await response.json();

        if (data.success) {
          const liste = data.data || [];
          setEncaissements(liste);
          return liste;
        } else {
          console.error('Erreur API:', data.message);
          setEncaissements([]);
          return [];
        }
      } else {
        console.error('Erreur HTTP:', response.status);
        setEncaissements([]);
        return [];
      }
    } catch (error) {
      console.error('Erreur:', error);
      alert('Erreur de chargement des données');
      setEncaissements([]);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Charge le point avec les mêmes filtres et récupère le regroupement par type d'acte
  const chargerPointParTypeActe = async (): Promise<{ lignes: Encaissement[]; groupes: GroupeTypeActe[] }> => {
    if (!sessionId && (!dateDebut || !dateFin)) {
      alert('Veuillez sélectionner une période');
      return { lignes: [], groupes: [] };
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        dateDebut,
        dateFin,
        modeAffichage,
        ongletActif,
        modePaiement,
        typePatient,
        caissiere
      });
      if (sessionId) params.set('sessionId', sessionId);

      const response = await fetch(`/api/pointcaisse?${params}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        return { lignes: [], groupes: [] };
      }
      return { lignes: data.data || [], groupes: data.groupes || [] };
    } catch (error) {
      console.error('Erreur:', error);
      return { lignes: [], groupes: [] };
    } finally {
      setLoading(false);
    }
  };

  // Calculer les totaux
  const calculerTotaux = () => {
    const totalActe = encaissements.reduce((sum, enc) => sum + (enc.Totalacte || 0), 0);
    const totalAssurance = encaissements.reduce((sum, enc) => sum + (enc.PartAssurance || 0), 0);
    const totalPatient = encaissements.reduce((sum, enc) => sum + (enc.PartPatient || 0), 0);
    const totalRemise = encaissements.reduce((sum, enc) => sum + (enc.REMISE || 0), 0);
    const totalEncaisse = encaissements.reduce((sum, enc) => sum + (enc.Montantencaisse || 0), 0);
    const totalReste = encaissements.reduce((sum, enc) => sum + (enc.Restapayer || 0), 0);

    return {
      totalActe,
      totalAssurance,
      totalPatient,
      totalRemise,
      totalEncaisse,
      totalReste
    };
  };

  // Libellés d'impression (logique WinDev)
  const majuscule = (s: string) => (s || '').toUpperCase();
  const echapperHtml = (s: string) =>
    (s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const libellePointFicheRecette = (): string => {
    const gsMaCaissiere = (caissiere || '').trim();
    if (gsMaCaissiere === '') {
      return 'Point de toutes les caisses';
    }
    return `Point de :\t${gsMaCaissiere}`;
  };

  const libelleEtTitreSuiviActivites = (): { LIB_Caissiere: string; TITREDOC: string } => {
    const gsTypePatient = (typePatient || '').trim();
    const gsMaCaissiere = (caissiere || '').trim();
    const gsModepaiement = (modePaiement || '').trim();

    if (gsTypePatient === '') {
      let LIB_Caissiere: string;
      if (gsMaCaissiere === '') {
        LIB_Caissiere = `PAIEMENT ${majuscule(gsModepaiement)} DE LA CAISSE`;
      } else {
        LIB_Caissiere = `POINT : ${majuscule(gsModepaiement)} DE L'AGENT\t${majuscule(gsMaCaissiere)}`;
      }
      const TITREDOC = `FICHE SUIVI DE RECETTE ${majuscule(gsModepaiement)} / CREDIT`;
      return { LIB_Caissiere, TITREDOC };
    }
    const LIB_Caissiere = `PAIEMENT ${majuscule(gsTypePatient)} DE LA CAISSE`;
    const TITREDOC = `FICHE SUIVI DE RECETTE ${majuscule(gsTypePatient)} / CREDIT`;
    return { LIB_Caissiere, TITREDOC };
  };

  // Fonction pour générer le contenu imprimable formaté
  const genererContenuImprimable = (type: 'suivi' | 'fiche', donnees: Encaissement[] = encaissements) => {
    const { LIB_Caissiere: libSuivi, TITREDOC } = libelleEtTitreSuiviActivites();
    const libFiche = libellePointFicheRecette();

    const titreDocument =
      type === 'suivi' ? TITREDOC : 'FICHE SUIVI DE RECETTE EN ESPECE';
    const sousTeteImpression =
      type === 'suivi'
        ? echapperHtml(libSuivi)
        : echapperHtml(libFiche);

    const contenu = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${echapperHtml(titreDocument)}</title>
    <style>
        @page {
            margin: 1cm;
            size: A4 portrait;
        }
        body {
            font-family: 'Times New Roman', serif;
            font-size: 12px;
            margin: 0;
            padding: 20px;
        }
        .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
        }
        .titre {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .periode {
            font-size: 14px;
            margin-bottom: 5px;
        }
        .point {
            font-size: 14px;
            font-weight: bold;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
        }
        th {
            background-color: #f0f0f0;
            border: 1px solid #000;
            padding: 8px;
            text-align: center;
            font-weight: bold;
            font-size: 11px;
        }
        td {
            border: 1px solid #000;
            padding: 6px;
            font-size: 11px;
        }
        .text-center {
            text-align: center;
        }
        .text-right {
            text-align: right;
        }
        .total-row {
            background-color: #e0e0e0;
            font-weight: bold;
        }
        .footer {
            margin-top: 30px;
            text-align: right;
            font-size: 11px;
        }
        @media print {
            body { margin: 0; }
            .no-print { display: none; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="titre">${echapperHtml(titreDocument)}</div>
        <div class="periode">Période du ${new Date(dateDebut).toLocaleDateString('fr-FR')} au ${new Date(dateFin).toLocaleDateString('fr-FR')}</div>
        <div class="point" style="white-space: pre-wrap">${sousTeteImpression}</div>
    </div>
    
    <table>
        <thead>
            ${type === 'fiche' ? `
            <tr>
                <th>Date</th>
                <th>Patient</th>
                <th>Assurance</th>
                <th>Designation</th>
                <th>Taux</th>
                <th>PartPatient</th>
                <th>Medecin</th>
            </tr>
            ` : `
            <tr>
                <th>Date</th>
                <th>Patient</th>
                <th>Assurance</th>
                <th>Designation</th>
                <th>Total Acte</th>
                <th>Taux</th>
                <th>Part Assurance</th>
                <th>Part Patient</th>
                <th>Montant Encaissé</th>
                <th>Remise</th>
                <th>Reste à Payer</th>
                <th>Médecin</th>
            </tr>
            `}
        </thead>
        <tbody>
            ${donnees.map(enc => type === 'fiche' ? `
                <tr>
                    <td class="text-center">${formaterDateColonne(enc.DateEncaissement)}</td>
                    <td>${enc.Patient || ''}</td>
                    <td>${enc.Assurance || ''}</td>
                    <td>${enc.Designation || ''}</td>
                    <td class="text-center">${enc.Taux || 0}%</td>
                    <td class="text-right">${enc.PartPatient?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td>${enc.Medecin || ''}</td>
                </tr>
            ` : `
                <tr>
                    <td class="text-center">${formaterDateColonne(enc.DateEncaissement)}</td>
                    <td>${enc.Patient || ''}</td>
                    <td>${enc.Assurance || ''}</td>
                    <td>${enc.Designation || ''}</td>
                    <td class="text-end">${enc.Totalacte?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td class="text-center">${enc.Taux || 0}%</td>
                    <td class="text-end">${enc.PartAssurance?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td class="text-end">${enc.PartPatient?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td class="text-end">${enc.Montantencaisse?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td class="text-end">${enc.REMISE?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td class="text-end">${enc.Restapayer?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                    <td>${enc.Medecin || ''}</td>
                </tr>
            `).join('')}
        </tbody>
        ${type === 'fiche' ? `
        <tfoot>
            <tr class="total-row">
                <td colspan="5" class="text-right">TOTAL PART PATIENT :</td>
                <td class="text-right">${donnees.reduce((sum, enc) => sum + (enc.PartPatient || 0), 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                <td></td>
            </tr>
        </tfoot>
        ` : `
        <tfoot>
            <tr class="total-row">
                <td colspan="4" class="text-right">TOTAL :</td>
                <td class="text-right">${totaux.totalActe?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td></td>
                <td class="text-right">${totaux.totalAssurance?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td class="text-right">${totaux.totalPatient?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td class="text-right">${totaux.totalEncaisse?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td class="text-right">${totaux.totalRemise?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td class="text-right">${totaux.totalReste?.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) || 0}</td>
                <td></td>
            </tr>
        </tfoot>
        `}
    </table>
    
    <div class="footer">
        Imprimé par ${localStorage.getItem('uid') || 'Utilisateur'} le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}
    </div>
</body>
</html>`;

    return contenu;
  };

  // Fiche suivi de recette regroupée par type d'acte (Consultation, Examen
  // biologique, etc.) avec sous-total par type et total général.
  const genererContenuImprimableTypeActe = (lignes: Encaissement[], groupes: GroupeTypeActe[]) => {
    const { LIB_Caissiere } = libelleEtTitreSuiviActivites();
    const titreDocument = "FICHE SUIVI DE RECETTE PAR TYPE D'ACTE";
    const sousTeteImpression = echapperHtml(LIB_Caissiere);

    const fmtN = (v?: number) => (v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
    const cleGroupe = (v?: string) => (v || 'AUTRES').trim().toUpperCase() || 'AUTRES';

    const corpsGroupes = groupes.map(g => {
      const lignesGroupe = lignes.filter(l => cleGroupe(l.TypeActe) === g.typeActe);
      // Détail du sous-total : les lignes "--Encaissement--" (paiements postérieurs)
      // sont totalisées à part du total des actes du type.
      const totalEncaissementsGroupe = lignesGroupe
        .filter(l => l.Type === 'ENCAISSEMENT')
        .reduce((s, l) => s + (l.Montantencaisse || 0), 0);
      const totalActesGroupe = lignesGroupe
        .filter(l => l.Type !== 'ENCAISSEMENT')
        .reduce((s, l) => s + (l.Montantencaisse || 0), 0);
      return `
        <tr class="groupe-titre">
          <td colspan="12">${echapperHtml(g.typeActe)} (${g.nombre} ligne${g.nombre > 1 ? 's' : ''})</td>
        </tr>
        ${lignesGroupe.map(enc => `
          <tr>
            <td class="text-center">${formaterDateColonne(enc.DateEncaissement)}</td>
            <td>${enc.Patient || ''}</td>
            <td>${enc.Assurance || ''}</td>
            <td>${enc.Designation || ''}</td>
            <td class="text-end">${fmtN(enc.Totalacte)}</td>
            <td class="text-center">${enc.Taux || 0}%</td>
            <td class="text-end">${fmtN(enc.PartAssurance)}</td>
            <td class="text-end">${fmtN(enc.PartPatient)}</td>
            <td class="text-end">${fmtN(enc.Montantencaisse)}</td>
            <td class="text-end">${fmtN(enc.REMISE)}</td>
            <td class="text-end">${fmtN(enc.Restapayer)}</td>
            <td>${enc.Medecin || ''}</td>
          </tr>
        `).join('')}
        <tr class="sous-total">
          <td colspan="4" class="text-right">TOTAL ${echapperHtml(g.typeActe)} :</td>
          <td class="text-end">${fmtN(g.totalActe)}</td>
          <td></td>
          <td class="text-end">${fmtN(g.totalAssurance)}</td>
          <td class="text-end">${fmtN(g.totalPatient)}</td>
          <td class="text-end">${fmtN(g.totalEncaisse)}</td>
          <td class="text-end">${fmtN(g.totalRemise)}</td>
          <td class="text-end">${fmtN(g.totalReste)}</td>
          <td></td>
        </tr>
        <tr class="detail-sous-total">
          <td colspan="12" class="text-center">
            Encaissement = <strong>${fmtN(totalEncaissementsGroupe)}</strong>
            &nbsp;&nbsp;&nbsp;&nbsp;
            Total ${echapperHtml(g.typeActe)} = <strong>${fmtN(totalActesGroupe)}</strong>
          </td>
        </tr>`;
    }).join('');

    const totauxGeneraux = groupes.reduce((acc, g) => ({
      totalActe: acc.totalActe + g.totalActe,
      totalAssurance: acc.totalAssurance + g.totalAssurance,
      totalPatient: acc.totalPatient + g.totalPatient,
      totalEncaisse: acc.totalEncaisse + g.totalEncaisse,
      totalRemise: acc.totalRemise + g.totalRemise,
      totalReste: acc.totalReste + g.totalReste,
    }), { totalActe: 0, totalAssurance: 0, totalPatient: 0, totalEncaisse: 0, totalRemise: 0, totalReste: 0 });

    const totalEncaissementsGeneral = lignes
      .filter(l => l.Type === 'ENCAISSEMENT')
      .reduce((s, l) => s + (l.Montantencaisse || 0), 0);
    const totalActesGeneral = lignes
      .filter(l => l.Type !== 'ENCAISSEMENT')
      .reduce((s, l) => s + (l.Montantencaisse || 0), 0);

    const contenu = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${echapperHtml(titreDocument)}</title>
    <style>
        @page {
            margin: 1cm;
            size: A4 portrait;
        }
        body {
            font-family: 'Times New Roman', serif;
            font-size: 12px;
            margin: 0;
            padding: 20px;
        }
        .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
        }
        .titre {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .periode {
            font-size: 14px;
            margin-bottom: 5px;
        }
        .point {
            font-size: 14px;
            font-weight: bold;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
        }
        th {
            background-color: #f0f0f0;
            border: 1px solid #000;
            padding: 8px;
            text-align: center;
            font-weight: bold;
            font-size: 11px;
        }
        td {
            border: 1px solid #000;
            padding: 6px;
            font-size: 11px;
        }
        .text-center {
            text-align: center;
        }
        .text-right {
            text-align: right;
        }
        .groupe-titre {
            background-color: #d9d9d9;
            font-weight: bold;
            font-size: 12px;
        }
        .sous-total {
            background-color: #ececec;
            font-weight: bold;
        }
        .detail-sous-total {
            background-color: #fafafa;
            font-style: italic;
            font-size: 11px;
        }
        .total-row {
            background-color: #e0e0e0;
            font-weight: bold;
        }
        .footer {
            margin-top: 30px;
            text-align: right;
            font-size: 11px;
        }
        @media print {
            body { margin: 0; }
            .no-print { display: none; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="titre">${echapperHtml(titreDocument)}</div>
        <div class="periode">Période du ${new Date(dateDebut).toLocaleDateString('fr-FR')} au ${new Date(dateFin).toLocaleDateString('fr-FR')}</div>
        <div class="point" style="white-space: pre-wrap">${sousTeteImpression}</div>
    </div>

    <table>
        <thead>
            <tr>
                <th>Date</th>
                <th>Patient</th>
                <th>Assurance</th>
                <th>Designation</th>
                <th>Total Acte</th>
                <th>Taux</th>
                <th>Part Assurance</th>
                <th>Part Patient</th>
                <th>Montant Encaissé</th>
                <th>Remise</th>
                <th>Reste à Payer</th>
                <th>Médecin</th>
            </tr>
        </thead>
        <tbody>
            ${corpsGroupes}
        </tbody>
        <tfoot>
            <tr class="total-row">
                <td colspan="4" class="text-right">TOTAL GÉNÉRAL :</td>
                <td class="text-right">${fmtN(totauxGeneraux.totalActe)}</td>
                <td></td>
                <td class="text-right">${fmtN(totauxGeneraux.totalAssurance)}</td>
                <td class="text-right">${fmtN(totauxGeneraux.totalPatient)}</td>
                <td class="text-right">${fmtN(totauxGeneraux.totalEncaisse)}</td>
                <td class="text-right">${fmtN(totauxGeneraux.totalRemise)}</td>
                <td class="text-right">${fmtN(totauxGeneraux.totalReste)}</td>
                <td></td>
            </tr>
            <tr class="detail-sous-total">
                <td colspan="12" class="text-center">
                    Encaissement = <strong>${fmtN(totalEncaissementsGeneral)}</strong>
                    &nbsp;&nbsp;&nbsp;&nbsp;
                    Total général = <strong>${fmtN(totalActesGeneral)}</strong>
                </td>
            </tr>
        </tfoot>
    </table>

    <div class="footer">
        Imprimé par ${localStorage.getItem('uid') || 'Utilisateur'} le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}
    </div>
</body>
</html>`;

    return contenu;
  };

  const imprimerTypeActeAvecEntete = async () => {
    const { lignes, groupes } = await chargerPointParTypeActe();
    if (!lignes.length) {
      alert('Aucune donnée pour la période sélectionnée');
      return;
    }
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimableTypeActe(lignes, groupes);
    contenuDiv.id = 'print-content-fiche-type-acte';
    document.body.appendChild(contenuDiv);

    try {
      const headerHTML = generatePrintHeader(entreprise);
      const footerHTML = generatePrintFooter(entreprise);
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      createPrintWindow("Fiche de Suivi de Recette par Type d'Acte", headerHTML, restContent, footerHTML);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };

  const imprimerTypeActeSansEntete = async () => {
    const { lignes, groupes } = await chargerPointParTypeActe();
    if (!lignes.length) {
      alert('Aucune donnée pour la période sélectionnée');
      return;
    }
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimableTypeActe(lignes, groupes);
    contenuDiv.id = 'print-content-fiche-type-acte';
    document.body.appendChild(contenuDiv);

    try {
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      createPrintWindowWithoutHeader("Fiche de Suivi de Recette par Type d'Acte (sans entête)", restContent);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };


  const imprimerSuiviActivitesAvecEntete = () => {
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimable('suivi');
    contenuDiv.id = 'print-content-suivi-activites';
    document.body.appendChild(contenuDiv);
    
    try {
      const headerHTML = generatePrintHeader(entreprise);
      const footerHTML = generatePrintFooter(entreprise);
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      
      createPrintWindow('Suivi des Activités de la Caisse', headerHTML, restContent, footerHTML);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };

  const imprimerSuiviActivitesSansEntete = () => {
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimable('suivi');
    contenuDiv.id = 'print-content-suivi-activites';
    document.body.appendChild(contenuDiv);
    
    try {
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      createPrintWindowWithoutHeader('Suivi des Activités de la Caisse (sans entête)', restContent);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };

 

  const imprimerFicheSuiviRecetteAvecEntete = async () => {
    let gsMaCaissiere = "";
    if (!caissiere || caissiere === "") {
      gsMaCaissiere = "";
    } else {
      gsMaCaissiere = caissiere;
    }

    // Recharger avant impression pour garantir les données à jour.
    const donneesImpression = await chargerEncaissements();
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimable('fiche', donneesImpression);
    contenuDiv.id = 'print-content-fiche-recette';
    document.body.appendChild(contenuDiv);
    
    try {
      const headerHTML = generatePrintHeader(entreprise);
      const footerHTML = generatePrintFooter(entreprise);
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      
      createPrintWindow('Fiche de Suivi de Recette', headerHTML, restContent, footerHTML);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };

  const imprimerFicheSuiviRecetteSansEntete = async () => {
    let gsMaCaissiere = "";
    if (!caissiere || caissiere === "") {
      gsMaCaissiere = "";
    } else {
      gsMaCaissiere = caissiere;
    }

    // Recharger avant impression pour garantir les données à jour.
    const donneesImpression = await chargerEncaissements();
    const contenuDiv = document.createElement('div');
    contenuDiv.innerHTML = genererContenuImprimable('fiche', donneesImpression);
    contenuDiv.id = 'print-content-fiche-recette';
    document.body.appendChild(contenuDiv);
    
    try {
      const restContent = extractContentWithoutHeaderAndFooter(contenuDiv.innerHTML);
      createPrintWindowWithoutHeader('Fiche de Suivi de Recette (sans entête)', restContent);
    } finally {
      document.body.removeChild(contenuDiv);
    }
  };

  const totaux = calculerTotaux();

  // Obtenir le titre selon les filtres
  const getTitre = () => {
    let titre = 'LISTE DES ENCAISSEMENTS';

    // Logique WinDev pour l'onglet "Recherche Caissiere" (avec caissière et mode de paiement)
    if (ongletActif === 'parCaissiere') {
      // SI COMBO_Choisir_la_caissière..ValeurAffichée="" ALORS
      //   TABLE_ESPECE..Libellé="LISTE DES ENCAISSEMENTS"+" "+Majuscule(COMBO_Choisir_le_mode_de_paiement..ValeurAffichée)
      // SINON
      //   TABLE_ESPECE..Libellé="LISTE DES ENCAISSEMENTS"+" "+Majuscule(COMBO_Choisir_le_mode_de_paiement..ValeurAffichée)+" "+" DE"+" "+Majuscule(COMBO_Choisir_la_caissière..ValeurAffichée)
      // FIN
      if (modePaiement !== 'TOUS LES PAIEMENTS' && modePaiement !== '') {
        titre += ` ${modePaiement.toUpperCase()}`;
      }

      if (caissiere !== '') {
        titre += ` DE ${caissiere.toUpperCase()}`;
      }
    } else {
      // Logique WinDev pour l'onglet "Par Statut Patient" (type de patient)
      // TABLE_ESPECE..Libellé="LISTE DES ENCAISSEMENTS"+" "+Majuscule(COMBO_Choisir_le_type_patient..ValeurAffichée)
      if (typePatient !== '') {
        titre += ` ${typePatient.toUpperCase()}`;
      }
    }

    return titre;
  };

  return (
    <Modal
 show={show}
 onHide={onHide}
 size="xl" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="bg-primary text-white">
        <Modal.Title className="d-flex align-items-center">
          <FaCalendarAlt className="me-2" />
          Point de Caisse
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>
        {/* Formulaire de filtrage professionnel */}
        <Card className="border-0 shadow-sm mb-4">
          <Card.Header className="bg-gradient-primary text-white py-3">
            <div className="d-flex align-items-center">
              <FaFilter className="me-2" />
              <h6 className="mb-0 fw-bold">Filtres de Recherche</h6>
            </div>
          </Card.Header>
          <Card.Body>
            {/* Première ligne de filtres */}
            <div className="row g-3 mb-3">
              <div className="col-md-4">
                <Form.Label className="fw-semibold text-muted small">
                  <FaCalendarDay className="me-1" />
                  Date Début
                </Form.Label>
                <Form.Control
                  type="date"
                  value={dateDebut}
                  onChange={(e) => setDateDebut(e.target.value)}
                  className="border-primary-subtle"
                />
              </div>

              <div className="col-md-4">
                <Form.Label className="fw-semibold text-muted small">
                  <FaCalendarCheck className="me-1" />
                  Date Fin
                </Form.Label>
                <Form.Control
                  type="date"
                  value={dateFin}
                  onChange={(e) => setDateFin(e.target.value)}
                  className="border-primary-subtle"
                />
              </div>

              <div className="col-md-4">
                <Form.Label className="fw-semibold text-muted small">
                  <FaUserTie className="me-1" />
                  Session de caisse (poste jour/nuit)
                </Form.Label>
                <Form.Select
                  value={sessionId}
                  onChange={(e) => {
                    const newSessionId = e.target.value;
                    setSessionId(newSessionId);
                    setEncaissements([]);
                    if (newSessionId) {
                      setTimeout(() => chargerEncaissements({ sessionId: newSessionId }), 100);
                    }
                  }}
                  className="border-primary-subtle"
                >
                  <option value="">Par période (dates)</option>
                  {sessions.map((s: any) => (
                    <option key={s._id} value={s._id}>
                      {s.caissiere} — {s.dateOuverture ? new Date(s.dateOuverture).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                      {s.statut === 'ouverte' ? ' (en cours)' : ''}
                    </option>
                  ))}
                </Form.Select>
              </div>

              <div className="col-md-4">
                <Form.Label className="fw-semibold text-muted small">
                  <FaEye className="me-1" />
                  Mode Affichage
                </Form.Label>
                <Form.Select
                  value={modeAffichage}
                  onChange={(e) => {
                    const newModeAffichage = e.target.value;

                    // Logique WinDev : TABLE_ESPECE.SupprimeTout()
                    setEncaissements([]);
                    setModeAffichage(newModeAffichage as 'famille' | 'detail');

                    // Recharger les données avec le nouveau mode d'affichage
                    setTimeout(() => {
                      chargerEncaissements({ modeAffichage: newModeAffichage as 'famille' | 'detail' });
                    }, 100);
                  }}
                  className="border-primary-subtle"
                >
                  <option value="famille">PAR FAMILLE</option>
                  <option value="detail">PAR DETAIL</option>
                </Form.Select>
              </div>
            </div>

            {/* Tabs pour les différents modes de recherche */}
            <div className="mt-4">
              <Tabs
                activeKey={ongletActif}
                onSelect={(k) => {
                  const nouvelOnglet = k as 'parCaissiere' | 'statutPatient';

                  // Logique WinDev : TABLE_ESPECE.SupprimeTout() au changement d'onglet
                  setEncaissements([]);
                  setOngletActif(nouvelOnglet);

                  // Réinitialiser les filtres spécifiques à l'onglet
                  if (nouvelOnglet === 'parCaissiere') {
                    // Réinitialiser les filtres de l'onglet statutPatient
                    setTypePatient('');
                  } else {
                    // Réinitialiser les filtres de l'onglet parCaissiere
                    setModePaiement('TOUS LES PAIEMENTS');
                    setCaissiere('');
                  }

                  // Recharger les données après le changement d'onglet
                  setTimeout(() => {
                    chargerEncaissements({
                      ongletActif: nouvelOnglet,
                      typePatient: nouvelOnglet === 'parCaissiere' ? '' : typePatient,
                      modePaiement: nouvelOnglet === 'statutPatient' ? 'TOUS LES PAIEMENTS' : modePaiement,
                      caissiere: nouvelOnglet === 'statutPatient' ? '' : caissiere
                    });
                  }, 100);
                }}
                className="mb-4"
              >
                <Tab eventKey="parCaissiere" title={
                  <span>
                    <FaUserTie className="me-2" />
                    Recherche par Caissière
                  </span>
                }>
                  <Card className="border-0 bg-light">
                    <Card.Body className="p-4">
                      <div className="row g-4">
                        <div className="col-md-6">
                          <Form.Label className="fw-semibold text-muted small">
                            <FaCreditCard className="me-1" />
                            Choisir le mode de paiement
                          </Form.Label>
                          <Form.Select
                            value={modePaiement}
                            onChange={(e) => {
                              const newModePaiement = e.target.value;

                              // Logique WinDev : gsModepaiement=MoiMême..ValeurAffichée
                              // ExécuteTraitement(BTN_Affiche_tous,trtClic)
                              setModePaiement(newModePaiement);

                              // Simuler l'exécution de BTN_Affiche_tous
                              // SELON SEL_AFFICHAGE_ACTE
                              if (modeAffichage === 'famille') {
                                // CAS 1 - PAR FAMILLE
                                if (ongletActif === 'parCaissiere') {
                                  // CAS 1 - Onglet caissière
                                  if (newModePaiement === 'TOUS LES PAIEMENTS' || newModePaiement === '') {
                                    // TOUS_LES_PAIEMENT_CAISSE()
                                    setEncaissements([]);
                                    setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                  } else {
                                    // Paiement_par_mode_de_paiement()
                                    setEncaissements([]);
                                    setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                  }
                                } else {
                                  // AUTRE CAS - Onglet statutPatient
                                  // TABLE_ESPECE.SupprimeTout()
                                  // Tous_paiement_par_typePatient()
                                  setEncaissements([]);
                                  setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                }
                              } else {
                                // CAS 2 - PAR DETAIL
                                if (ongletActif === 'parCaissiere') {
                                  if (newModePaiement === 'TOUS LES PAIEMENTS' || newModePaiement === '') {
                                    // TOUS_LES_PAIEMENT_CAISSE_detail()
                                    setEncaissements([]);
                                    setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                  } else {
                                    // Paiement_par_mode_de_paiement_detail()
                                    setEncaissements([]);
                                    setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                  }
                                } else {
                                  // AUTRE CAS - Onglet statutPatient
                                  // TABLE_ESPECE.SupprimeTout()
                                  // Tous_paiement_par_typePatient_detail()
                                  setEncaissements([]);
                                  setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                                }
                              }
                            }}
                            className="border-primary-subtle shadow-sm"
                          >
                            <option value="TOUS LES PAIEMENTS">TOUS LES PAIEMENTS</option>
                            {modesPaiement.map((mode: any, index) => (
                              <option key={index} value={mode.Modepaiement}>
                                {mode.Modepaiement}
                              </option>
                            ))}
                          </Form.Select>
                        </div>

                        <div className="col-md-6">
                          <Form.Label className="fw-semibold text-muted small">
                            <FaUserTie className="me-1" />
                            Choisir la caissière
                          </Form.Label>
                          <Form.Select
                            value={caissiere}
                            onChange={(e) => {
                              const newCaissiere = e.target.value;

                              if (!newCaissiere) {
                                setCaissiere("");
                                setModePaiement("TOUS LES PAIEMENTS");
                                setEncaissements([]);
                                setTimeout(() => chargerEncaissements({ caissiere: "", modePaiement: "TOUS LES PAIEMENTS" }), 100);
                                return;
                              }

                              setCaissiere(newCaissiere);
                              setEncaissements([]);
                              setTimeout(() => chargerEncaissements({ caissiere: newCaissiere }), 100);
                            }}
                            className="border-primary-subtle shadow-sm"
                          >
                            <option value="">Toutes les caissières</option>
                            {caissieres.map((caiss, index) => (
                              <option key={index} value={`${caiss.nom} ${caiss.prenom}`}>
                                {caiss.nom} {caiss.prenom}
                              </option>
                            ))}
                          </Form.Select>
                        </div>
                      </div>
                    </Card.Body>
                  </Card>
                </Tab>

                <Tab eventKey="statutPatient" title={
                  <span>
                    <FaUser className="me-2" />
                    Recherche par Statut Patient
                  </span>
                }>
                  <Card className="border-0 bg-light">
                    <Card.Body className="p-4">
                      <div className="row g-4">
                        <div className="col-md-6">
                          <Form.Label className="fw-semibold text-muted small">
                            <FaUser className="me-1" />
                            Choisir le type de patient
                          </Form.Label>
                          <Form.Select
                            value={typePatient}
                            onChange={(e) => {
                              const newTypePatient = e.target.value;

                              // Logique WinDev : SI MoiMême..ValeurAffichée="" ALORS
                              if (!newTypePatient) {
                                // ExécuteTraitement(BTN_Affiche_tous,trtClic) -> Charger tous les encaissements
                                setTypePatient("");
                                chargerEncaissements({ typePatient: "" });
                                return;
                              }

                              setTypePatient(newTypePatient);
                              chargerEncaissements({ typePatient: newTypePatient });
                            }}
                            className="border-primary-subtle shadow-sm"
                          >
                            <option value="">Tous</option>
                            <option value="NON ASSURE">NON ASSURE</option>
                            <option value="TARIF MUTUALISTE">TARIF MUTUALISTE</option>
                            <option value="TARIF ASSURE">TARIF ASSURE</option>
                          </Form.Select>
                        </div>
                      </div>
                    </Card.Body>
                  </Card>
                </Tab>
              </Tabs>
            </div>

            {/* Boutons d'action */}
            <div className="row mt-4">
              <div className="col-md-12">
                <Card className="border-0 bg-gradient-light">
                  <Card.Body className="p-3">
                    <div className="d-flex gap-3">
                      <Button
                        variant="outline-primary"
                        className="flex-fill py-2 px-4"
                        onClick={() => {
                          // Logique WinDev : ExécuteTraitement(BTN_Affiche_tous,trtClic)
                          // SELON SEL_AFFICHAGE_ACTE
                          setEncaissements([]); // TABLE_ESPECE.SupprimeTout()

                          if (modeAffichage === 'famille') {
                            // CAS 1 - PAR FAMILLE
                            if (ongletActif === 'parCaissiere') {
                              // CAS 1 - Onglet caissière
                              if (modePaiement === 'TOUS LES PAIEMENTS' || modePaiement === '') {
                                // TOUS_LES_PAIEMENT_CAISSE()
                                // Ne fait rien de spécial, charge tous les paiements
                              } else {
                                // Paiement_par_mode_de_paiement()
                                // Le filtre de mode paiement est déjà appliqué
                              }
                            } else {
                              // AUTRE CAS - Onglet statutPatient
                              // TABLE_ESPECE.SupprimeTout() - déjà fait
                              // Tous_paiement_par_typePatient()
                              // Le filtre de type patient est déjà appliqué
                            }
                          } else {
                            // CAS 2 - PAR DETAIL
                            if (ongletActif === 'parCaissiere') {
                              if (modePaiement === 'TOUS LES PAIEMENTS' || modePaiement === '') {
                                // TOUS_LES_PAIEMENT_CAISSE_detail()
                              } else {
                                // Paiement_par_mode_de_paiement_detail()
                              }
                            } else {
                              // AUTRE CAS - Onglet statutPatient
                              // TABLE_ESPECE.SupprimeTout() - déjà fait
                              // Tous_paiement_par_typePatient_detail()
                            }
                          }

                          // Recharger les données
                          setTimeout(() => {
                            chargerEncaissements();
                          }, 100);
                        }}
                      >
                        <FaFilter className="me-2" />
                        Afficher tous
                      </Button>
                      <Button
                        variant="primary"
                        className="flex-fill py-2 px-4"
                        onClick={() => chargerEncaissements()}
                        disabled={loading}
                      >
                        {loading ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-2" />
                            Chargement...
                          </>
                        ) : (
                          <>
                            <FaFilter className="me-2" />
                            Filtrer par critères
                          </>
                        )}
                      </Button>
                    </div>
                  </Card.Body>
                </Card>
              </div>
            </div>
          </Card.Body>
        </Card>

        {/* Titre dynamique */}
        <div className="row mb-4">
          <div className="col-md-12">
            <Card className="border-0 bg-primary text-white">
              <Card.Body className="text-center py-3">
                <h5 className="mb-0 fw-bold">
                  <FaCalendarAlt className="me-2" />
                  {getTitre()}
                </h5>
              </Card.Body>
            </Card>
          </div>
        </div>

        {/* Tableau des encaissements */}
        <Card className="border-0 shadow-sm">
          <Card.Header className="bg-dark text-white">
            <h6 className="mb-0">
              <FaCalendarAlt className="me-2" />
              Détail des Encaissements
            </h6>
          </Card.Header>
          <Card.Body className="p-0">
            <div className="table-responsive">
              <Table striped bordered hover className="mb-0">
                <thead className="table-primary">
                  <tr>
                    <th className="text-center">Date</th>
                    <th className="text-center">Type</th>
                    <th>Patient</th>
                    <th>Assurance</th>
                    <th>Désignation</th>
                    <th className="text-end">Total Acte</th>
                    <th className="text-center">Taux</th>
                    <th className="text-end">Part Assurance</th>
                    <th className="text-end">Part Patient</th>
                    <th className="text-end">Montant Encaissé</th>
                    <th className="text-end">Remise</th>
                    <th className="text-end">Reste à Payer</th>
                    <th>Médecin</th>
                    <th>Caissière</th>
                  </tr>
                </thead>
                <tbody>
                  {encaissements.map((encaissement, index) => (
                    <tr key={encaissement._id || index}>
                      <td className="text-center">{formaterDateColonne(encaissement.DateEncaissement)}</td>
                      <td className="text-center">{encaissement.Type}</td>
                      <td>{encaissement.Patient}</td>
                      <td>{encaissement.Assurance}</td>
                      <td
                        style={
                          modeAffichage === 'detail' && encaissement.Type === 'FACTURATION'
                            ? { whiteSpace: 'pre-line' }
                            : undefined
                        }
                      >
                        {encaissement.Designation}
                      </td>
                      <td className="text-end fw-semibold">{encaissement.Totalacte?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td className="text-center">{encaissement.Taux}%</td>
                      <td className="text-end">{encaissement.PartAssurance?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td className="text-end">{encaissement.PartPatient?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td className="text-end fw-bold text-success">{encaissement.Montantencaisse?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td className="text-end">{encaissement.REMISE?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td className="text-end text-danger">{encaissement.Restapayer?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                      <td>{encaissement.Medecin}</td>
                      <td>{encaissement.Caissiere}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="table-secondary fw-bold">
                  <tr>
                    <td colSpan={5} className="text-end">TOTAUX :</td>
                    <td className="text-end">{totaux.totalActe?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td></td>
                    <td className="text-end">{totaux.totalAssurance?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td className="text-end">{totaux.totalPatient?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td className="text-end">{totaux.totalEncaisse?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td className="text-end">{totaux.totalRemise?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td className="text-end">{totaux.totalReste?.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}</td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </Card.Body>
        </Card>

        {/* Boutons d'action */}
        <div className="row mt-4">
          <div className="col-md-12 text-center">
            <Card className="border-0 bg-light">
              <Card.Body className="p-3">
                <div className="d-flex gap-3 justify-content-center flex-wrap">
                  <Button variant="outline-secondary" onClick={onHide} className="px-4 py-2">
                    Fermer
                  </Button>
                  <Dropdown>
                    <Dropdown.Toggle variant="success" className="px-4 py-2">
                      <FaPrint className="me-2" />
                      SUIVIE DES ACTIVITES DE LA CAISSE
                    </Dropdown.Toggle>
                    <Dropdown.Menu>
                      <Dropdown.Item onClick={imprimerSuiviActivitesAvecEntete}>
                        🖨️ Imprimer avec entête
                      </Dropdown.Item>
                      <Dropdown.Item onClick={imprimerSuiviActivitesSansEntete}>
                        📄 Imprimer sans entête
                      </Dropdown.Item>
                    </Dropdown.Menu>
                  </Dropdown>
                  <Dropdown>
                    <Dropdown.Toggle variant="primary" className="px-4 py-2">
                      <FaPrint className="me-2" />
                      AFFICHER LA FICHE DE SUIVI DE RECETTE
                    </Dropdown.Toggle>
                    <Dropdown.Menu>
                      <Dropdown.Item onClick={imprimerFicheSuiviRecetteAvecEntete}>
                        🖨️ Imprimer avec entête
                      </Dropdown.Item>
                      <Dropdown.Item onClick={imprimerFicheSuiviRecetteSansEntete}>
                        📄 Imprimer sans entête
                      </Dropdown.Item>
                    </Dropdown.Menu>
                  </Dropdown>
                  <Dropdown>
                    <Dropdown.Toggle variant="info" className="px-4 py-2">
                      <FaLayerGroup className="me-2" />
                      FICHE SUIVI DE RECETTE PAR TYPE D'ACTE
                    </Dropdown.Toggle>
                    <Dropdown.Menu>
                      <Dropdown.Item onClick={imprimerTypeActeAvecEntete}>
                        🖨️ Imprimer avec entête
                      </Dropdown.Item>
                      <Dropdown.Item onClick={imprimerTypeActeSansEntete}>
                        📄 Imprimer sans entête
                      </Dropdown.Item>
                    </Dropdown.Menu>
                  </Dropdown>
                </div>
              </Card.Body>
            </Card>
          </div>
        </div>
      </Modal.Body>
    </Modal>
  );
};

export default PointCaisseModal;
