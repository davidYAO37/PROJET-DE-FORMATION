'use client';

import { useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintFooter, generatePrintHeader } from '@/utils/printRecu';

interface ConsentementDentaireModalProps {
  show: boolean;
  onHide: () => void;
  patientNom: string;
  patientPrenoms: string;
  patientCodeDossier?: string;
  titrePlan?: string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function ConsentementDentaireModal({
  show,
  onHide,
  patientNom,
  patientPrenoms,
  patientCodeDossier,
  titrePlan,
}: ConsentementDentaireModalProps) {
  const { entreprise } = useEntreprise();
  const [acte, setActe] = useState('');
  const [risques, setRisques] = useState(
    'douleurs post-opératoires, œdème, saignement, alvéolite, paresthésie transitoire, échec thérapeutique'
  );
  const [erreur, setErreur] = useState('');
  const medecin = typeof window !== 'undefined' ? localStorage.getItem('nom_utilisateur') || '' : '';

  const imprimer = () => {
    if (!acte.trim()) { setErreur("Précisez l'acte ou la chirurgie concernée"); return; }
    const html = `
      <h2 style="text-align:center;margin-bottom:20px">CONSENTEMENT ÉCLAIRÉ</h2>
      <div class="info-grid">
        <div><strong>Patient :</strong> ${esc(patientNom)} ${esc(patientPrenoms)}</div>
        <div><strong>Dossier :</strong> ${esc(patientCodeDossier || '—')}</div>
        <div><strong>Date :</strong> ${new Date().toLocaleDateString('fr-FR')}</div>
        ${titrePlan ? `<div><strong>Plan de traitement :</strong> ${esc(titrePlan)}</div>` : ''}
      </div>
      <p style="margin-top:20px;text-align:justify">
        Je soussigné(e) <strong>${esc(patientNom)} ${esc(patientPrenoms)}</strong>, déclare avoir
        reçu de mon praticien des informations claires et compréhensibles sur l'acte suivant :
      </p>
      <p style="text-align:center;font-weight:bold;font-size:1.1em">${esc(acte)}</p>
      <p style="text-align:justify">
        J'ai été informé(e) des bénéfices attendus, des alternatives thérapeutiques possibles,
        ainsi que des risques associés à cet acte, notamment : ${esc(risques)}.
      </p>
      <p style="text-align:justify">
        J'ai eu la possibilité de poser toutes les questions souhaitées et j'ai obtenu des
        réponses satisfaisantes. En conséquence, je consens librement à la réalisation de cet
        acte ainsi qu'aux soins nécessaires à sa bonne exécution.
      </p>
      <div style="margin-top:60px;display:flex;justify-content:space-between">
        <div style="text-align:center;min-width:240px">
          <strong>Le patient</strong><br/><br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature</span>
        </div>
        <div style="text-align:center;min-width:240px">
          <strong>Le praticien</strong><br/>${esc(medecin)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `Consentement — ${patientNom} ${patientPrenoms}`,
      generatePrintHeader(entreprise),
      html,
      generatePrintFooter(entreprise)
    );
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered backdrop="static">
      <Modal.Header closeButton>
        <Modal.Title>Consentement éclairé</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {erreur && <Alert variant="danger" dismissible onClose={() => setErreur('')}>{erreur}</Alert>}
        <div className="text-muted small mb-3">
          Patient : <strong>{patientNom} {patientPrenoms}</strong>
        </div>
        <Form.Group className="mb-3">
          <Form.Label>Acte / chirurgie concernée *</Form.Label>
          <Form.Control
            as="textarea" rows={2}
            placeholder="Ex. Extraction de la dent 46 sous anesthésie locale"
            value={acte}
            onChange={(e) => setActe(e.target.value)}
          />
        </Form.Group>
        <Form.Group>
          <Form.Label>Risques mentionnés au patient</Form.Label>
          <Form.Control
            as="textarea" rows={3}
            value={risques}
            onChange={(e) => setRisques(e.target.value)}
          />
          <Form.Text className="text-muted">
            Texte pré-rempli modifiable — reprendre les risques spécifiques de l'acte.
          </Form.Text>
        </Form.Group>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>Fermer</Button>
        <Button variant="primary" onClick={imprimer} disabled={!acte.trim()}>
          <i className="bi bi-printer me-1"></i>Imprimer le consentement
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
