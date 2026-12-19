'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Alert, Badge, Button, Form, Modal, Table } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintHeader, generatePrintFooter } from '@/utils/printRecu';
import {
  COURRIER_TYPES, COURRIER_TYPE_LABELS, COURRIER_CORPS_DEFAUT, TypeCourrier,
} from '@/types/documentsMedicaux';

const emptyForm = {
  typeCourrier: 'liaison' as TypeCourrier, destinataire: '', qualiteDestinataire: '',
  objet: '', corps: COURRIER_CORPS_DEFAUT.liaison, signataire: '',
};
type Fields = typeof emptyForm;
type Courrier = Fields & {
  _id: string; statut: 'brouillon' | 'valide'; patientNom: string; patientPrenoms?: string;
  patientNumeroDossier?: string; patientDateNaissance?: string; patientSexe?: string; dateValidation?: string;
};
const escapeHtml = (value?: string) => (value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';
const nl2br = (value?: string) => escapeHtml(value).replace(/\n/g, '<br/>');

export default function CourrierMedicalModal({ show, onHide, patientId, patientNom, patientPrenoms, typeInitial, hospitalisationId }: {
  show: boolean; onHide: () => void; patientId: string; patientNom?: string; patientPrenoms?: string;
  typeInitial?: TypeCourrier; hospitalisationId?: string;
}) {
  const { entreprise } = useEntreprise();
  const [courriers, setCourriers] = useState<Courrier[]>([]);
  const [form, setForm] = useState<Fields>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch(`/api/courrierMedical?patientId=${encodeURIComponent(patientId)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Chargement impossible');
    setCourriers(result.data);
  }

  useEffect(() => {
    if (!show) return;
    const type = typeInitial || 'liaison';
    setForm({
      ...emptyForm, typeCourrier: type, corps: COURRIER_CORPS_DEFAUT[type],
      signataire: localStorage.getItem('nom_utilisateur') || '',
      objet: patientNom ? `Concernant ${patientNom} ${patientPrenoms || ''}`.trim() : '',
    });
    setEditing(null);
    setError('');
    setCourriers([]);
    load().catch(error => setError(error.message));
  }, [show, patientId]);

  function changeType(type: TypeCourrier) {
    setForm(f => ({ ...f, typeCourrier: type, corps: COURRIER_CORPS_DEFAUT[type] }));
  }

  async function save(event: FormEvent | React.MouseEvent, statut: 'brouillon' | 'valide') {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/courrierMedical', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, patientId, _id: editing, statut, hospitalisationId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible');
      setEditing(null);
      setForm({ ...form, corps: COURRIER_CORPS_DEFAUT[form.typeCourrier] });
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally { setBusy(false); }
  }

  function print(courrier: Courrier) {
    const content = `
      ${courrier.statut !== 'valide' ? '<h2 style="text-align:center">BROUILLON — NON VALIDÉ</h2>' : ''}
      <div style="display:flex;justify-content:space-between;margin-bottom:20px">
        <div>
          <strong>Patient(e) :</strong> ${escapeHtml(courrier.patientNom)} ${escapeHtml(courrier.patientPrenoms || '')}<br/>
          ${courrier.patientDateNaissance ? `Né(e) le ${formatDate(courrier.patientDateNaissance)}<br/>` : ''}
          ${courrier.patientNumeroDossier ? `Dossier : ${escapeHtml(courrier.patientNumeroDossier)}` : ''}
        </div>
        <div style="text-align:right">
          ${courrier.destinataire ? `<strong>${escapeHtml(courrier.destinataire)}</strong><br/>` : ''}
          ${courrier.qualiteDestinataire ? `${escapeHtml(courrier.qualiteDestinataire)}<br/>` : ''}
        </div>
      </div>
      <p style="text-align:right">Le ${formatDate(courrier.dateValidation || new Date().toISOString())}</p>
      ${courrier.objet ? `<p><strong>Objet :</strong> ${escapeHtml(courrier.objet)}</p>` : ''}
      <div style="margin-top:20px;text-align:justify;line-height:1.6">${nl2br(courrier.corps)}</div>
      <div style="margin-top:60px;display:flex;justify-content:flex-end">
        <div style="text-align:center;min-width:260px">
          <strong>${escapeHtml(courrier.signataire)}</strong><br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `${COURRIER_TYPE_LABELS[courrier.typeCourrier]} — ${courrier.patientNom} ${courrier.patientPrenoms || ''}`,
      generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
    );
  }

  return (
    <Modal show={show} onHide={onHide} size="xl" centered>
      <Modal.Header closeButton>
        <Modal.Title>Courrier médical — {patientNom} {patientPrenoms}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
        <Form onSubmit={e => save(e, 'brouillon')}>
          <div className="row g-3">
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Type de courrier *</Form.Label>
              <Form.Select value={form.typeCourrier} onChange={e => changeType(e.target.value as TypeCourrier)}>
                {COURRIER_TYPES.map(t => <option key={t} value={t}>{COURRIER_TYPE_LABELS[t]}</option>)}
              </Form.Select>
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Destinataire</Form.Label>
              <Form.Control placeholder="Dr …" value={form.destinataire}
                onChange={e => setForm({ ...form, destinataire: e.target.value })} />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Qualité du destinataire</Form.Label>
              <Form.Control placeholder="Gynécologue-obstétricien, Médecin traitant…" value={form.qualiteDestinataire}
                onChange={e => setForm({ ...form, qualiteDestinataire: e.target.value })} />
            </div>
            <div className="col-md-8">
              <Form.Label className="fw-semibold">Objet</Form.Label>
              <Form.Control value={form.objet} onChange={e => setForm({ ...form, objet: e.target.value })} />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Signataire *</Form.Label>
              <Form.Control value={form.signataire} onChange={e => setForm({ ...form, signataire: e.target.value })} required />
            </div>
            <div className="col-md-12">
              <Form.Label className="fw-semibold">Corps du courrier *</Form.Label>
              <Form.Control as="textarea" rows={8} value={form.corps}
                onChange={e => setForm({ ...form, corps: e.target.value })} required />
              <Form.Text className="text-muted">Adaptez les [crochets] avant validation.</Form.Text>
            </div>
            <div className="col-md-12 d-flex gap-2">
              <Button type="submit" variant="outline-primary" disabled={busy}>
                {editing ? 'Mettre à jour le brouillon' : 'Enregistrer brouillon'}
              </Button>
              <Button variant="danger" disabled={busy} onClick={e => save(e, 'valide')}>Valider</Button>
              {editing && <Button variant="link" onClick={() => { setEditing(null); setForm({ ...emptyForm, signataire: form.signataire, typeCourrier: form.typeCourrier, corps: COURRIER_CORPS_DEFAUT[form.typeCourrier] }); }}>Annuler</Button>}
            </div>
          </div>
        </Form>

        <hr />
        <h6 className="fw-bold">Courriers du patient</h6>
        {courriers.length === 0 ? (
          <Alert variant="light" className="border text-center mb-0">Aucun courrier.</Alert>
        ) : (
          <Table striped hover size="sm" responsive>
            <thead><tr><th>Date</th><th>Type</th><th>Destinataire</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {courriers.map(c => (
                <tr key={c._id}>
                  <td>{formatDate(c.dateValidation || undefined)}</td>
                  <td>{COURRIER_TYPE_LABELS[c.typeCourrier] || c.typeCourrier}</td>
                  <td>{c.destinataire || '—'}</td>
                  <td>{c.statut === 'valide' ? <Badge bg="success">Validé</Badge> : <Badge bg="warning" text="dark">Brouillon</Badge>}</td>
                  <td className="text-nowrap">
                    {c.statut === 'brouillon' && (
                      <Button size="sm" variant="outline-primary" className="me-1"
                        onClick={() => { setEditing(c._id); setForm({ typeCourrier: c.typeCourrier, destinataire: c.destinataire, qualiteDestinataire: c.qualiteDestinataire, objet: c.objet, corps: c.corps, signataire: c.signataire }); }}>
                        Modifier
                      </Button>
                    )}
                    <Button size="sm" variant="outline-dark" onClick={() => print(c)}>Imprimer</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal.Body>
    </Modal>
  );
}
