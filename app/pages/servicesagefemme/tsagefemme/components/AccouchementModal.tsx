'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { FaPlus, FaTrash } from 'react-icons/fa';
import {
  DECHIRURES,
  ETATS_NOUVEAU_NE,
  ETAT_NOUVEAU_NE_LABELS,
  MAX_NOUVEAU_NES,
  MODES_ACCOUCHEMENT,
  MODE_ACCOUCHEMENT_LABELS,
} from '@/lib/accouchement';

interface AccouchementModalProps {
  show: boolean;
  onHide: () => void;
  grossesse: any;
  accouchement?: any; // dossier "en_travail" → mode finalisation (PUT)
  utilisateur: string;
  onCreated: (accouchement: any, patientsCrees: any[]) => void;
}

const ligneNN = () => ({
  sexe: 'F',
  poids: '',
  taille: '',
  apgar1: '',
  apgar5: '',
  apgar10: '',
  etat: 'vivant',
  allaitementPrecoce: false,
  creerPatient: true,
  notes: '',
});

const heureLocale = (d: Date) => {
  const copie = new Date(d);
  copie.setMinutes(copie.getMinutes() - copie.getTimezoneOffset());
  return copie.toISOString().slice(0, 16);
};

export default function AccouchementModal({ show, onHide, grossesse, accouchement, utilisateur, onCreated }: AccouchementModalProps) {
  const finalisation = !!accouchement;
  const patiente = accouchement?.Patient || grossesse?.Patient;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    dateAccouchement: heureLocale(new Date()),
    mode: 'eutocique',
    lieu: '',
    realisePar: utilisateur,
    assistePar: '',
    episiotomie: false,
    dechirure: 'aucune',
    sutures: false,
    complications: '',
    dureeTravailMin: '',
    CodePrestation: grossesse?.Code_dossier || '',
    Notes: '',
    motifFin: '',
  });
  const [bebes, setBebes] = useState<any[]>([ligneNN()]);

  // Pré-remplissage en mode finalisation (travail déjà suivi).
  useEffect(() => {
    if (!accouchement) return;
    const dureeMin = accouchement.dateDebutTravail
      ? Math.max(0, Math.round((Date.now() - new Date(accouchement.dateDebutTravail).getTime()) / 60000))
      : '';
    setForm((f) => ({
      ...f,
      dateAccouchement: heureLocale(new Date()),
      mode: accouchement.mode || 'eutocique',
      lieu: accouchement.lieu || '',
      realisePar: accouchement.realisePar || utilisateur,
      dureeTravailMin: dureeMin !== '' ? String(dureeMin) : f.dureeTravailMin,
      CodePrestation: accouchement.CodePrestation || grossesse?.Code_dossier || '',
    }));
  }, [accouchement]); // eslint-disable-line react-hooks/exhaustive-deps

  const setNN = (i: number, champ: string, valeur: any) =>
    setBebes((prev) => prev.map((b, j) => (j === i ? { ...b, [champ]: valeur } : b)));

  const num = (v: string) => (v !== '' ? Number(v) : undefined);

  const enregistrer = async () => {
    if ((!grossesse && !finalisation) || !form.dateAccouchement) return;
    setSaving(true);
    setError('');
    const chargeUtile = {
      dateAccouchement: form.dateAccouchement,
      mode: form.mode,
      lieu: form.lieu || undefined,
      realisePar: form.realisePar || utilisateur,
      assistePar: form.assistePar || undefined,
      episiotomie: form.episiotomie,
      dechirure: form.dechirure !== 'aucune' ? form.dechirure : 'aucune',
      sutures: form.sutures,
      complications: form.complications || undefined,
      dureeTravailMin: num(form.dureeTravailMin),
      CodePrestation: form.CodePrestation || undefined,
      Notes: form.Notes || undefined,
      motifFin: form.motifFin || undefined,
      saisiPar: utilisateur,
      nouveauNes: bebes.map((b) => ({
        sexe: b.sexe,
        poids: num(b.poids),
        taille: num(b.taille),
        apgar1: num(b.apgar1),
        apgar5: num(b.apgar5),
        apgar10: num(b.apgar10),
        etat: b.etat,
        allaitementPrecoce: b.allaitementPrecoce,
        creerPatient: b.creerPatient,
        notes: b.notes || undefined,
      })),
    };
    try {
      const res = finalisation
        ? await fetch(`/api/accouchements/${accouchement._id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...chargeUtile, finaliser: true }),
          })
        : await fetch(`/api/grossesses/${grossesse._id}/accouchement`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(chargeUtile),
          });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur enregistrement'); return; }
      onCreated(data.accouchement, data.patientsCrees || []);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} size="xl" centered>
      <Modal.Header closeButton>
        <Modal.Title>
          {finalisation ? 'Finaliser l\'accouchement' : 'Accouchement'}
          {patiente ? ` — ${patiente.Nom} ${patiente.Prenoms}` : ''}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

        <h6 className="fw-bold text-danger">Déroulement</h6>
        <Row className="g-3 mb-3">
          <Col md={4}>
            <Form.Label className="fw-semibold">Date et heure *</Form.Label>
            <Form.Control type="datetime-local" value={form.dateAccouchement}
              onChange={(e) => setForm((f) => ({ ...f, dateAccouchement: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Mode</Form.Label>
            <Form.Select value={form.mode} onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}>
              {MODES_ACCOUCHEMENT.map((m) => <option key={m} value={m}>{MODE_ACCOUCHEMENT_LABELS[m]}</option>)}
            </Form.Select>
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Lieu</Form.Label>
            <Form.Control placeholder="Salle d'accouchement" value={form.lieu}
              onChange={(e) => setForm((f) => ({ ...f, lieu: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Durée du travail (min)</Form.Label>
            <Form.Control type="number" min={0} value={form.dureeTravailMin}
              onChange={(e) => setForm((f) => ({ ...f, dureeTravailMin: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Réalisé par</Form.Label>
            <Form.Control value={form.realisePar} onChange={(e) => setForm((f) => ({ ...f, realisePar: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Assisté par (médecin)</Form.Label>
            <Form.Control placeholder="Si complication" value={form.assistePar}
              onChange={(e) => setForm((f) => ({ ...f, assistePar: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Déchirure</Form.Label>
            <Form.Select value={form.dechirure} onChange={(e) => setForm((f) => ({ ...f, dechirure: e.target.value }))}>
              {DECHIRURES.map((d) => <option key={d} value={d}>{d === 'aucune' ? 'Aucune' : d === 'superficielle' ? 'Superficielle' : 'Profonde'}</option>)}
            </Form.Select>
          </Col>
          <Col md={4} className="d-flex align-items-end">
            <Form.Check type="checkbox" label="Épisiotomie" checked={form.episiotomie}
              onChange={(e) => setForm((f) => ({ ...f, episiotomie: e.target.checked }))} />
          </Col>
          <Col md={4} className="d-flex align-items-end">
            <Form.Check type="checkbox" label="Sutures" checked={form.sutures}
              onChange={(e) => setForm((f) => ({ ...f, sutures: e.target.checked }))} />
          </Col>
          <Col md={8}>
            <Form.Label className="fw-semibold">Complications</Form.Label>
            <Form.Control placeholder="Hémorragie, dystocie, transfert bloc..." value={form.complications}
              onChange={(e) => setForm((f) => ({ ...f, complications: e.target.value }))} />
          </Col>
          <Col md={4}>
            <Form.Label className="fw-semibold">Code prestation</Form.Label>
            <Form.Control value={form.CodePrestation} onChange={(e) => setForm((f) => ({ ...f, CodePrestation: e.target.value }))} />
          </Col>
        </Row>

        <div className="d-flex justify-content-between align-items-center mb-2">
          <h6 className="fw-bold text-danger mb-0">Nouveau-né(s)</h6>
          <Button size="sm" variant="outline-danger" disabled={bebes.length >= MAX_NOUVEAU_NES}
            onClick={() => setBebes((b) => [...b, ligneNN()])}>
            <FaPlus className="me-1" />Ajouter
          </Button>
        </div>
        <Table bordered size="sm" responsive>
          <thead>
            <tr>
              <th>Sexe</th><th>Poids (g)</th><th>Taille (cm)</th>
              <th>APGAR 1'</th><th>5'</th><th>10'</th><th>État</th>
              <th>Allait. &lt;1h</th><th>Dossier</th><th></th>
            </tr>
          </thead>
          <tbody>
            {bebes.map((b, i) => (
              <tr key={i}>
                <td>
                  <Form.Select size="sm" value={b.sexe} onChange={(e) => setNN(i, 'sexe', e.target.value)}>
                    <option value="F">F</option><option value="M">M</option><option value="indetermine">Indét.</option>
                  </Form.Select>
                </td>
                <td><Form.Control size="sm" type="number" min={0} max={10000} value={b.poids} onChange={(e) => setNN(i, 'poids', e.target.value)} /></td>
                <td><Form.Control size="sm" type="number" min={0} max={80} step="0.5" value={b.taille} onChange={(e) => setNN(i, 'taille', e.target.value)} /></td>
                <td><Form.Control size="sm" type="number" min={0} max={10} value={b.apgar1} onChange={(e) => setNN(i, 'apgar1', e.target.value)} /></td>
                <td><Form.Control size="sm" type="number" min={0} max={10} value={b.apgar5} onChange={(e) => setNN(i, 'apgar5', e.target.value)} /></td>
                <td><Form.Control size="sm" type="number" min={0} max={10} value={b.apgar10} onChange={(e) => setNN(i, 'apgar10', e.target.value)} /></td>
                <td>
                  <Form.Select size="sm" value={b.etat} onChange={(e) => setNN(i, 'etat', e.target.value)}>
                    {ETATS_NOUVEAU_NE.map((s) => <option key={s} value={s}>{ETAT_NOUVEAU_NE_LABELS[s]}</option>)}
                  </Form.Select>
                </td>
                <td className="text-center">
                  <Form.Check type="checkbox" checked={b.allaitementPrecoce} disabled={b.etat === 'mort_ne'}
                    onChange={(e) => setNN(i, 'allaitementPrecoce', e.target.checked)} />
                </td>
                <td className="text-center" title="Créer le dossier patient du nouveau-né">
                  <Form.Check type="checkbox" checked={b.creerPatient} disabled={b.etat === 'mort_ne'}
                    onChange={(e) => setNN(i, 'creerPatient', e.target.checked)} />
                </td>
                <td>
                  {bebes.length > 1 && (
                    <Button size="sm" variant="link" className="text-danger p-0"
                      onClick={() => setBebes((prev) => prev.filter((_, j) => j !== i))}>
                      <FaTrash />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Form.Text muted>
          « Dossier » crée la fiche patient du nouveau-né (nom de la mère, code dossier auto).
        </Form.Text>

        <Row className="g-3 mt-1">
          <Col md={12}>
            <Form.Label className="fw-semibold">Notes</Form.Label>
            <Form.Control as="textarea" rows={2} value={form.Notes}
              onChange={(e) => setForm((f) => ({ ...f, Notes: e.target.value }))} />
          </Col>
        </Row>
        <Alert variant="light" className="border mt-3 mb-0 small">
          L'enregistrement clôture automatiquement la grossesse (statut « Accouchée »).
          {finalisation && ` Les ${accouchement.suiviTravail?.length || 0} relevés du travail sont conservés dans le dossier.`}
        </Alert>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>Annuler</Button>
        <Button variant="danger" disabled={saving || !form.dateAccouchement} onClick={enregistrer}>
          {saving ? <Spinner size="sm" animation="border" /> : 'Enregistrer l\'accouchement'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
