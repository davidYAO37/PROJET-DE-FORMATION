'use client';

import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { FaPlus, FaHeartbeat } from 'react-icons/fa';
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { RCF_NORMAL_MAX, RCF_NORMAL_MIN } from '@/lib/accouchement';

interface SuiviTravailProps {
  accouchement: any;
  utilisateur: string;
  onChange: (accouchement: any) => void;
  onFinaliser: () => void;
}

const heureCourante = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const fmtHeure = (d?: string | Date) =>
  d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—';

const alerteRcf = (rcf?: number) =>
  rcf != null && (rcf < RCF_NORMAL_MIN || rcf > RCF_NORMAL_MAX);

export default function SuiviTravail({ accouchement, utilisateur, onChange, onFinaliser }: SuiviTravailProps) {
  const [releve, setReleve] = useState({ date: heureCourante(), dilatation: '', rcf: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const releves = useMemo(
    () => [...(accouchement?.suiviTravail || [])].sort(
      (a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime()
    ),
    [accouchement]
  );

  const courbe = useMemo(
    () => releves.map((r: any) => ({
      heure: fmtHeure(r.date),
      dilatation: r.dilatation ?? null,
      rcf: r.rcf ?? null,
    })),
    [releves]
  );

  const ajouterReleve = async () => {
    if (!accouchement || !releve.date) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/accouchements/${accouchement._id}/suivi-travail`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: new Date(releve.date).toISOString(),
          dilatation: releve.dilatation !== '' ? Number(releve.dilatation) : undefined,
          rcf: releve.rcf !== '' ? Number(releve.rcf) : undefined,
          notes: releve.notes || undefined,
          saisiPar: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur ajout relevé'); return; }
      setReleve({ date: heureCourante(), dilatation: '', rcf: '', notes: '' });
      onChange(data);
    } finally {
      setSaving(false);
    }
  };

  const enTravail = accouchement?.statut === 'en_travail';

  return (
    <Card className="border-danger-subtle">
      <Card.Body>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

        {/* ── Partogramme ─────────────────────────────── */}
        <div className="d-flex justify-content-between align-items-center mb-1">
          <h6 className="fw-bold text-danger mb-0">Partogramme</h6>
          <small className="text-muted">RCF normal : {RCF_NORMAL_MIN}–{RCF_NORMAL_MAX} bpm</small>
        </div>
        {courbe.length === 0 ? (
          <Alert variant="light" className="border text-center small py-2">
            Aucun relevé — saisissez le premier ci-dessous (toucher vaginal + RCF).
          </Alert>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={courbe} margin={{ top: 10, right: 10, bottom: 0, left: -15 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="heure" fontSize={11} />
              <YAxis yAxisId="dil" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} fontSize={11}
                label={{ value: 'cm', angle: -90, position: 'insideLeft', fontSize: 10 }} />
              <YAxis yAxisId="rcf" orientation="right" domain={[60, 200]} fontSize={11}
                label={{ value: 'bpm', angle: 90, position: 'insideRight', fontSize: 10 }} />
              <Tooltip />
              <Legend />
              <Line yAxisId="dil" type="monotone" dataKey="dilatation" name="Dilatation (cm)"
                stroke="#dc3545" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              <Line yAxisId="rcf" type="monotone" dataKey="rcf" name="RCF (bpm)"
                stroke="#0d6efd" strokeWidth={2} dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        )}

        {/* ── Nouveau relevé ──────────────────────────── */}
        {enTravail && (
          <Row className="g-2 align-items-end mt-2">
            <Col md={3}>
              <Form.Label className="fw-semibold small mb-1">Heure</Form.Label>
              <Form.Control type="datetime-local" size="sm" value={releve.date}
                onChange={(e) => setReleve((r) => ({ ...r, date: e.target.value }))} />
            </Col>
            <Col md={2}>
              <Form.Label className="fw-semibold small mb-1">Dilatation (cm)</Form.Label>
              <Form.Control type="number" size="sm" min={0} max={10} step={0.5} value={releve.dilatation}
                onChange={(e) => setReleve((r) => ({ ...r, dilatation: e.target.value }))} />
            </Col>
            <Col md={2}>
              <Form.Label className="fw-semibold small mb-1">RCF (bpm)</Form.Label>
              <Form.Control type="number" size="sm" min={0} max={300} value={releve.rcf}
                onChange={(e) => setReleve((r) => ({ ...r, rcf: e.target.value }))} />
            </Col>
            <Col md={3}>
              <Form.Label className="fw-semibold small mb-1">Notes</Form.Label>
              <Form.Control size="sm" placeholder="Contractions, descente, BAX..." value={releve.notes}
                onChange={(e) => setReleve((r) => ({ ...r, notes: e.target.value }))} />
            </Col>
            <Col md={2} className="d-grid">
              <Button size="sm" variant="danger" disabled={saving || !releve.date} onClick={ajouterReleve}>
                {saving ? <Spinner size="sm" animation="border" /> : <><FaPlus className="me-1" />Relevé</>}
              </Button>
            </Col>
          </Row>
        )}

        {/* ── Historique des relevés ──────────────────── */}
        {releves.length > 0 && (
          <Table striped size="sm" responsive className="mt-3 mb-2">
            <thead>
              <tr><th>Heure</th><th>Dilatation</th><th>RCF</th><th>Notes</th><th>Saisi par</th></tr>
            </thead>
            <tbody>
              {[...releves].reverse().map((r: any) => (
                <tr key={String(r._id)}>
                  <td>{new Date(r.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{r.dilatation != null ? `${r.dilatation} cm` : '—'}</td>
                  <td>
                    {r.rcf != null ? (
                      <span className={alerteRcf(r.rcf) ? 'text-danger fw-bold' : ''}>
                        <FaHeartbeat className="me-1" />{r.rcf}
                        {alerteRcf(r.rcf) && <Badge bg="danger" className="ms-1">hors norme</Badge>}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="text-truncate" style={{ maxWidth: 220 }} title={r.notes}>{r.notes || '—'}</td>
                  <td className="text-muted small">{r.saisiPar || '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        {enTravail && (
          <div className="d-flex justify-content-end mt-2">
            <Button variant="danger" onClick={onFinaliser}>
              Finaliser l'accouchement
            </Button>
          </div>
        )}
      </Card.Body>
    </Card>
  );
}
