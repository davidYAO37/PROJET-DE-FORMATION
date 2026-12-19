'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Badge, Button, Card, Col, Container, Form, InputGroup,
  Row, Spinner, Table,
} from 'react-bootstrap';
import { FaPlus, FaSearch, FaTrash, FaPrescriptionBottleAlt, FaPrint } from 'react-icons/fa';
import MedicamentSearchSelect from '@/components/MedicamentSearchSelect';
import { useEntreprise } from '@/hooks/useEntreprise';
import { imprimerOrdonnance } from './printDocuments';

const fmtMontant = (n?: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} F`;

export default function PrescriptionAmbulatoire() {
  const { entreprise } = useEntreprise();
  const [patientes, setPatientes] = useState<any[]>([]);
  const [recherchePatiente, setRecherchePatiente] = useState('');
  const [patientId, setPatientId] = useState('');
  const [medicament, setMedicament] = useState<any>(null);
  const [quantite, setQuantite] = useState('1');
  const [posologie, setPosologie] = useState('');
  const [lignes, setLignes] = useState<any[]>([]);
  const [rclinique, setRclinique] = useState('');
  const [ordonnances, setOrdonnances] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [succes, setSucces] = useState('');

  const utilisateur = typeof window !== 'undefined'
    ? localStorage.getItem('nom_utilisateur') || ''
    : '';

  const chargerOrdonnances = useCallback(async () => {
    try {
      const res = await fetch('/api/prescription-ambulatoire');
      const data = res.ok ? await res.json() : [];
      setOrdonnances(Array.isArray(data) ? data : []);
    } catch { /* liste vide */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    chargerOrdonnances();
    fetch('/api/patients')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setPatientes(
        Array.isArray(data) ? data.filter((p: any) => (p.sexe || '').toLowerCase().startsWith('f')) : []
      ))
      .catch(() => {});
  }, [chargerOrdonnances]);

  const patientesFiltrees = useMemo(() => {
    const q = recherchePatiente.trim().toLowerCase();
    if (!q) return patientes;
    return patientes.filter((p) =>
      `${p.Nom || ''} ${p.Prenoms || ''} ${p.Code_dossier || ''}`.toLowerCase().includes(q)
    );
  }, [patientes, recherchePatiente]);

  const total = lignes.reduce((s, l) => s + l.prixTotal, 0);

  const reimprimer = async (id: string) => {
    try {
      const res = await fetch(`/api/prescription-ambulatoire?id=${encodeURIComponent(id)}`);
      const data = res.ok ? await res.json() : null;
      if (!data?.prescription) { setError('Ordonnance introuvable'); return; }
      imprimerOrdonnance(data.prescription, data.lignes || [], entreprise);
    } catch { setError('Impression impossible'); }
  };

  const ajouterLigne = () => {
    const qte = Math.round(Number(quantite) || 0);
    if (!medicament || qte < 1) return;
    if (lignes.some((l) => String(l.medicament) === String(medicament._id))) {
      setError('Ce médicament est déjà dans l\'ordonnance — retirez-le ou modifiez la quantité.');
      return;
    }
    const pu = Math.round(Number(medicament.PrixVente ?? medicament.PrixVenteUnite) || 0);
    setLignes((prev) => [...prev, {
      medicament: medicament._id,
      nomMedicament: medicament.Designation,
      quantite: qte,
      prixUnitaire: pu,
      prixTotal: pu * qte,
      posologie,
    }]);
    setMedicament(null);
    setQuantite('1');
    setPosologie('');
    setError('');
  };

  const enregistrer = async () => {
    if (!patientId || lignes.length === 0) return;
    setSaving(true);
    setError('');
    setSucces('');
    try {
      const res = await fetch('/api/prescription-ambulatoire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId,
          lignes: lignes.map((l) => ({ medicament: l.medicament, quantite: l.quantite, posologie: l.posologie })),
          Rclinique: rclinique || undefined,
          saisiPar: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur création ordonnance'); return; }
      setSucces(`Ordonnance ${data.prescription?.CodePrestation || ''} créée — la patiente se présente à la caisse pour le règlement et la délivrance.`);
      if (data.prescription && data.lignes) imprimerOrdonnance(data.prescription, data.lignes, entreprise);
      setLignes([]);
      setPatientId('');
      setRclinique('');
      chargerOrdonnances();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container fluid className="py-3">
      <h2 className="mb-3 fw-bold" style={{ color: '#dc3545' }}>
        <FaPrescriptionBottleAlt className="me-2" />Ordonnance ambulatoire
      </h2>
      <Alert variant="light" className="border small">
        Prescription hors hospitalisation : contraception, traitement post-partum, renouvellement.
        L'ordonnance apparaît à la caisse en « attente de paiement » ; la délivrance en pharmacie
        décrémente le stock au moment de la vente.
      </Alert>

      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
      {succes && <Alert variant="success" dismissible onClose={() => setSucces('')}>{succes}</Alert>}

      <Row className="g-3">
        <Col lg={5}>
          <Card className="border-0 shadow-sm">
            <Card.Body>
              <h6 className="fw-bold text-danger mb-3">Nouvelle ordonnance</h6>

              <Form.Label className="fw-semibold">Patiente *</Form.Label>
              <InputGroup className="mb-1">
                <InputGroup.Text><FaSearch /></InputGroup.Text>
                <Form.Control
                  placeholder="Filtrer les patientes..."
                  value={recherchePatiente}
                  onChange={(e) => setRecherchePatiente(e.target.value)}
                />
              </InputGroup>
              <Form.Select size="sm" className="mb-3" value={patientId}
                onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Sélectionnez une patiente ({patientesFiltrees.length})</option>
                {patientesFiltrees.slice(0, 200).map((p) => (
                  <option key={String(p._id)} value={String(p._id)}>
                    {p.Nom} {p.Prenoms} — {p.Code_dossier}
                  </option>
                ))}
              </Form.Select>

              <Form.Label className="fw-semibold">Médicament</Form.Label>
              <MedicamentSearchSelect value={medicament} onSelect={setMedicament} />
              <Row className="g-2 mt-1">
                <Col xs={4}>
                  <Form.Label className="fw-semibold small mb-1">Quantité</Form.Label>
                  <Form.Control size="sm" type="number" min={1} max={999} value={quantite}
                    onChange={(e) => setQuantite(e.target.value)} />
                </Col>
                <Col xs={8}>
                  <Form.Label className="fw-semibold small mb-1">Posologie</Form.Label>
                  <Form.Control size="sm" placeholder="1 cp matin et soir pendant 7 j"
                    value={posologie} onChange={(e) => setPosologie(e.target.value)} />
                </Col>
              </Row>
              <Button size="sm" variant="outline-danger" className="mt-2"
                disabled={!medicament} onClick={ajouterLigne}>
                <FaPlus className="me-1" />Ajouter à l'ordonnance
              </Button>

              {lignes.length > 0 && (
                <Table striped size="sm" className="mt-3" responsive>
                  <thead>
                    <tr><th>Médicament</th><th>Qté</th><th>PU</th><th>Total</th><th></th></tr>
                  </thead>
                  <tbody>
                    {lignes.map((l, i) => (
                      <tr key={String(l.medicament)}>
                        <td>
                          {l.nomMedicament}
                          {l.posologie && <div className="text-muted small">{l.posologie}</div>}
                        </td>
                        <td>{l.quantite}</td>
                        <td>{fmtMontant(l.prixUnitaire)}</td>
                        <td>{fmtMontant(l.prixTotal)}</td>
                        <td>
                          <Button size="sm" variant="link" className="text-danger p-0"
                            onClick={() => setLignes((prev) => prev.filter((_, j) => j !== i))}>
                            <FaTrash />
                          </Button>
                        </td>
                      </tr>
                    ))}
                    <tr className="fw-bold">
                      <td colSpan={3}>Total</td>
                      <td colSpan={2}>{fmtMontant(total)}</td>
                    </tr>
                  </tbody>
                </Table>
              )}

              <Form.Label className="fw-semibold mt-2">Renseignements cliniques</Form.Label>
              <Form.Control as="textarea" rows={2}
                placeholder="Contraception, suites de couches, allaitement (adapter les molécules)..."
                value={rclinique} onChange={(e) => setRclinique(e.target.value)} />

              <div className="d-grid mt-3">
                <Button variant="danger" disabled={saving || !patientId || lignes.length === 0}
                  onClick={enregistrer}>
                  {saving ? <Spinner size="sm" animation="border" /> : 'Créer l\'ordonnance'}
                </Button>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={7}>
          <Card className="border-0 shadow-sm">
            <Card.Body>
              <h6 className="fw-bold text-danger mb-3">Ordonnances récentes</h6>
              {loading ? (
                <div className="text-center py-4"><Spinner animation="border" variant="danger" /></div>
              ) : ordonnances.length === 0 ? (
                <Alert variant="light" className="border text-center mb-0">Aucune ordonnance ambulatoire.</Alert>
              ) : (
                <Table striped hover size="sm" responsive>
                  <thead>
                    <tr><th>Code</th><th>Date</th><th>Patiente</th><th>Montant</th><th>Statut</th><th>Prescripteur</th><th></th></tr>
                  </thead>
                  <tbody>
                    {ordonnances.map((o) => (
                      <tr key={String(o._id)}>
                        <td className="fw-semibold">{o.CodePrestation}</td>
                        <td>{o.DatePres ? new Date(o.DatePres).toLocaleDateString('fr-FR') : '—'}</td>
                        <td>{o.PatientP || '—'}</td>
                        <td>{fmtMontant(o.Montanttotal)}</td>
                        <td>
                          {o.Payéoupas
                            ? <Badge bg="success">Payée</Badge>
                            : <Badge bg="warning" text="dark">En attente caisse</Badge>}
                        </td>
                        <td className="text-muted small">{o.SaisiPar || '—'}</td>
                        <td>
                          <Button size="sm" variant="outline-dark" onClick={() => reimprimer(String(o._id))}>
                            <FaPrint />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
