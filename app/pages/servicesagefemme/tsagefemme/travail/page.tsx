'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, ListGroup, Row, Spinner } from 'react-bootstrap';
import { GiBabyBottle } from 'react-icons/gi';
import { FaClock, FaSyncAlt } from 'react-icons/fa';
import { RCF_NORMAL_MAX, RCF_NORMAL_MIN } from '@/lib/accouchement';
import { termeSA } from '@/lib/grossesse';
import SuiviTravail from '../components/SuiviTravail';
import AccouchementModal from '../components/AccouchementModal';

const nomPatiente = (a: any) =>
  a?.Patient ? `${a.Patient.Nom || ''} ${a.Patient.Prenoms || ''}`.trim() : '—';

const duree = (debut?: string | Date) => {
  if (!debut) return '—';
  const min = Math.max(0, Math.round((Date.now() - new Date(debut).getTime()) / 60000));
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
};

const dernierReleve = (a: any) => {
  const rel = a?.suiviTravail || [];
  if (!rel.length) return null;
  return [...rel].sort((x: any, y: any) => new Date(y.date).getTime() - new Date(x.date).getTime())[0];
};

export default function TravauxEnCoursPage() {
  const [accouchements, setAccouchements] = useState<any[]>([]);
  const [courant, setCourant] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFinalisation, setShowFinalisation] = useState(false);
  const [, setTick] = useState(0);

  const utilisateur = typeof window !== 'undefined'
    ? localStorage.getItem('nom_utilisateur') || ''
    : '';

  const charger = useCallback(async () => {
    try {
      const res = await fetch('/api/accouchements?statut=en_travail');
      const data = res.ok ? await res.json() : [];
      const liste = Array.isArray(data) ? data : [];
      setAccouchements(liste);
      setCourant((c: any) => (c ? liste.find((a: any) => String(a._id) === String(c._id)) || c : c));
      setError('');
    } catch {
      setError('Erreur de chargement des travaux en cours');
    } finally {
      setLoading(false);
    }
  }, []);

  // Rafraîchissement de la liste toutes les 30 s + horloge des durées.
  useEffect(() => {
    charger();
    const interval = setInterval(charger, 30000);
    const horloge = setInterval(() => setTick((t) => t + 1), 60000);
    return () => { clearInterval(interval); clearInterval(horloge); };
  }, [charger]);

  const sa = (a: any) => (a?.Grossesse?.DDR ? `${termeSA(new Date(a.Grossesse.DDR))} SA` : null);

  return (
    <Container fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h2 className="mb-0 fw-bold" style={{ color: '#dc3545' }}>
          <GiBabyBottle className="me-2" />Travaux en cours
        </h2>
        <Button variant="outline-danger" onClick={charger} disabled={loading}>
          <FaSyncAlt className="me-2" />Rafraîchir
        </Button>
      </div>

      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <div className="text-center py-5"><Spinner animation="border" variant="danger" /></div>
      ) : accouchements.length === 0 ? (
        <Alert variant="light" className="border text-center">
          Aucun travail en cours. Démarrez-le depuis le carnet de grossesse de la patiente
          (bouton « Débuter le travail »).
        </Alert>
      ) : (
        <Row className="g-3">
          <Col lg={4}>
            <ListGroup>
              {accouchements.map((a) => {
                const rel = dernierReleve(a);
                const actif = courant && String(courant._id) === String(a._id);
                return (
                  <ListGroup.Item key={String(a._id)} action active={actif}
                    onClick={() => setCourant(a)}
                    className={actif ? '' : ''}>
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <div className="fw-bold">{nomPatiente(a)}</div>
                        <small className={actif ? 'text-white-50' : 'text-muted'}>
                          {a.Code_dossier || ''}{sa(a) ? ` — ${sa(a)}` : ''}
                        </small>
                      </div>
                      <Badge bg={actif ? 'light' : 'danger'} text={actif ? 'dark' : undefined}>
                        <FaClock className="me-1" />{duree(a.dateDebutTravail)}
                      </Badge>
                    </div>
                    <small className={actif ? 'text-white-50' : 'text-muted'}>
                      {a.suiviTravail?.length || 0} relevé(s)
                      {rel?.dilatation != null ? ` — dilatation ${rel.dilatation} cm` : ''}
                      {rel?.rcf != null && (
                        <span className={rel.rcf < RCF_NORMAL_MIN || rel.rcf > RCF_NORMAL_MAX ? 'fw-bold' : ''}>
                          {` — RCF ${rel.rcf}`}
                        </span>
                      )}
                    </small>
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          </Col>
          <Col lg={8}>
            {courant ? (
              <>
                <Card className="border-0 shadow-sm mb-3">
                  <Card.Body className="py-2">
                    <Row className="g-2 small">
                      <Col md={4}><strong>Patiente :</strong> {nomPatiente(courant)}</Col>
                      <Col md={4}><strong>Début du travail :</strong>{' '}
                        {courant.dateDebutTravail ? new Date(courant.dateDebutTravail).toLocaleString('fr-FR') : '—'}</Col>
                      <Col md={4}><strong>Durée :</strong> {duree(courant.dateDebutTravail)}</Col>
                      <Col md={4}><strong>Terme :</strong> {sa(courant) || '—'}</Col>
                      <Col md={4}><strong>Salle :</strong> {courant.lieu || '—'}</Col>
                      <Col md={4}><strong>Sage-femme :</strong> {courant.realisePar || '—'}</Col>
                    </Row>
                  </Card.Body>
                </Card>
                <SuiviTravail
                  accouchement={courant}
                  utilisateur={utilisateur}
                  onChange={(maj) => {
                    setCourant(maj);
                    setAccouchements((prev) => prev.map((a) => (String(a._id) === String(maj._id) ? maj : a)));
                  }}
                  onFinaliser={() => setShowFinalisation(true)}
                />
              </>
            ) : (
              <Alert variant="light" className="border text-center">
                Sélectionnez une patiente pour afficher son suivi du travail.
              </Alert>
            )}
          </Col>
        </Row>
      )}

      <AccouchementModal
        show={showFinalisation}
        onHide={() => setShowFinalisation(false)}
        grossesse={courant?.Grossesse}
        accouchement={courant}
        utilisateur={utilisateur}
        onCreated={async () => {
          setShowFinalisation(false);
          setCourant(null);
          await charger();
        }}
      />
    </Container>
  );
}
