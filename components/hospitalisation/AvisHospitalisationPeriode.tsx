'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { FaArrowRight, FaDoorOpen, FaHospitalUser, FaIdCard, FaSearch, FaSyncAlt, FaUserMd, FaUserPlus } from 'react-icons/fa';
import Admission, { type AvisHospit } from './Admission';
import GestionChambre from './GestionChambre';

const today = () => new Date().toISOString().slice(0, 10);

const formatDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString('fr-FR') : '—';

const ORDRE_URGENCE: Record<string, number> = { Urgent: 0, 'Semi-Urgent': 1, Electif: 2 };
const COULEUR_URGENCE: Record<string, string> = { Urgent: 'danger', 'Semi-Urgent': 'warning', Electif: 'info' };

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

export default function AvisHospitalisationPeriode() {
  const [dateDebut, setDateDebut] = useState(today);
  const [dateFin, setDateFin] = useState(today);
  const [avis, setAvis] = useState<AvisHospit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedAvis, setSelectedAvis] = useState<AvisHospit | null>(null);
  const [showAdmission, setShowAdmission] = useState(false);
  const [showGestionChambre, setShowGestionChambre] = useState(false);
  const [showListe, setShowListe] = useState(false);
  const [avisAttente, setAvisAttente] = useState<AvisHospit[]>([]);
  const [loadingListe, setLoadingListe] = useState(false);
  const [errorListe, setErrorListe] = useState('');
  const [recherche, setRecherche] = useState('');
  const [filtreUrgence, setFiltreUrgence] = useState<'' | 'Urgent' | 'Semi-Urgent' | 'Electif'>('');
  const [filtreRetard, setFiltreRetard] = useState(false);

  // Tous les avis en attente, sans filtre de date (en retard, du jour et à venir)
  const loadAvisAttente = async () => {
    setLoadingListe(true);
    setErrorListe('');
    try {
      const response = await fetch('/api/avishospit?statut=en_attente');
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Impossible de charger les patients à admettre');
      }
      setAvisAttente(Array.isArray(data.data) ? data.data : []);
    } catch (loadError) {
      setAvisAttente([]);
      setErrorListe(loadError instanceof Error ? loadError.message : 'Impossible de charger les patients à admettre');
    } finally {
      setLoadingListe(false);
    }
  };

  const ouvrirListe = () => {
    setRecherche('');
    setFiltreUrgence('');
    setFiltreRetard(false);
    setShowListe(true);
    loadAvisAttente();
  };

  const loadAvis = async () => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams({
        statut: 'en_attente',
        dateInterventionDebut: dateDebut,
        dateInterventionFin: dateFin
      });
      const response = await fetch(`/api/avishospit?${params.toString()}`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Impossible de charger les avis d’hospitalisation');
      }

      setAvis(Array.isArray(data.data) ? data.data : []);
    } catch (loadError) {
      setAvis([]);
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les avis d’hospitalisation');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAvis();
  }, []);

  const patientLabel = (item: AvisHospit) => {
    if (typeof item.IDPARTIENT === 'object' && item.IDPARTIENT) {
      const fullName = [item.IDPARTIENT.Nom, item.IDPARTIENT.Prenoms].filter(Boolean).join(' ');
      return fullName || item.IDPARTIENT.Code_dossier || item.Patient || 'Patient';
    }
    return item.Patient || 'Patient';
  };

  const codeDossier = (item: AvisHospit) =>
    typeof item.IDPARTIENT === 'object' && item.IDPARTIENT ? item.IDPARTIENT.Code_dossier || '' : '';

  const estEnRetard = (item: AvisHospit) =>
    !!item.DateIntervention && new Date(item.DateIntervention).toISOString().slice(0, 10) < today();

  const ecartJours = (item: AvisHospit) => {
    if (!item.DateIntervention) return null;
    const jour = new Date(item.DateIntervention).toISOString().slice(0, 10);
    return Math.round((Date.parse(jour) - Date.parse(today())) / 86400000);
  };

  const initialesPatient = (item: AvisHospit) =>
    patientLabel(item).split(' ').map((mot) => mot[0]).filter(Boolean).join('').slice(0, 2).toUpperCase() || '?';

  const medecinLabel = (item: AvisHospit) =>
    item.MedecinTraitant
    || (typeof item.medecinId === 'object' && item.medecinId
      ? [item.medecinId.nom, item.medecinId.prenoms].filter(Boolean).join(' ')
      : typeof item.medecinId === 'string' ? item.medecinId : '')
    || '';

  const statsAttente = useMemo(() => ({
    total: avisAttente.length,
    urgents: avisAttente.filter((item) => item.etatPatient === 'Urgent').length,
    semiUrgents: avisAttente.filter((item) => item.etatPatient === 'Semi-Urgent').length,
    electifs: avisAttente.filter((item) => item.etatPatient === 'Electif').length,
    enRetard: avisAttente.filter(estEnRetard).length
  }), [avisAttente]);

  const avisAttenteFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return avisAttente
      .filter((item) => !filtreUrgence || item.etatPatient === filtreUrgence)
      .filter((item) => !filtreRetard || estEnRetard(item))
      .filter((item) => !q || `${patientLabel(item)} ${codeDossier(item)} ${item.serviceHospit || ''} ${item.Diagnostic || ''}`.toLowerCase().includes(q))
      .sort((a, b) =>
        (ORDRE_URGENCE[a.etatPatient || ''] ?? 3) - (ORDRE_URGENCE[b.etatPatient || ''] ?? 3) ||
        new Date(a.DateIntervention || 0).getTime() - new Date(b.DateIntervention || 0).getTime()
      );
  }, [avisAttente, recherche, filtreUrgence, filtreRetard]);

  const openAdmission = (item: AvisHospit | null) => {
    setSelectedAvis(item);
    setError('');
    setShowListe(false);
    setShowAdmission(true);
  };

  const handleAdmissionSuccess = async () => {
    setSuccess(selectedAvis ? `Admission de ${patientLabel(selectedAvis)} enregistrée` : 'Admission du patient enregistrée');
    setSelectedAvis(null);
    await Promise.all([loadAvis(), showListe ? loadAvisAttente() : Promise.resolve()]);
  };

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(''), 5000);
    return () => clearTimeout(timer);
  }, [success]);

  return (
    <Card className="shadow-sm border-0 mb-4">
      <Card.Header className="bg-white">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h5 className="mb-1">Avis d’hospitalisation à admettre</h5>
            <small className="text-muted">Liste des avis médicaux en attente, classés par date d’intervention.</small>
          </div>
          <div className="d-flex align-items-center gap-2">
            <Button variant="success" size="sm" onClick={ouvrirListe}>
              <FaUserPlus className="me-1" /> Admettre un patient
            </Button>
            <Button variant="outline-primary" size="sm" onClick={() => setShowGestionChambre(true)}>
              <FaDoorOpen className="me-1" /> Gestion Chambre
            </Button>
            {puce(avis.length, 'primaire')}
          </div>
        </div>
      </Card.Header>
      <Card.Body>
        {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}
        {error && !showAdmission && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

        <Form onSubmit={(event) => { event.preventDefault(); loadAvis(); }} className="mb-3">
          <Row className="g-2 align-items-end">
            <Col md={4}>
              <Form.Label>Date d’intervention du</Form.Label>
              <Form.Control type="date" value={dateDebut} onChange={(event) => setDateDebut(event.target.value)} required />
            </Col>
            <Col md={4}>
              <Form.Label>Au</Form.Label>
              <Form.Control type="date" value={dateFin} min={dateDebut} onChange={(event) => setDateFin(event.target.value)} required />
            </Col>
            <Col md="auto">
              <Button type="submit" variant="outline-primary" disabled={loading}>Filtrer</Button>
            </Col>
          </Row>
        </Form>

        {loading ? (
          <div className="text-center py-4"><Spinner animation="border" /> Chargement...</div>
        ) : avis.length === 0 ? (
          <Alert variant="light" className="mb-0 text-center">Aucun avis d’hospitalisation en attente pour cette période.</Alert>
        ) : (
          <div className="table-responsive">
            <Table hover responsive className="mb-0 align-middle">
              <thead className="table-light">
                <tr>
                  <th>Intervention</th>
                  <th>Patient</th>
                  <th>Service</th>
                  <th>Code prestation</th>
                  <th>État</th>
                  <th>Diagnostic</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {avis.map((item) => (
                  <tr key={item._id}>
                    <td>{formatDate(item.DateIntervention)}<br /><small className="text-muted">{item.HeureHospit || '—'}</small></td>
                    <td>{patientLabel(item)}</td>
                    <td>{puce(item.serviceHospit || '—')}</td>
                    <td>{item.codePrestation || '—'}</td>
                    <td>{item.etatPatient || '—'}</td>
                    <td className="text-truncate" style={{ maxWidth: 240 }}>{item.Diagnostic || '—'}</td>
                    <td className="text-end"><Button size="sm" variant="success" onClick={() => openAdmission(item)}>Admettre</Button></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card.Body>

      <Modal show={showListe} onHide={() => setShowListe(false)} size="xl" centered contentClassName="border-0 shadow-lg overflow-hidden" dialogClassName="modal-dialog-scrollable">
        <Modal.Header closeButton className="border-0 text-white" style={{ background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)' }}>
          <Modal.Title className="d-flex align-items-center gap-3">
            <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-white text-success" style={{ width: 44, height: 44 }}>
              <FaUserPlus />
            </span>
            <span>
              <span className="d-block fs-5 fw-bold">Patients à admettre</span>
              <small className="fw-normal opacity-75">Avis d’hospitalisation en attente d’admission</small>
            </span>
          </Modal.Title>
          <div className="d-flex align-items-center gap-2 ms-auto">
            {puce(avisAttente.length, 'primaire')}
            <Button variant="outline-light" size="sm" onClick={loadAvisAttente} disabled={loadingListe}>
              <FaSyncAlt className="me-1" /> Actualiser
            </Button>
          </div>
        </Modal.Header>
        <Modal.Body className="p-4" style={{ backgroundColor: '#f8fafc' }}>
          {errorListe && <Alert variant="danger" className="border-0 shadow-sm">{errorListe}</Alert>}

          <Row xs={2} md={5} className="g-2 mb-3">
            {[
              { label: 'Total en attente', valeur: statsAttente.total, couleur: 'primary', actif: !filtreUrgence && !filtreRetard, onClick: () => { setFiltreUrgence(''); setFiltreRetard(false); } },
              { label: 'Urgents', valeur: statsAttente.urgents, couleur: 'danger', actif: filtreUrgence === 'Urgent', onClick: () => setFiltreUrgence((v) => (v === 'Urgent' ? '' : 'Urgent')) },
              { label: 'Semi-urgents', valeur: statsAttente.semiUrgents, couleur: 'warning', actif: filtreUrgence === 'Semi-Urgent', onClick: () => setFiltreUrgence((v) => (v === 'Semi-Urgent' ? '' : 'Semi-Urgent')) },
              { label: 'Électifs', valeur: statsAttente.electifs, couleur: 'info', actif: filtreUrgence === 'Electif', onClick: () => setFiltreUrgence((v) => (v === 'Electif' ? '' : 'Electif')) },
              { label: 'En retard', valeur: statsAttente.enRetard, couleur: 'dark', actif: filtreRetard, onClick: () => setFiltreRetard((v) => !v) }
            ].map((kpi) => (
              <Col key={kpi.label}>
                <div
                  role="button"
                  onClick={kpi.onClick}
                  className="bg-white rounded-3 shadow-sm p-2 text-center h-100 border"
                  style={{ cursor: 'pointer', borderWidth: 2, borderColor: kpi.actif ? `var(--bs-${kpi.couleur})` : 'transparent' }}
                >
                  <div className={`fs-4 fw-bold text-${kpi.couleur}`}>{kpi.valeur}</div>
                  <small className="text-muted">{kpi.label}</small>
                </div>
              </Col>
            ))}
          </Row>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <InputGroup style={{ maxWidth: 420 }}>
              <InputGroup.Text className="bg-white"><FaSearch className="text-muted" /></InputGroup.Text>
              <Form.Control
                placeholder="Rechercher (patient, code dossier, service, diagnostic)…"
                value={recherche}
                onChange={(event) => setRecherche(event.target.value)}
              />
            </InputGroup>
            <small className="text-muted">
              {avisAttenteFiltres.length} affiché(s) · triés par urgence puis date d’intervention
            </small>
          </div>

          {loadingListe ? (
            <div className="text-center py-5"><Spinner animation="border" /><div className="mt-2 text-muted">Chargement...</div></div>
          ) : avisAttenteFiltres.length === 0 ? (
            <div className="text-center py-5">
              <FaHospitalUser className="text-secondary opacity-50 mb-3" size={48} />
              <div className="fw-semibold">Aucun patient à admettre</div>
              <small className="text-muted">
                {recherche || filtreUrgence || filtreRetard ? 'Aucun avis ne correspond aux filtres actifs.' : 'Aucun avis d’hospitalisation en attente d’admission.'}
              </small>
            </div>
          ) : (
            <div className="overflow-auto pe-1" style={{ maxHeight: '52vh' }}>
              {avisAttenteFiltres.map((item) => {
                const couleur = COULEUR_URGENCE[item.etatPatient || ''] || 'secondary';
                const ecart = ecartJours(item);
                return (
                  <div
                    key={item._id}
                    className="d-flex flex-column flex-md-row align-items-md-center gap-2 gap-md-3 p-3 rounded-3 border mb-2 bg-white shadow-sm"
                    style={{ borderLeft: `4px solid var(--bs-${couleur})` }}
                  >
                    <div className="d-flex align-items-center gap-3 flex-grow-1" style={{ minWidth: 0 }}>
                      <span className={`rounded-circle bg-${couleur}-subtle text-${couleur} d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0`} style={{ width: 44, height: 44 }}>
                        {initialesPatient(item)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="fw-bold text-truncate">{patientLabel(item)}</div>
                        {codeDossier(item) && <small className="text-muted"><FaIdCard className="me-1" />{codeDossier(item)}</small>}
                      </div>
                    </div>
                    <div className="d-flex flex-wrap gap-1">
                      {puce(item.serviceHospit || '—')}
                      {puce(item.etatPatient || '—', tonUrgence(item.etatPatient))}
                    </div>
                    <div className="text-nowrap">
                      <div className="fw-semibold">{formatDate(item.DateIntervention)} <small className="text-muted">{item.HeureHospit || ''}</small></div>
                      {ecart !== null && (
                        <small>
                          {ecart < 0 && puce(`En retard (${Math.abs(ecart)} j)`, 'semi-urgent')}
                          {ecart === 0 && puce('Aujourd’hui', 'succes')}
                          {ecart > 0 && puce(`Dans ${ecart} j`)}
                        </small>
                      )}
                    </div>
                    <div className="flex-grow-1 text-truncate" style={{ maxWidth: 280, minWidth: 0 }} title={item.Diagnostic}>
                      <small className="text-muted d-block">Diagnostic</small>
                      <span className="small">{item.Diagnostic || '—'}</span>
                    </div>
                    <div className="text-nowrap">
                      {medecinLabel(item) && <small className="text-muted d-block"><FaUserMd className="me-1" />{medecinLabel(item)}</small>}
                      {item.DureHospit && <small className="text-muted">Durée : {item.DureHospit}</small>}
                    </div>
                    <Button size="sm" variant="success" className="ms-md-auto flex-shrink-0" onClick={() => openAdmission(item)}>
                      Admettre <FaArrowRight className="ms-1" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="border-0 bg-white justify-content-between">
          <Button variant="outline-secondary" onClick={() => openAdmission(null)}>
            <FaUserPlus className="me-2" />Admission sans avis médical
          </Button>
          <Button variant="secondary" onClick={() => setShowListe(false)}>Fermer</Button>
        </Modal.Footer>
      </Modal>

      <Admission
        avis={selectedAvis}
        show={showAdmission}
        onHide={() => setShowAdmission(false)}
        onSuccess={handleAdmissionSuccess}
      />

      <GestionChambre show={showGestionChambre} onHide={() => setShowGestionChambre(false)} />
    </Card>
  );
}
