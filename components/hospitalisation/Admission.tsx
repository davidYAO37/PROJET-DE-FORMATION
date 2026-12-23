'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { normalizeText } from '@/lib/searchText';
import { Alert, Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { FaBed, FaCalendarAlt, FaCheckCircle, FaClock, FaDoorOpen, FaHospitalUser, FaIdCard, FaReceipt, FaUserInjured, FaUserMd } from 'react-icons/fa';

export interface PatientReference {
  _id?: string;
  Nom?: string;
  Prenoms?: string;
  Code_dossier?: string;
  TarifPatient?: string;
  Taux?: number | string;
  Assurance?: string;
  SOCIETE_PATIENT?: string;
}

export interface AvisHospit {
  _id: string;
  Patient?: string;
  serviceHospit?: string;
  etatPatient?: string;
  Diagnostic?: string;
  DateIntervention?: string;
  HeureHospit?: string;
  DatePrevue?: string;
  MedecinTraitant?: string;
  NumDoc?: string;
  codePrestation?: string;
  DureHospit?: string | number;
  assurance?: string;
  SocieteP?: string;
  Isolement?: boolean;
  HospitAnt?: boolean;
  sejourunjour?: boolean;
  medecinId?: { nom?: string; prenoms?: string } | string;
  IDPARTIENT?: PatientReference | string;
}

interface Chambre {
  _id: string;
  numero: string;
  type?: string;
  etat?: string;
  tarifJournalier?: number;
  prixClinique?: number;
  prixMutuel?: number;
  prixPreferentiel?: number;
}

interface Lit {
  _id: string;
  numero: string;
  chambreId: { _id?: string } | string;
  etat: string;
}

interface Patient {
  _id: string;
  Nom?: string;
  Prenoms?: string;
  Code_dossier?: string;
  TarifPatient?: string;
}

interface TypeActe {
  _id: string;
  Designation: string;
}

interface AdmissionProps {
  avis: AvisHospit | null;
  show: boolean;
  onHide: () => void;
  onSuccess: () => Promise<void> | void;
}

const today = () => new Date().toISOString().slice(0, 10);

const getDateSortie = (dateEntree: string, nombreDeJours: number) => {
  const entree = new Date(`${dateEntree}T00:00:00`);
  if (Number.isNaN(entree.getTime())) return '';
  entree.setDate(entree.getDate() + Math.max(1, nombreDeJours) - 1);
  return entree.toISOString().slice(0, 10);
};

const getNombreDeJours = (dateEntree: string, dateSortie: string) => {
  const entree = new Date(`${dateEntree}T00:00:00`);
  const sortie = new Date(`${dateSortie}T00:00:00`);
  if (Number.isNaN(entree.getTime()) || Number.isNaN(sortie.getTime()) || sortie < entree) return 1;
  return Math.ceil((sortie.getTime() - entree.getTime()) / 86400000) + 1;
};

const getId = (value: { _id?: string } | string | undefined) =>
  typeof value === 'string' ? value : value?._id || '';

const PUCES: Record<string, { fond: string; texte: string }> = {
  urgent: { fond: '#fee2e2', texte: '#b91c1c' },
  'semi-urgent': { fond: '#fef3c7', texte: '#b45309' },
  electif: { fond: '#e0f2fe', texte: '#0369a1' },
  succes: { fond: '#dcfce7', texte: '#15803d' },
  primaire: { fond: '#dbeafe', texte: '#1d4ed8' },
  neutre: { fond: '#f1f5f9', texte: '#475569' }
};

const puce = (label: ReactNode, ton: keyof typeof PUCES = 'neutre') => (
  <span
    className="d-inline-block px-2 py-1 rounded-pill fw-semibold"
    style={{ fontSize: '0.72rem', backgroundColor: PUCES[ton].fond, color: PUCES[ton].texte }}
  >
    {label}
  </span>
);

const tonUrgence = (etat?: string) =>
  ({ Urgent: 'urgent', 'Semi-Urgent': 'semi-urgent', Electif: 'electif' } as Record<string, keyof typeof PUCES>)[etat || ''] || 'neutre';

const dureeDepuisAvis = (value?: string | number) => {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(1, Math.trunc(value));
  const texte = String(value ?? '').toLowerCase();
  const match = texte.match(/\d+/);
  let jours = match ? parseInt(match[0], 10) : 1;
  if (texte.includes('semaine')) jours *= 7;
  else if (texte.includes('mois')) jours *= 30;
  return Math.max(1, jours);
};

export default function Admission({ avis, show, onHide, onSuccess }: AdmissionProps) {
  const [chambres, setChambres] = useState<Chambre[]>([]);
  const [lits, setLits] = useState<Lit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [typeActes, setTypeActes] = useState<TypeActe[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [codePrestationError, setCodePrestationError] = useState('');
  const [checkingCodePrestation, setCheckingCodePrestation] = useState(false);
  const [natureActeError, setNatureActeError] = useState('');
  const [checkingNatureActe, setCheckingNatureActe] = useState(false);
  const [admission, setAdmission] = useState({
    patientId: '',
    chambreId: '',
    litId: '',
    dateEntree: today(),
    dateSortie: today(),
    heureEntree: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    codePrestation: '',
    natureActeId: '',
    typePatient: 'non',
    quantite: 1,
    prixChambre: 0
  });

  const availableBeds = useMemo(
    () => lits.filter((lit) => lit.etat === 'libre' && getId(lit.chambreId) === admission.chambreId),
    [admission.chambreId, lits]
  );

  const selectedChambre = useMemo(
    () => chambres.find((chambre) => chambre._id === admission.chambreId),
    [admission.chambreId, chambres]
  );

  const totalAdmission = admission.quantite * admission.prixChambre;

  const patientAvis = typeof avis?.IDPARTIENT === 'object' ? avis.IDPARTIENT : undefined;
  const nomPatientAvis = [patientAvis?.Nom, patientAvis?.Prenoms].filter(Boolean).join(' ') || avis?.Patient || 'Patient';
  const initialesAvis = nomPatientAvis.split(' ').map((mot) => mot[0]).filter(Boolean).join('').slice(0, 2).toUpperCase() || '?';
  const medecinAvis = avis?.MedecinTraitant
    || (avis?.medecinId && typeof avis.medecinId === 'object'
      ? [avis.medecinId.nom, avis.medecinId.prenoms].filter(Boolean).join(' ')
      : typeof avis?.medecinId === 'string' ? avis.medecinId : '')
    || '—';
  const couleurAvis = ({ Urgent: 'danger', 'Semi-Urgent': 'warning', Electif: 'info' } as Record<string, string>)[avis?.etatPatient || ''] || 'secondary';
  const tauxAvis = Number(patientAvis?.Taux) || 0;
  const assuranceAvis = patientAvis?.Assurance || avis?.assurance || '';
  const societeAvis = patientAvis?.SOCIETE_PATIENT || avis?.SocieteP || '';

  useEffect(() => {
    if (!selectedChambre) {
      setAdmission((prev) => ({ ...prev, prixChambre: 0 }));
      return;
    }

    let prix = 0;
    if (admission.typePatient === 'mutualiste') {
      prix = selectedChambre.prixMutuel || selectedChambre.prixClinique || selectedChambre.tarifJournalier || 0;
    } else if (admission.typePatient === 'preferentiel') {
      prix = selectedChambre.prixPreferentiel || selectedChambre.prixClinique || selectedChambre.tarifJournalier || 0;
    } else {
      prix = selectedChambre.prixClinique || selectedChambre.tarifJournalier || 0;
    }

    setAdmission((prev) => ({ ...prev, prixChambre: Math.round(prix) }));
  }, [selectedChambre, admission.typePatient]);

  useEffect(() => {
    if (!show) return;

    const tarif = typeof avis?.IDPARTIENT === 'object'
      ? avis.IDPARTIENT?.TarifPatient?.toLowerCase() || ''
      : '';
    const typePatient = tarif.includes('mutualiste')
      ? 'mutualiste'
      : tarif.includes('pref')
        ? 'preferentiel'
        : 'non';

    setAdmission({
      patientId: '',
      chambreId: '',
      litId: '',
      dateEntree: today(),
      dateSortie: getDateSortie(today(), dureeDepuisAvis(avis?.DureHospit)),
      heureEntree: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      codePrestation: avis?.codePrestation || '',
      natureActeId: '',
      typePatient,
      quantite: dureeDepuisAvis(avis?.DureHospit),
      prixChambre: 0
    });
    setError('');

    const loadResources = async () => {
      try {
        const [chambresResponse, litsResponse, patientsResponse, typeActesResponse] = await Promise.all([
          fetch('/api/chambres'),
          fetch('/api/lits'),
          fetch('/api/patients'),
          fetch('/api/typeacte/hospitalisation')
        ]);
        if (!chambresResponse.ok || !litsResponse.ok || !patientsResponse.ok || !typeActesResponse.ok) {
          throw new Error('Impossible de charger les données d’admission');
        }

        const [chambresData, litsData, patientsData, typeActesData] = await Promise.all([
          chambresResponse.json(),
          litsResponse.json(),
          patientsResponse.json(),
          typeActesResponse.json()
        ]);
        setChambres(Array.isArray(chambresData) ? chambresData : chambresData.data || []);
        setLits(Array.isArray(litsData) ? litsData : litsData.data || []);
        setPatients(Array.isArray(patientsData) ? patientsData : patientsData.data || []);
        setTypeActes(Array.isArray(typeActesData) ? typeActesData : typeActesData.data || []);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les ressources d’admission');
      }
    };

    loadResources();
  }, [show, avis]);

  useEffect(() => {
    if (avis || !admission.patientId) return;
    const patient = patients.find((item) => item._id === admission.patientId);
    const tarif = patient?.TarifPatient?.toLowerCase() || '';
    const typePatient = tarif.includes('mutualiste')
      ? 'mutualiste'
      : tarif.includes('pref')
        ? 'preferentiel'
        : 'non';
    setAdmission((prev) => ({ ...prev, typePatient }));
  }, [admission.patientId, avis, patients]);

  // Les séjours portent un code autonome HOSP-<id> : on ne peut pas les
  // retrouver par CodePrestation. Le contrôle passe par la consultation liée.
  const verifyNatureActeAdmission = async (natureActeId: string, codePrestation: string) => {
    if (!natureActeId || !codePrestation.trim()) {
      setNatureActeError('');
      return;
    }
    const selectedType = typeActes.find((t) => t._id === natureActeId);
    if (!selectedType) return;

    setCheckingNatureActe(true);
    setNatureActeError('');
    try {
      const reponseConsultation = await fetch(`/api/codeconsultation?CodePrestation=${encodeURIComponent(codePrestation.trim())}`);
      const consultation = reponseConsultation.ok ? await reponseConsultation.json() : null;
      if (!consultation?._id || !consultation?.patientId) return;

      const reponseSejours = await fetch(`/api/hospitalisations?patientId=${encodeURIComponent(String(consultation.patientId))}`);
      const sejours = reponseSejours.ok ? await reponseSejours.json() : [];
      const designation = normalizeText(selectedType.Designation);
      const dejaAdmis = Array.isArray(sejours) && sejours.some((sejour: any) =>
        String(sejour.consultationId?._id ?? sejour.consultationId ?? '') === String(consultation._id)
        && Boolean(sejour.statutHospitalisation)
        && [sejour.Designationtypeacte, sejour.IDTYPE_ACTE, sejour.service].some((valeur) => normalizeText(valeur) === designation)
      );
      if (dejaAdmis) {
        setNatureActeError(
          `Une admission de type "${selectedType.Designation}" existe déjà pour le code prestation "${codePrestation.trim()}". Vous ne pouvez pas admettre le même type d'acte pour le même code prestation deux fois.`
        );
      }
    } catch {
      // silently ignore network errors for this check
    } finally {
      setCheckingNatureActe(false);
    }
  };

  const resetAdmissionForCodePrestation = (codePrestation: string) => {
    setError('');
    setCodePrestationError('');
    setNatureActeError('');
    setAdmission({
      patientId: '',
      chambreId: '',
      litId: '',
      dateEntree: today(),
      dateSortie: today(),
      heureEntree: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      codePrestation,
      natureActeId: '',
      typePatient: 'non',
      quantite: 1,
      prixChambre: 0
    });
  };

  const verifyCodePrestation = async () => {
    const codePrestation = admission.codePrestation.trim();
    if (!codePrestation || avis) return;

    setCheckingCodePrestation(true);
    setCodePrestationError('');
    try {
      const response = await fetch(`/api/codeconsultation?CodePrestation=${encodeURIComponent(codePrestation)}`);
      const consultation = await response.json();
      if (!response.ok || !consultation.patientId) {
        throw new Error(consultation.error || 'Aucune consultation liée à ce code prestation');
      }
      setAdmission((prev) => ({ ...prev, patientId: String(consultation.patientId) }));
      verifyNatureActeAdmission(admission.natureActeId, codePrestation);
    } catch (verificationError) {
      setCodePrestationError(verificationError instanceof Error ? verificationError.message : 'Impossible de vérifier le code prestation');
    } finally {
      setCheckingCodePrestation(false);
    }
  };

  const submitAdmission = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!avis && !admission.patientId) return;
    if (!avis && codePrestationError) return;
    if (natureActeError) return;

    setLoading(true);
    setError('');

    try {
      const saisiPar = typeof window !== 'undefined' ? localStorage.getItem('nom_utilisateur') || '' : '';
      const response = await fetch('/api/hospitalisations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          avisHospitId: avis?._id,
          patientId: avis ? undefined : admission.patientId,
          chambreId: admission.chambreId,
          litId: admission.litId,
          dateEntree: admission.dateEntree,
          heureEntree: admission.heureEntree,
          codePrestation: admission.codePrestation,
          natureActeId: admission.natureActeId || undefined,
          natureActeDesignation: avis?.serviceHospit || typeActes.find((typeActe) => typeActe._id === admission.natureActeId)?.Designation,
          typePatient: admission.typePatient,
          quantite: Number(admission.quantite),
          prixChambre: Number(admission.prixChambre),
          saisiPar
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Échec de l’admission');

      await onSuccess();
      onHide();
    } catch (admissionError) {
      setError(admissionError instanceof Error ? admissionError.message : 'Échec de l’admission');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered size="lg" contentClassName="border-0 shadow-lg overflow-hidden" dialogClassName="modal-dialog-scrollable" backdrop="static" keyboard={false}>
      <Form onSubmit={submitAdmission} className="d-flex flex-column overflow-hidden">
        <Modal.Header closeButton className="border-0 text-white" style={{ background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)' }}>
          <Modal.Title className="d-flex align-items-center gap-3">
            <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-white text-success" style={{ width: 44, height: 44 }}>
              <FaHospitalUser />
            </span>
            <span>
              <span className="d-block fs-5 fw-bold">Admission du patient</span>
              <small className="fw-normal opacity-75">{avis ? 'Préremplie depuis l’avis d’hospitalisation' : 'Admission sans avis médical'}</small>
            </span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4 overflow-auto" style={{ backgroundColor: '#f8fafc', maxHeight: 'calc(100vh - 190px)' }}>
          {error && <Alert variant="danger" className="border-0 shadow-sm">{error}</Alert>}

          {avis && (
            <div className="bg-white border rounded-3 p-3 p-md-4 mb-3 shadow-sm" style={{ borderLeft: `4px solid var(--bs-${couleurAvis})` }}>
              <div className="d-flex align-items-center gap-3 mb-3 flex-wrap">
                <span className={`rounded-circle bg-${couleurAvis}-subtle text-${couleurAvis} d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0`} style={{ width: 56, height: 56, fontSize: '1.25rem' }}>
                  {initialesAvis}
                </span>
                <div className="flex-grow-1">
                  <div className="fw-bold fs-5">{nomPatientAvis}</div>
                  {patientAvis?.Code_dossier && <small className="text-muted"><FaIdCard className="me-1" />{patientAvis.Code_dossier}</small>}
                </div>
                {puce(<><FaCheckCircle className="me-1" />Fiche préremplie automatiquement depuis l’avis d’hospitalisation</>, 'succes')}
              </div>
              <div className="d-flex flex-wrap gap-2 mb-3">
                {puce(avis.serviceHospit || '—')}
                {puce(avis.etatPatient || '—', tonUrgence(avis.etatPatient))}
                {avis.Isolement && puce('Isolement', 'semi-urgent')}
                {avis.HospitAnt && puce('Hospitalisation antérieure')}
                {avis.sejourunjour && puce('Séjour d’un jour', 'electif')}
              </div>
              <Row className="g-3">
                <Col xs={12}>
                  <small className="text-muted text-uppercase d-block">Diagnostic</small>
                  <span className="fw-semibold">{avis.Diagnostic || '—'}</span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Médecin traitant</small>
                  <span className="fw-semibold"><FaUserMd className="me-1 text-muted" />{medecinAvis}</span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Intervention</small>
                  <span className="fw-semibold">
                    {avis.DateIntervention ? new Date(avis.DateIntervention).toLocaleDateString('fr-FR') : '—'}{avis.HeureHospit ? ` à ${avis.HeureHospit}` : ''}
                  </span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Date prévue</small>
                  <span className="fw-semibold">{avis.DatePrevue ? new Date(avis.DatePrevue).toLocaleDateString('fr-FR') : '—'}</span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Durée demandée</small>
                  <span className="fw-semibold">{avis.DureHospit || '—'} <small className="text-muted">→ {dureeDepuisAvis(avis.DureHospit)} jour(s) retenus</small></span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Assurance / Société</small>
                  <span className="fw-semibold">
                    {assuranceAvis || 'Non assuré'}
                    {tauxAvis > 0 && ` (${tauxAvis}%)`}
                    {societeAvis && ` — ${societeAvis}`}
                  </span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">N° document</small>
                  <span className="fw-semibold">{avis.NumDoc || '—'}</span>
                </Col>
                <Col md={4}>
                  <small className="text-muted text-uppercase d-block">Code prestation</small>
                  <span className="fw-semibold">{avis.codePrestation || '—'}</span>
                </Col>
              </Row>
            </div>
          )}

          <div className="bg-white border rounded-3 p-3 p-md-4 mb-3 shadow-sm">
            <div className="d-flex align-items-center gap-2 mb-3">
              <span className="rounded-circle text-primary bg-primary-subtle d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }}><FaUserInjured /></span>
              <div>
                <div className="fw-bold">Informations patient</div>
                <small className="text-muted">Identification et nature de l’admission</small>
              </div>
            </div>
            {!avis && (
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold">Patient</Form.Label>
                <Form.Select value={admission.patientId} onChange={(event) => setAdmission((prev) => ({ ...prev, patientId: event.target.value }))} required>
                  <option value="">Sélectionner un patient</option>
                  {patients.map((patient) => (
                    <option key={patient._id} value={patient._id}>
                      {[patient.Nom, patient.Prenoms].filter(Boolean).join(' ') || patient.Code_dossier || 'Patient'}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            )}
            <Row className="g-3">
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Code prestation</Form.Label>
                  {avis ? (
                    <Form.Control type="text" value={admission.codePrestation} readOnly className="bg-light" />
                  ) : (
                    <Form.Control type="text" value={admission.codePrestation} onChange={(event) => resetAdmissionForCodePrestation(event.target.value)} onBlur={verifyCodePrestation} placeholder="Saisir le code prestation" isInvalid={Boolean(codePrestationError)} disabled={checkingCodePrestation} required />
                  )}
                  {checkingCodePrestation && <Form.Text className="text-muted">Vérification de la consultation liée...</Form.Text>}
                  {codePrestationError && <Form.Control.Feedback type="invalid">{codePrestationError}</Form.Control.Feedback>}
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Nature de l’admission</Form.Label>
                  {avis ? (
                    <Form.Select value={avis.serviceHospit || ''} disabled>
                      <option value={avis.serviceHospit || ''}>{avis.serviceHospit || 'Service d’hospitalisation non précisé'}</option>
                    </Form.Select>
                  ) : (
                    <>
                      <Form.Select
                        value={admission.natureActeId}
                        onChange={(event) => {
                          const value = event.target.value;
                          setAdmission((prev) => ({ ...prev, natureActeId: value }));
                          verifyNatureActeAdmission(value, admission.codePrestation);
                        }}
                        isInvalid={Boolean(natureActeError)}
                        required
                      >
                        <option value="">Sélectionner la nature</option>
                        {typeActes.map((typeActe) => (
                          <option key={typeActe._id} value={typeActe._id}>{typeActe.Designation}</option>
                        ))}
                      </Form.Select>
                      {checkingNatureActe && <Form.Text className="text-muted">Vérification en cours...</Form.Text>}
                      {natureActeError && <Form.Control.Feedback type="invalid">{natureActeError}</Form.Control.Feedback>}
                    </>
                  )}
                </Form.Group>
              </Col>
            </Row>
          </div>

          <Row className="g-3 mb-3">
            <Col lg={6}>
              <div className="bg-white border rounded-3 p-3 p-md-4 h-100 shadow-sm">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span className="rounded-circle text-success bg-success-subtle d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }}><FaReceipt /></span>
              <div>
                <div className="fw-bold">Tarification</div>
                <small className="text-muted">Type patient et coût prévisionnel du séjour</small>
              </div>
            </div>
            <Form.Label className="fw-semibold d-block">Type de patient</Form.Label>
            <div className="d-flex flex-wrap gap-2 mb-3">
              {[
                { value: 'non', label: 'Non Assuré', variant: 'secondary' },
                { value: 'mutualiste', label: 'Mutualiste', variant: 'primary' },
                { value: 'preferentiel', label: 'Préférentiel', variant: 'success' }
              ].map((type) => (
                <Button key={type.value} type="button" size="sm" variant={admission.typePatient === type.value ? type.variant : 'outline-secondary'} onClick={() => setAdmission((prev) => ({ ...prev, typePatient: type.value }))}>
                  {admission.typePatient === type.value && <FaCheckCircle className="me-1" />}{type.label}
                </Button>
              ))}
            </div>
            <Row className="g-3 align-items-end">
              <Col md={4}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Durée (jours)</Form.Label>
                  <Form.Control type="number" min={1} value={admission.quantite} onChange={(event) => {
                    const quantite = Math.max(1, Number(event.target.value) || 1);
                    setAdmission((prev) => ({ ...prev, quantite, dateSortie: getDateSortie(prev.dateEntree, quantite) }));
                  }} required />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Prix journalier</Form.Label>
                  <Form.Control type="number" min={0} value={admission.prixChambre} onChange={(event) => setAdmission((prev) => ({ ...prev, prixChambre: Number(event.target.value) }))} required />
                </Form.Group>
              </Col>
              <Col md={4}>
                <div className="rounded-3 p-3 text-white" style={{ background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)' }}>
                  <small className="d-block opacity-75">Total prévisionnel</small>
                  <strong className="fs-5">{new Intl.NumberFormat('fr-FR').format(totalAdmission)} FCFA</strong>
                </div>
              </Col>
                </Row>
              </div>
            </Col>
            <Col lg={6}>
              <div className="bg-white border rounded-3 p-3 p-md-4 h-100 shadow-sm">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span className="rounded-circle text-warning bg-warning-subtle d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }}><FaBed /></span>
              <div>
                <div className="fw-bold">Hébergement</div>
                <small className="text-muted">Choisissez une chambre et un lit disponible</small>
              </div>
              {admission.chambreId && <span className="ms-auto">{puce(`${availableBeds.length} lit(s) libre(s)`, 'succes')}</span>}
            </div>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold"><FaDoorOpen className="me-1 text-muted" /> Chambre</Form.Label>
                  <Form.Select value={admission.chambreId} onChange={(event) => setAdmission((prev) => ({ ...prev, chambreId: event.target.value, litId: '' }))} required>
                    <option value="">Sélectionner une chambre</option>
                    {chambres.filter((chambre) => chambre.etat !== 'maintenance' && chambre.etat !== 'fermee').map((chambre) => (
                      <option key={chambre._id} value={chambre._id}>{chambre.numero}{chambre.type ? ` — ${chambre.type}` : ''}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold"><FaBed className="me-1 text-muted" /> Lit disponible</Form.Label>
                  <Form.Select value={admission.litId} onChange={(event) => setAdmission((prev) => ({ ...prev, litId: event.target.value }))} disabled={!admission.chambreId || availableBeds.length === 0} required>
                    <option value="">{admission.chambreId && availableBeds.length === 0 ? 'Aucun lit disponible' : 'Sélectionner un lit'}</option>
                    {availableBeds.map((lit) => <option key={lit._id} value={lit._id}>{lit.numero}</option>)}
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>
                {admission.chambreId && availableBeds.length === 0 && (
                  <Alert variant="warning" className="mb-0 mt-3 py-2 border-0">Cette chambre ne dispose d’aucun lit libre. Veuillez choisir une autre chambre ou libérer un lit.</Alert>
                )}
              </div>
            </Col>
          </Row>

          <div className="bg-white border rounded-3 p-3 p-md-4 shadow-sm">
            <div className="d-flex align-items-center gap-2 mb-3">
              <span className="rounded-circle text-danger bg-danger-subtle d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }}><FaCalendarAlt /></span>
              <div>
                <div className="fw-bold">Période d’hospitalisation</div>
                <small className="text-muted">La durée est calculée de façon inclusive, comme pour l’examen hospitalisation</small>
              </div>
            </div>
            <Row className="g-3">
              <Col md={4}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Date d’entrée</Form.Label>
                  <Form.Control type="date" value={admission.dateEntree} onChange={(event) => {
                    const dateEntree = event.target.value;
                    setAdmission((prev) => ({ ...prev, dateEntree, dateSortie: getDateSortie(dateEntree, prev.quantite) }));
                  }} required />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Sortie prévue (indicative)</Form.Label>
                  <Form.Control type="date" min={admission.dateEntree} value={admission.dateSortie} onChange={(event) => {
                    const dateSortie = event.target.value;
                    setAdmission((prev) => ({ ...prev, dateSortie, quantite: getNombreDeJours(prev.dateEntree, dateSortie) }));
                  }} required />
                  <Form.Text className="text-muted">Indicative : la sortie réelle se fait depuis le parcours de sortie.</Form.Text>
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group>
                  <Form.Label className="fw-semibold"><FaClock className="me-1 text-muted" /> Heure d’entrée</Form.Label>
                  <Form.Control type="time" value={admission.heureEntree} onChange={(event) => setAdmission((prev) => ({ ...prev, heureEntree: event.target.value }))} required />
                </Form.Group>
              </Col>
            </Row>
          </div>
        </Modal.Body>
        <Modal.Footer className="border-0 bg-white px-4 py-3">
          <Button variant="light" className="border" onClick={onHide} disabled={loading}>Annuler</Button>
          <Button type="submit" variant="success" className="px-4" disabled={loading || Boolean(natureActeError) || (Boolean(admission.chambreId) && availableBeds.length === 0)}>
            <FaCheckCircle className="me-2" />{loading ? 'Admission en cours...' : 'Confirmer l’admission'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
