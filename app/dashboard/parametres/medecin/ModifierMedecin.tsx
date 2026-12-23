'use client';

import { Medecin } from '@/types/medecin';
import React, { useState, useEffect } from 'react';
import { Modal, Button, Form, Row, Col, Badge } from 'react-bootstrap';
import {
  SERVICE_PRATICIEN_LABELS,
  SERVICES_PRATICIEN,
  ServicePraticien,
  servicePraticien,
  specialitesPourService,
} from '@/lib/medecin';
import SectionTitre from '@/components/ModalSectionTitre';

interface ModifierMedecinProps {
  show: boolean;
  onHide: () => void;
  medecin: Medecin | null;
  onSave: (updatedMedecin: Medecin) => void;
}

const SERVICE_ICONES: Record<ServicePraticien, string> = {
  medecin: 'bi-person-badge',
  infirmier: 'bi-clipboard2-pulse',
  sagefemme: 'bi-person-hearts',
};

const SERVICE_COULEURS: Record<ServicePraticien, string> = {
  medecin: 'primary',
  infirmier: 'info',
  sagefemme: 'danger',
};

export default function ModifierMedecin({ show, onHide, medecin, onSave }: ModifierMedecinProps) {
  const [nom, setNom] = useState('');
  const [prenoms, setPrenoms] = useState('');
  const [service, setService] = useState<ServicePraticien>('medecin');
  const [specialite, setSpecialite] = useState('');
  const [tauxHonoraire, setTauxHonoraire] = useState('');
  const [tauxPrescription, setTauxPrescription] = useState('');
  const [tauxExecution, setTauxExecution] = useState('');
  const [tauxAideOperatoire, setTauxAideOperatoire] = useState('');
  const [tauxAnesthesiste, setTauxAnesthesiste] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailMed, setEmailMed] = useState('');

  const specialites = specialitesPourService(service);

  useEffect(() => {
    if (medecin) {
      setNom(medecin?.nom!);
      setPrenoms(medecin?.prenoms!);
      setService(servicePraticien(medecin?.service));
      setSpecialite(medecin?.specialite!);
      setTauxHonoraire(String(medecin?.TauxHonoraire || ''));
      setTauxPrescription(String(medecin?.TauxPrescription || ''));
      setTauxExecution(String(medecin?.TauxExecution || ''));
      setTauxAideOperatoire(String(medecin?.TauxAideOperatoire || ''));
      setTauxAnesthesiste(String(medecin?.TauxAnesthesiste || ''));
      setEmailMed(medecin?.EmailMed || '');
    }
  }, [medecin]);

  const handleServiceChange = (s: ServicePraticien) => {
    setService(s);
    // Conserver la spécialité si elle existe dans la nouvelle liste, sinon la vider.
    if (!specialitesPourService(s).includes(specialite)) setSpecialite('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medecin) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/medecins/${medecin._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nom,
          prenoms,
          service,
          specialite,
          EmailMed: emailMed,
          TauxHonoraire: Number(tauxHonoraire),
          TauxPrescription: Number(tauxPrescription),
          TauxExecution: Number(tauxExecution),
          TauxAideOperatoire: Number(tauxAideOperatoire),
          TauxAnesthesiste: Number(tauxAnesthesiste),
        }),
      });

      if (response.ok) {
        const updated = await response.json();
        onSave(updated);
        onHide();
      }
    } catch (error) {
      console.error('Erreur modification praticien', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered size="lg" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="border-0 pb-0">
        <div>
          <Modal.Title className="d-flex align-items-center gap-2">
            Modifier le praticien
            <Badge bg={SERVICE_COULEURS[service]} className="text-uppercase" style={{ fontSize: '0.65rem' }}>
              <i className={`bi ${SERVICE_ICONES[service]} me-1`}></i>
              {SERVICE_PRATICIEN_LABELS[service]}
            </Badge>
          </Modal.Title>
          <div className="text-muted" style={{ fontSize: '0.82rem' }}>
            Le type du compte utilisateur déjà créé n'est pas modifié rétroactivement.
          </div>
        </div>
      </Modal.Header>
      <Modal.Body className="pt-3">
        <Form onSubmit={handleSubmit}>

          <div className="border rounded-3 p-3 mb-3 bg-white">
            <SectionTitre icon="bi-person-vcard" titre="Identité" />
            <Row>
              <Col md={6}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Nom</Form.Label>
                  <Form.Control value={nom} onChange={(e) => setNom(e.target.value)} required />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Prénoms</Form.Label>
                  <Form.Control value={prenoms} onChange={(e) => setPrenoms(e.target.value)} required />
                </Form.Group>
              </Col>
            </Row>
          </div>

          <div className="border rounded-3 p-3 mb-3 bg-white">
            <SectionTitre icon="bi-briefcase" titre="Fonction" />
            <Row>
              <Col md={6}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Service</Form.Label>
                  <div className="d-flex gap-2">
                    {SERVICES_PRATICIEN.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleServiceChange(s)}
                        className={`btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1 ${
                          service === s ? `btn-${SERVICE_COULEURS[s]}` : 'btn-outline-secondary'
                        }`}
                      >
                        <i className={`bi ${SERVICE_ICONES[s]}`}></i>
                        {SERVICE_PRATICIEN_LABELS[s]}
                      </button>
                    ))}
                  </div>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">
                    Spécialité <span className="text-muted fw-normal">({SERVICE_PRATICIEN_LABELS[service]})</span>
                  </Form.Label>
                  <Form.Select value={specialite} onChange={(e) => setSpecialite(e.target.value)} required>
                    <option value="">-- Sélectionner --</option>
                    {specialites.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </Form.Select>
                  {!specialites.includes(specialite) && specialite !== '' && (
                    <Form.Text className="text-warning">
                      La spécialité actuelle « {specialite} » ne correspond pas à ce service — choisissez-en une autre.
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>
            </Row>
          </div>

          <div className="border rounded-3 p-3 mb-3 bg-white">
            <SectionTitre icon="bi-percent" titre="Honoraires & commissions" hint="Taux en pourcentage, 0 si non concerné." />
            <Row>
              <Col md={4}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Honoraire</Form.Label>
                  <Form.Control type="number" min={0} max={100} value={tauxHonoraire} onChange={(e) => setTauxHonoraire(e.target.value)} required />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Prescription</Form.Label>
                  <Form.Control type="number" min={0} max={100} value={tauxPrescription} onChange={(e) => setTauxPrescription(e.target.value)} required />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Exécution</Form.Label>
                  <Form.Control type="number" min={0} max={100} value={tauxExecution} onChange={(e) => setTauxExecution(e.target.value)} required />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-0">
                  <Form.Label className="small fw-semibold text-muted">Aide opératoire</Form.Label>
                  <Form.Control type="number" min={0} max={100} value={tauxAideOperatoire} onChange={(e) => setTauxAideOperatoire(e.target.value)} />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-0">
                  <Form.Label className="small fw-semibold text-muted">Anesthésiste</Form.Label>
                  <Form.Control type="number" min={0} max={100} value={tauxAnesthesiste} onChange={(e) => setTauxAnesthesiste(e.target.value)} />
                </Form.Group>
              </Col>
            </Row>
          </div>

          <div className="border rounded-3 p-3 mb-2 bg-white">
            <SectionTitre icon="bi-person-lock" titre="Compte utilisateur" hint="L'email sert d'identifiant de connexion." />
            <Form.Group className="mb-0">
              <Form.Label className="small fw-semibold text-muted">Adresse email</Form.Label>
              <Form.Control type="email" value={emailMed} onChange={(e) => setEmailMed(e.target.value)} required />
            </Form.Group>
          </div>

          <div className="d-flex justify-content-end gap-2 pt-2">
            <Button variant="outline-secondary" onClick={onHide}>Annuler</Button>
            <Button variant={SERVICE_COULEURS[service]} type="submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Mise à jour...
                </>
              ) : (
                <>
                  <i className="bi bi-check2 me-2"></i>
                  Enregistrer
                </>
              )}
            </Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
}
