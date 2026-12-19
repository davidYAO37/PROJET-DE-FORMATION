'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Alert, Badge, Button, Form, Modal, Table } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintHeader, generatePrintFooter } from '@/utils/printRecu';
import {
  CERTIFICAT_TYPES, CERTIFICAT_TYPE_LABELS, CERTIFICAT_CORPS_DEFAUT, TypeCertificat,
} from '@/types/documentsMedicaux';

const emptyForm = { typeCertificat: 'aptitude' as TypeCertificat, corps: CERTIFICAT_CORPS_DEFAUT.aptitude, medecin: '', numeroOrdre: '', lieuEtablissement: '' };
type Fields = typeof emptyForm;
type Certificat = Fields & {
  _id: string; statut: 'brouillon' | 'valide'; patientNom: string; patientPrenoms?: string;
  patientNumeroDossier?: string; patientDateNaissance?: string; patientSexe?: string; dateValidation?: string;
  grossesseId?: string; accouchementId?: string; hospitalisationId?: string;
};
const escapeHtml = (value?: string) => (value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';
const formatDateNaissance = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '';

export default function CertificatMedicalModal({ show, onHide, patientId, patientNom, patientPrenoms, typeInitial, corpsInitial, grossesseId, accouchementId, hospitalisationId }: {
  show: boolean; onHide: () => void; patientId: string; patientNom?: string; patientPrenoms?: string;
  typeInitial?: TypeCertificat; corpsInitial?: string;
  grossesseId?: string; accouchementId?: string; hospitalisationId?: string;
}) {
  const { entreprise } = useEntreprise();
  const [certificats, setCertificats] = useState<Certificat[]>([]);
  const [form, setForm] = useState<Fields>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch(`/api/certificatMedical?patientId=${encodeURIComponent(patientId)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Chargement impossible');
    setCertificats(result.data);
  }

  useEffect(() => {
    if (!show) return;
    setForm({
      ...emptyForm,
      medecin: localStorage.getItem('nom_utilisateur') || '',
      typeCertificat: typeInitial || 'aptitude',
      corps: corpsInitial || CERTIFICAT_CORPS_DEFAUT[typeInitial || 'aptitude'],
    });
    setEditing(null);
    setError('');
    setCertificats([]);
    load().catch(error => setError(error.message));
  }, [show, patientId]);

  function changeType(type: TypeCertificat) {
    setForm(f => ({ ...f, typeCertificat: type, corps: CERTIFICAT_CORPS_DEFAUT[type] }));
  }

  async function save(event: FormEvent, statut: 'brouillon' | 'valide') {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/certificatMedical', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form, patientId, _id: editing, statut,
          grossesseId, accouchementId, hospitalisationId,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible');
      setEditing(null);
      setForm({ ...form, corps: CERTIFICAT_CORPS_DEFAUT[form.typeCertificat] });
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally { setBusy(false); }
  }

  function print(certificat: Certificat) {
    const content = `<h1 style="text-align:center">${escapeHtml(CERTIFICAT_TYPE_LABELS[certificat.typeCertificat] || 'CERTIFICAT MÉDICAL').toUpperCase()}</h1>
      <p>Référence : ${escapeHtml(certificat._id)}</p>
      ${certificat.statut !== 'valide' ? '<h2 style="text-align:center">BROUILLON — NON VALIDÉ</h2>' : ''}
      <p>Je soussigné(e), <strong>${escapeHtml(certificat.medecin)}</strong>${certificat.numeroOrdre ? `, inscrit(e) à l'Ordre sous le numéro ${escapeHtml(certificat.numeroOrdre)}` : ''},
      ${escapeHtml(certificat.corps)}</p>
      <div class="info" style="border:1px solid #333;padding:10px;margin:15px 0">
        <strong>Concernant :</strong> ${escapeHtml(certificat.patientNom)} ${escapeHtml(certificat.patientPrenoms || '')}
        ${certificat.patientDateNaissance ? ` — né(e) le ${formatDateNaissance(certificat.patientDateNaissance)}` : ''}
        ${certificat.patientNumeroDossier ? ` — Dossier ${escapeHtml(certificat.patientNumeroDossier)}` : ''}
      </div>
      <p>En foi de quoi, le présent certificat lui est remis pour servir et valoir ce que de droit.</p>
      <div style="margin-top:60px;display:flex;justify-content:flex-end">
        <div style="text-align:center;min-width:260px">
          <p>Fait à ${escapeHtml(certificat.lieuEtablissement)}, le ${new Date(certificat.dateValidation || Date.now()).toLocaleDateString('fr-FR')}</p>
          <strong>Le praticien</strong><br/>${escapeHtml(certificat.medecin)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `${CERTIFICAT_TYPE_LABELS[certificat.typeCertificat]} — ${certificat.patientNom} ${certificat.patientPrenoms || ''}`,
      generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
    );
  }

  return (
    <Modal show={show} onHide={onHide} size="xl" centered>
      <Modal.Header closeButton>
        <Modal.Title>Certificat médical — {patientNom} {patientPrenoms}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
        <Form onSubmit={e => save(e, 'brouillon')}>
          <div className="row g-3">
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Type de certificat *</Form.Label>
              <Form.Select value={form.typeCertificat} onChange={e => changeType(e.target.value as TypeCertificat)}>
                {CERTIFICAT_TYPES.map(t => <option key={t} value={t}>{CERTIFICAT_TYPE_LABELS[t]}</option>)}
              </Form.Select>
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">Praticien *</Form.Label>
              <Form.Control value={form.medecin} onChange={e => setForm({ ...form, medecin: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <Form.Label className="fw-semibold">N° d'ordre</Form.Label>
              <Form.Control value={form.numeroOrdre} onChange={e => setForm({ ...form, numeroOrdre: e.target.value })} />
            </div>
            <div className="col-md-12">
              <Form.Label className="fw-semibold">Corps du certificat *</Form.Label>
              <Form.Control as="textarea" rows={4} value={form.corps}
                onChange={e => setForm({ ...form, corps: e.target.value })} required />
              <Form.Text className="text-muted">
                Le texte commence après « Je soussigné(e), Dr …, » — adaptez les [crochets] avant validation.
              </Form.Text>
            </div>
            <div className="col-md-6">
              <Form.Label className="fw-semibold">Lieu d'établissement *</Form.Label>
              <Form.Control value={form.lieuEtablissement} onChange={e => setForm({ ...form, lieuEtablissement: e.target.value })} required />
            </div>
            <div className="col-md-6 d-flex align-items-end gap-2">
              <Button type="submit" variant="outline-primary" disabled={busy}>
                {editing ? 'Mettre à jour le brouillon' : 'Enregistrer brouillon'}
              </Button>
              <Button variant="danger" disabled={busy} onClick={e => save(e, 'valide')}>Valider</Button>
              {editing && <Button variant="link" onClick={() => { setEditing(null); setForm({ ...emptyForm, medecin: form.medecin, typeCertificat: form.typeCertificat, corps: CERTIFICAT_CORPS_DEFAUT[form.typeCertificat] }); }}>Annuler</Button>}
            </div>
          </div>
        </Form>

        <hr />
        <h6 className="fw-bold">Certificats du patient</h6>
        {certificats.length === 0 ? (
          <Alert variant="light" className="border text-center mb-0">Aucun certificat.</Alert>
        ) : (
          <Table striped hover size="sm" responsive>
            <thead><tr><th>Date</th><th>Type</th><th>Praticien</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {certificats.map(c => (
                <tr key={c._id}>
                  <td>{formatDate(c.dateValidation || undefined)}</td>
                  <td>{CERTIFICAT_TYPE_LABELS[c.typeCertificat] || c.typeCertificat}</td>
                  <td>{c.medecin}</td>
                  <td>{c.statut === 'valide' ? <Badge bg="success">Validé</Badge> : <Badge bg="warning" text="dark">Brouillon</Badge>}</td>
                  <td className="text-nowrap">
                    {c.statut === 'brouillon' && (
                      <Button size="sm" variant="outline-primary" className="me-1"
                        onClick={() => { setEditing(c._id); setForm({ typeCertificat: c.typeCertificat, corps: c.corps, medecin: c.medecin, numeroOrdre: c.numeroOrdre, lieuEtablissement: c.lieuEtablissement }); }}>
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
