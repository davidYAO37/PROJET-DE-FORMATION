'use client';

import { useState, useEffect, useRef } from 'react';
import { Modal, Form, Button, Table, Card, Dropdown } from 'react-bootstrap';
import { FaCalendarAlt, FaPrint, FaUser, FaCreditCard, FaCalendarDay, FaCalendarCheck, FaEye, FaUserTie, FaSyncAlt, FaUndo, FaFileAlt } from 'react-icons/fa';
import { generatePrintHeader, generatePrintFooter, createPrintWindow, createPrintWindowWithoutHeader, extractContentWithoutHeaderAndFooter } from '@/utils/printRecu';
import { useEntreprise } from '@/hooks/useEntreprise';
import { useAuthUser } from '@/hooks/useAuthUser';
import type { BonCaisseDoc } from '@/utils/printBonCaisse';
import { calculerPeriodeRapide, type ClePeriodeRapide } from './periodeRapide';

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

/** Affiche JJ/MM/AAAA, plus l'heure HH:mm quand l'instant en porte une. */
function formaterDateColonne(valeur: string | Date | undefined | null): string {
  if (valeur === undefined || valeur === null || valeur === '') return '';
  const heureDe = (d: Date) =>
    d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (valeur instanceof Date) {
    if (Number.isNaN(valeur.getTime())) return '';
    return `${valeur.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })} ${heureDe(valeur)}`;
  }
  const s = String(valeur).trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const [, y, m, d] = ymd;
    const parsed = new Date(s);
    const avecHeure = s.includes('T') && !Number.isNaN(parsed.getTime());
    return `${d}/${m}/${y}${avecHeure ? ` ${heureDe(parsed)}` : ''}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })} ${heureDe(parsed)}`;
  }
  return s;
}

const GRADIENT_HEADER: React.CSSProperties = {
  background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)',
  color: '#fff',
  border: 'none',
};

const THEAD_STYLE: React.CSSProperties = {
  backgroundColor: '#f1f5f4',
  fontSize: '0.78rem',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: '#475569',
  position: 'sticky',
  top: 0,
  zIndex: 1,
};

const PRESETS: { cle: ClePeriodeRapide; libelle: string }[] = [
  { cle: 'aujourdhui', libelle: "Aujourd'hui" },
  { cle: 'hier', libelle: 'Hier' },
  { cle: 'semaine', libelle: 'Cette semaine' },
  { cle: 'semaineDerniere', libelle: 'Semaine dernière' },
  { cle: 'mois', libelle: 'Ce mois' },
  { cle: 'moisDernier', libelle: 'Mois dernier' },
  { cle: 'annee', libelle: 'Cette année' },
  { cle: '24h', libelle: 'Dernières 24 h' },
];

const PillType = ({ type }: { type?: string }) => {
  const styles: Record<string, { bg: string; c: string }> = {
    CONSULTATION: { bg: 'rgba(13,110,253,0.12)', c: '#0a58ca' },
    FACTURATION: { bg: 'rgba(13,202,240,0.18)', c: '#087990' },
    ENCAISSEMENT: { bg: 'rgba(25,135,84,0.12)', c: '#146c43' },
  };
  const s = styles[(type || '').toUpperCase()] || { bg: 'rgba(108,117,125,0.12)', c: '#495057' };
  return (
    <span
      className="d-inline-flex rounded-pill px-2 fw-semibold"
      style={{ fontSize: '0.68rem', lineHeight: '1.4', backgroundColor: s.bg, color: s.c }}
    >
      {type || '—'}
    </span>
  );
};

// Cellule texte tenue sur une ligne, tronquée avec infobulle
const CELLULE_TROP_PLEIN: React.CSSProperties = {
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: 150,
};

const PointCaisseModal: React.FC<PointCaisseModalProps> = ({ show, onHide }) => {
  const [encaissements, setEncaissements] = useState<Encaissement[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateDebut, setDateDebut] = useState('');
  const [heureDebut, setHeureDebut] = useState('00:00');
  const [dateFin, setDateFin] = useState('');
  const [heureFin, setHeureFin] = useState('23:59');
  const [periodeReponse, setPeriodeReponse] = useState<{ debut: string; fin: string } | null>(null);
  const [sessionInfo, setSessionInfo] = useState<any>(null);
  // Valeurs saisies par l'utilisateur avant la sélection d'une session,
  // restaurées au retour sur « Par période ».
  const periodeSaisie = useRef<{ dateDebut: string; heureDebut: string; dateFin: string; heureFin: string; preset: ClePeriodeRapide | 'personnalise' } | null>(null);
  const [modeAffichage, setModeAffichage] = useState<'famille' | 'detail'>('famille');
  const [ongletActif, setOngletActif] = useState<'parCaissiere' | 'statutPatient'>('parCaissiere');
  const [modePaiement, setModePaiement] = useState('TOUS LES PAIEMENTS');
  const [typePatient, setTypePatient] = useState('');
  const [caissiere, setCaissiere] = useState('');
  const [modesPaiement, setModesPaiement] = useState<string[]>([]);
  const [caissieres, setCaissieres] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [preset, setPreset] = useState<ClePeriodeRapide | 'personnalise'>('mois');
  const [mouvements, setMouvements] = useState<BonCaisseDoc[]>([]);
  const [recetteDepense, setRecetteDepense] = useState<{
    lignes: any[];
    totaux: { totalRecette: number; totalDepense: number; solde: number };
  }>({ lignes: [], totaux: { totalRecette: 0, totalDepense: 0, solde: 0 } });
  const { entreprise } = useEntreprise();
  const { user: authUser } = useAuthUser();

  // Mouvements divers (bons d'entrée/sortie du journal) : section séparée du
  // point de caisse, réservée aux détenteurs du droit journal — par défaut
  // comptable et admin.
  const actionsUser = authUser?.permissions?.actions || [];
  const peutVoirJournal = authUser?.type === 'admin' || authUser?.type === 'adminsuper' || authUser?.type === 'comptable'
    || actionsUser.includes('*') || actionsUser.includes('caisse_journal') || actionsUser.includes('caisse_operations');

  // Initialiser les dates avec le mois actuel (date LOCALE : toISOString
  // décalerait d'un jour hors UTC)
  useEffect(() => {
    const now = new Date();
    const premierJour = new Date(now.getFullYear(), now.getMonth(), 1);
    const dernierJour = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const jourLocal = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    setDateDebut(jourLocal(premierJour));
    setDateFin(jourLocal(dernierJour));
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

  // Instants ISO envoyés à l'API, interprétés dans le fuseau du navigateur.
  const instantDebutISO = (d: string, h: string) =>
    d && h ? new Date(`${d}T${h}:00`).toISOString() : '';
  const instantFinISO = (d: string, h: string) =>
    d && h ? new Date(`${d}T${h}:59.999`).toISOString() : '';

  const hhmm = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const jourLocal = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const sessionCourante = sessionId ? sessions.find((s: any) => String(s._id) === String(sessionId)) : null;

  const choisirSession = (newSessionId: string) => {
    if (newSessionId) {
      if (!sessionId) {
        periodeSaisie.current = { dateDebut, heureDebut, dateFin, heureFin, preset };
      }
      const s = sessions.find((item: any) => String(item._id) === String(newSessionId));
      if (s) {
        const debutS = new Date(s.dateOuverture);
        const finS = s.dateFermeture ? new Date(s.dateFermeture) : new Date();
        if (!Number.isNaN(debutS.getTime())) {
          setDateDebut(jourLocal(debutS));
          setHeureDebut(hhmm(debutS));
        }
        if (!Number.isNaN(finS.getTime())) {
          setDateFin(jourLocal(finS));
          setHeureFin(hhmm(finS));
        }
      }
    } else if (sessionId && periodeSaisie.current) {
      // Retour sur « Par période » : restaurer les valeurs saisies
      const p = periodeSaisie.current;
      setDateDebut(p.dateDebut);
      setHeureDebut(p.heureDebut);
      setDateFin(p.dateFin);
      setHeureFin(p.heureFin);
      setPreset(p.preset);
      periodeSaisie.current = null;
    }
    setSessionId(newSessionId);
    setEncaissements([]);
    if (newSessionId) {
      setTimeout(() => chargerEncaissements({ sessionId: newSessionId }), 100);
    }
  };

  // Charger les encaissements selon les filtres
  const chargerEncaissements = async (overrides?: Partial<{
    dateDebut: string;
    heureDebut: string;
    dateFin: string;
    heureFin: string;
    modeAffichage: 'famille' | 'detail';
    ongletActif: 'parCaissiere' | 'statutPatient';
    modePaiement: string;
    typePatient: string;
    caissiere: string;
    sessionId: string;
  }>): Promise<Encaissement[]> => {
    const filtres = {
      dateDebut,
      heureDebut,
      dateFin,
      heureFin,
      modeAffichage,
      ongletActif,
      modePaiement,
      typePatient,
      caissiere,
      sessionId,
      ...overrides
    };

    const debutISO = instantDebutISO(filtres.dateDebut, filtres.heureDebut);
    const finISO = instantFinISO(filtres.dateFin, filtres.heureFin);

    if (!filtres.sessionId) {
      if (!debutISO || !finISO) {
        alert('Veuillez sélectionner une période');
        return [];
      }
      if (new Date(finISO).getTime() <= new Date(debutISO).getTime()) {
        alert('La date/heure de fin doit être postérieure au début');
        return [];
      }
    }

    setLoading(true);
    try {
      // Construire l'URL avec les paramètres de filtre
      const params = new URLSearchParams({
        dateDebut: debutISO,
        dateFin: finISO,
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
          setPeriodeReponse(data.periode || null);
          setSessionInfo(data.session || null);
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
      void chargerMouvements({
        dateDebut: filtres.dateDebut,
        dateFin: filtres.dateFin,
        sessionId: filtres.sessionId,
        caissiere: filtres.caissiere
      });
      void chargerRecetteDepense({
        dateDebut: filtres.dateDebut,
        dateFin: filtres.dateFin,
        sessionId: filtres.sessionId,
        caissiere: filtres.caissiere,
        modePaiement: filtres.modePaiement
      });
    }
  };

  // Journal de caisse (entrées/sorties diverses) sur la même période :
  // section séparée, non incluse dans les totaux d'encaissements.
  const chargerMouvements = async (filtres: { dateDebut: string; dateFin: string; sessionId: string; caissiere: string }) => {
    if (!peutVoirJournal || !filtres.dateDebut || !filtres.dateFin) {
      setMouvements([]);
      return;
    }
    try {
      const res = await fetch(`/api/caisse?dateDebut=${filtres.dateDebut}&dateFin=${filtres.dateFin}`, { cache: 'no-store' });
      const json = res.ok ? await res.json() : { data: [] };
      let liste: BonCaisseDoc[] = json.data || [];
      if (filtres.sessionId) {
        // Une session bornée : tous les bons rattachés à cette session.
        liste = liste.filter((m) => String(m.sessionCaisseId || '') === String(filtres.sessionId));
      } else if (filtres.caissiere) {
        // Même règle que l'API point de caisse : chaque mot du nom doit
        // figurer dans « Saisi par ».
        const mots = filtres.caissiere.trim().toLowerCase().split(/\s+/).filter(Boolean);
        liste = liste.filter((m) => {
          const saisiPar = (m.AjouterParC || '').trim().toLowerCase();
          return mots.every((mot) => saisiPar.includes(mot));
        });
      }
      setMouvements(liste);
    } catch {
      setMouvements([]);
    }
  };

  // Cahier Recette / Dépense de la période affichée : recettes = encaissements
  // + entrées diverses, dépenses = sorties + honoraires médecins/apporteurs.
  // Suit les filtres applicables : session, caissière, mode de paiement.
  const chargerRecetteDepense = async (filtres: {
    dateDebut: string; dateFin: string; sessionId: string; caissiere: string; modePaiement: string;
  }) => {
    if (!peutVoirJournal || !filtres.dateDebut || !filtres.dateFin) {
      setRecetteDepense({ lignes: [], totaux: { totalRecette: 0, totalDepense: 0, solde: 0 } });
      return;
    }
    try {
      const res = await fetch(
        `/api/comptabilite/recettedepense?dateDebut=${filtres.dateDebut}&dateFin=${filtres.dateFin}&limit=10000`,
        { cache: 'no-store' }
      );
      const json = res.ok ? await res.json() : null;
      let liste: any[] = json?.data || [];
      if (filtres.sessionId) {
        liste = liste.filter((l) => String(l.sessionCaisseId || '') === String(filtres.sessionId));
      } else if (filtres.caissiere) {
        // Même règle que l'API point de caisse : chaque mot du nom requis.
        const mots = filtres.caissiere.trim().toLowerCase().split(/\s+/).filter(Boolean);
        liste = liste.filter((l) => {
          const qui = (l.caissiere || '').trim().toLowerCase();
          return mots.every((mot) => qui.includes(mot));
        });
      }
      if (filtres.modePaiement && filtres.modePaiement !== 'TOUS LES PAIEMENTS') {
        const norm = (v?: string) =>
          (v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
        // Les écritures sans mode de paiement (bons divers) sont en espèces.
        liste = liste.filter((l) => norm(l.modePaiement || 'espèces') === norm(filtres.modePaiement));
      }
      const totalRecette = liste.reduce((s, l) => s + (l.recette || 0), 0);
      const totalDepense = liste.reduce((s, l) => s + (l.depense || 0), 0);
      setRecetteDepense({
        lignes: liste,
        totaux: { totalRecette, totalDepense, solde: totalRecette - totalDepense }
      });
    } catch {
      setRecetteDepense({ lignes: [], totaux: { totalRecette: 0, totalDepense: 0, solde: 0 } });
    }
  };

  // Impression du cahier Recette / Dépense (tel qu'affiché : filtres appliqués).
  const imprimerRecetteDepense = () => {
    const now = new Date();
    const lignesHTML = recetteDepense.lignes.map((l, i) => `
      <tr style="background:${i % 2 === 0 ? '#fffde7' : '#fff'}">
        <td style="text-align:center;padding:5px 4px;border:1px solid #ccc">${l.date ? new Date(l.date).toLocaleDateString('fr-FR') : '-'}</td>
        <td style="text-align:left;padding:5px 8px;border:1px solid #ccc">${l.libelle || '-'}</td>
        <td style="text-align:left;padding:5px 8px;border:1px solid #ccc">${l.nomPrenoms || '-'}</td>
        <td style="text-align:left;padding:5px 8px;border:1px solid #ccc">${l.modePaiement || 'Espèces'}</td>
        <td style="text-align:left;padding:5px 8px;border:1px solid #ccc">${l.caissiere || '-'}</td>
        <td style="text-align:right;padding:5px 8px;border:1px solid #ccc;font-weight:bold;color:${l.recette > 0 ? '#000' : '#999'}">${l.recette > 0 ? fmtMontant(l.recette) : '0'}</td>
        <td style="text-align:right;padding:5px 8px;border:1px solid #ccc;font-weight:bold;color:${l.depense > 0 ? '#000' : '#999'}">${l.depense > 0 ? fmtMontant(l.depense) : '0'}</td>
      </tr>
    `).join('');

    const contexte = [
      sessionCourante ? `Session : ${sessionCourante.caissiere}` : `Période : du ${dateDebut.split('-').reverse().join('/')} au ${dateFin.split('-').reverse().join('/')}`,
      caissiere && !sessionId ? `Caissière : ${caissiere}` : '',
      modePaiement !== 'TOUS LES PAIEMENTS' ? `Paiement : ${modePaiement}` : ''
    ].filter(Boolean).join(' &nbsp;|&nbsp; ');

    const contenu = `
      <div style="font-family:Arial,sans-serif;font-size:12px;color:#000">
        <div style="text-align:center">
          <h2 style="font-size:20px;font-weight:bold;color:#2d3748;margin:8px 0">CAHIER RECETTE / DÉPENSE</h2>
        </div>
        <div style="margin:12px 0 10px 0;font-size:12px;font-weight:bold">${contexte}</div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead>
            <tr style="background:#f9a825;color:#000">
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:center;width:80px">DATE</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:center">LIBELLÉ</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:center">BÉNÉFICIAIRE / PATIENT</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:center">PAIEMENT</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:center">CAISSIÈRE</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:right;width:100px">RECETTE</th>
              <th style="padding:8px 4px;border:1px solid #ccc;text-align:right;width:100px">DÉPENSE</th>
            </tr>
          </thead>
          <tbody>${lignesHTML}</tbody>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:6px">
          <tr>
            <td style="text-align:right;font-weight:bold;padding:4px 8px">Total recettes :</td>
            <td style="text-align:right;font-weight:bold;color:#2e7d32;border:1px dashed #333;padding:4px 8px;width:110px">${fmtMontant(recetteDepense.totaux.totalRecette)}</td>
          </tr>
          <tr>
            <td style="text-align:right;font-weight:bold;padding:4px 8px">Total dépenses :</td>
            <td style="text-align:right;font-weight:bold;color:#b71c1c;border:1px dashed #333;padding:4px 8px;width:110px">${fmtMontant(recetteDepense.totaux.totalDepense)}</td>
          </tr>
        </table>
        <div style="margin-top:16px;display:flex;align-items:center;gap:20px">
          <div style="border:2px solid #333;padding:8px 24px;font-weight:bold;font-size:13px">SOLDE CAISSE</div>
          <div style="background:#d0d0d0;padding:8px 32px;font-weight:bold;font-size:15px;color:${recetteDepense.totaux.solde >= 0 ? '#006064' : '#880e4f'}">${fmtMontant(recetteDepense.totaux.solde)} F CFA</div>
        </div>
        <div style="margin-top:16px;font-size:11px;color:#444">
          Imprimé par ${localStorage.getItem('uid') || 'Utilisateur'} le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}
        </div>
      </div>
    `;

    const headerHTML = generatePrintHeader(entreprise);
    const footerHTML = generatePrintFooter(entreprise);
    createPrintWindow('Cahier Recette / Dépense', headerHTML, contenu, footerHTML);
  };

  // Charge le point avec les mêmes filtres et récupère le regroupement par type d'acte
  const chargerPointParTypeActe = async (): Promise<{ lignes: Encaissement[]; groupes: GroupeTypeActe[] }> => {
    const debutISO = instantDebutISO(dateDebut, heureDebut);
    const finISO = instantFinISO(dateFin, heureFin);
    if (!sessionId) {
      if (!debutISO || !finISO) {
        alert('Veuillez sélectionner une période');
        return { lignes: [], groupes: [] };
      }
      if (new Date(finISO).getTime() <= new Date(debutISO).getTime()) {
        alert('La date/heure de fin doit être postérieure au début');
        return { lignes: [], groupes: [] };
      }
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        dateDebut: debutISO,
        dateFin: finISO,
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
      setPeriodeReponse(data.periode || null);
      setSessionInfo(data.session || null);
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

  // « Période du … au … » des impressions : fenêtre effective renvoyée par
  // l'API (correcte aussi en mode session), repli sur les champs saisis.
  const formaterInstant = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
      : '';
  const libellePeriodeImpression = (): string => {
    const debut = periodeReponse?.debut || instantDebutISO(dateDebut, heureDebut);
    const fin = periodeReponse?.fin || instantFinISO(dateFin, heureFin);
    let libelle = `Période du ${formaterInstant(debut)} au ${formaterInstant(fin)}`;
    const session = sessionInfo || sessionCourante;
    if (sessionId && session?.caissiere) libelle += ` — Session : ${session.caissiere}`;
    return libelle;
  };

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
        <div class="periode">${echapperHtml(libellePeriodeImpression())}</div>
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
        <div class="periode">${echapperHtml(libellePeriodeImpression())}</div>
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
  const appliquerPreset = (cle: ClePeriodeRapide) => {
    const p = calculerPeriodeRapide(cle, new Date());
    setDateDebut(p.dateDebut);
    setHeureDebut(p.heureDebut);
    setDateFin(p.dateFin);
    setHeureFin(p.heureFin);
    setPreset(cle);
    setEncaissements([]);
    chargerEncaissements(p);
  };

  // Toute saisie manuelle d'une borne repasse la période en « Personnalisé »
  const champPersonnalise = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    setPreset('personnalise');
  };

  const reinitialiserFiltres = () => {
    setModePaiement('TOUS LES PAIEMENTS');
    setCaissiere('');
    setTypePatient('');
    setEncaissements([]);
    chargerEncaissements({ modePaiement: 'TOUS LES PAIEMENTS', caissiere: '', typePatient: '' });
  };

  const libellePeriodeCourante = () => {
    if (sessionCourante) {
      // Fenêtre effective de la session (dès le choix, avant la réponse API)
      const debutSession = sessionCourante.dateOuverture;
      const finSession = sessionCourante.dateFermeture || new Date().toISOString();
      return `Du ${formaterInstant(debutSession)} au ${formaterInstant(finSession)}`;
    }
    const debut = periodeReponse?.debut || instantDebutISO(dateDebut, heureDebut);
    const fin = periodeReponse?.fin || instantFinISO(dateFin, heureFin);
    return `Du ${formaterInstant(debut)} au ${formaterInstant(fin)}`;
  };

  // Onglets de filtre (ex-Tabs : réinitialise les filtres de l'onglet quitté)
  const choisirOnglet = (nouvelOnglet: 'parCaissiere' | 'statutPatient') => {
    if (nouvelOnglet === ongletActif) return;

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
  };

  const fmtMontant = (v: number) => `${(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} FCFA`;

  const carteKpi = (label: string, valeur: string | number, style?: React.CSSProperties, valeurStyle?: React.CSSProperties) => (
    <div className="flex-fill" style={{ minWidth: 140 }} key={label}>
      <Card className="border-0 shadow-sm h-100" style={style}>
        <Card.Body className="py-1 px-3" style={{ minHeight: 56 }}>
          <div className="text-muted text-uppercase fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>{label}</div>
          <div className="fw-bold" style={{ fontSize: '1rem', fontVariantNumeric: 'tabular-nums', ...valeurStyle }}>{valeur}</div>
        </Card.Body>
      </Card>
    </div>
  );

  const champsBloques = !!sessionId;

  return (
    <Modal
      show={show}
      onHide={onHide}
      fullscreen
      scrollable
      backdrop="static"
      keyboard={false}
    >
      <Modal.Header closeButton closeVariant="white" style={GRADIENT_HEADER}>
        <Modal.Title className="d-flex align-items-center gap-3 w-100">
          <div
            className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
            style={{ width: 46, height: 46, background: 'rgba(255,255,255,0.15)' }}
          >
            <FaCalendarAlt />
          </div>
          <div className="flex-grow-1">
            <div className="fs-5 fw-bold lh-1">Point de caisse</div>
            <div className="small mt-1" style={{ opacity: 0.85 }}>
              {libellePeriodeCourante()}
              {sessionId && (sessionInfo || sessionCourante)?.caissiere && (
                <span
                  className="ms-2 rounded-pill px-2 py-1 fw-normal"
                  style={{ backgroundColor: 'rgba(255,255,255,0.85)', color: '#1e293b' }}
                >
                  Session : {(sessionInfo || sessionCourante).caissiere}
                </span>
              )}
            </div>
          </div>
        </Modal.Title>
      </Modal.Header>

      <Modal.Body className="bg-light d-flex flex-column" style={{ overflowY: 'auto' }}>
        {/* Carte période + filtres : compacte, le tableau garde la hauteur */}
        <Card className="border-0 shadow-sm mb-3">
          <Card.Body className="p-3">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span className="fw-semibold small text-muted">
                <FaCalendarAlt className="me-1" />
                Période
              </span>
              {PRESETS.map((p) => (
                <Button
                  key={p.cle}
                  size="sm"
                  className="rounded-pill py-0"
                  variant={!sessionId && preset === p.cle ? 'primary' : 'outline-primary'}
                  disabled={champsBloques}
                  onClick={() => appliquerPreset(p.cle)}
                >
                  {p.libelle}
                </Button>
              ))}
              {preset === 'personnalise' && !sessionId && (
                <span
                  className="d-inline-flex rounded-pill px-2 py-1 fw-semibold"
                  style={{ fontSize: '0.72rem', backgroundColor: 'rgba(108,117,125,0.12)', color: '#495057' }}
                >
                  Personnalisé
                </span>
              )}
              <div className="ms-auto d-flex gap-2">
                <Button
                  size="sm"
                  className="rounded-pill py-0"
                  variant={ongletActif === 'parCaissiere' ? 'primary' : 'outline-primary'}
                  onClick={() => choisirOnglet('parCaissiere')}
                >
                  <FaUserTie className="me-1" />
                  Par caissière
                </Button>
                <Button
                  size="sm"
                  className="rounded-pill py-0"
                  variant={ongletActif === 'statutPatient' ? 'primary' : 'outline-primary'}
                  onClick={() => choisirOnglet('statutPatient')}
                >
                  <FaUser className="me-1" />
                  Par statut patient
                </Button>
              </div>
            </div>

            {/* Ligne 1 — Période */}
            <div className="row g-2 align-items-end">
              <div className="col-12 col-lg-6 col-xl-3">
                <Form.Label className="fw-semibold text-muted small mb-1">
                  <FaCalendarDay className="me-1" />
                  Début
                </Form.Label>
                <div className="d-flex gap-2">
                  <Form.Control
                    type="date"
                    size="sm"
                    value={dateDebut}
                    onChange={champPersonnalise(setDateDebut)}
                    className="border-primary-subtle"
                    disabled={champsBloques}
                  />
                  <Form.Control
                    type="time"
                    size="sm"
                    value={heureDebut}
                    onChange={champPersonnalise(setHeureDebut)}
                    className="border-primary-subtle"
                    style={{ maxWidth: 110 }}
                    disabled={champsBloques}
                  />
                </div>
              </div>

              <div className="col-12 col-lg-6 col-xl-3">
                <Form.Label className="fw-semibold text-muted small mb-1">
                  <FaCalendarCheck className="me-1" />
                  Fin
                </Form.Label>
                <div className="d-flex gap-2">
                  <Form.Control
                    type="date"
                    size="sm"
                    value={dateFin}
                    onChange={champPersonnalise(setDateFin)}
                    className="border-primary-subtle"
                    disabled={champsBloques}
                  />
                  <Form.Control
                    type="time"
                    size="sm"
                    value={heureFin}
                    onChange={champPersonnalise(setHeureFin)}
                    className="border-primary-subtle"
                    style={{ maxWidth: 110 }}
                    disabled={champsBloques}
                  />
                </div>
              </div>

              <div className="col-6 col-lg-3 col-xl-4">
                <Form.Label className="fw-semibold text-muted small mb-1">
                  <FaUserTie className="me-1" />
                  Session de caisse
                </Form.Label>
                <Form.Select
                  size="sm"
                  value={sessionId}
                  onChange={(e) => choisirSession(e.target.value)}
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

              <div className="col-6 col-lg-3 col-xl-2">
                <Form.Label className="fw-semibold text-muted small mb-1">
                  <FaEye className="me-1" />
                  Mode d'affichage
                </Form.Label>
                <Form.Select
                  size="sm"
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

              {sessionCourante && (
                <div className="col-12">
                  <div className="text-muted small">
                    Fenêtre de la session : du{' '}
                    {new Date(sessionCourante.dateOuverture).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                    {' '}au{' '}
                    {(sessionCourante.dateFermeture ? new Date(sessionCourante.dateFermeture) : new Date()).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                    {sessionCourante.statut === 'ouverte' ? ' (en cours)' : ''}
                  </div>
                </div>
              )}
            </div>

            {/* Ligne 2 — Critères */}
            <div className="row g-2 align-items-end mt-1">
              {ongletActif === 'parCaissiere' ? (
                <>
                  <div className="col-6 col-lg-4 col-xl-3">
                    <Form.Label className="fw-semibold text-muted small mb-1">
                      <FaCreditCard className="me-1" />
                      Mode de paiement
                    </Form.Label>
                    <Form.Select
                      size="sm"
                      value={modePaiement}
                      onChange={(e) => {
                        const newModePaiement = e.target.value;

                        // Logique WinDev : gsModepaiement=MoiMême..ValeurAffichée
                        // ExécuteTraitement(BTN_Affiche_tous,trtClic)
                        setModePaiement(newModePaiement);
                        setEncaissements([]);
                        setTimeout(() => chargerEncaissements({ modePaiement: newModePaiement }), 100);
                      }}
                      className="border-primary-subtle"
                    >
                      <option value="TOUS LES PAIEMENTS">TOUS LES PAIEMENTS</option>
                      {modesPaiement.map((mode: any, index: number) => (
                        <option key={index} value={mode.Modepaiement}>
                          {mode.Modepaiement}
                        </option>
                      ))}
                    </Form.Select>
                  </div>

                  <div className="col-6 col-lg-4 col-xl-3">
                    <Form.Label className="fw-semibold text-muted small mb-1">
                      <FaUserTie className="me-1" />
                      Caissière
                    </Form.Label>
                    <Form.Select
                      size="sm"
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
                      className="border-primary-subtle"
                    >
                      <option value="">Toutes les caissières</option>
                      {caissieres.map((caiss, index) => (
                        <option key={index} value={`${caiss.nom} ${caiss.prenom}`}>
                          {caiss.nom} {caiss.prenom}
                        </option>
                      ))}
                    </Form.Select>
                  </div>
                </>
              ) : (
                <div className="col-6 col-lg-4 col-xl-3">
                  <Form.Label className="fw-semibold text-muted small mb-1">
                    <FaUser className="me-1" />
                    Type de patient
                  </Form.Label>
                  <Form.Select
                    size="sm"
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
                    className="border-primary-subtle"
                  >
                    <option value="">Tous</option>
                    <option value="NON ASSURE">NON ASSURE</option>
                    <option value="TARIF MUTUALISTE">TARIF MUTUALISTE</option>
                    <option value="TARIF ASSURE">TARIF ASSURE</option>
                  </Form.Select>
                </div>
              )}

              <div className="col-12 col-xl-6 d-flex justify-content-xl-end align-items-end gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => chargerEncaissements()}
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" />
                      Chargement...
                    </>
                  ) : (
                    <>
                      <FaSyncAlt className="me-1" />
                      Actualiser
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={reinitialiserFiltres}
                  disabled={loading}
                >
                  <FaUndo className="me-1" />
                  Réinitialiser les filtres
                </Button>
              </div>
            </div>
          </Card.Body>
        </Card>

        {/* Indicateurs */}
        <div className="d-flex flex-wrap gap-2 mb-3">
          {carteKpi('Total actes', fmtMontant(totaux.totalActe))}
          {carteKpi('Part assurance', fmtMontant(totaux.totalAssurance))}
          {carteKpi('Part patient', fmtMontant(totaux.totalPatient))}
          {carteKpi('Montant encaissé', fmtMontant(totaux.totalEncaisse),
            { backgroundColor: 'rgba(25,135,84,0.10)' }, { color: '#146c43' })}
          {carteKpi('Remises', fmtMontant(totaux.totalRemise))}
          {carteKpi('Reste à payer', fmtMontant(totaux.totalReste), undefined, { color: '#b02a37' })}
          {carteKpi('Opérations', encaissements.length)}
        </div>

        {/* Tableau des encaissements : occupe la hauteur restante, défilement interne */}
        <Card className="border-0 shadow-sm flex-grow-1 d-flex flex-column" style={{ minHeight: 320 }}>
          <Card.Header className="bg-white d-flex align-items-center justify-content-between py-3">
            <span className="fw-semibold">
              <FaCalendarAlt className="me-2 text-muted" />
              {getTitre()}
            </span>
            <span
              className="d-inline-flex rounded-pill px-2 py-1 fw-semibold"
              style={{ fontSize: '0.75rem', backgroundColor: 'rgba(15,118,110,0.10)', color: '#0f766e' }}
            >
              {encaissements.length} opération{encaissements.length > 1 ? 's' : ''}
            </span>
          </Card.Header>
          <Card.Body className="p-0 d-flex flex-column" style={{ minHeight: 0 }}>
            {loading ? (
              <div className="text-center py-5">
                <span className="spinner-border text-primary" />
                <div className="text-muted small mt-2">Chargement des encaissements…</div>
              </div>
            ) : encaissements.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <FaCalendarAlt style={{ fontSize: '2rem', opacity: 0.4 }} />
                <div className="mt-2">Aucun encaissement sur cette période</div>
              </div>
            ) : (
              <div className="table-responsive flex-grow-1" style={{ overflowY: 'auto', minHeight: 320 }}>
                <Table hover size="sm" className="align-middle mb-0" style={{ fontSize: '0.8rem' }}>
                  <thead>
                    <tr>
                      <th style={THEAD_STYLE} className="text-center">Date</th>
                      <th style={THEAD_STYLE} className="text-center">Type</th>
                      <th style={THEAD_STYLE}>Patient</th>
                      <th style={THEAD_STYLE}>Assurance</th>
                      <th style={THEAD_STYLE}>Désignation</th>
                      <th style={THEAD_STYLE} className="text-end">Total Acte</th>
                      <th style={THEAD_STYLE} className="text-center">Taux</th>
                      <th style={THEAD_STYLE} className="text-end">Part Assurance</th>
                      <th style={THEAD_STYLE} className="text-end">Part Patient</th>
                      <th style={THEAD_STYLE} className="text-end">Montant Encaissé</th>
                      <th style={THEAD_STYLE} className="text-end">Remise</th>
                      <th style={THEAD_STYLE} className="text-end">Reste à Payer</th>
                      <th style={THEAD_STYLE}>Médecin</th>
                      <th style={THEAD_STYLE}>Caissière</th>
                    </tr>
                  </thead>
                  <tbody>
                    {encaissements.map((encaissement, index) => (
                      <tr key={encaissement._id || index}>
                        <td className="text-center" style={{ whiteSpace: 'nowrap' }}>{formaterDateColonne(encaissement.DateEncaissement)}</td>
                        <td className="text-center"><PillType type={encaissement.Type} /></td>
                        <td style={CELLULE_TROP_PLEIN} title={encaissement.Patient || ''}>{encaissement.Patient}</td>
                        <td style={CELLULE_TROP_PLEIN} title={encaissement.Assurance || ''}>{encaissement.Assurance}</td>
                        <td
                          style={
                            modeAffichage === 'detail' && encaissement.Type === 'FACTURATION'
                              ? { whiteSpace: 'pre-line' }
                              : CELLULE_TROP_PLEIN
                          }
                          title={encaissement.Designation || ''}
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
                        <td style={CELLULE_TROP_PLEIN} title={encaissement.Medecin || ''}>{encaissement.Medecin}</td>
                        <td style={CELLULE_TROP_PLEIN} title={encaissement.Caissiere || ''}>{encaissement.Caissiere}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="table-secondary fw-bold">
                    <tr>
                      <td colSpan={4} className="text-end">TOTAUX :</td>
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
            )}
          </Card.Body>
        </Card>

        {/* Mouvements divers : bons d'entrée/sortie du journal, section
            séparée — n'entre PAS dans les totaux d'encaissements ci-dessus. */}
        {peutVoirJournal && (
          <Card className="border-0 shadow-sm mt-3">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-2">
              <span className="fw-semibold">
                <FaFileAlt className="me-2 text-muted" />
                Mouvements divers (entrées / sorties hors encaissements)
              </span>
              <span
                className="d-inline-flex rounded-pill px-2 py-1 fw-semibold"
                style={{ fontSize: '0.75rem', backgroundColor: 'rgba(245,158,11,0.12)', color: '#92400e' }}
              >
                {mouvements.length} bon{mouvements.length > 1 ? 's' : ''}
              </span>
            </Card.Header>
            <Card.Body className="p-0">
              {mouvements.length === 0 ? (
                <div className="text-center py-3 text-muted small">Aucun mouvement divers sur la période</div>
              ) : (
                <div className="table-responsive" style={{ maxHeight: 320, overflowY: 'auto' }}>
                  <Table hover size="sm" className="align-middle mb-0" style={{ fontSize: '0.8rem' }}>
                  <thead>
                    <tr>
                      <th style={THEAD_STYLE} className="text-center">Date</th>
                      <th style={THEAD_STYLE} className="text-center">Heure</th>
                      <th style={THEAD_STYLE} className="text-center">Sens</th>
                      <th style={THEAD_STYLE}>Opération</th>
                      <th style={THEAD_STYLE}>Motif</th>
                      <th style={THEAD_STYLE}>Bénéficiaire / Émetteur</th>
                      <th style={THEAD_STYLE} className="text-end">Montant</th>
                      <th style={THEAD_STYLE}>Saisi par</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mouvements.map((m) => {
                      const isEntree = (m.typeC || '').includes('Entrée');
                      return (
                        <tr key={m._id}>
                          <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                            {m.dAteC ? new Date(m.dAteC).toLocaleDateString('fr-FR') : ''}
                          </td>
                          <td className="text-center">{m.HeureC || ''}</td>
                          <td className="text-center">
                            <span
                              className="d-inline-flex rounded-pill px-2 fw-semibold"
                              style={{
                                fontSize: '0.68rem',
                                backgroundColor: isEntree ? 'rgba(25,135,84,0.12)' : 'rgba(220,53,69,0.12)',
                                color: isEntree ? '#146c43' : '#842029',
                              }}
                            >
                              {isEntree ? 'Entrée' : 'Sortie'}
                            </span>
                          </td>
                          <td>{m.Operation || ''}</td>
                          <td style={CELLULE_TROP_PLEIN} title={m.MOtif || ''}>{m.MOtif}</td>
                          <td style={CELLULE_TROP_PLEIN} title={m.NomPrenoms || ''}>{m.NomPrenoms}</td>
                          <td className={`text-end fw-bold ${isEntree ? 'text-success' : 'text-danger'}`}>
                            {(m.MOntantC || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                          </td>
                          <td style={CELLULE_TROP_PLEIN} title={m.AjouterParC || ''}>{m.AjouterParC}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="table-secondary fw-bold">
                    <tr>
                      <td colSpan={6} className="text-end">Entrées diverses :</td>
                      <td className="text-end text-success">
                        {mouvements.filter((m) => (m.typeC || '').includes('Entrée')).reduce((s, m) => s + (m.MOntantC || 0), 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                      </td>
                      <td></td>
                    </tr>
                    <tr>
                      <td colSpan={6} className="text-end">Sorties diverses :</td>
                      <td className="text-end text-danger">
                        {mouvements.filter((m) => (m.typeC || '').includes('Sortie')).reduce((s, m) => s + (m.MOntantC || 0), 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        )}

        {/* Cahier Recette / Dépense de la période : journal consolidé
            (recettes, dépenses, solde) — global à la période affichée. */}
        {peutVoirJournal && (
          <Card className="border-0 shadow-sm mt-3">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-2">
              <span className="fw-semibold">
                <FaFileAlt className="me-2 text-muted" />
                Cahier Recette / Dépense
                <span className="text-muted fw-normal small ms-2">filtres du point appliqués</span>
              </span>
              <span className="d-flex align-items-center gap-2">
                <span
                  className="d-inline-flex rounded-pill px-2 py-1 fw-semibold"
                  style={{ fontSize: '0.75rem', backgroundColor: 'rgba(15,118,110,0.10)', color: '#0f766e' }}
                >
                  {recetteDepense.lignes.length} écriture{recetteDepense.lignes.length > 1 ? 's' : ''}
                </span>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  className="py-0"
                  onClick={imprimerRecetteDepense}
                  disabled={recetteDepense.lignes.length === 0}
                  title="Imprimer le cahier Recette / Dépense"
                >
                  <FaPrint className="me-1" />
                  Imprimer
                </Button>
              </span>
            </Card.Header>
            <Card.Body className="p-0">
              {recetteDepense.lignes.length === 0 ? (
                <div className="text-center py-3 text-muted small">Aucune écriture sur la période</div>
              ) : (
                <div className="table-responsive" style={{ maxHeight: 300, overflowY: 'auto' }}>
                  <Table hover size="sm" className="align-middle mb-0" style={{ fontSize: '0.8rem' }}>
                    <thead>
                      <tr>
                        <th style={THEAD_STYLE} className="text-center">Date</th>
                        <th style={THEAD_STYLE}>Libellé</th>
                        <th style={THEAD_STYLE}>Source</th>
                        <th style={THEAD_STYLE}>Bénéficiaire / Patient</th>
                        <th style={THEAD_STYLE}>Caissière</th>
                        <th style={THEAD_STYLE} className="text-end">Recette</th>
                        <th style={THEAD_STYLE} className="text-end">Dépense</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recetteDepense.lignes.map((l, i) => (
                        <tr key={i}>
                          <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                            {l.date ? new Date(l.date).toLocaleDateString('fr-FR') : ''}
                          </td>
                          <td style={CELLULE_TROP_PLEIN} title={l.libelle || ''}>{l.libelle}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{l.source || ''}</td>
                          <td style={CELLULE_TROP_PLEIN} title={l.nomPrenoms || ''}>{l.nomPrenoms}</td>
                          <td style={CELLULE_TROP_PLEIN} title={l.caissiere || ''}>{l.caissiere || '-'}</td>
                          <td className="text-end fw-bold text-success">
                            {l.recette ? l.recette.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) : ''}
                          </td>
                          <td className="text-end fw-bold text-danger">
                            {l.depense ? l.depense.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="fw-bold">
                      <tr>
                        <td colSpan={5} className="text-end">Total recettes :</td>
                        <td className="text-end text-success">
                          {recetteDepense.totaux.totalRecette.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                        </td>
                        <td></td>
                      </tr>
                      <tr>
                        <td colSpan={5} className="text-end">Total dépenses :</td>
                        <td></td>
                        <td className="text-end text-danger">
                          {recetteDepense.totaux.totalDepense.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                      <tr className="table-secondary">
                        <td colSpan={5} className="text-end">Solde caisse :</td>
                        <td colSpan={2} className="text-end" style={{ color: recetteDepense.totaux.solde >= 0 ? '#006064' : '#880e4f' }}>
                          {recetteDepense.totaux.solde.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    </tfoot>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        )}
      </Modal.Body>

      <Modal.Footer className="bg-white d-flex justify-content-between">
        <Button variant="outline-secondary" onClick={onHide} className="px-4">
          Fermer
        </Button>
        <Dropdown drop="up">
          <Dropdown.Toggle variant="primary" className="px-4">
            <FaPrint className="me-2" />
            Imprimer
          </Dropdown.Toggle>
          <Dropdown.Menu align="end">
            <Dropdown.Header>Suivi des activités de la caisse</Dropdown.Header>
            <Dropdown.Item onClick={imprimerSuiviActivitesAvecEntete}>
              <FaPrint className="me-2" />
              Avec en-tête
            </Dropdown.Item>
            <Dropdown.Item onClick={imprimerSuiviActivitesSansEntete}>
              <FaFileAlt className="me-2" />
              Sans en-tête
            </Dropdown.Item>
            <Dropdown.Divider />
            <Dropdown.Header>Fiche de suivi de recette</Dropdown.Header>
            <Dropdown.Item onClick={imprimerFicheSuiviRecetteAvecEntete}>
              <FaPrint className="me-2" />
              Avec en-tête
            </Dropdown.Item>
            <Dropdown.Item onClick={imprimerFicheSuiviRecetteSansEntete}>
              <FaFileAlt className="me-2" />
              Sans en-tête
            </Dropdown.Item>
            <Dropdown.Divider />
            <Dropdown.Header>Fiche de suivi de recette par type d'acte</Dropdown.Header>
            <Dropdown.Item onClick={imprimerTypeActeAvecEntete}>
              <FaPrint className="me-2" />
              Avec en-tête
            </Dropdown.Item>
            <Dropdown.Item onClick={imprimerTypeActeSansEntete}>
              <FaFileAlt className="me-2" />
              Sans en-tête
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      </Modal.Footer>
    </Modal>
  );
};

export default PointCaisseModal;
