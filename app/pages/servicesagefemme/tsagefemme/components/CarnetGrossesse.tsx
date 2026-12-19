'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Badge, Button, Card, Col, Container, Form, InputGroup,
  Modal, Row, Spinner, Table,
} from 'react-bootstrap';
import { GiBabyBottle } from 'react-icons/gi';
import { FaPlus, FaEye, FaVenus, FaCalendarAlt, FaSearch, FaExclamationTriangle, FaLink, FaPrint, FaFileMedical } from 'react-icons/fa';
import {
  termeSA, THEMES_PREPARATION, THEME_PREPARATION_LABELS,
  METHODES_INTERRUPTION, METHODE_INTERRUPTION_LABELS,
  ThemePreparation, MethodeInterruption,
} from '@/lib/grossesse';
import { ETAT_NOUVEAU_NE_LABELS, MODE_ACCOUCHEMENT_LABELS, ModeAccouchement, EtatNouveauNe } from '@/lib/accouchement';
import AccouchementModal from './AccouchementModal';
import CertificatMedicalModal from '@/components/documents/CertificatMedicalModal';
import { useEntreprise } from '@/hooks/useEntreprise';
import { imprimerCarnetGrossesse, imprimerCompteRenduAccouchement } from './printDocuments';
import { CERTIFICAT_CORPS_DEFAUT } from '@/types/documentsMedicaux';

const NIVEAUX = [
  { value: 'normal',        label: 'Normal',       bg: 'success' },
  { value: 'surveillance',  label: 'Surveillance', bg: 'warning' },
  { value: 'haut_risque',   label: 'Haut risque',  bg: 'danger'  },
] as const;

const STATUTS: Record<string, { label: string; bg: string }> = {
  en_cours:    { label: 'En cours',    bg: 'primary'   },
  accouchee:   { label: 'Accouchée',   bg: 'success'   },
  interrompue: { label: 'Interrompue', bg: 'secondary' },
};

const PRESENTATIONS = [
  { value: '',           label: '—' },
  { value: 'cephalique', label: 'Céphalique' },
  { value: 'siege',      label: 'Siège' },
  { value: 'transverse', label: 'Transverse' },
  { value: 'variable',   label: 'Variable' },
];

const MAF = [
  { value: '',        label: '—' },
  { value: 'normal',  label: 'Normaux' },
  { value: 'diminue', label: 'Diminués' },
  { value: 'absent',  label: 'Absents' },
];

const fmtDate = (d?: string | Date) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const nomPatiente = (g: any) =>
  g?.Patient ? `${g.Patient.Nom || ''} ${g.Patient.Prenoms || ''}`.trim() : '—';

export default function CarnetGrossesse() {
  const { entreprise } = useEntreprise();
  const [grossesses, setGrossesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recherche, setRecherche] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('en_cours');

  const [showNouvelle, setShowNouvelle] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [showVisite, setShowVisite] = useState(false);
  const [showCloture, setShowCloture] = useState(false);
  const [showAccouchement, setShowAccouchement] = useState(false);
  const [accouchement, setAccouchement] = useState<any>(null);
  const [showPrepa, setShowPrepa] = useState(false);
  const [prepa, setPrepa] = useState({ date: '', theme: 'accouchement', dureeMin: '', notes: '' });
  const [showCertif, setShowCertif] = useState<'grossesse' | 'accouchement' | null>(null);

  const [courante, setCourante] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Nouvelle grossesse
  const [patientes, setPatientes] = useState<any[]>([]);
  const [recherchePatiente, setRecherchePatiente] = useState('');
  const [nouvelle, setNouvelle] = useState({
    patientId: '', DDR: '', DPA: '', Gestite: '', Parite: '',
    NiveauRisque: 'normal', Antecedents: '', Notes: '',
  });

  // Visite prénatale
  const [visite, setVisite] = useState({
    date: new Date().toISOString().slice(0, 10),
    termeSA: '', poids: '', tensionArterielle: '', hauteurUterine: '',
    rcf: '', maf: '', presentation: '', oedemes: false, albuminurie: '', notes: '',
  });

  const [cloture, setCloture] = useState({ statut: 'accouchee', motifFin: '', methodeInterruption: 'medicamenteuse', termeSAInterruption: '' });

  const utilisateur = typeof window !== 'undefined'
    ? localStorage.getItem('nom_utilisateur') || ''
    : '';

  const charger = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/grossesses');
      const data = res.ok ? await res.json() : [];
      setGrossesses(Array.isArray(data) ? data : []);
      setError('');
    } catch {
      setError('Erreur de chargement des grossesses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { charger(); }, []);

  const chargerPatientes = async () => {
    try {
      const res = await fetch('/api/patients');
      const data = res.ok ? await res.json() : [];
      setPatientes(Array.isArray(data) ? data.filter((p: any) => (p.sexe || '').toLowerCase().startsWith('f')) : []);
    } catch { /* liste vide */ }
  };

  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return grossesses.filter((g) => {
      if (filtreStatut && g.statut !== filtreStatut) return false;
      if (!q) return true;
      return (
        nomPatiente(g).toLowerCase().includes(q) ||
        (g.Code_dossier || '').toLowerCase().includes(q)
      );
    });
  }, [grossesses, recherche, filtreStatut]);

  const patientesFiltrees = useMemo(() => {
    const q = recherchePatiente.trim().toLowerCase();
    if (!q) return patientes;
    return patientes.filter((p) =>
      `${p.Nom || ''} ${p.Prenoms || ''} ${p.Code_dossier || ''}`.toLowerCase().includes(q)
    );
  }, [patientes, recherchePatiente]);

  // DPA auto : DDR + 287 jours, modifiable ensuite.
  const onDdrChange = (ddr: string) => {
    let dpa = '';
    if (ddr) {
      const d = new Date(ddr);
      d.setDate(d.getDate() + 287);
      dpa = d.toISOString().slice(0, 10);
    }
    setNouvelle((n) => ({ ...n, DDR: ddr, DPA: dpa }));
  };

  const creerGrossesse = async () => {
    if (!nouvelle.patientId) return;
    setSaving(true);
    try {
      const res = await fetch('/api/grossesses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Patient: nouvelle.patientId,
          DDR: nouvelle.DDR || undefined,
          DPA: nouvelle.DPA || undefined,
          Gestite: nouvelle.Gestite !== '' ? Number(nouvelle.Gestite) : undefined,
          Parite: nouvelle.Parite !== '' ? Number(nouvelle.Parite) : undefined,
          NiveauRisque: nouvelle.NiveauRisque,
          Antecedents: nouvelle.Antecedents || undefined,
          Notes: nouvelle.Notes || undefined,
          SageFemmeNom: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur création'); return; }
      setShowNouvelle(false);
      setNouvelle({ patientId: '', DDR: '', DPA: '', Gestite: '', Parite: '', NiveauRisque: 'normal', Antecedents: '', Notes: '' });
      await charger();
      ouvrirDetail(data);
    } finally {
      setSaving(false);
    }
  };

  const ouvrirDetail = async (g: any) => {
    setCourante(g);
    setShowDetail(true);
    setAccouchement(null);
    setVisite((v) => ({
      ...v,
      date: new Date().toISOString().slice(0, 10),
      termeSA: g.DDR ? String(termeSA(new Date(g.DDR))) : '',
    }));
    // Le dossier existe aussi en "en_travail" pendant le travail, pas seulement après.
    try {
      const res = await fetch(`/api/grossesses/${g._id}/accouchement`);
      if (res.ok) setAccouchement(await res.json());
    } catch { /* dossier accouchement optionnel */ }
  };

  const debuterTravail = async () => {
    if (!courante) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/grossesses/${courante._id}/accouchement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debuter: true, realisePar: utilisateur, saisiPar: utilisateur }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur début du travail'); return; }
      setAccouchement(data.accouchement || null);
    } finally {
      setSaving(false);
    }
  };

  const ajouterVisite = async () => {
    if (!courante) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/grossesses/${courante._id}/visites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: visite.date,
          termeSA: visite.termeSA !== '' ? Number(visite.termeSA) : undefined,
          poids: visite.poids !== '' ? Number(visite.poids) : undefined,
          tensionArterielle: visite.tensionArterielle || undefined,
          hauteurUterine: visite.hauteurUterine !== '' ? Number(visite.hauteurUterine) : undefined,
          rcf: visite.rcf !== '' ? Number(visite.rcf) : undefined,
          maf: visite.maf || undefined,
          presentation: visite.presentation || undefined,
          oedemes: visite.oedemes,
          albuminurie: visite.albuminurie || undefined,
          notes: visite.notes || undefined,
          saisiPar: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur ajout visite'); return; }
      setCourante(data);
      setShowVisite(false);
      setVisite({ date: new Date().toISOString().slice(0, 10), termeSA: '', poids: '', tensionArterielle: '', hauteurUterine: '', rcf: '', maf: '', presentation: '', oedemes: false, albuminurie: '', notes: '' });
      charger();
    } finally {
      setSaving(false);
    }
  };

  const supprimerVisite = async (visiteId: string) => {
    if (!courante || !confirm('Supprimer cette visite ?')) return;
    const res = await fetch(`/api/grossesses/${courante._id}/visites?visiteId=${visiteId}&saisiPar=${encodeURIComponent(utilisateur)}`, { method: 'DELETE' });
    if (res.ok) { setCourante(await res.json()); charger(); }
  };

  const ajouterPrepa = async () => {
    if (!courante || !prepa.date) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/grossesses/${courante._id}/preparations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: prepa.date,
          theme: prepa.theme || undefined,
          dureeMin: prepa.dureeMin !== '' ? Number(prepa.dureeMin) : undefined,
          notes: prepa.notes || undefined,
          saisiPar: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur ajout séance'); return; }
      setCourante(data);
      setShowPrepa(false);
      charger();
    } finally {
      setSaving(false);
    }
  };

  const supprimerPrepa = async (seanceId: string) => {
    if (!courante || !confirm('Supprimer cette séance ?')) return;
    const res = await fetch(`/api/grossesses/${courante._id}/preparations?seanceId=${seanceId}&saisiPar=${encodeURIComponent(utilisateur)}`, { method: 'DELETE' });
    if (res.ok) { setCourante(await res.json()); charger(); }
  };

  const cloturerGrossesse = async () => {
    if (!courante) return;
    // Accouchement : on passe par le dossier d'accouchement qui clôture la grossesse.
    if (cloture.statut === 'accouchee') {
      setShowCloture(false);
      setShowAccouchement(true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/grossesses/${courante._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          statut: cloture.statut,
          motifFin: cloture.motifFin || undefined,
          methodeInterruption: cloture.statut === 'interrompue' ? cloture.methodeInterruption : undefined,
          termeSAInterruption: cloture.statut === 'interrompue' && cloture.termeSAInterruption !== '' ? Number(cloture.termeSAInterruption) : undefined,
          version: courante.version,
          saisiPar: utilisateur,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Erreur clôture'); return; }
      setCourante(data);
      setShowCloture(false);
      charger();
    } finally {
      setSaving(false);
    }
  };

  const changerRisque = async (niveau: string) => {
    if (!courante) return;
    const res = await fetch(`/api/grossesses/${courante._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ NiveauRisque: niveau, version: courante.version, saisiPar: utilisateur }),
    });
    if (res.ok) { setCourante(await res.json()); charger(); }
  };

  const badgeRisque = (n: string) => NIVEAUX.find((x) => x.value === n) || NIVEAUX[0];

  const corpsCertificatAccouchement = () => {
    if (!accouchement) return CERTIFICAT_CORPS_DEFAUT.accouchement;
    const d = accouchement.dateAccouchement ? new Date(accouchement.dateAccouchement) : null;
    const mode = MODE_ACCOUCHEMENT_LABELS[accouchement.mode as ModeAccouchement] || accouchement.mode || 'voie basse';
    const nn = (accouchement.nouveauNes || [])
      .map((n: any) => `${n.sexe === 'Masculin' ? 'un nouveau-né de sexe masculin' : n.sexe === 'Féminin' ? 'une nouvelle-née de sexe féminin' : 'un(e) nouveau-né(e)'}${n.poids ? `, pesant ${n.poids} g` : ''}${n.taille ? `, mesurant ${n.taille} cm` : ''}`)
      .join(' ; ');
    return `certifie que la personne susnommée a accouché dans notre établissement le ${d ? d.toLocaleDateString('fr-FR') : '___'} à ${d ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '___'}, par ${mode}, de ${nn || '[nouveau-né]'}.`;
  };

  return (
    <Container fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h2 className="mb-0 fw-bold" style={{ color: '#dc3545' }}>
          <GiBabyBottle className="me-2" />Carnet de grossesse
        </h2>
        <Button variant="danger" onClick={() => { chargerPatientes(); setShowNouvelle(true); }}>
          <FaPlus className="me-2" />Nouvelle grossesse
        </Button>
      </div>

      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      <Row className="g-2 mb-3">
        <Col md={6}>
          <InputGroup>
            <InputGroup.Text><FaSearch /></InputGroup.Text>
            <Form.Control
              placeholder="Rechercher par nom ou code dossier..."
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </InputGroup>
        </Col>
        <Col md={3}>
          <Form.Select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}>
            <option value="en_cours">En cours</option>
            <option value="accouchee">Accouchées</option>
            <option value="interrompue">Interrompues</option>
            <option value="">Toutes</option>
          </Form.Select>
        </Col>
      </Row>

      {loading ? (
        <div className="text-center py-5"><Spinner animation="border" variant="danger" /></div>
      ) : liste.length === 0 ? (
        <Alert variant="light" className="text-center border">
          Aucune grossesse {filtreStatut === 'en_cours' ? 'en cours' : ''} — créez la première avec « Nouvelle grossesse ».
        </Alert>
      ) : (
        <Row className="g-3">
          {liste.map((g) => {
            const risque = badgeRisque(g.NiveauRisque);
            const sa = g.DDR ? termeSA(new Date(g.DDR)) : null;
            return (
              <Col md={6} lg={4} key={String(g._id)}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Body>
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <div className="fw-bold"><FaVenus className="me-1 text-danger" />{nomPatiente(g)}</div>
                        <small className="text-muted">{g.Code_dossier || ''}</small>
                      </div>
                      <Badge bg={risque.bg}>{risque.label}</Badge>
                    </div>
                    <div className="small mb-2">
                      <FaCalendarAlt className="me-1 text-muted" />
                      {sa !== null ? <strong>{sa} SA</strong> : 'Terme inconnu'}
                      {' — DPA : '}{fmtDate(g.DPA)}
                      <br />
                      <span className="text-muted">
                        {g.visites?.length || 0} visite{(g.visites?.length || 0) > 1 ? 's' : ''} prénatale{(g.visites?.length || 0) > 1 ? 's' : ''}
                        {g.Gestite ? ` — G${g.Gestite}P${g.Parite || 0}` : ''}
                      </span>
                    </div>
                    <div className="d-flex justify-content-between align-items-center gap-1">
                      <Badge bg={STATUTS[g.statut]?.bg || 'secondary'}>{STATUTS[g.statut]?.label || g.statut}</Badge>
                      <Button size="sm" variant="outline-dark" title="Imprimer le carnet" onClick={() => imprimerCarnetGrossesse(g, entreprise)}>
                        <FaPrint />
                      </Button>
                      <Button size="sm" variant="outline-danger" onClick={() => ouvrirDetail(g)}>
                        <FaEye className="me-1" />Ouvrir
                      </Button>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      {/* ── Nouvelle grossesse ─────────────────────────────── */}
      <Modal show={showNouvelle} onHide={() => setShowNouvelle(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title><GiBabyBottle className="me-2 text-danger" />Nouvelle grossesse</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row className="g-3">
            <Col md={12}>
              <Form.Label className="fw-semibold">Patiente *</Form.Label>
              <InputGroup className="mb-1">
                <InputGroup.Text><FaSearch /></InputGroup.Text>
                <Form.Control
                  placeholder="Filtrer les patientes..."
                  value={recherchePatiente}
                  onChange={(e) => setRecherchePatiente(e.target.value)}
                />
              </InputGroup>
              <Form.Select
                value={nouvelle.patientId}
                onChange={(e) => setNouvelle((n) => ({ ...n, patientId: e.target.value }))}
                size="sm"
              >
                <option value="">Sélectionnez une patiente ({patientesFiltrees.length})</option>
                {patientesFiltrees.slice(0, 200).map((p) => (
                  <option key={String(p._id)} value={String(p._id)}>
                    {p.Nom} {p.Prenoms} — {p.Code_dossier}
                  </option>
                ))}
              </Form.Select>
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">DDR</Form.Label>
              <Form.Control type="date" value={nouvelle.DDR} onChange={(e) => onDdrChange(e.target.value)} />
              <Form.Text>Date des dernières règles</Form.Text>
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">DPA</Form.Label>
              <Form.Control type="date" value={nouvelle.DPA} onChange={(e) => setNouvelle((n) => ({ ...n, DPA: e.target.value }))} />
              <Form.Text>Calculée à DDR + 41 SA, modifiable</Form.Text>
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Niveau de risque</Form.Label>
              <Form.Select value={nouvelle.NiveauRisque} onChange={(e) => setNouvelle((n) => ({ ...n, NiveauRisque: e.target.value }))}>
                {NIVEAUX.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
              </Form.Select>
            </Col>
            <Col md={6}>
              <Form.Label className="fw-semibold">Gestité</Form.Label>
              <Form.Control type="number" min={0} max={30} placeholder="Nb de grossesses (dont celle-ci)"
                value={nouvelle.Gestite} onChange={(e) => setNouvelle((n) => ({ ...n, Gestite: e.target.value }))} />
            </Col>
            <Col md={6}>
              <Form.Label className="fw-semibold">Parité</Form.Label>
              <Form.Control type="number" min={0} max={30} placeholder="Nb d'accouchements antérieurs"
                value={nouvelle.Parite} onChange={(e) => setNouvelle((n) => ({ ...n, Parite: e.target.value }))} />
            </Col>
            <Col md={12}>
              <Form.Label className="fw-semibold">Antécédents</Form.Label>
              <Form.Control as="textarea" rows={2} placeholder="Césarienne, diabète gestationnel, HTA gravidique..."
                value={nouvelle.Antecedents} onChange={(e) => setNouvelle((n) => ({ ...n, Antecedents: e.target.value }))} />
            </Col>
            <Col md={12}>
              <Form.Label className="fw-semibold">Notes</Form.Label>
              <Form.Control as="textarea" rows={2} value={nouvelle.Notes}
                onChange={(e) => setNouvelle((n) => ({ ...n, Notes: e.target.value }))} />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowNouvelle(false)}>Annuler</Button>
          <Button variant="danger" disabled={!nouvelle.patientId || saving} onClick={creerGrossesse}>
            {saving ? <Spinner size="sm" animation="border" /> : 'Créer le carnet'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ── Détail du carnet ───────────────────────────────── */}
      <Modal show={showDetail} onHide={() => setShowDetail(false)} size="xl" centered>
        <Modal.Header closeButton>
          <Modal.Title><GiBabyBottle className="me-2 text-danger" />{nomPatiente(courante)}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {courante && (
            <>
              <Row className="g-2 mb-3">
                <Col md={3}><strong>DDR :</strong> {fmtDate(courante.DDR)}</Col>
                <Col md={3}><strong>DPA :</strong> {fmtDate(courante.DPA)}</Col>
                <Col md={3}><strong>Terme :</strong> {courante.DDR ? `${termeSA(new Date(courante.DDR))} SA` : '—'}</Col>
                <Col md={3}><strong>G/P :</strong> {courante.Gestite ?? '—'} / {courante.Parite ?? '—'}</Col>
                <Col md={6} className="d-flex align-items-center gap-2">
                  <strong>Risque :</strong>
                  <Form.Select size="sm" style={{ width: 'auto' }} value={courante.NiveauRisque}
                    disabled={courante.statut !== 'en_cours'}
                    onChange={(e) => changerRisque(e.target.value)}>
                    {NIVEAUX.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
                  </Form.Select>
                  {courante.NiveauRisque === 'haut_risque' && <FaExclamationTriangle className="text-danger" title="Orienter vers un médecin" />}
                </Col>
                <Col md={6}><strong>Sage-femme :</strong> {courante.SageFemmeNom || '—'}</Col>
                {courante.Antecedents && <Col md={12}><strong>Antécédents :</strong> {courante.Antecedents}</Col>}
                {courante.Notes && <Col md={12}><strong>Notes :</strong> {courante.Notes}</Col>}
              </Row>

              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="mb-0 fw-bold">Consultations prénatales ({courante.visites?.length || 0})</h6>
                {courante.statut === 'en_cours' && (
                  <Button size="sm" variant="danger" onClick={() => setShowVisite(true)}>
                    <FaPlus className="me-1" />Nouvelle visite
                  </Button>
                )}
              </div>

              {(courante.visites?.length || 0) === 0 ? (
                <Alert variant="light" className="border text-center">Aucune visite enregistrée.</Alert>
              ) : (
                <Table striped hover size="sm" responsive>
                  <thead>
                    <tr>
                      <th>Date</th><th>SA</th><th>Poids</th><th>TA</th><th>HU</th>
                      <th>RCF</th><th>MAF</th><th>Présentation</th><th>Œdèmes</th><th>Notes</th><th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...(courante.visites || [])].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((v: any) => (
                      <tr key={String(v._id)}>
                        <td>{fmtDate(v.date)}</td>
                        <td>{v.termeSA ?? '—'}</td>
                        <td>{v.poids ? `${v.poids} kg` : '—'}</td>
                        <td>{v.tensionArterielle || '—'}</td>
                        <td>{v.hauteurUterine ? `${v.hauteurUterine} cm` : '—'}</td>
                        <td>{v.rcf ? `${v.rcf} bpm` : '—'}</td>
                        <td>{v.maf ? (MAF.find((m) => m.value === v.maf)?.label || v.maf) : '—'}</td>
                        <td>{v.presentation ? (PRESENTATIONS.find((p) => p.value === v.presentation)?.label || v.presentation) : '—'}</td>
                        <td>{v.oedemes ? <Badge bg="warning">Oui</Badge> : '—'}</td>
                        <td className="text-truncate" style={{ maxWidth: 150 }} title={v.notes}>{v.notes || '—'}</td>
                        <td>
                          {courante.statut === 'en_cours' && (
                            <Button size="sm" variant="link" className="text-danger p-0" onClick={() => supprimerVisite(String(v._id))}>✕</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}

              {/* ── Préparation à la naissance ─────────────── */}
              <div className="d-flex justify-content-between align-items-center mt-3 mb-2">
                <h6 className="mb-0 fw-bold">Préparation à la naissance ({courante.preparations?.length || 0})</h6>
                {courante.statut === 'en_cours' && (
                  <Button size="sm" variant="outline-danger"
                    onClick={() => { setPrepa({ date: new Date().toISOString().slice(0, 10), theme: 'accouchement', dureeMin: '', notes: '' }); setShowPrepa(true); }}>
                    <FaPlus className="me-1" />Nouvelle séance
                  </Button>
                )}
              </div>
              {(courante.preparations?.length || 0) === 0 ? (
                <Alert variant="light" className="border text-center small py-2">Aucune séance enregistrée.</Alert>
              ) : (
                <Table striped size="sm" responsive>
                  <thead>
                    <tr><th>Date</th><th>Thème</th><th>Durée</th><th>Notes</th><th>Saisi par</th><th></th></tr>
                  </thead>
                  <tbody>
                    {[...courante.preparations].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((p: any) => (
                      <tr key={String(p._id)}>
                        <td>{fmtDate(p.date)}</td>
                        <td>{THEME_PREPARATION_LABELS[p.theme as ThemePreparation] || p.theme || '—'}</td>
                        <td>{p.dureeMin ? `${p.dureeMin} min` : '—'}</td>
                        <td className="text-truncate" style={{ maxWidth: 200 }} title={p.notes}>{p.notes || '—'}</td>
                        <td className="text-muted small">{p.saisiPar || '—'}</td>
                        <td>
                          {courante.statut === 'en_cours' && (
                            <Button size="sm" variant="link" className="text-danger p-0" onClick={() => supprimerPrepa(String(p._id))}>✕</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}

              {courante.statut !== 'en_cours' && (
                <Alert variant="secondary" className="mt-2 mb-0">
                  Grossesse clôturée ({STATUTS[courante.statut]?.label}) le {fmtDate(courante.dateFin)}{courante.motifFin ? ` — ${courante.motifFin}` : ''}
                  {courante.statut === 'interrompue' && courante.methodeInterruption && (
                    <> — {METHODE_INTERRUPTION_LABELS[courante.methodeInterruption as MethodeInterruption] || courante.methodeInterruption}
                      {courante.termeSAInterruption != null ? ` à ${courante.termeSAInterruption} SA` : ''}</>
                  )}.
                </Alert>
              )}

              {accouchement?.statut === 'en_travail' && (
                <Alert variant="danger" className="mt-3 mb-0 d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <span>
                    <strong>Travail en cours</strong> depuis le{' '}
                    {accouchement.dateDebutTravail ? new Date(accouchement.dateDebutTravail).toLocaleString('fr-FR') : '—'}
                    {' '}— {accouchement.suiviTravail?.length || 0} relevé(s) enregistré(s).
                  </span>
                  <Button size="sm" variant="danger" href="/pages/servicesagefemme/tsagefemme/travail">
                    Suivi du travail
                  </Button>
                </Alert>
              )}

              {accouchement && accouchement.statut !== 'en_travail' && (
                <Card className="border-danger-subtle mt-3">
                  <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <h6 className="fw-bold text-danger mb-0">Dossier d'accouchement</h6>
                      <div className="d-flex gap-1">
                        <Button size="sm" variant="outline-dark"
                          onClick={() => imprimerCompteRenduAccouchement(accouchement, courante, entreprise)}>
                          <FaPrint className="me-1" />Compte rendu
                        </Button>
                        <Button size="sm" variant="outline-danger" onClick={() => setShowCertif('accouchement')}>
                          <FaFileMedical className="me-1" />Certificat d'accouchement
                        </Button>
                      </div>
                    </div>
                    <Row className="g-2 small">
                      <Col md={4}><strong>Date :</strong> {new Date(accouchement.dateAccouchement).toLocaleString('fr-FR')}</Col>
                      <Col md={4}><strong>Mode :</strong> {MODE_ACCOUCHEMENT_LABELS[accouchement.mode as ModeAccouchement] || accouchement.mode}</Col>
                      <Col md={4}><strong>Lieu :</strong> {accouchement.lieu || '—'}</Col>
                      <Col md={4}><strong>Réalisé par :</strong> {accouchement.realisePar || '—'}</Col>
                      <Col md={4}><strong>Assisté par :</strong> {accouchement.assistePar || '—'}</Col>
                      <Col md={4}><strong>Travail :</strong> {accouchement.dureeTravailMin ? `${accouchement.dureeTravailMin} min` : '—'}</Col>
                      <Col md={6}>
                        <strong>Périnée :</strong>{' '}
                        {accouchement.episiotomie ? 'Épisiotomie' : ''}
                        {accouchement.dechirure && accouchement.dechirure !== 'aucune' ? `${accouchement.episiotomie ? ' + ' : ''}Déchirure ${accouchement.dechirure}` : ''}
                        {!accouchement.episiotomie && (!accouchement.dechirure || accouchement.dechirure === 'aucune') ? 'Intact' : ''}
                        {accouchement.sutures ? ' — suturée' : ''}
                      </Col>
                      {accouchement.complications && (
                        <Col md={6}><strong>Complications :</strong> <span className="text-danger">{accouchement.complications}</span></Col>
                      )}
                    </Row>
                    {(accouchement.nouveauNes?.length || 0) > 0 && (
                      <Table striped size="sm" className="mt-2 mb-0" responsive>
                        <thead>
                          <tr><th>Nouveau-né</th><th>Sexe</th><th>Poids</th><th>Taille</th><th>APGAR</th><th>État</th></tr>
                        </thead>
                        <tbody>
                          {accouchement.nouveauNes.map((nn: any, i: number) => (
                            <tr key={i}>
                              <td>
                                {nn.Patient ? (
                                  <span><FaLink className="me-1 text-primary" />{nn.Patient.Prenoms} ({nn.Patient.Code_dossier})</span>
                                ) : '—'}
                              </td>
                              <td>{nn.sexe}</td>
                              <td>{nn.poids ? `${nn.poids} g` : '—'}</td>
                              <td>{nn.taille ? `${nn.taille} cm` : '—'}</td>
                              <td>
                                {[nn.apgar1, nn.apgar5, nn.apgar10].some((a) => a != null)
                                  ? `${nn.apgar1 ?? '—'}/${nn.apgar5 ?? '—'}/${nn.apgar10 ?? '—'}`
                                  : '—'}
                              </td>
                              <td>{ETAT_NOUVEAU_NE_LABELS[nn.etat as EtatNouveauNe] || nn.etat}</td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </Card.Body>
                </Card>
              )}
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          {courante && (
            <>
              <Button variant="outline-dark" onClick={() => imprimerCarnetGrossesse(courante, entreprise)}>
                <FaPrint className="me-1" />Imprimer le carnet
              </Button>
              {courante.statut === 'en_cours' && (
                <Button variant="outline-danger" onClick={() => setShowCertif('grossesse')}>
                  <FaFileMedical className="me-1" />Certificat de grossesse
                </Button>
              )}
            </>
          )}
          {courante?.statut === 'en_cours' && !accouchement && (
            <Button variant="outline-danger" disabled={saving} onClick={debuterTravail}>
              {saving ? <Spinner size="sm" animation="border" /> : 'Débuter le travail'}
            </Button>
          )}
          {courante?.statut === 'en_cours' && accouchement?.statut === 'en_travail' && (
            <Button variant="outline-danger" href="/pages/servicesagefemme/tsagefemme/travail">
              Suivi du travail
            </Button>
          )}
          {courante?.statut === 'en_cours' && (
            <Button variant="outline-danger" onClick={() => { setCloture({ statut: 'accouchee', motifFin: '', methodeInterruption: 'medicamenteuse', termeSAInterruption: '' }); setShowCloture(true); }}>
              Clôturer la grossesse
            </Button>
          )}
          <Button variant="secondary" onClick={() => setShowDetail(false)}>Fermer</Button>
        </Modal.Footer>
      </Modal>

      {/* ── Nouvelle visite prénatale ──────────────────────── */}
      <Modal show={showVisite} onHide={() => setShowVisite(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>Consultation prénatale</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row className="g-3">
            <Col md={4}>
              <Form.Label className="fw-semibold">Date *</Form.Label>
              <Form.Control type="date" value={visite.date} onChange={(e) => setVisite((v) => ({ ...v, date: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Terme (SA)</Form.Label>
              <Form.Control type="number" min={0} max={45} value={visite.termeSA}
                onChange={(e) => setVisite((v) => ({ ...v, termeSA: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Poids (kg)</Form.Label>
              <Form.Control type="number" min={0} step="0.1" value={visite.poids}
                onChange={(e) => setVisite((v) => ({ ...v, poids: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Tension artérielle</Form.Label>
              <Form.Control placeholder="12/8" value={visite.tensionArterielle}
                onChange={(e) => setVisite((v) => ({ ...v, tensionArterielle: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Hauteur utérine (cm)</Form.Label>
              <Form.Control type="number" min={0} value={visite.hauteurUterine}
                onChange={(e) => setVisite((v) => ({ ...v, hauteurUterine: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">RCF (bpm)</Form.Label>
              <Form.Control type="number" min={0} max={300} placeholder="120–160 normal" value={visite.rcf}
                onChange={(e) => setVisite((v) => ({ ...v, rcf: e.target.value }))} />
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Mouvements fœtaux</Form.Label>
              <Form.Select value={visite.maf} onChange={(e) => setVisite((v) => ({ ...v, maf: e.target.value }))}>
                {MAF.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Form.Select>
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Présentation</Form.Label>
              <Form.Select value={visite.presentation} onChange={(e) => setVisite((v) => ({ ...v, presentation: e.target.value }))}>
                {PRESENTATIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </Form.Select>
            </Col>
            <Col md={4}>
              <Form.Label className="fw-semibold">Albuminurie</Form.Label>
              <Form.Control placeholder="+, ++, tr..." value={visite.albuminurie}
                onChange={(e) => setVisite((v) => ({ ...v, albuminurie: e.target.value }))} />
            </Col>
            <Col md={12}>
              <Form.Check type="checkbox" label="Œdèmes" checked={visite.oedemes}
                onChange={(e) => setVisite((v) => ({ ...v, oedemes: e.target.checked }))} />
            </Col>
            <Col md={12}>
              <Form.Label className="fw-semibold">Notes</Form.Label>
              <Form.Control as="textarea" rows={2} placeholder="Examen, conseils, orientation vers un médecin si pathologie..."
                value={visite.notes} onChange={(e) => setVisite((v) => ({ ...v, notes: e.target.value }))} />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowVisite(false)}>Annuler</Button>
          <Button variant="danger" disabled={!visite.date || saving} onClick={ajouterVisite}>
            {saving ? <Spinner size="sm" animation="border" /> : 'Enregistrer la visite'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ── Séance de préparation à la naissance ───────────── */}
      <Modal show={showPrepa} onHide={() => setShowPrepa(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Séance de préparation à la naissance</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row className="g-3">
            <Col md={6}>
              <Form.Label className="fw-semibold">Date *</Form.Label>
              <Form.Control type="date" value={prepa.date}
                onChange={(e) => setPrepa((p) => ({ ...p, date: e.target.value }))} />
            </Col>
            <Col md={6}>
              <Form.Label className="fw-semibold">Durée (min)</Form.Label>
              <Form.Control type="number" min={0} max={600} placeholder="45" value={prepa.dureeMin}
                onChange={(e) => setPrepa((p) => ({ ...p, dureeMin: e.target.value }))} />
            </Col>
            <Col md={12}>
              <Form.Label className="fw-semibold">Thème</Form.Label>
              <Form.Select value={prepa.theme}
                onChange={(e) => setPrepa((p) => ({ ...p, theme: e.target.value }))}>
                {THEMES_PREPARATION.map((t) => (
                  <option key={t} value={t}>{THEME_PREPARATION_LABELS[t]}</option>
                ))}
              </Form.Select>
            </Col>
            <Col md={12}>
              <Form.Label className="fw-semibold">Notes</Form.Label>
              <Form.Control as="textarea" rows={2} placeholder="Contenu, questions, présence du co-parent..."
                value={prepa.notes} onChange={(e) => setPrepa((p) => ({ ...p, notes: e.target.value }))} />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowPrepa(false)}>Annuler</Button>
          <Button variant="danger" disabled={!prepa.date || saving} onClick={ajouterPrepa}>
            {saving ? <Spinner size="sm" animation="border" /> : 'Enregistrer la séance'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ── Clôture ────────────────────────────────────────── */}
      <Modal show={showCloture} onHide={() => setShowCloture(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Clôturer la grossesse</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Label className="fw-semibold">Issue</Form.Label>
          <Form.Select value={cloture.statut} onChange={(e) => setCloture((c) => ({ ...c, statut: e.target.value }))}>
            <option value="accouchee">Accouchement</option>
            <option value="interrompue">Interruption / fausse couche</option>
          </Form.Select>
          {cloture.statut === 'accouchee' && (
            <Alert variant="info" className="mt-3 mb-0 small">
              Le dossier d'accouchement (mode, nouveau-né, complications) sera demandé à l'étape suivante.
            </Alert>
          )}
          {cloture.statut === 'interrompue' && (
            <Row className="g-2 mt-1">
              <Col md={7}>
                <Form.Label className="fw-semibold">Méthode</Form.Label>
                <Form.Select value={cloture.methodeInterruption}
                  onChange={(e) => setCloture((c) => ({ ...c, methodeInterruption: e.target.value }))}>
                  {METHODES_INTERRUPTION.map((m) => (
                    <option key={m} value={m}>{METHODE_INTERRUPTION_LABELS[m]}</option>
                  ))}
                </Form.Select>
              </Col>
              <Col md={5}>
                <Form.Label className="fw-semibold">Terme (SA)</Form.Label>
                <Form.Control type="number" min={0} max={45} value={cloture.termeSAInterruption}
                  onChange={(e) => setCloture((c) => ({ ...c, termeSAInterruption: e.target.value }))} />
              </Col>
            </Row>
          )}
          <Form.Label className="fw-semibold mt-3">Précisions</Form.Label>
          <Form.Control as="textarea" rows={2} placeholder="Date et mode d'accouchement, transfert, motif..."
            value={cloture.motifFin} onChange={(e) => setCloture((c) => ({ ...c, motifFin: e.target.value }))} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowCloture(false)}>Annuler</Button>
          <Button variant="danger" disabled={saving} onClick={cloturerGrossesse}>
            {saving ? <Spinner size="sm" animation="border" /> : cloture.statut === 'accouchee' ? 'Continuer' : 'Clôturer'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ── Accouchement (clôture de grossesse) ────────────── */}
      <AccouchementModal
        show={showAccouchement}
        onHide={() => setShowAccouchement(false)}
        grossesse={courante}
        accouchement={accouchement?.statut === 'en_travail' ? accouchement : undefined}
        utilisateur={utilisateur}
        onCreated={async (acc, patientsCrees) => {
          setAccouchement(acc);
          setShowAccouchement(false);
          if (courante?._id) {
            const res = await fetch(`/api/grossesses/${courante._id}`);
            if (res.ok) setCourante(await res.json());
          }
          charger();
        }}
      />

      {/* ── Certificats (grossesse / accouchement) ─────────── */}
      {courante && (
        <CertificatMedicalModal
          show={showCertif !== null}
          onHide={() => setShowCertif(null)}
          patientId={String(courante.Patient?._id || courante.Patient || '')}
          patientNom={courante.Patient?.Nom || ''}
          patientPrenoms={courante.Patient?.Prenoms || ''}
          typeInitial={showCertif === 'accouchement' ? 'accouchement' : 'grossesse'}
          corpsInitial={showCertif === 'accouchement' ? corpsCertificatAccouchement() : `certifie que la personne susnommée est en état de grossesse. Date présumée de l'accouchement (DPA) : ${courante.DPA ? new Date(courante.DPA).toLocaleDateString('fr-FR') : '___'}. Terme actuel : ${courante.DDR ? termeSA(new Date(courante.DDR)) : '___'} SA.`}
          grossesseId={String(courante._id)}
          accouchementId={showCertif === 'accouchement' ? String(accouchement?._id || '') : undefined}
        />
      )}
    </Container>
  );
}
