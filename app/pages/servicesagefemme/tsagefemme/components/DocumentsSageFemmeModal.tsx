'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Form, InputGroup, Modal } from 'react-bootstrap';
import { FaSearch, FaFileMedical, FaBriefcaseMedical, FaEnvelopeOpenText, FaFileSignature } from 'react-icons/fa';
import CertificatMedicalModal from '@/components/documents/CertificatMedicalModal';
import CourrierMedicalModal from '@/components/documents/CourrierMedicalModal';
import ConsentementMedicalModal from '@/components/documents/ConsentementMedicalModal';
import ArretTravailModal from '@/app/pages/servicemedecin/tmedecin/components/ArretTravailModal';

type DocKind = 'certificat' | 'courrier' | 'consentement' | 'arret' | null;

export default function DocumentsSageFemmeModal({ show, onHide }: { show: boolean; onHide: () => void }) {
  const [patientes, setPatientes] = useState<any[]>([]);
  const [recherche, setRecherche] = useState('');
  const [patiente, setPatiente] = useState<any>(null);
  const [doc, setDoc] = useState<DocKind>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!show) return;
    setPatiente(null);
    setDoc(null);
    setError('');
    fetch('/api/patients')
      .then(res => (res.ok ? res.json() : []))
      .then(data => setPatientes(
        Array.isArray(data) ? data.filter((p: any) => (p.sexe || '').toLowerCase().startsWith('f')) : []
      ))
      .catch(() => setError('Impossible de charger les patientes'));
  }, [show]);

  const filtrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return patientes;
    return patientes.filter((p) =>
      `${p.Nom || ''} ${p.Prenoms || ''} ${p.Code_dossier || ''}`.toLowerCase().includes(q)
    );
  }, [patientes, recherche]);

  return (
    <>
      <Modal show={show && doc === null} onHide={onHide} centered>
        <Modal.Header closeButton>
          <Modal.Title><FaFileMedical className="me-2 text-danger" />Documents médicaux</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
          <Form.Label className="fw-semibold">Patiente</Form.Label>
          <InputGroup className="mb-1">
            <InputGroup.Text><FaSearch /></InputGroup.Text>
            <Form.Control placeholder="Filtrer..." value={recherche} onChange={e => setRecherche(e.target.value)} />
          </InputGroup>
          <Form.Select size="sm" className="mb-3" value={String(patiente?._id || '')}
            onChange={e => setPatiente(patientes.find(p => String(p._id) === e.target.value) || null)}>
            <option value="">Sélectionnez une patiente ({filtrees.length})</option>
            {filtrees.slice(0, 200).map(p => (
              <option key={String(p._id)} value={String(p._id)}>{p.Nom} {p.Prenoms} — {p.Code_dossier}</option>
            ))}
          </Form.Select>

          <div className="d-grid gap-2">
            <Button variant="outline-primary" disabled={!patiente} onClick={() => setDoc('certificat')}>
              <FaFileMedical className="me-2" />Certificat médical
              <div className="small text-muted">Aptitude, grossesse, prénuptial, constatation, bonne santé…</div>
            </Button>
            <Button variant="outline-info" disabled={!patiente} onClick={() => setDoc('courrier')}>
              <FaEnvelopeOpenText className="me-2" />Courrier médical
              <div className="small text-muted">Lettre de liaison, lettre / résumé de sortie, orientation</div>
            </Button>
            <Button variant="outline-success" disabled={!patiente} onClick={() => setDoc('consentement')}>
              <FaFileSignature className="me-2" />Consentement éclairé
              <div className="small text-muted">Césarienne, geste invasif, transfusion…</div>
            </Button>
            <Button variant="outline-warning" disabled={!patiente} onClick={() => setDoc('arret')}>
              <FaBriefcaseMedical className="me-2" />Arrêt de travail
              <div className="small text-muted">Maternité, grossesse pathologique, repos…</div>
            </Button>
          </div>
        </Modal.Body>
      </Modal>

      {patiente && (
        <>
          <CertificatMedicalModal
            show={doc === 'certificat'}
            onHide={() => setDoc(null)}
            patientId={String(patiente._id)}
            patientNom={patiente.Nom}
            patientPrenoms={patiente.Prenoms}
          />
          <CourrierMedicalModal
            show={doc === 'courrier'}
            onHide={() => setDoc(null)}
            patientId={String(patiente._id)}
            patientNom={patiente.Nom}
            patientPrenoms={patiente.Prenoms}
          />
          <ConsentementMedicalModal
            show={doc === 'consentement'}
            onHide={() => setDoc(null)}
            patientId={String(patiente._id)}
            patientNom={patiente.Nom}
            patientPrenoms={patiente.Prenoms}
          />
          <ArretTravailModal
            show={doc === 'arret'}
            onHide={() => setDoc(null)}
            patientId={String(patiente._id)}
            patientNom={patiente.Nom}
            patientPrenoms={patiente.Prenoms}
            patientCodeDossier={patiente.Code_dossier}
          />
        </>
      )}
    </>
  );
}
