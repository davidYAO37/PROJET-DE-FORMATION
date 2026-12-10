'use client';

import { Medecin } from '@/types/medecin';
import React, { useState, useEffect } from 'react';
import { Modal, Button, Form, Row, Col } from 'react-bootstrap';

interface ModifierMedecinProps {
  show: boolean;
  onHide: () => void;
  medecin: Medecin | null;
  onSave: (updatedMedecin: Medecin) => void;
}



const SPECIALITES = [
  'Médecine Générale',
  'Anesthésiologie',
  'Cardiologie',
  'Chirurgie Générale',
  'Chirurgie Orthopédique',
  'Chirurgie Pédiatrique',
  'Chirurgie Plastique',
  'Chirurgie Thoracique',
  'Chirurgie Vasculaire',
  'Chirurgie Dentaire',
  'Dermatologie',
  'Endocrinologie',
  'Gastro-entérologie',
  'Gériatrie',
  'Gynécologie-Obstétrique',
  'Hématologie',
  'Hépato-gastroentérologie',
  'Infectiologie',
  'Médecine Interne',
  'Médecine d\'Urgence',
  'Médecine du Travail',
  'Médecine Légale',
  'Médecine Nucléaire',
  'Médecine Physique et Réadaptation',
  'Néphrologie',
  'Neurochirurgie',
  'Neurologie',
  'Oncologie',
  'Ophtalmologie',
  'ORL (Oto-Rhino-Laryngologie)',
  'Orthopédie',
  'Pédiatrie',
  'Pneumologie',
  'Psychiatrie',
  'Radiologie',
  'Rhumatologie',
  'Stomatologie',
  'Urologie',
];

export default function ModifierMedecin({ show, onHide, medecin, onSave }: ModifierMedecinProps) {
  const [nom, setNom] = useState('');
  const [prenoms, setPrenoms] = useState('');
  const [specialite, setSpecialite] = useState('');
  const [tauxHonoraire, setTauxHonoraire] = useState('');
  const [tauxPrescription, setTauxPrescription] = useState('');
  const [tauxExecution, setTauxExecution] = useState('');
  const [tauxAideOperatoire, setTauxAideOperatoire] = useState('');
  const [tauxAnesthesiste, setTauxAnesthesiste] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailMed, setEmailMed] = useState('');

  useEffect(() => {
    if (medecin) {
      setNom(medecin?.nom!);
      setPrenoms(medecin?.prenoms!);
      setSpecialite(medecin?.specialite!);
      setTauxHonoraire(String(medecin?.TauxHonoraire || ''));
      setTauxPrescription(String(medecin?.TauxPrescription || ''));
      setTauxExecution(String(medecin?.TauxExecution || ''));
      setTauxAideOperatoire(String(medecin?.TauxAideOperatoire || ''));
      setTauxAnesthesiste(String(medecin?.TauxAnesthesiste || ''));
      setEmailMed(medecin?.EmailMed || '');
    }
  }, [medecin]);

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
      console.error('Erreur modification médecin', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered size="lg" backdrop="static" keyboard={false}>
      <Modal.Header closeButton>
        <Modal.Title>Modifier Médecin</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form onSubmit={handleSubmit}>
          <Row>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label>Nom</Form.Label>
                <Form.Control value={nom} onChange={(e) => setNom(e.target.value)} required />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label>Prénoms</Form.Label>
                <Form.Control value={prenoms} onChange={(e) => setPrenoms(e.target.value)} required />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label>Spécialité</Form.Label>
                <Form.Select value={specialite} onChange={(e) => setSpecialite(e.target.value)} required>
                  <option value="">-- Sélectionner une spécialité --</option>
                  {SPECIALITES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label>Email Médecin</Form.Label>
                <Form.Control value={emailMed} onChange={(e) => setEmailMed(e.target.value)} required />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col className="col-4">
              <Form.Group className="mb-3">
                <Form.Label>Taux Honoraire</Form.Label>
                <Form.Control type="number" value={tauxHonoraire} onChange={(e) => setTauxHonoraire(e.target.value)} required />
              </Form.Group>
            </Col>
            <Col className="col-4">
              <Form.Group className="mb-3">
                <Form.Label>Taux Prescription</Form.Label>
                <Form.Control type="number" value={tauxPrescription} onChange={(e) => setTauxPrescription(e.target.value)} required />
              </Form.Group>
            </Col>
            <Col className="col-4">
              <Form.Group className="mb-3">
                <Form.Label>Taux Exécution</Form.Label>
                <Form.Control type="number" value={tauxExecution} onChange={(e) => setTauxExecution(e.target.value)} required />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col className="col-6">
              <Form.Group className="mb-3">
                <Form.Label>Taux Aide Opératoire</Form.Label>
                <Form.Control type="number" value={tauxAideOperatoire} onChange={(e) => setTauxAideOperatoire(e.target.value)} />
              </Form.Group>
            </Col>
            <Col className="col-6">
              <Form.Group className="mb-3">
                <Form.Label>Taux Anesthésiste</Form.Label>
                <Form.Control type="number" value={tauxAnesthesiste} onChange={(e) => setTauxAnesthesiste(e.target.value)} />
              </Form.Group>
            </Col>
          </Row>
          <div className="text-end">
            <Button variant="secondary" onClick={onHide} className="me-2">Annuler</Button>
            <Button variant="primary" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Mise à jour...
                </>
              ) : 'Enregistrer'}
            </Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
}
