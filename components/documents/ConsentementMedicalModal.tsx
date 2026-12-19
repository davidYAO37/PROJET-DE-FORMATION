'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Alert, Badge, Button, Form, Modal, Table } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintHeader, generatePrintFooter } from '@/utils/printRecu';
import {
  CONSENTEMENT_TYPES, CONSENTEMENT_TYPE_LABELS, CONSENTEMENT_RISQUES_DEFAUT, TypeConsentement,
} from '@/types/documentsMedicaux';

const emptyForm = {
  typeConsentement: 'chirurgie' as TypeConsentement, acte: '',
  risques: CONSENTEMENT_RISQUES_DEFAUT.chirurgie,
  consentantNom: '', consentantLien: '', praticien: '',
};
type Fields = typeof emptyForm;
type Consentement = Fields & {
  _id: string; statut: 'brouillon' | 'valide'; patientNom: string; patientPrenoms?: string;
  patientNumeroDossier?: string; createdAt?: string;
};
const escapeHtml = (value?: string) => (value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';

export default function ConsentementMedicalModal({ show, onHide, patientId, patientNom, patientPrenoms, typeInitial }: {
  show: boolean; onHide: () => void; patientId: string; patientNom?: string; patientPrenoms?: string;
  typeInitial?: TypeConsentement;
}) {
  const { entreprise } = useEntreprise();
  const [consentements, setConsentements] = useState<Consentement[]>([]);
  const [form, setForm] = useState<Fields>(emptyForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch(`/api/consentementMedical?patientId=${encodeURIComponent(patientId)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Chargement impossible');
    setConsentements(result.data);
  }

  useEffect(() => {
    if (!show) return;
    const type = typeInitial || 'chirurgie';
    setForm({
      ...emptyForm, typeConsentement: type, risques: CONSENTEMENT_RISQUES_DEFAUT[type],
      praticien: localStorage.getItem('nom_utilisateur') || '',
      consentantNom: `${patientNom || ''} ${patientPrenoms || ''}`.trim(),
    });
    setError('');
    setConsentements([]);
    load().catch(error => setError(error.message));
  }, [show, patientId]);

  function changeType(type: TypeConsentement) {
    setForm(f => ({ ...f, typeConsentement: type, risques: CONSENTEMENT_RISQUES_DEFAUT[type] }));
  }

  async function save(event: FormEvent | React.MouseEvent, printAfter = false): Promise<Consentement | null> {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/consentementMedical', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, patientId, statut: 'valide' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible');
      const saved = result.data as Consentement;
      setForm({ ...emptyForm, typeConsentement: form.typeConsentement, risques: CONSENTEMENT_RISQUES_DEFAUT[form.typeConsentement], praticien: form.praticien, consentantNom: form.consentantNom });
      await load();
      if (printAfter) print(saved);
      return saved;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Enregistrement impossible');
      return null;
    } finally { setBusy(false); }
  }

  function print(c: Consentement) {
    const consentant = c.consentantNom || `${c.patientNom} ${c.patientPrenoms || ''}`;
    const content = `<h2 style="text-align:center;margin-bottom:20px">CONSENTEMENT ÉCLAIRÉ</h2>
      <p style="text-align:center;font-weight:bold">${escapeHtml(CONSENTEMENT_TYPE_LABELS[c.typeConsentement] || '')}</p>
      <div style="border:1px solid #333;padding:10px;margin:15px 0">
        <strong>Patient(e) :</strong> ${escapeHtml(c.patientNom)} ${escapeHtml(c.patientPrenoms || '')}
        ${c.patientNumeroDossier ? ` — Dossier ${escapeHtml(c.patientNumeroDossier)}` : ''}
      </div>
      <p style="margin-top:20px;text-align:justify">
        Je soussigné(e) <strong>${escapeHtml(consentant)}</strong>
        ${c.consentantLien ? `, en qualité de <strong>${escapeHtml(c.consentantLien)}</strong> du(de la) patient(e),` : ''}
        déclare avoir reçu de ${escapeHtml(c.praticien)} des informations claires et compréhensibles
        sur l'acte suivant :
      </p>
      <p style="text-align:center;font-weight:bold;font-size:1.1em">${escapeHtml(c.acte)}</p>
      <p style="text-align:justify">
        J'ai été informé(e) des bénéfices attendus, des alternatives possibles, ainsi que des risques
        associés à cet acte, notamment : ${escapeHtml(c.risques)}.
      </p>
      <p style="text-align:justify">
        J'ai eu la possibilité de poser toutes les questions souhaitées et j'ai obtenu des réponses
        satisfaisantes. En conséquence, je consens librement à la réalisation de cet acte ainsi
        qu'aux soins nécessaires à sa bonne exécution.
      </p>
      <div style="margin-top:60px;display:flex;justify-content:space-between">
        <div style="text-align:center;min-width:240px">
          <strong>${c.consentantLien ? 'Le(la) représentant(e)' : 'Le(la) patient(e)'}</strong><br/>
          ${escapeHtml(consentant)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature</span>
        </div>
        <div style="text-align:center;min-width:240px">
          <strong>Le praticien</strong><br/>${escapeHtml(c.praticien)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `Consentement — ${c.patientNom} ${c.patientPrenoms || ''}`,
      generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
    );
  }

  return (
    <Modal show={show} onHide={onHide} size="xl" centered>
      <Modal.Header closeButton>
        <Modal.Title>Consentement éclairé — {patientNom} {patientPrenoms}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
        <Form onSubmit={e => save(e)}>
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Type *</Form.Label>
              <Form.Select value={form.typeConsentement} onChange={e => changeType(e.target.value as TypeConsentement)}>
                {CONSENTEMENT_TYPES.map(t => <option key={t} value={t}>{CONSENTEMENT_TYPE_LABELS[t]}</option>)}
              </Form.Select>
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Praticien informant *</Form.Label>
              <Form.Control value={form.praticien} onChange={e => setForm({ ...form, praticien: e.target.value })} required />
            </div>
            <div className="col-md-12">
              <Form.Label className="fw-semibold">Acte / intervention concernée *</Form.Label>
              <Form.Control as="textarea" rows={2} placeholder="Ex. Césarienne sous rachianesthésie"
                value={form.acte} onChange={e => setForm({ ...form, acte: e.target.value })} required />
            </div>
            <div className="col-md-12">
              <Form.Label className="fw-semibold">Risques mentionnés</Form.Label>
              <Form.Control as="textarea" rows={3} value={form.risques}
                onChange={e => setForm({ ...form, risques: e.target.value })} />
              <Form.Text className="text-muted">Texte pré-rempli selon le type — adaptez-le à l'acte.</Form.Text>
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Nom du consentant</Form.Label>
              <Form.Control value={form.consentantNom}
                onChange={e => setForm({ ...form, consentantNom: e.target.value })}
                placeholder="Patient(e) ou représentant(e)" />
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Lien avec le(la) patient(e)</Form.Label>
              <Form.Control placeholder="Laisser vide si le(la) patient(e) consent elle-même" value={form.consentantLien}
                onChange={e => setForm({ ...form, consentantLien: e.target.value })} />
              <Form.Text className="text-muted">Ex. mère, époux, tuteur — pour mineur ou patient incapable.</Form.Text>
            </div>
            <div className="col-md-12 d-flex gap-2">
              <Button type="submit" variant="outline-primary" disabled={busy}>Enregistrer</Button>
              <Button variant="danger" disabled={busy} onClick={e => save(e, true)}>Enregistrer et imprimer</Button>
            </div>
          </div>
        </Form>

        <hr />
        <h6 className="fw-bold">Consentements du patient</h6>
        {consentements.length === 0 ? (
          <Alert variant="light" className="border text-center mb-0">Aucun consentement.</Alert>
        ) : (
          <Table striped hover size="sm" responsive>
            <thead><tr><th>Date</th><th>Type</th><th>Acte</th><th>Consentant</th><th></th></tr></thead>
            <tbody>
              {consentements.map(c => (
                <tr key={c._id}>
                  <td>{formatDate(c.createdAt)}</td>
                  <td>{CONSENTEMENT_TYPE_LABELS[c.typeConsentement] || c.typeConsentement}</td>
                  <td className="text-truncate" style={{ maxWidth: 200 }} title={c.acte}>{c.acte}</td>
                  <td>{c.consentantNom || `${c.patientNom} ${c.patientPrenoms || ''}`}{c.consentantLien ? ` (${c.consentantLien})` : ''}</td>
                  <td><Button size="sm" variant="outline-dark" onClick={() => print(c)}>Imprimer</Button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal.Body>
    </Modal>
  );
}
