'use client';

import { Medecin } from '@/types/medecin';
import React, { useState } from 'react';
import { Modal, Button, Form, Col, Row, Badge } from 'react-bootstrap';
import {
  SERVICE_PRATICIEN_LABELS,
  SERVICES_PRATICIEN,
  ServicePraticien,
  specialitesPourService,
} from '@/lib/medecin';
import SectionTitre from '@/components/ModalSectionTitre';

interface AjouterMedecinProps {
  show: boolean;
  onHide: () => void;
  onAdd: (medecin: Medecin) => void;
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

export default function AjouterMedecin({ show, onHide, onAdd }: AjouterMedecinProps) {
  const [nom, setNom] = useState('');
  const [prenoms, setPrenoms] = useState('');
  const [service, setService] = useState<ServicePraticien>('medecin');
  const [specialite, setSpecialite] = useState('');
  const [loading, setLoading] = useState(false);
  const [tauxHonoraire, setTauxHonoraire] = useState('');
  const [tauxPrescription, setTauxPrescription] = useState('');
  const [tauxExecution, setTauxExecution] = useState('');
  const [tauxAideOperatoire, setTauxAideOperatoire] = useState('');
  const [tauxAnesthesiste, setTauxAnesthesiste] = useState('');
  const [emailMed, setEmailMed] = useState('');

  const specialites = specialitesPourService(service);

  const handleServiceChange = (s: ServicePraticien) => {
    setService(s);
    setSpecialite('');
  };

  const resetForm = () => {
    setNom('');
    setPrenoms('');
    setService('medecin');
    setSpecialite('');
    setTauxHonoraire('');
    setTauxPrescription('');
    setTauxExecution('');
    setTauxAideOperatoire('');
    setTauxAnesthesiste('');
    setEmailMed('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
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
      };

      const response = await fetch('/api/medecins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const newMedecin = await response.json();
        onAdd(newMedecin);
        resetForm();
      }
    } catch (error) {
      console.error('Erreur ajout praticien', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered size="lg" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="border-0 pb-0">
        <div>
          <Modal.Title className="d-flex align-items-center gap-2">
            Nouveau praticien
            <Badge bg={SERVICE_COULEURS[service]} className="text-uppercase" style={{ fontSize: '0.65rem' }}>
              <i className={`bi ${SERVICE_ICONES[service]} me-1`}></i>
              {SERVICE_PRATICIEN_LABELS[service]}
            </Badge>
          </Modal.Title>
          <div className="text-muted" style={{ fontSize: '0.82rem' }}>
            Médecin, infirmier ou sage-femme — la fiche permet la consultation et la file d'attente.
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
                  <Form.Control value={nom} onChange={(e) => setNom(e.target.value)} placeholder="ex : KOUASSI" required />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold text-muted">Prénoms</Form.Label>
                  <Form.Control value={prenoms} onChange={(e) => setPrenoms(e.target.value)} placeholder="ex : Aya Marie" required />
                </Form.Group>
              </Col>
            </Row>
          </div>

          <div className="border rounded-3 p-3 mb-3 bg-white">
            <SectionTitre
              icon="bi-briefcase"
              titre="Fonction"
              hint="Le service détermine le rôle du compte : le praticien garde ses écrans d'origine et peut aussi consulter."
            />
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
            <SectionTitre icon="bi-person-lock" titre="Compte utilisateur" hint="Un compte est créé automatiquement : email = identifiant et mot de passe initial." />
            <Form.Group className="mb-0">
              <Form.Label className="small fw-semibold text-muted">Adresse email</Form.Label>
              <Form.Control type="email" value={emailMed} onChange={(e) => setEmailMed(e.target.value)} placeholder="prenom.nom@clinique.ci" required />
            </Form.Group>
          </div>

          <div className="d-flex justify-content-end gap-2 pt-2">
            <Button variant="outline-secondary" onClick={onHide}>Annuler</Button>
            <Button variant={SERVICE_COULEURS[service]} type="submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Création...
                </>
              ) : (
                <>
                  <i className="bi bi-person-plus me-2"></i>
                  Créer le praticien
                </>
              )}
            </Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
}
