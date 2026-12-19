'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Alert, Badge, Button, Form, Modal, Table } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintHeader, generatePrintFooter } from '@/utils/printRecu';
import {
  ANESTHESIE_TYPES, ANESTHESIE_TYPE_LABELS, ANESTHESIE_CLASSES_ASA, TypeAnesthesie,
} from '@/types/documentsMedicaux';

const emptyForm = {
  dateActe: '', intervention: '', chirurgien: '', anesthesiste: '',
  typeAnesthesie: 'generale' as TypeAnesthesie, classeASA: '',
  jeune: '', produits: '', monitorage: '', incidents: '', reveilPostOp: '',
};
type Fields = typeof emptyForm;
type Fiche = Fields & {
  _id: string; statut: 'brouillon' | 'valide'; patientNom: string; patientPrenoms?: string;
  patientNumeroDossier?: string; dateActe: string;
};
const escapeHtml = (value?: string) => (value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';
const ligne = (label: string, value?: string) =>
  value ? `<tr><td style="text-align:left;font-weight:bold;width:220px">${label}</td><td style="text-align:left">${escapeHtml(value)}</td></tr>` : '';

export default function FicheAnesthesieModal({ show, onHide, patientId, patientNom, patientPrenoms, hospitalisationId }: {
  show: boolean; onHide: () => void; patientId: string; patientNom?: string; patientPrenoms?: string;
  hospitalisationId?: string;
}) {
  const { entreprise } = useEntreprise();
  const [fiches, setFiches] = useState<Fiche[]>([]);
  const [form, setForm] = useState<Fields>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch(`/api/ficheAnesthesie?patientId=${encodeURIComponent(patientId)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Chargement impossible');
    setFiches(result.data);
  }

  useEffect(() => {
    if (!show) return;
    setForm({
      ...emptyForm,
      dateActe: new Date().toISOString().slice(0, 10),
      anesthesiste: localStorage.getItem('nom_utilisateur') || '',
    });
    setEditing(null);
    setError('');
    setFiches([]);
    load().catch(error => setError(error.message));
  }, [show, patientId]);

  async function save(event: FormEvent | React.MouseEvent, statut: 'brouillon' | 'valide') {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/ficheAnesthesie', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, patientId, _id: editing, statut, hospitalisationId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible');
      setEditing(null);
      setForm({ ...emptyForm, dateActe: form.dateActe, anesthesiste: form.anesthesiste });
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally { setBusy(false); }
  }

  function print(fiche: Fiche) {
    const content = `<h1 style="text-align:center">FICHE D'ANESTHÉSIE</h1>
      <p>Référence : ${escapeHtml(fiche._id)}</p>
      ${fiche.statut !== 'valide' ? '<h2 style="text-align:center">BROUILLON</h2>' : ''}
      <div class="info" style="border:1px solid #333;padding:10px;margin:15px 0">
        <strong>Patient(e) :</strong> ${escapeHtml(fiche.patientNom)} ${escapeHtml(fiche.patientPrenoms || '')}
        ${fiche.patientNumeroDossier ? ` — Dossier ${escapeHtml(fiche.patientNumeroDossier)}` : ''}
        <br/><strong>Date :</strong> ${formatDate(fiche.dateActe)}
      </div>
      <table>
        <tbody>
          ${ligne('Intervention', fiche.intervention)}
          ${ligne("Type d'anesthésie", ANESTHESIE_TYPE_LABELS[fiche.typeAnesthesie] || fiche.typeAnesthesie)}
          ${ligne('Classe ASA', fiche.classeASA)}
          ${ligne('Anesthésiste', fiche.anesthesiste)}
          ${ligne('Chirurgien', fiche.chirurgien)}
          ${ligne('Jeûne préopératoire', fiche.jeune)}
          ${ligne('Produits utilisés', fiche.produits)}
          ${ligne('Monitorage', fiche.monitorage)}
          ${ligne('Incidents peropératoires', fiche.incidents)}
          ${ligne('Réveil / post-opératoire', fiche.reveilPostOp)}
        </tbody>
      </table>
      <div style="margin-top:60px;display:flex;justify-content:flex-end">
        <div style="text-align:center;min-width:260px">
          <strong>L'anesthésiste</strong><br/>${escapeHtml(fiche.anesthesiste)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `Fiche anesthésie — ${fiche.patientNom} ${fiche.patientPrenoms || ''}`,
      generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
    );
  }

  return (
    <Modal show={show} onHide={onHide} size="xl" centered>
      <Modal.Header closeButton>
        <Modal.Title>Fiche d'anesthésie — {patientNom} {patientPrenoms}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
        <Form onSubmit={e => save(e, 'brouillon')}>
          <div className="row g-3">
            <div className="col-md-3">
              <Form.Label className="fw-semibold">Date *</Form.Label>
              <Form.Control type="date" value={form.dateActe} onChange={e => setForm({ ...form, dateActe: e.target.value })} required />
            </div>
            <div className="col-md-5">
              <Form.Label className="fw-semibold">Intervention *</Form.Label>
              <Form.Control value={form.intervention} onChange={e => setForm({ ...form, intervention: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Type d'anesthésie *</Form.Label>
              <Form.Select value={form.typeAnesthesie} onChange={e => setForm({ ...form, typeAnesthesie: e.target.value as TypeAnesthesie })}>
                {ANESTHESIE_TYPES.map(t => <option key={t} value={t}>{ANESTHESIE_TYPE_LABELS[t]}</option>)}
              </Form.Select>
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Classe ASA</Form.Label>
              <Form.Select value={form.classeASA} onChange={e => setForm({ ...form, classeASA: e.target.value })}>
                <option value="">—</option>
                {ANESTHESIE_CLASSES_ASA.map(c => <option key={c} value={c}>{c}</option>)}
              </Form.Select>
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Anesthésiste *</Form.Label>
              <Form.Control value={form.anesthesiste} onChange={e => setForm({ ...form, anesthesiste: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Chirurgien</Form.Label>
              <Form.Control value={form.chirurgien} onChange={e => setForm({ ...form, chirurgien: e.target.value })} />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Jeûne préopératoire</Form.Label>
              <Form.Control placeholder="6h solides / 2h liquides" value={form.jeune} onChange={e => setForm({ ...form, jeune: e.target.value })} />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Produits utilisés</Form.Label>
              <Form.Control value={form.produits} onChange={e => setForm({ ...form, produits: e.target.value })} />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Monitorage</Form.Label>
              <Form.Control placeholder="Scope, SpO2, PNI…" value={form.monitorage} onChange={e => setForm({ ...form, monitorage: e.target.value })} />
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Incidents peropératoires</Form.Label>
              <Form.Control as="textarea" rows={2} value={form.incidents} onChange={e => setForm({ ...form, incidents: e.target.value })} />
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Réveil / post-opératoire</Form.Label>
              <Form.Control as="textarea" rows={2} value={form.reveilPostOp} onChange={e => setForm({ ...form, reveilPostOp: e.target.value })} />
            </div>
            <div className="col-md-12 d-flex gap-2">
              <Button type="submit" variant="outline-primary" disabled={busy}>
                {editing ? 'Mettre à jour' : 'Enregistrer brouillon'}
              </Button>
              <Button variant="danger" disabled={busy} onClick={e => save(e, 'valide')}>Valider</Button>
              {editing && <Button variant="link" onClick={() => { setEditing(null); setForm({ ...emptyForm, anesthesiste: form.anesthesiste }); }}>Annuler</Button>}
            </div>
          </div>
        </Form>

        <hr />
        <h6 className="fw-bold">Fiches du patient</h6>
        {fiches.length === 0 ? (
          <Alert variant="light" className="border text-center mb-0">Aucune fiche d'anesthésie.</Alert>
        ) : (
          <Table striped hover size="sm" responsive>
            <thead><tr><th>Date</th><th>Type</th><th>Intervention</th><th>Anesthésiste</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {fiches.map(f => (
                <tr key={f._id}>
                  <td>{formatDate(f.dateActe)}</td>
                  <td>{ANESTHESIE_TYPE_LABELS[f.typeAnesthesie] || f.typeAnesthesie}</td>
                  <td className="text-truncate" style={{ maxWidth: 180 }} title={f.intervention}>{f.intervention}</td>
                  <td>{f.anesthesiste}</td>
                  <td>{f.statut === 'valide' ? <Badge bg="success">Validée</Badge> : <Badge bg="warning" text="dark">Brouillon</Badge>}</td>
                  <td className="text-nowrap">
                    {f.statut === 'brouillon' && (
                      <Button size="sm" variant="outline-primary" className="me-1"
                        onClick={() => { setEditing(f._id); setForm({ dateActe: f.dateActe?.slice(0, 10) || '', intervention: f.intervention, chirurgien: f.chirurgien, anesthesiste: f.anesthesiste, typeAnesthesie: f.typeAnesthesie, classeASA: f.classeASA, jeune: f.jeune, produits: f.produits, monitorage: f.monitorage, incidents: f.incidents, reveilPostOp: f.reveilPostOp }); }}>
                        Modifier
                      </Button>
                    )}
                    <Button size="sm" variant="outline-dark" onClick={() => print(f)}>Imprimer</Button>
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
