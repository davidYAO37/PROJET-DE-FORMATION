'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Badge, Button, Card, Col, Dropdown, Form, InputGroup, ListGroup,
  Modal, Nav, Row, Spinner, Table,
} from 'react-bootstrap';
import ArretTravailModal from '@/app/pages/servicemedecin/tmedecin/components/ArretTravailModal';
import CertificatDecesModal from '@/app/pages/servicemedecin/tmedecin/components/CertificatDecesModal';
import AvisHospitModal from '@/app/pages/servicemedecin/tmedecin/components/AvisHospit/AvisHospitModal';
import CompteRenduOperatoireModal from '@/components/CompteRenduOperatoireModal';
import OrdonnanceDentaireModal from '@/components/dentaire/OrdonnanceDentaireModal';
import ConsentementDentaireModal from '@/components/dentaire/ConsentementDentaireModal';
import CertificatMedicalModal from '@/components/documents/CertificatMedicalModal';
import CourrierMedicalModal from '@/components/documents/CourrierMedicalModal';
import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import { useEntreprise } from '@/hooks/useEntreprise';
import {
  createPrintWindowA4,
  generatePrintFooter,
  generatePrintHeader,
} from '@/utils/printRecu';

interface Patient {
  _id: string;
  Nom: string;
  Prenoms: string;
  Code_dossier: string;
  Contact?: string;
}

interface Dent {
  numero: number;
  etat: string;
  note?: string;
}

interface LignePlan {
  _id?: string;
  dent?: number;
  idActe?: string;
  designation: string;
  qte: number;
  prix: number;
  statut: string;
  consultationId?: string;
  idLignePrestation?: string;
}

interface Plan {
  _id: string;
  IdPatient?: string;
  titre: string;
  statut: string;
  lignes: LignePlan[];
  Code_dossier?: string;
  PatientNom?: string;
  PatientPrenoms?: string;
  createdAt?: string;
  consultationId?: string;
  CodePrestation?: string;
}

interface Acte {
  _id: string;
  designationacte: string;
  prixClinique: number;
}

interface Medecin {
  _id: string;
  nom: string;
  prenoms: string;
}

const DENTS_HAUT = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const DENTS_BAS = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

const ETATS: { code: string; label: string; couleur: string }[] = [
  { code: 'saine', label: 'Saine', couleur: '#ffffff' },
  { code: 'cariee', label: 'Cariée', couleur: '#f8d7da' },
  { code: 'absente', label: 'Absente', couleur: '#6c757d' },
  { code: 'traitee', label: 'Traitée', couleur: '#d1e7dd' },
  { code: 'couronne', label: 'Couronne', couleur: '#fff3cd' },
  { code: 'implant', label: 'Implant', couleur: '#cfe2ff' },
  { code: 'a_extraire', label: 'À extraire', couleur: '#dc3545' },
];

const STATUTS_LIGNE = ['propose', 'accepte', 'realise', 'annule'];
const STATUTS_PLAN = ['en_cours', 'accepte', 'termine', 'annule'];

const TITRES_PLAN_DEFAUT = [
  'Consultation et bilan bucco-dentaire',
  'Détartrage et polissage',
  'Traitement des caries',
  'Dévitalisation',
  'Extraction',
  'Couronnes',
  'Plan prothétique',
  'Implantologie',
  'Traitement parodontal',
  'Orthodontie',
  'Urgence dentaire',
];

const couleurDent = (etat?: string) =>
  ETATS.find((e) => e.code === etat)?.couleur ?? '#ffffff';

function DentaireContent() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [recherche, setRecherche] = useState('');
  const [patient, setPatient] = useState<Patient | null>(null);

  const [dents, setDents] = useState<Record<number, Dent>>({});
  const [etatSelection, setEtatSelection] = useState('cariee');
  const [savingDents, setSavingDents] = useState(false);

  const [plans, setPlans] = useState<Plan[]>([]);
  const [planActif, setPlanActif] = useState<Plan | null>(null);
  const [nouveauTitre, setNouveauTitre] = useState('');
  const [ligne, setLigne] = useState<LignePlan>({ designation: '', qte: 1, prix: 0, statut: 'propose' });
  const [rechercheActe, setRechercheActe] = useState('');
  const [actes, setActes] = useState<Acte[]>([]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; texte: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Facturation du devis
  const [showFacture, setShowFacture] = useState(false);
  const [facturation, setFacturation] = useState(false);
  const [medecins, setMedecins] = useState<Medecin[]>([]);
  const [actesConsult, setActesConsult] = useState<Acte[]>([]);
  const [selectedMedecin, setSelectedMedecin] = useState('');
  const [medecinExterne, setMedecinExterne] = useState('');
  const [selectedActeConsult, setSelectedActeConsult] = useState('');
  const [montantConsult, setMontantConsult] = useState(0);
  const [modeFacture, setModeFacture] = useState<'nouveau' | 'existant'>('nouveau');
  const [consultationsPatient, setConsultationsPatient] = useState<any[]>([]);
  const [codePrestationChoisi, setCodePrestationChoisi] = useState('');

  // Documents du dossier patient
  const [docOuvert, setDocOuvert] = useState<
    '' | 'ordonnance' | 'consentement' | 'operatoire' | 'arret' | 'deces' | 'hospit' | 'certificat' | 'courrier'
  >('');

  const [onglet, setOnglet] = useState<'dossier' | 'historique'>('dossier');
  const [allPlans, setAllPlans] = useState<Plan[]>([]);
  const [loadingHisto, setLoadingHisto] = useState(false);
  const [filtreHisto, setFiltreHisto] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('');

  const { entreprise } = useEntreprise();

  useEffect(() => {
    fetch('/api/patients')
      .then((r) => (r.ok ? r.json() : []))
      .then(setPatients)
      .catch(() => setPatients([]));
  }, []);

  const patientsFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return patients.slice(0, 50);
    return patients
      .filter((p) =>
        `${p.Nom} ${p.Prenoms} ${p.Code_dossier}`.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [patients, recherche]);

  const chargerDossier = async (p: Patient) => {
    setPatient(p);
    setPlanActif(null);
    setMessage(null);
    setLoading(true);
    try {
      const [resOdonto, resPlans] = await Promise.all([
        fetch(`/api/dentaire/odontogramme?patientId=${p._id}`),
        fetch(`/api/dentaire/plans?patientId=${p._id}`),
      ]);
      const odonto = resOdonto.ok ? await resOdonto.json() : null;
      const map: Record<number, Dent> = {};
      for (const d of odonto?.dents ?? []) map[d.numero] = d;
      setDents(map);
      setPlans(resPlans.ok ? await resPlans.json() : []);
    } finally {
      setLoading(false);
    }
  };

  const changerEtatDent = (numero: number) => {
    setDents((prev) => {
      const copie = { ...prev };
      if (etatSelection === 'saine') delete copie[numero];
      else copie[numero] = { numero, etat: etatSelection };
      return copie;
    });
  };

  const enregistrerOdontogramme = async () => {
    if (!patient) return;
    setSavingDents(true);
    setMessage(null);
    try {
      const res = await fetch('/api/dentaire/odontogramme', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientId: patient._id, dents: Object.values(dents) }),
      });
      setMessage(
        res.ok
          ? { type: 'success', texte: 'Odontogramme enregistré.' }
          : { type: 'danger', texte: (await res.json())?.message || 'Erreur enregistrement' }
      );
    } finally {
      setSavingDents(false);
    }
  };

  const lignesFacturables = (p: Plan) =>
    p.lignes.filter((l) => l.statut === 'accepte' && !l.consultationId);

  const ouvrirFacture = async () => {
    setShowFacture(true);
    setModeFacture('nouveau');
    setCodePrestationChoisi('');
    setSelectedMedecin('');
    setMedecinExterne('');
    setSelectedActeConsult('');
    setMontantConsult(0);
    if (medecins.length === 0) {
      const res = await fetch('/api/medecins');
      if (res.ok) setMedecins(await res.json());
    }
    if (actesConsult.length === 0) {
      const res = await fetch('/api/actesclinique?search=consultation&limit=20');
      if (res.ok) setActesConsult((await res.json())?.data ?? []);
    }
    if (patient) {
      const res = await fetch(`/api/consultation?patientId=${patient._id}`);
      if (res.ok) {
        const liste: any[] = await res.json();
        setConsultationsPatient(liste.filter((c) => c.CodePrestation));
      }
    }
  };

  const facturerPlan = async () => {
    if (!planActif) return;
    setFacturation(true);
    try {
      // Enregistrer d'abord le plan pour que les statuts « accepte »
      // posés dans le tableau soient persistés avant la facturation.
      const resSave = await fetch(`/api/dentaire/plans/${planActif._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titre: planActif.titre,
          statut: planActif.statut,
          lignes: planActif.lignes,
        }),
      });
      if (!resSave.ok) {
        setMessage({ type: 'danger', texte: (await resSave.json())?.message || 'Erreur enregistrement plan' });
        return;
      }

      const res = await fetch(`/api/dentaire/plans/${planActif._id}/facturer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          modeFacture === 'existant'
            ? { codePrestation: codePrestationChoisi }
            : {
                selectedActe: selectedActeConsult,
                selectedMedecin: selectedMedecin || undefined,
                medecinExterne: medecinExterne || undefined,
                montantClinique: montantConsult,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const planMaj = data.plan;
        setPlans((prev) => prev.map((p) => (p._id === planMaj._id ? planMaj : p)));
        setPlanActif(planMaj);
        setShowFacture(false);
        setMessage({
          type: 'success',
          texte: `Devis facturé — consultation ${data.consultation?.CodePrestation ?? ''} envoyée en caisse.`,
        });
      } else {
        setMessage({ type: 'danger', texte: data?.message || 'Erreur facturation' });
      }
    } catch {
      setMessage({ type: 'danger', texte: 'Erreur réseau lors de la facturation' });
    } finally {
      setFacturation(false);
    }
  };

  const insererActesTypes = async () => {
    setSeeding(true);
    setMessage(null);
    try {
      const res = await fetch('/api/dentaire/seed-actes', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      setMessage(
        res.ok
          ? { type: 'success', texte: data?.message || 'Actes dentaires insérés.' }
          : { type: 'danger', texte: data?.message || 'Erreur insertion actes' }
      );
    } finally {
      setSeeding(false);
    }
  };

  const creerPlan = async () => {
    if (!patient || !nouveauTitre.trim()) return;
    const res = await fetch('/api/dentaire/plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId: patient._id, titre: nouveauTitre, lignes: [] }),
    });
    if (res.ok) {
      const plan = await res.json();
      setPlans((prev) => [plan, ...prev]);
      setPlanActif(plan);
      setNouveauTitre('');
    } else {
      setMessage({ type: 'danger', texte: (await res.json())?.message || 'Erreur création plan' });
    }
  };

  const sauvegarderPlan = async (plan: Plan) => {
    const res = await fetch(`/api/dentaire/plans/${plan._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titre: plan.titre, statut: plan.statut, lignes: plan.lignes }),
    });
    if (res.ok) {
      const maj = await res.json();
      setPlans((prev) => prev.map((p) => (p._id === maj._id ? maj : p)));
      setPlanActif(maj);
      setMessage({ type: 'success', texte: 'Plan enregistré.' });
    } else {
      setMessage({ type: 'danger', texte: (await res.json())?.message || 'Erreur enregistrement plan' });
    }
  };

  const supprimerPlan = async (id: string) => {
    if (!confirm('Supprimer ce plan de traitement ?')) return;
    const res = await fetch(`/api/dentaire/plans/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setPlans((prev) => prev.filter((p) => p._id !== id));
      if (planActif?._id === id) setPlanActif(null);
    }
  };

  const rechercherActes = async (q: string) => {
    setRechercheActe(q);
    if (q.trim().length < 2) return setActes([]);
    const res = await fetch(`/api/actesclinique?search=${encodeURIComponent(q)}&limit=8`);
    if (res.ok) setActes((await res.json())?.data ?? []);
  };

  // Met à jour le plan actif ET son entrée dans la liste (sinon
  // sauvegarderPlan(p) enverrait les lignes obsolètes de `plans`).
  const majPlanActif = (fn: (p: Plan) => Plan) => {
    setPlanActif((prev) => {
      if (!prev) return prev;
      const maj = fn(prev);
      setPlans((ps) => ps.map((x) => (x._id === maj._id ? maj : x)));
      return maj;
    });
  };

  const ajouterLigne = () => {
    if (!ligne.designation.trim()) return;
    if (ligne.dent !== undefined && ![...DENTS_HAUT, ...DENTS_BAS].includes(ligne.dent)) {
      setMessage({ type: 'warning', texte: `Numéro de dent invalide : ${ligne.dent} (numérotation FDI 11-48).` });
      return;
    }
    majPlanActif((p) => ({ ...p, lignes: [...p.lignes, { ...ligne }] }));
    setLigne({ designation: '', qte: 1, prix: 0, statut: 'propose' });
    setRechercheActe('');
    setActes([]);
  };

  const totalPlan = (p: Plan) =>
    p.lignes
      .filter((l) => l.statut !== 'annule')
      .reduce((s, l) => s + l.qte * l.prix, 0);

  const chargerHistorique = async () => {
    setLoadingHisto(true);
    try {
      const res = await fetch('/api/dentaire/plans');
      setAllPlans(res.ok ? await res.json() : []);
    } finally {
      setLoadingHisto(false);
    }
  };

  const plansFiltresHisto = useMemo(() => {
    const q = filtreHisto.trim().toLowerCase();
    return allPlans.filter((p) => {
      if (filtreStatut && p.statut !== filtreStatut) return false;
      if (!q) return true;
      return `${p.PatientNom ?? ''} ${p.PatientPrenoms ?? ''} ${p.Code_dossier ?? ''} ${p.titre}`
        .toLowerCase()
        .includes(q);
    });
  }, [allPlans, filtreHisto, filtreStatut]);

  const esc = (s: unknown) =>
    String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const imprimerDevis = (p: Plan) => {
    const estPatientCourant = patient !== null && patient._id === p.IdPatient;
    const patientLabel = estPatientCourant
      ? `${patient!.Nom} ${patient!.Prenoms}`
      : `${p.PatientNom ?? ''} ${p.PatientPrenoms ?? ''}`.trim() || '—';
    const codeDossier = estPatientCourant ? patient!.Code_dossier : p.Code_dossier || '—';
    const date = p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : new Date().toLocaleDateString('fr-FR');

    const lignes = p.lignes
      .filter((l) => l.statut !== 'annule')
      .map((l) => `
        <tr>
          <td style="text-align:center">${l.dent ?? '—'}</td>
          <td>${esc(l.designation)}</td>
          <td style="text-align:center">${l.qte}</td>
          <td style="text-align:right">${l.prix.toLocaleString('fr-FR')}</td>
          <td style="text-align:right">${(l.qte * l.prix).toLocaleString('fr-FR')}</td>
          <td style="text-align:center">${esc(l.statut)}</td>
        </tr>`)
      .join('');

    const contentHTML = `
      <div style="font-family:Arial,sans-serif;font-size:13px">
        <h3 style="text-align:center;margin:10px 0">DEVIS / PLAN DE TRAITEMENT DENTAIRE</h3>
        <table style="width:100%;border-collapse:collapse;margin-bottom:12px">
          <tr>
            <td><strong>Patient :</strong> ${esc(patientLabel)}</td>
            <td><strong>Dossier :</strong> ${esc(codeDossier)}</td>
            <td style="text-align:right"><strong>Date :</strong> ${date}</td>
          </tr>
          <tr>
            <td colspan="2"><strong>Plan :</strong> ${esc(p.titre)}</td>
            <td style="text-align:right"><strong>Statut :</strong> ${esc(p.statut)}</td>
          </tr>
        </table>
        <table style="width:100%;border-collapse:collapse" border="1" cellpadding="6">
          <thead>
            <tr style="background:#eee">
              <th style="width:50px">Dent</th>
              <th>Désignation</th>
              <th style="width:50px">Qté</th>
              <th style="width:90px">P.U.</th>
              <th style="width:100px">Montant</th>
              <th style="width:80px">Statut</th>
            </tr>
          </thead>
          <tbody>
            ${lignes || '<tr><td colspan="6" style="text-align:center">Aucune ligne</td></tr>'}
          </tbody>
          <tfoot>
            <tr style="background:#eee;font-weight:bold">
              <td colspan="4" style="text-align:right">TOTAL</td>
              <td style="text-align:right">${totalPlan(p).toLocaleString('fr-FR')} F</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
        <div style="margin-top:40px;display:flex;justify-content:space-between">
          <div>Signature du patient</div>
          <div>Le praticien</div>
        </div>
      </div>
    `;

    createPrintWindowA4(
      `Devis - ${patientLabel}`,
      generatePrintHeader(entreprise as any),
      contentHTML,
      generatePrintFooter(entreprise as any)
    );
  };

  const imprimerOdontogramme = () => {
    if (!patient) return;
    const lignes = Object.values(dents)
      .sort((a, b) => a.numero - b.numero)
      .map((d) => `
        <tr>
          <td style="text-align:center">${d.numero}</td>
          <td>${esc(ETATS.find((e) => e.code === d.etat)?.label ?? d.etat)}</td>
          <td>${esc(d.note ?? '')}</td>
        </tr>`)
      .join('');

    const contentHTML = `
      <div style="font-family:Arial,sans-serif;font-size:13px">
        <h3 style="text-align:center;margin:10px 0">ODONTOGRAMME</h3>
        <table style="width:100%;margin-bottom:12px">
          <tr>
            <td><strong>Patient :</strong> ${esc(patient.Nom)} ${esc(patient.Prenoms)}</td>
            <td><strong>Dossier :</strong> ${esc(patient.Code_dossier)}</td>
            <td style="text-align:right"><strong>Date :</strong> ${new Date().toLocaleDateString('fr-FR')}</td>
          </tr>
        </table>
        <table style="width:100%;border-collapse:collapse" border="1" cellpadding="6">
          <thead>
            <tr style="background:#eee"><th style="width:70px">Dent</th><th>État</th><th>Note</th></tr>
          </thead>
          <tbody>
            ${lignes || '<tr><td colspan="3" style="text-align:center">Toutes les dents sont saines</td></tr>'}
          </tbody>
        </table>
        <div style="margin-top:40px;text-align:right">Le praticien</div>
      </div>
    `;

    createPrintWindowA4(
      `Odontogramme - ${patient.Nom} ${patient.Prenoms}`,
      generatePrintHeader(entreprise as any),
      contentHTML,
      generatePrintFooter(entreprise as any)
    );
  };

  const renduDent = (numero: number) => {
    const d = dents[numero];
    return (
      <div
        key={numero}
        onClick={() => changerEtatDent(numero)}
        title={`Dent ${numero} — ${ETATS.find((e) => e.code === d?.etat)?.label ?? 'Saine'}`}
        style={{
          width: 38, height: 48, margin: 2, cursor: 'pointer',
          border: '1px solid #adb5bd', borderRadius: 6,
          background: couleurDent(d?.etat),
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 600,
          color: d?.etat === 'absente' || d?.etat === 'a_extraire' ? '#fff' : '#212529',
        }}
      >
        {numero}
      </div>
    );
  };

  return (
    <div>
      <h4 className="mb-3"><i className="bi bi-clipboard2-pulse me-2"></i>Cabinet dentaire</h4>

      {message && <Alert variant={message.type} onClose={() => setMessage(null)} dismissible>{message.texte}</Alert>}

      <Nav variant="tabs" className="mb-3" activeKey={onglet} onSelect={(k) => {
        const key = (k as 'dossier' | 'historique') || 'dossier';
        setOnglet(key);
        if (key === 'historique') chargerHistorique();
      }}>
        <Nav.Item>
          <Nav.Link eventKey="dossier"><i className="bi bi-person-vcard me-1"></i>Dossier patient</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="historique"><i className="bi bi-clock-history me-1"></i>Historique des devis</Nav.Link>
        </Nav.Item>
      </Nav>

      {onglet === 'historique' && (
        <Card>
          <Card.Header className="d-flex justify-content-between align-items-center">
            <span>Historique des devis</span>
            <Button size="sm" variant="outline-secondary" onClick={chargerHistorique} disabled={loadingHisto}>
              <i className="bi bi-arrow-clockwise me-1"></i>Actualiser
            </Button>
          </Card.Header>
          <Card.Body>
            <Row className="mb-2">
              <Col md={6}>
                <Form.Control
                  placeholder="Rechercher (patient, dossier, titre)…"
                  value={filtreHisto}
                  onChange={(e) => setFiltreHisto(e.target.value)}
                />
              </Col>
              <Col md={3}>
                <Form.Select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}>
                  <option value="">Tous les statuts</option>
                  {STATUTS_PLAN.map((s) => <option key={s} value={s}>{s}</option>)}
                </Form.Select>
              </Col>
            </Row>
            {loadingHisto ? (
              <div className="text-center p-4"><Spinner animation="border" /></div>
            ) : (
              <Table size="sm" bordered hover responsive>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Patient</th>
                    <th>Dossier</th>
                    <th>Plan</th>
                    <th>Statut</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ width: 150 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {plansFiltresHisto.map((p) => (
                    <tr key={p._id}>
                      <td>{p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : '—'}</td>
                      <td>{`${p.PatientNom ?? ''} ${p.PatientPrenoms ?? ''}`.trim() || '—'}</td>
                      <td>{p.Code_dossier || '—'}</td>
                      <td>{p.titre}</td>
                      <td><Badge bg="secondary">{p.statut}</Badge></td>
                      <td style={{ textAlign: 'right' }}>{totalPlan(p).toLocaleString()} F</td>
                      <td>
                        <Button size="sm" variant="outline-primary" className="me-1" onClick={() => imprimerDevis(p)}>
                          <i className="bi bi-printer"></i>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline-success"
                          onClick={() => {
                            if (!p.IdPatient) return;
                            const pConnu = patients.find((x) => x._id === p.IdPatient);
                            chargerDossier(pConnu ?? {
                              _id: p.IdPatient,
                              Nom: p.PatientNom ?? '',
                              Prenoms: p.PatientPrenoms ?? '',
                              Code_dossier: p.Code_dossier ?? '',
                            });
                            setOnglet('dossier');
                          }}
                        >
                          Ouvrir
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {plansFiltresHisto.length === 0 && (
                    <tr><td colSpan={7} className="text-center text-muted">Aucun devis</td></tr>
                  )}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>
      )}

      {onglet === 'dossier' && (
      <Row>
        <Col md={4}>
          <Card className="mb-3">
            <Card.Header>Rechercher un patient</Card.Header>
            <Card.Body>
              <Form.Control
                placeholder="Nom, prénom ou code dossier…"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
              <ListGroup className="mt-2" style={{ maxHeight: 400, overflowY: 'auto' }}>
                {patientsFiltres.map((p) => (
                  <ListGroup.Item
                    key={p._id}
                    action
                    active={patient?._id === p._id}
                    onClick={() => chargerDossier(p)}
                  >
                    <strong>{p.Nom} {p.Prenoms}</strong>
                    <div className="small text-muted">{p.Code_dossier}</div>
                  </ListGroup.Item>
                ))}
                {patientsFiltres.length === 0 && (
                  <ListGroup.Item className="text-muted">Aucun patient</ListGroup.Item>
                )}
              </ListGroup>
            </Card.Body>
          </Card>
        </Col>

        <Col md={8}>
          {!patient ? (
            <Alert variant="info">Sélectionnez un patient pour afficher son odontogramme et ses plans de traitement.</Alert>
          ) : loading ? (
            <div className="text-center p-5"><Spinner animation="border" /></div>
          ) : (
            <>
              <Card className="mb-3">
                <Card.Header className="d-flex justify-content-between align-items-center">
                  <span>Odontogramme — {patient.Nom} {patient.Prenoms} ({patient.Code_dossier})</span>
                  <div className="d-flex gap-2">
                    <Dropdown>
                      <Dropdown.Toggle size="sm" variant="outline-secondary">
                        <i className="bi bi-folder2-open me-1"></i>Documents
                      </Dropdown.Toggle>
                      <Dropdown.Menu align="end">
                        <Dropdown.Item onClick={() => setDocOuvert('ordonnance')}>
                          <i className="bi bi-capsule me-2"></i>Ordonnance
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('consentement')}>
                          <i className="bi bi-file-earmark-check me-2"></i>Consentement éclairé
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('operatoire')}>
                          <i className="bi bi-file-earmark-medical me-2"></i>Compte rendu opératoire
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('arret')}>
                          <i className="bi bi-calendar-x me-2"></i>Arrêt de travail
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('deces')}>
                          <i className="bi bi-file-earmark-text me-2"></i>Certificat de décès
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('certificat')}>
                          <i className="bi bi-file-earmark-medical me-2"></i>Certificat médical
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('courrier')}>
                          <i className="bi bi-envelope me-2"></i>Courrier médical
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => setDocOuvert('hospit')}>
                          <i className="bi bi-hospital me-2"></i>Avis d'hospitalisation
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown>
                    <Button size="sm" variant="outline-primary" onClick={imprimerOdontogramme}>
                      <i className="bi bi-printer me-1"></i>Imprimer
                    </Button>
                    <Button size="sm" variant="primary" onClick={enregistrerOdontogramme} disabled={savingDents}>
                      {savingDents ? 'Enregistrement…' : 'Enregistrer'}
                    </Button>
                  </div>
                </Card.Header>
                <Card.Body>
                  <div className="mb-2 d-flex flex-wrap gap-2 align-items-center">
                    <span className="small fw-bold me-1">État à appliquer :</span>
                    {ETATS.map((e) => (
                      <Button
                        key={e.code}
                        size="sm"
                        variant={etatSelection === e.code ? 'primary' : 'outline-secondary'}
                        onClick={() => setEtatSelection(e.code)}
                      >
                        <span style={{ display: 'inline-block', width: 12, height: 12, background: e.couleur, border: '1px solid #999', marginRight: 4 }}></span>
                        {e.label}
                      </Button>
                    ))}
                  </div>
                  <div className="d-flex justify-content-center flex-wrap">{DENTS_HAUT.map(renduDent)}</div>
                  <hr className="my-1" />
                  <div className="d-flex justify-content-center flex-wrap">{DENTS_BAS.map(renduDent)}</div>
                </Card.Body>
              </Card>

              <Card>
                <Card.Header className="d-flex justify-content-between align-items-center">
                  <span>Plans de traitement / devis</span>
                  <Button size="sm" variant="outline-info" onClick={insererActesTypes} disabled={seeding}>
                    {seeding ? 'Insertion…' : 'Insérer les actes types'}
                  </Button>
                </Card.Header>
                <Card.Body>
                  <InputGroup className="mb-3" style={{ maxWidth: 480 }}>
                    <Form.Select
                      value=""
                      onChange={(e) => { if (e.target.value) setNouveauTitre(e.target.value); }}
                      style={{ maxWidth: 260 }}
                    >
                      <option value="">-- Plan type --</option>
                      {TITRES_PLAN_DEFAUT.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </Form.Select>
                    <Form.Control
                      placeholder="Titre du plan (libre ou plan type)"
                      value={nouveauTitre}
                      onChange={(e) => setNouveauTitre(e.target.value)}
                      list="titres-plan-defaut"
                    />
                    <datalist id="titres-plan-defaut">
                      {TITRES_PLAN_DEFAUT.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                    <Button
                      variant="success"
                      onClick={creerPlan}
                      disabled={!nouveauTitre.trim()}
                    >
                      <i className="bi bi-plus-lg me-1"></i>Créer
                    </Button>
                  </InputGroup>

                  {plans.length === 0 && <div className="text-muted">Aucun plan de traitement.</div>}
                  {plans.map((p) => (
                    <div key={p._id} className="mb-2">
                      <div
                        className="d-flex align-items-center gap-2"
                        style={{ cursor: 'pointer' }}
                        onClick={() => setPlanActif(planActif?._id === p._id ? null : p)}
                      >
                        <i className={`bi bi-chevron-${planActif?._id === p._id ? 'down' : 'right'}`}></i>
                        <strong>{p.titre}</strong>
                        <Badge bg="secondary">{p.statut}</Badge>
                        {p.consultationId && (
                          <Badge bg="success">Facturé{p.CodePrestation ? ` — ${p.CodePrestation}` : ''}</Badge>
                        )}
                        <Button
                          size="sm" variant="outline-primary" className="ms-2"
                          onClick={(e) => { e.stopPropagation(); imprimerDevis(p); }}
                          title="Imprimer le devis"
                        >
                          <i className="bi bi-printer"></i>
                        </Button>
                        <span className="ms-auto fw-bold">{totalPlan(p).toLocaleString()} F</span>
                      </div>

                      {planActif?._id === p._id && (
                        <div className="border rounded p-2 mt-2">
                          <Table size="sm" bordered responsive>
                            <thead>
                              <tr>
                                <th style={{ width: 70 }}>Dent</th>
                                <th>Désignation</th>
                                <th style={{ width: 60 }}>Qté</th>
                                <th style={{ width: 110 }}>Prix</th>
                                <th style={{ width: 120 }}>Statut</th>
                                <th style={{ width: 40 }}></th>
                              </tr>
                            </thead>
                            <tbody>
                              {p.lignes.map((l, i) => (
                                <tr key={l._id ?? i}>
                                  <td>
                                    <Form.Control
                                      size="sm" type="number" value={l.dent ?? ''}
                                      onChange={(e) => majPlanActif((pl) => ({
                                        ...pl,
                                        lignes: pl.lignes.map((x, j) => j === i ? { ...x, dent: e.target.value ? Number(e.target.value) : undefined } : x),
                                      }))}
                                    />
                                  </td>
                                  <td>{l.designation}</td>
                                  <td>
                                    <Form.Control
                                      size="sm" type="number" min={1} value={l.qte}
                                      onChange={(e) => majPlanActif((pl) => ({
                                        ...pl,
                                        lignes: pl.lignes.map((x, j) => j === i ? { ...x, qte: Number(e.target.value) || 1 } : x),
                                      }))}
                                    />
                                  </td>
                                  <td>
                                    <Form.Control
                                      size="sm" type="number" min={0} value={l.prix}
                                      onChange={(e) => majPlanActif((pl) => ({
                                        ...pl,
                                        lignes: pl.lignes.map((x, j) => j === i ? { ...x, prix: Number(e.target.value) || 0 } : x),
                                      }))}
                                    />
                                  </td>
                                  <td>
                                    <Form.Select
                                      size="sm" value={l.statut}
                                      onChange={(e) => majPlanActif((pl) => ({
                                        ...pl,
                                        lignes: pl.lignes.map((x, j) => j === i ? { ...x, statut: e.target.value } : x),
                                      }))}
                                    >
                                      {STATUTS_LIGNE.map((s) => <option key={s} value={s}>{s}</option>)}
                                    </Form.Select>
                                  </td>
                                  <td>
                                    <Button
                                      size="sm" variant="outline-danger"
                                      onClick={() => majPlanActif((pl) => ({ ...pl, lignes: pl.lignes.filter((_, j) => j !== i) }))}
                                    >
                                      <i className="bi bi-trash"></i>
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                              <tr>
                                <td>
                                  <Form.Control
                                    size="sm" type="number" placeholder="—"
                                    title="Numéro de dent FDI (11-18, 21-28, 31-38, 41-48)"
                                    value={ligne.dent ?? ''}
                                    onChange={(e) => setLigne({ ...ligne, dent: e.target.value ? Number(e.target.value) : undefined })}
                                  />
                                </td>
                                <td className="position-relative">
                                  <Form.Control
                                    size="sm"
                                    placeholder="Acte ou désignation libre…"
                                    value={rechercheActe || ligne.designation}
                                    onChange={(e) => {
                                      setLigne({ ...ligne, designation: e.target.value, idActe: undefined });
                                      rechercherActes(e.target.value);
                                    }}
                                  />
                                  {actes.length > 0 && (
                                    <ListGroup className="position-absolute w-100 shadow" style={{ zIndex: 10 }}>
                                      {actes.map((a) => (
                                        <ListGroup.Item
                                          key={a._id} action
                                          onClick={() => {
                                            setLigne({ ...ligne, designation: a.designationacte, prix: a.prixClinique, idActe: a._id });
                                            setRechercheActe('');
                                            setActes([]);
                                          }}
                                        >
                                          {a.designationacte} — {a.prixClinique.toLocaleString()} F
                                        </ListGroup.Item>
                                      ))}
                                    </ListGroup>
                                  )}
                                </td>
                                <td>
                                  <Form.Control size="sm" type="number" min={1} value={ligne.qte}
                                    onChange={(e) => setLigne({ ...ligne, qte: Number(e.target.value) || 1 })} />
                                </td>
                                <td>
                                  <Form.Control size="sm" type="number" min={0} value={ligne.prix}
                                    onChange={(e) => setLigne({ ...ligne, prix: Number(e.target.value) || 0 })} />
                                </td>
                                <td colSpan={2}>
                                  <Button size="sm" variant="outline-primary" onClick={ajouterLigne} disabled={!ligne.designation.trim()}>
                                    <i className="bi bi-plus-lg"></i> Ajouter
                                  </Button>
                                </td>
                              </tr>
                            </tbody>
                          </Table>

                          <div className="d-flex align-items-center gap-2">
                            <Form.Select
                              size="sm" style={{ width: 160 }} value={p.statut}
                              onChange={(e) => majPlanActif((pl) => ({ ...pl, statut: e.target.value }))}
                            >
                              {STATUTS_PLAN.map((s) => <option key={s} value={s}>{s}</option>)}
                            </Form.Select>
                            <Button size="sm" variant="primary" onClick={() => sauvegarderPlan(p)}>
                              Enregistrer le plan
                            </Button>
                            <Button
                              size="sm"
                              variant="warning"
                              onClick={ouvrirFacture}
                              disabled={p.consultationId != null || lignesFacturables(p).length === 0}
                              title={
                                p.consultationId
                                  ? `Déjà facturé (${p.CodePrestation ?? ''})`
                                  : lignesFacturables(p).length === 0
                                    ? 'Passez des lignes au statut « accepte » puis enregistrez'
                                    : 'Créer la consultation de facturation'
                              }
                            >
                              <i className="bi bi-receipt me-1"></i>Facturer
                            </Button>
                            <Button size="sm" variant="outline-danger" onClick={() => supprimerPlan(p._id)}>
                              Supprimer
                            </Button>
                            <span className="ms-auto fw-bold">Total : {totalPlan(p).toLocaleString()} F</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </>
          )}
        </Col>
      </Row>
      )}

      <Modal show={showFacture} onHide={() => setShowFacture(false)} centered backdrop="static" size="lg">
        <Modal.Header closeButton className="bg-primary text-white">
          <div>
            <Modal.Title className="d-flex align-items-center gap-2">
              <i className="bi bi-receipt"></i> Facturer le devis
            </Modal.Title>
            <div className="small opacity-75">
              Envoi des prestations dentaires à la caisse
              {patient ? ` — ${patient.Nom} ${patient.Prenoms} (${patient.Code_dossier})` : ''}
            </div>
          </div>
        </Modal.Header>
        <Modal.Body>
          {planActif && (
            <>
              <div className="d-flex align-items-center justify-content-between rounded-3 border bg-light p-3 mb-3">
                <div>
                  <div className="fw-semibold">{planActif.titre}</div>
                  <div className="text-muted small">
                    {lignesFacturables(planActif).length} ligne(s) « accepte » à facturer
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-muted small">Total à facturer</div>
                  <div className="fs-4 fw-bold text-primary">
                    {lignesFacturables(planActif)
                      .reduce((s, l) => s + l.qte * l.prix, 0)
                      .toLocaleString()} F
                  </div>
                </div>
              </div>

              <Form.Label className="fw-semibold">Rattacher les prestations à</Form.Label>
              <Row className="g-2 mb-3">
                <Col xs={12} md={6}>
                  <button
                    type="button"
                    onClick={() => setModeFacture('nouveau')}
                    className={`w-100 text-start rounded-3 border p-3 ${
                      modeFacture === 'nouveau'
                        ? 'border-primary bg-primary bg-opacity-10'
                        : 'bg-white'
                    }`}
                  >
                    <div className="d-flex align-items-center gap-2 fw-semibold">
                      <i className={`bi ${modeFacture === 'nouveau' ? 'bi-check-circle-fill text-primary' : 'bi-circle'}`}></i>
                      Nouvelle consultation
                    </div>
                    <div className="text-muted small mt-1">
                      Un code prestation est généré automatiquement
                    </div>
                  </button>
                </Col>
                <Col xs={12} md={6}>
                  <button
                    type="button"
                    onClick={() => setModeFacture('existant')}
                    className={`w-100 text-start rounded-3 border p-3 ${
                      modeFacture === 'existant'
                        ? 'border-primary bg-primary bg-opacity-10'
                        : 'bg-white'
                    }`}
                  >
                    <div className="d-flex align-items-center gap-2 fw-semibold">
                      <i className={`bi ${modeFacture === 'existant' ? 'bi-check-circle-fill text-primary' : 'bi-circle'}`}></i>
                      Consultation existante
                    </div>
                    <div className="text-muted small mt-1">
                      Rattacher à une consultation créée à l'accueil
                    </div>
                  </button>
                </Col>
              </Row>

              {modeFacture === 'existant' && (
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold">Code prestation *</Form.Label>
                  <InputGroup>
                    <InputGroup.Text><i className="bi bi-upc-scan"></i></InputGroup.Text>
                    <Form.Control
                      list="codes-prestation-patient"
                      placeholder="Saisir ou choisir un code prestation"
                      value={codePrestationChoisi}
                      onChange={(e) => setCodePrestationChoisi(e.target.value)}
                      autoComplete="off"
                    />
                    <datalist id="codes-prestation-patient">
                      {consultationsPatient.map((c) => (
                        <option
                          key={c._id}
                          value={c.CodePrestation}
                          label={`${c.designationC} — ${c.StatutPaiement}`}
                        />
                      ))}
                    </datalist>
                  </InputGroup>
                  {(() => {
                    const code = codePrestationChoisi.trim();
                    const trouvee = consultationsPatient.find((c) => c.CodePrestation === code);
                    if (!code) {
                      return (
                        <Form.Text className="text-muted">
                          Saisissez le code de consultations du patient.
                        </Form.Text>
                      );
                    }
                    if (trouvee) {
                      return (
                        <div className="alert alert-success small py-2 px-3 mt-2 mb-0 d-flex align-items-center gap-2">
                          <i className="bi bi-check-circle-fill"></i>
                          <span>
                            Consultation trouvée : <strong>{trouvee.designationC}</strong>
                            {' '}— {trouvee.PatientP || ''} ({trouvee.StatutPaiement || 'statut inconnu'})
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div className="alert alert-warning small py-2 px-3 mt-2 mb-0 d-flex align-items-center gap-2">
                        <i className="bi bi-exclamation-triangle-fill"></i>
                        <span>
                          Code non présent dans la liste chargée — il sera vérifié côté serveur
                          (existence et appartenance au patient).
                        </span>
                      </div>
                    );
                  })()}
                </Form.Group>
              )}

              {modeFacture === 'nouveau' && (
                <>
                  <Row className="g-3 mb-3">
                    <Col xs={12} md={8}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Acte de consultation *</Form.Label>
                        <Form.Select
                          value={selectedActeConsult}
                          onChange={(e) => {
                            setSelectedActeConsult(e.target.value);
                            const a = actesConsult.find((x) => x._id === e.target.value);
                            if (a) setMontantConsult(a.prixClinique);
                          }}
                        >
                          <option value="">-- Sélectionner --</option>
                          {actesConsult.map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.designationacte} — {a.prixClinique.toLocaleString()} F
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col xs={12} md={4}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Montant</Form.Label>
                        <InputGroup>
                          <Form.Control
                            type="number" min={0}
                            value={montantConsult}
                            onChange={(e) => setMontantConsult(Number(e.target.value) || 0)}
                          />
                          <InputGroup.Text>F</InputGroup.Text>
                        </InputGroup>
                      </Form.Group>
                    </Col>
                  </Row>

                  <Row className="g-3 mb-3">
                    <Col xs={12} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Médecin prescripteur *</Form.Label>
                        <Form.Select
                          value={selectedMedecin}
                          onChange={(e) => setSelectedMedecin(e.target.value)}
                        >
                          <option value="">-- Médecin interne --</option>
                          {medecins.map((m) => (
                            <option key={m._id} value={m._id}>{m.nom} {m.prenoms}</option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col xs={12} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Ou médecin externe</Form.Label>
                        <Form.Control
                          placeholder="Nom du médecin externe"
                          value={medecinExterne}
                          onChange={(e) => setMedecinExterne(e.target.value)}
                          disabled={!!selectedMedecin}
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </>
              )}

              
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowFacture(false)}>Annuler</Button>
          <Button
            variant="primary"
            onClick={facturerPlan}
            disabled={
              facturation ||
              (modeFacture === 'existant'
                ? !codePrestationChoisi.trim()
                : !selectedActeConsult || (!selectedMedecin && !medecinExterne.trim()))
            }
          >
            {facturation ? (
              <>
                <Spinner size="sm" animation="border" className="me-2" />
                Facturation…
              </>
            ) : (
              <>
                <i className="bi bi-send-check me-1"></i> Créer la facture
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {patient && (
        <>
          <OrdonnanceDentaireModal
            show={docOuvert === 'ordonnance'}
            onHide={() => setDocOuvert('')}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
            patientCodeDossier={patient.Code_dossier}
          />
          <ConsentementDentaireModal
            show={docOuvert === 'consentement'}
            onHide={() => setDocOuvert('')}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
            patientCodeDossier={patient.Code_dossier}
            titrePlan={planActif?.titre}
          />
          <CompteRenduOperatoireModal
            show={docOuvert === 'operatoire'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
            patientCodeDossier={patient.Code_dossier}
          />
          <ArretTravailModal
            show={docOuvert === 'arret'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
            patientCodeDossier={patient.Code_dossier}
          />
          <CertificatDecesModal
            show={docOuvert === 'deces'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
          />
          <AvisHospitModal
            show={docOuvert === 'hospit'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
            Code_dossier={patient.Code_dossier}
          />
          <CertificatMedicalModal
            show={docOuvert === 'certificat'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
          />
          <CourrierMedicalModal
            show={docOuvert === 'courrier'}
            onHide={() => setDocOuvert('')}
            patientId={patient._id}
            patientNom={patient.Nom}
            patientPrenoms={patient.Prenoms}
          />
        </>
      )}
    </div>
  );
}

export default function PageDentaire() {
  return (
    <LicenceModuleGuard module="dentaire">
      <DentaireContent />
    </LicenceModuleGuard>
  );
}
