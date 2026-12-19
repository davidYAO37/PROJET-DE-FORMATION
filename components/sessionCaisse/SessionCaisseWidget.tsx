'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { useEntreprise } from '@/hooks/useEntreprise';
import {
  generatePrintHeader,
  generatePrintFooter,
  createPrintWindow,
} from '@/utils/printRecu';

interface Totaux {
  parMode?: { mode: string; montant: number }[];
  totalEncaisse?: number;
  especesEncaissees?: number;
  cautionsNettes?: number;
  entreesJournal?: number;
  sortiesJournal?: number;
  especesTheorique?: number;
  nbMouvements?: number;
}

interface Session {
  _id: string;
  caissiere: string;
  poste?: string;
  fondDeCaisse?: number;
  dateOuverture?: string;
  statut?: string;
  dateFermeture?: string;
  fermeePar?: string;
  forcee?: boolean;
  totaux?: Totaux;
  montantCompteEspeces?: number;
  ecart?: number;
  observation?: string;
}

const fmt = (n?: number) => (n || 0).toLocaleString('fr-FR');
const fmtHeure = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';

/**
 * Bloc « Ma session de caisse » : ouverture (fond de caisse), suivi en
 * cours de poste et fermeture avec comptage des espèces + écart.
 * Ne s'affiche que si l'entreprise a activé les sessions (flag caisseSessions).
 */
export default function SessionCaisseWidget({ onChange }: { onChange?: () => void }) {
  // Prévient la sidebar (et tout autre écran) que l'état de session a changé
  const signalerChangement = useCallback(() => {
    onChange?.();
    try { window.dispatchEvent(new CustomEvent('session-caisse-changed')); } catch {}
  }, [onChange]);
  const { entreprise } = useEntreprise();
  const [chargement, setChargement] = useState(true);
  const [active, setActive] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [totaux, setTotaux] = useState<Totaux | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  // Ouverture
  const [fond, setFond] = useState<string>('0');
  const [poste, setPoste] = useState('');
  const [enCoursOuverture, setEnCoursOuverture] = useState(false);

  // Fermeture
  const [modeFermeture, setModeFermeture] = useState(false);
  const [compte, setCompte] = useState<string>('');
  const [observation, setObservation] = useState('');
  const [enCoursFermeture, setEnCoursFermeture] = useState(false);
  const [sessionCloturee, setSessionCloturee] = useState<Session | null>(null);

  const charger = useCallback(async () => {
    try {
      const res = await fetch('/api/sessioncaisse', { cache: 'no-store' });
      if (!res.ok) {
        setChargement(false);
        return;
      }
      const json = await res.json();
      setActive(json.active === true);
      setSession(json.data || null);
      setTotaux(json.totaux || null);
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  const ouvrir = async () => {
    setEnCoursOuverture(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sessioncaisse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ouvrir', fondDeCaisse: Number(fond) || 0, poste }),
      });
      const json = await res.json();
      if (json.success) {
        setMessage({ type: 'success', text: 'Session de caisse ouverte.' });
        setSessionCloturee(null);
        await charger();
        signalerChangement();
      } else {
        setMessage({ type: 'danger', text: json.message || 'Erreur.' });
      }
    } finally {
      setEnCoursOuverture(false);
    }
  };

  const ecartLive =
    compte !== '' && totaux ? Number(compte) - (totaux.especesTheorique || 0) : null;

  const fermer = async () => {
    setEnCoursFermeture(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sessioncaisse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fermer',
          montantCompteEspeces: compte === '' ? null : Number(compte),
          observation,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSessionCloturee(json.data);
        setModeFermeture(false);
        setCompte('');
        setObservation('');
        await charger();
        signalerChangement();
      } else {
        setMessage({ type: 'danger', text: json.message || 'Erreur.' });
      }
    } finally {
      setEnCoursFermeture(false);
    }
  };

  const imprimerCloture = () => {
    if (!sessionCloturee) return;
    const s = sessionCloturee;
    const lignesModes = (s.totaux?.parMode || [])
      .map(
        (m) =>
          `<tr><td style="border:1px solid #000;padding:5px;">${m.mode}</td>
           <td style="border:1px solid #000;padding:5px;text-align:right;">${fmt(m.montant)}</td></tr>`
      )
      .join('');
    const contenu = `
      <div style="font-family:Arial,sans-serif;font-size:12px;max-width:700px;margin:0 auto;">
        <h3 style="text-align:center;text-decoration:underline;">FICHE DE FERMETURE DE CAISSE</h3>
        <table style="width:100%;margin-bottom:10px;font-size:12px;">
          <tr><td><strong>Caissière :</strong> ${s.caissiere}</td>
              <td><strong>Poste :</strong> ${s.poste || '-'}</td></tr>
          <tr><td><strong>Ouverture :</strong> ${fmtHeure(s.dateOuverture)}</td>
              <td><strong>Fermeture :</strong> ${fmtHeure(s.dateFermeture)}</td></tr>
          <tr><td><strong>Fond de caisse :</strong> ${fmt(s.fondDeCaisse)} F</td>
              <td><strong>Fermée par :</strong> ${s.fermeePar || ''}${s.forcee ? ' (forcée)' : ''}</td></tr>
        </table>
        <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
          <thead><tr>
            <th style="border:1px solid #000;padding:5px;text-align:left;background:#f0f0f0;">Mode de paiement</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;background:#f0f0f0;">Montant</th>
          </tr></thead>
          <tbody>${lignesModes || '<tr><td colspan="2" style="border:1px solid #000;padding:5px;text-align:center;">Aucun encaissement</td></tr>'}</tbody>
        </table>
        <table style="width:100%;font-size:12px;margin-bottom:10px;">
          <tr><td>Total encaissé (tous modes) :</td><td style="text-align:right;"><strong>${fmt(s.totaux?.totalEncaisse)} F</strong></td></tr>
          <tr><td>+ Entrées diverses (journal) :</td><td style="text-align:right;">${fmt(s.totaux?.entreesJournal)} F</td></tr>
          <tr><td>− Sorties diverses (journal) :</td><td style="text-align:right;">${fmt(s.totaux?.sortiesJournal)} F</td></tr>
          <tr style="border-top:2px solid #000;"><td><strong>Espèces théoriques en caisse :</strong></td>
              <td style="text-align:right;"><strong>${fmt(s.totaux?.especesTheorique)} F</strong></td></tr>
          <tr><td><strong>Espèces comptées :</strong></td>
              <td style="text-align:right;"><strong>${s.montantCompteEspeces === undefined || s.montantCompteEspeces === null ? 'Non compté' : fmt(s.montantCompteEspeces) + ' F'}</strong></td></tr>
          <tr><td><strong>Écart :</strong></td>
              <td style="text-align:right;color:${(s.ecart || 0) !== 0 ? '#b71c1c' : '#1b5e20'};"><strong>${s.ecart === undefined || s.ecart === null ? '-' : fmt(s.ecart) + ' F'}</strong></td></tr>
        </table>
        ${s.observation ? `<p><strong>Observation :</strong> ${s.observation}</p>` : ''}
        <table style="width:100%;margin-top:30px;font-size:12px;"><tr>
          <td style="border-top:1px dotted #000;width:40%;padding-top:4px;">Signature caissière</td>
          <td style="width:20%;"></td>
          <td style="border-top:1px dotted #000;width:40%;padding-top:4px;">Visa responsable</td>
        </tr></table>
      </div>`;
    const headerHTML = generatePrintHeader(entreprise);
    const footerHTML = generatePrintFooter(entreprise);
    createPrintWindow('Fiche de fermeture de caisse', headerHTML, contenu, footerHTML);
  };

  if (chargement) {
    return (
      <Card className="border-0 shadow-sm mb-3">
        <Card.Body className="py-2 text-center">
          <Spinner animation="border" size="sm" /> <span className="ms-2 small">Session de caisse…</span>
        </Card.Body>
      </Card>
    );
  }

  if (!active) return null;

  // --- Après fermeture : récapitulatif ---
  if (sessionCloturee) {
    const s = sessionCloturee;
    return (
      <Card className="border-0 shadow-sm mb-3 border-start border-success border-4">
        <Card.Body className="py-3">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <div>
              <h6 className="mb-1 text-success fw-bold">
                <i className="bi bi-check2-circle me-2"></i>Session fermée
              </h6>
              <div className="small text-muted">
                {fmtHeure(s.dateOuverture)} → {fmtHeure(s.dateFermeture)} •{' '}
                Espèces théoriques : <strong>{fmt(s.totaux?.especesTheorique)} F</strong> • Compté :{' '}
                <strong>{s.montantCompteEspeces === undefined || s.montantCompteEspeces === null ? '-' : fmt(s.montantCompteEspeces) + ' F'}</strong> • Écart :{' '}
                <strong style={{ color: (s.ecart || 0) !== 0 ? '#b71c1c' : '#1b5e20' }}>
                  {s.ecart === undefined || s.ecart === null ? '-' : fmt(s.ecart) + ' F'}
                </strong>
              </div>
            </div>
            <div className="d-flex gap-2">
              <Button variant="outline-secondary" size="sm" onClick={() => setSessionCloturee(null)}>
                Fermer
              </Button>
              <Button variant="primary" size="sm" onClick={imprimerCloture}>
                <i className="bi bi-printer me-1"></i>Imprimer la fiche
              </Button>
            </div>
          </div>
        </Card.Body>
      </Card>
    );
  }

  // --- Pas de session : ouverture ---
  if (!session) {
    return (
      <Card className="border-0 shadow-sm mb-3 border-start border-warning border-4">
        <Card.Body className="py-3">
          <h6 className="fw-bold text-warning mb-2">
            <i className="bi bi-unlock me-2"></i>Caisse fermée — ouvrez votre session pour encaisser
          </h6>
          {message && <Alert variant={message.type} className="py-2 mb-2">{message.text}</Alert>}
          <Row className="g-2 align-items-end">
            <Col md={3}>
              <Form.Label className="small mb-1 fw-semibold">Fond de caisse (F)</Form.Label>
              <Form.Control
                type="number"
                min={0}
                size="sm"
                value={fond}
                onChange={(e) => setFond(e.target.value)}
              />
            </Col>
            <Col md={4}>
              <Form.Label className="small mb-1 fw-semibold">Poste / tiroir (optionnel)</Form.Label>
              <Form.Control
                size="sm"
                placeholder="Ex. Caisse principale"
                value={poste}
                onChange={(e) => setPoste(e.target.value)}
              />
            </Col>
            <Col md="auto">
              <Button variant="success" size="sm" onClick={ouvrir} disabled={enCoursOuverture}>
                {enCoursOuverture ? (
                  <><Spinner size="sm" animation="border" className="me-1" />Ouverture…</>
                ) : (
                  <><i className="bi bi-unlock-fill me-1"></i>Ouvrir ma caisse</>
                )}
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>
    );
  }

  // --- Session ouverte ---
  return (
    <Card className="border-0 shadow-sm mb-3 border-start border-success border-4">
      <Card.Body className="py-3">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
          <div>
            <h6 className="fw-bold text-success mb-1">
              <i className="bi bi-cash-stack me-2"></i>Caisse ouverte — {session.caissiere}
              {session.poste ? ` (${session.poste})` : ''}
            </h6>
            <div className="small text-muted">
              Ouverte le {fmtHeure(session.dateOuverture)} • Fond : {fmt(session.fondDeCaisse)} F •{' '}
              {totaux?.nbMouvements || 0} mouvement(s) • Espèces théoriques :{' '}
              <strong>{fmt(totaux?.especesTheorique)} F</strong>
            </div>
          </div>
          {!modeFermeture && (
            <Button variant="outline-danger" size="sm" onClick={() => { setModeFermeture(true); charger(); }}>
              <i className="bi bi-lock-fill me-1"></i>Fermer ma caisse
            </Button>
          )}
        </div>

        {message && <Alert variant={message.type} className="py-2 mb-2">{message.text}</Alert>}

        {modeFermeture && totaux && (
          <div className="border rounded p-3 bg-light">
            <h6 className="fw-bold mb-2">Comptage de fin de poste</h6>
            <Table size="sm" bordered responsive className="bg-white mb-2" style={{ fontSize: '0.85rem' }}>
              <thead className="table-secondary">
                <tr><th>Mode de paiement</th><th className="text-end">Montant</th></tr>
              </thead>
              <tbody>
                {(totaux.parMode || []).map((m) => (
                  <tr key={m.mode}>
                    <td>{m.mode}</td>
                    <td className="text-end">{fmt(m.montant)}</td>
                  </tr>
                ))}
                {(totaux.parMode || []).length === 0 && (
                  <tr><td colSpan={2} className="text-center text-muted">Aucun encaissement sur la session</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr><td className="fw-semibold">Fond de caisse</td><td className="text-end">{fmt(session.fondDeCaisse)}</td></tr>
                <tr><td className="fw-semibold">Entrées diverses (journal)</td><td className="text-end">{fmt(totaux.entreesJournal)}</td></tr>
                <tr><td className="fw-semibold">Sorties diverses (journal)</td><td className="text-end">-{fmt(totaux.sortiesJournal)}</td></tr>
                <tr className="table-primary">
                  <td className="fw-bold">Espèces théoriques en caisse</td>
                  <td className="text-end fw-bold">{fmt(totaux.especesTheorique)} F</td>
                </tr>
              </tfoot>
            </Table>

            <Row className="g-2 align-items-end">
              <Col md={3}>
                <Form.Label className="small mb-1 fw-semibold">Espèces comptées (F) *</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  size="sm"
                  value={compte}
                  onChange={(e) => setCompte(e.target.value)}
                  placeholder="Montant physique"
                />
              </Col>
              <Col md={3}>
                <Form.Label className="small mb-1 fw-semibold">Écart</Form.Label>
                <div>
                  <Badge
                    bg={ecartLive === null ? 'secondary' : ecartLive === 0 ? 'success' : 'danger'}
                    className="fs-6"
                  >
                    {ecartLive === null ? '—' : `${ecartLive > 0 ? '+' : ''}${fmt(ecartLive)} F`}
                  </Badge>
                </div>
              </Col>
              {ecartLive !== null && ecartLive !== 0 && (
                <Col md={6}>
                  <Form.Label className="small mb-1 fw-semibold text-danger">
                    Observation (obligatoire en cas d'écart) *
                  </Form.Label>
                  <Form.Control
                    size="sm"
                    value={observation}
                    onChange={(e) => setObservation(e.target.value)}
                    placeholder="Justifiez l'écart"
                  />
                </Col>
              )}
            </Row>

            <div className="d-flex gap-2 mt-3">
              <Button variant="outline-secondary" size="sm" onClick={() => setModeFermeture(false)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={fermer}
                disabled={enCoursFermeture || compte === '' || (ecartLive !== null && ecartLive !== 0 && !observation.trim())}
              >
                {enCoursFermeture ? (
                  <><Spinner size="sm" animation="border" className="me-1" />Fermeture…</>
                ) : (
                  <><i className="bi bi-lock-fill me-1"></i>Valider la fermeture</>
                )}
              </Button>
            </div>
          </div>
        )}
      </Card.Body>
    </Card>
  );
}
