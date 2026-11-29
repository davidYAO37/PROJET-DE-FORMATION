'use client';

import { useEffect, useMemo, useState } from 'react';
import { Modal, Button, Form, Alert, Spinner } from 'react-bootstrap';
import { Patient } from '@/types/patient';

type Props = {
  show: boolean;
  onHide: () => void;
  patientA: Patient | null;
  patients: Patient[];
  onFusionne: (supprimeId: string) => void;
};

export default function FusionPatientModal({ show, onHide, patientA, patients, onFusionne }: Props) {
  const [recherche, setRecherche] = useState('');
  const [patientBId, setPatientBId] = useState('');
  const [gardee, setGardee] = useState<'A' | 'B'>('A');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const patientB = useMemo(
    () => patients.find((p) => String(p._id) === patientBId) || null,
    [patients, patientBId]
  );

  const candidats = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return patients
      .filter((p) => p._id && String(p._id) !== String(patientA?._id))
      .filter((p) => {
        if (!q) return true;
        const texte = `${p.Nom} ${p.Prenoms} ${p.Code_dossier} ${p.Contact}`.toLowerCase();
        return texte.includes(q);
      })
      .slice(0, 50);
  }, [patients, patientA, recherche]);

  useEffect(() => {
    if (show) {
      setRecherche('');
      setPatientBId('');
      setGardee('A');
      setErrorMsg(null);
    }
  }, [show]);

  const source = gardee === 'A' ? patientB : patientA;
  const cible = gardee === 'A' ? patientA : patientB;

  const handleFusionner = async () => {
    if (!source?._id || !cible?._id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/patients/fusionner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: String(source._id), cibleId: String(cible._id) }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        onFusionne(String(source._id));
        onHide();
      } else {
        setErrorMsg(data?.error || 'Erreur lors de la fusion des dossiers.');
      }
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setLoading(false);
    }
  };

  const libelle = (p: Patient | null) =>
    p ? `${p.Code_dossier} — ${p.Nom} ${p.Prenoms} (${p.Contact || 'sans contact'})` : '—';

  return (
    <Modal show={show} onHide={onHide} size="lg" centered backdrop="static">
      <Modal.Header closeButton className="bg-warning text-dark">
        <Modal.Title>Fusionner deux dossiers patients</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        <Alert variant="info">
          Toutes les prestations (consultations, facturations, examens, prescriptions, hospitalisations,
          encaissements, documents…) du dossier supprimé seront attribuées au dossier conservé.
        </Alert>

        <Form.Group className="mb-3">
          <Form.Label>Dossier de départ : <strong>{libelle(patientA)}</strong></Form.Label>
          <Form.Control
            placeholder="Rechercher l'autre dossier (nom, code, contact)…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
          <Form.Select
            className="mt-2"
            value={patientBId}
            onChange={(e) => setPatientBId(e.target.value)}
            disabled={candidats.length === 0}
          >
            <option value="">{candidats.length === 0 ? 'Aucun autre patient' : 'Sélectionner le second dossier…'}</option>
            {candidats.map((p) => (
              <option key={String(p._id)} value={String(p._id)}>
                {libelle(p)}
              </option>
            ))}
          </Form.Select>
        </Form.Group>

        {patientB && (
          <Form.Group className="mb-3">
            <Form.Label>Quel dossier conserver ?</Form.Label>
            <Form.Check
              type="radio"
              id="fusion-garder-A"
              name="fusion-garder"
              label={`Conserver ${libelle(patientA)} et supprimer ${libelle(patientB)}`}
              checked={gardee === 'A'}
              onChange={() => setGardee('A')}
            />
            <Form.Check
              type="radio"
              id="fusion-garder-B"
              name="fusion-garder"
              label={`Conserver ${libelle(patientB)} et supprimer ${libelle(patientA)}`}
              checked={gardee === 'B'}
              onChange={() => setGardee('B')}
            />
          </Form.Group>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide} disabled={loading}>Annuler</Button>
        <Button
          variant="warning"
          onClick={handleFusionner}
          disabled={loading || !patientB}
        >
          {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Confirmer la fusion'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
