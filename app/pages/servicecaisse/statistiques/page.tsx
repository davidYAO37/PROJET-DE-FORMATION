"use client";

import { useEffect, useState } from 'react';
import { Card, Col, Container, Form, Row, Spinner, Button, Modal, Table, Badge, ProgressBar } from 'react-bootstrap';
import { generatePrintHeader, generatePrintFooter, createPrintWindow } from '@/utils/printRecu';
import { useEntreprise } from '@/hooks/useEntreprise';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as ReTooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';

interface ModePaiementItem {
  label: string;
  value: number;
  color: string;
}

interface CaissiereItem {
  nom: string;
  nb: number;
  montant: number;
}

interface JourItem {
  jour: string;
  encaisse: number;
  nb: number;
}

interface MoisItem {
  mois: string;
  encaisse: number;
  facture: number;
}

interface PrestationItem {
  nom: string;
  nb: number;
  montant: number;
}

interface NatureItem {
  label: string;
  nb: number;
  montant: number;
  paye?: number;
  color: string;
}

interface BucketItem {
  label: string;
  montant: number;
  nb: number;
}

interface Totals {
  encaisse: number;
  encaisseJour: number;
  nbEncaissements: number;
  nbEncaissementsJour: number;
  panierMoyen: number;
  facture: number;
  nbFactures: number;
  payeSurPeriode: number;
  tauxRecouvrement: number;
  resteARecouvrer: number;
  nbCreances: number;
  remises: number;
  annulations: number;
  montantAnnule: number;
  sessions: number;
  sessionsAvecEcart: number;
  ecartCaisse: number;
}

interface DetailLists {
  creances: any[];
  annulations: any[];
  sessions: any[];
}

interface StatsData {
  totals: Totals;
  parModePaiement: ModePaiementItem[];
  factureParNature: NatureItem[];
  encaisseParNature: NatureItem[];
  parCaissiere: CaissiereItem[];
  parJour: JourItem[];
  parMois: MoisItem[];
  topPrestations: PrestationItem[];
  creances: { buckets: BucketItem[]; details: any[] };
  annulationsParType: { label: string; value: number }[];
  details: DetailLists;
}

interface ColumnDef {
  key: string;
  label: string;
}

const initialStats: StatsData = {
  totals: {
    encaisse: 0,
    encaisseJour: 0,
    nbEncaissements: 0,
    nbEncaissementsJour: 0,
    panierMoyen: 0,
    facture: 0,
    nbFactures: 0,
    payeSurPeriode: 0,
    tauxRecouvrement: 0,
    resteARecouvrer: 0,
    nbCreances: 0,
    remises: 0,
    annulations: 0,
    montantAnnule: 0,
    sessions: 0,
    sessionsAvecEcart: 0,
    ecartCaisse: 0,
  },
  parModePaiement: [],
  factureParNature: [],
  encaisseParNature: [],
  parCaissiere: [],
  parJour: [],
  parMois: [],
  topPrestations: [],
  creances: { buckets: [], details: [] },
  annulationsParType: [],
  details: { creances: [], annulations: [], sessions: [] },
};

const fcfa = (v: number) => `${Math.round(v).toLocaleString('fr-FR')} FCFA`;

const fmtDate = (v: any) => (v ? new Date(v).toLocaleDateString('fr-FR') : '-');
const fmtDateTime = (v: any) => (v ? new Date(v).toLocaleString('fr-FR') : '-');

const creanceColumns: ColumnDef[] = [
  { key: 'code', label: 'N° Prestation' },
  { key: 'patient', label: 'Patient' },
  { key: 'designation', label: 'Désignation' },
  { key: 'montant', label: 'Reste à payer' },
  { key: 'jours', label: 'Ancienneté (j)' },
  { key: 'type', label: 'Type' },
];

const annulationColumns: ColumnDef[] = [
  { key: 'patient', label: 'Patient' },
  { key: 'designation', label: 'Désignation' },
  { key: 'montant', label: 'Montant' },
  { key: 'type', label: 'Type' },
  { key: 'annulePar', label: 'Annulé par' },
  { key: 'motif', label: 'Motif' },
  { key: 'date', label: 'Date' },
];

const sessionColumns: ColumnDef[] = [
  { key: 'caissiere', label: 'Caissière' },
  { key: 'ouverture', label: 'Ouverture' },
  { key: 'fermeture', label: 'Fermeture' },
  { key: 'statut', label: 'Statut' },
  { key: 'totalEncaisse', label: 'Total encaissé' },
  { key: 'compte', label: 'Compté espèces' },
  { key: 'ecart', label: 'Écart' },
];

const caissiereColumns: ColumnDef[] = [
  { key: 'nom', label: 'Caissière' },
  { key: 'nb', label: 'Nb encaissements' },
  { key: 'montant', label: 'Montant encaissé' },
];

const prestationColumns: ColumnDef[] = [
  { key: 'nom', label: 'Prestation' },
  { key: 'nb', label: 'Nb encaissements' },
  { key: 'montant', label: 'Montant encaissé' },
];

const natureColumns: ColumnDef[] = [
  { key: 'label', label: 'Nature' },
  { key: 'nb', label: 'Nb' },
  { key: 'montant', label: 'Montant' },
  { key: 'paye', label: 'Déjà réglé' },
];

export default function StatistiquesCaissePage() {
  const [data, setData] = useState<StatsData>(initialStats);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [showDetail, setShowDetail] = useState(false);
  const [detailTitle, setDetailTitle] = useState('');
  const [detailItems, setDetailItems] = useState<any[]>([]);
  const [detailColumns, setDetailColumns] = useState<ColumnDef[]>([]);
  const { entreprise } = useEntreprise();

  const fetchStats = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (dateDebut) params.append('dateDebut', dateDebut);
      if (dateFin) params.append('dateFin', dateFin);

      const res = await fetch(`/api/caisse/statistiques?${params.toString()}`);
      if (!res.ok) throw new Error('Erreur lors du chargement des statistiques');
      const json = await res.json();
      setData({ ...initialStats, ...json } as StatsData);
    } catch (err: any) {
      setError(err.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [dateDebut, dateFin]);

  const openDetail = (title: string, items: any[], columns: ColumnDef[], formatters?: Record<string, (v: any) => any>) => {
    const formatted = (items || []).map((item) => {
      const copy = { ...item };
      if (formatters) {
        for (const [key, fn] of Object.entries(formatters)) copy[key] = fn(copy[key]);
      }
      return copy;
    });
    setDetailTitle(title);
    setDetailItems(formatted);
    setDetailColumns(columns);
    setShowDetail(true);
  };

  const handleKpiDetail = (label: string) => {
    switch (label) {
      case 'Reste à recouvrer':
      case 'Créances':
        openDetail('Créances (reste à recouvrer)', data.details.creances, creanceColumns, { montant: fcfa });
        break;
      case 'Annulations':
      case 'Montant annulé':
        openDetail('Annulations de la période', data.details.annulations, annulationColumns, { montant: fcfa, date: fmtDateTime });
        break;
      case 'Sessions de caisse':
      case 'Écart de caisse':
        openDetail('Sessions de caisse', data.details.sessions, sessionColumns, {
          ouverture: fmtDateTime,
          fermeture: fmtDateTime,
          totalEncaisse: fcfa,
          compte: (v) => (v == null ? '-' : fcfa(v)),
          ecart: fcfa,
        });
        break;
      case 'Caissières':
        openDetail('Encaissements par caissière', data.parCaissiere, caissiereColumns, { montant: fcfa });
        break;
      case 'Top prestations':
        openDetail('Top prestations encaissées', data.topPrestations, prestationColumns, { montant: fcfa });
        break;
      default:
        break;
    }
  };

  const handlePrintDetails = () => {
    const headerHTML = generatePrintHeader(entreprise);
    const footerHTML = generatePrintFooter(entreprise);

    const rows = detailItems.map((item) => `
      <tr>
        ${detailColumns.map((col) => `<td>${item[col.key] ?? '-'}</td>`).join('')}
      </tr>
    `).join('');

    const headers = detailColumns.map((col) => `<th>${col.label}</th>`).join('');

    const contentHTML = `
      <div class="sub-header">${detailTitle.toUpperCase()}</div>
      <table>
        <thead>
          <tr>${headers}</tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="text-center mt-4">
        <span class="fw-bold">Merci pour votre confiance</span><br/>
        <small>Imprimé le ${new Date().toLocaleString('fr-FR')}</small>
      </div>
    `;

    createPrintWindow(detailTitle, headerHTML, contentHTML, footerHTML);
  };

  const kpiCards = [
    { label: 'Encaissé (période)', value: data.totals.encaisse, icon: 'bi-cash-stack', color: 'success', formatter: fcfa },
    { label: 'Encaissé aujourd\'hui', value: data.totals.encaisseJour, icon: 'bi-calendar-check', color: 'info', formatter: fcfa, sub: `${data.totals.nbEncaissementsJour} encaissement(s)` },
    { label: 'Nb encaissements', value: data.totals.nbEncaissements, icon: 'bi-receipt', color: 'primary' },
    { label: 'Panier moyen encaissé', value: data.totals.panierMoyen, icon: 'bi-basket', color: 'secondary', formatter: fcfa },
    { label: 'Montant facturé', value: data.totals.facture, icon: 'bi-file-earmark-text', color: 'primary', formatter: fcfa, sub: `${data.totals.nbFactures} facture(s)` },
    { label: 'Taux de recouvrement', value: data.totals.tauxRecouvrement, icon: 'bi-percent', color: data.totals.tauxRecouvrement >= 95 ? 'success' : data.totals.tauxRecouvrement >= 80 ? 'warning' : 'danger', formatter: (v: number) => `${v} %`, sub: 'Part réglée des factures de la période' },
    { label: 'Reste à recouvrer', value: data.totals.resteARecouvrer, icon: 'bi-hourglass-split', color: 'danger', formatter: fcfa, sub: `${data.totals.nbCreances} créance(s)` },
    { label: 'Remises accordées', value: data.totals.remises, icon: 'bi-tag', color: 'warning', formatter: fcfa },
    { label: 'Annulations', value: data.totals.annulations, icon: 'bi-x-octagon', color: 'danger', sub: `${fcfa(data.totals.montantAnnule)} annulés` },
    { label: 'Sessions de caisse', value: data.totals.sessions, icon: 'bi-cash-register', color: 'info', sub: `${data.totals.sessionsAvecEcart} avec écart` },
    { label: 'Écart de caisse', value: data.totals.ecartCaisse, icon: 'bi-scale', color: data.totals.ecartCaisse === 0 ? 'success' : 'danger', formatter: fcfa },
  ];

  const formatValue = (kpi: any) => kpi.formatter ? kpi.formatter(kpi.value) : kpi.value.toLocaleString('fr-FR');

  // Une ligne par type d'acte facturé dans la période : montant facturé,
  // part déjà réglée et total encaissé sur cette nature (versements de la période).
  const encaisseParNatureMap = new Map(data.encaisseParNature.map((n) => [n.label, n.montant]));
  const natureComparee = data.factureParNature.map((n) => ({
    ...n,
    encaisse: encaisseParNatureMap.get(n.label) || 0,
  }));

  const detailLabels = new Set(['Reste à recouvrer', 'Annulations', 'Sessions de caisse', 'Écart de caisse']);

  return (
    <Container fluid className="py-3">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h3 className="fw-bold text-primary m-0">
          <i className="bi bi-bar-chart-line me-2"></i>
          Statistiques Caisse
        </h3>
      </div>

      <Card className="border-0 shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={4}>
              <Form.Label>Date début</Form.Label>
              <Form.Control type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
            </Col>
            <Col md={4}>
              <Form.Label>Date fin</Form.Label>
              <Form.Control type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
            </Col>
            <Col md={4}>
              <button className="btn btn-primary w-100" onClick={fetchStats} disabled={loading}>
                {loading ? <Spinner animation="border" size="sm" /> : <><i className="bi bi-arrow-clockwise me-2"></i>Actualiser</>}
              </button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {error && <div className="alert alert-danger">{error}</div>}

      <Row className="g-3 mb-4">
        {kpiCards.map((kpi, idx) => (
          <Col key={idx} xs={12} sm={6} md={4} lg={3}>
            <Card className={`border-0 shadow-sm h-100 border-start border-4 border-${kpi.color}`}>
              <Card.Body className="d-flex align-items-center p-3">
                <div className={`bg-${kpi.color} bg-opacity-10 text-${kpi.color} rounded-3 p-3 me-3 flex-shrink-0`}>
                  <i className={`bi ${kpi.icon} fs-4`}></i>
                </div>
                <div className="flex-grow-1 min-w-0">
                  <h5 className={`fw-bold text-${kpi.color} mb-0 text-truncate`}>{formatValue(kpi)}</h5>
                  <small className="text-muted text-truncate d-block">{kpi.label}</small>
                  {kpi.sub && <small className="text-muted d-block text-truncate" style={{ fontSize: '0.72rem' }}>{kpi.sub}</small>}
                </div>
                {detailLabels.has(kpi.label) && (
                  <button
                    className="btn btn-link btn-sm text-decoration-none p-0 ms-2 flex-shrink-0"
                    title="Voir les détails"
                    onClick={() => handleKpiDetail(kpi.label)}
                  >
                    <i className="bi bi-box-arrow-up-right"></i>
                  </button>
                )}
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>

      <Card className="border-0 shadow-sm mb-4">
        <Card.Header className="bg-white border-bottom-0 pt-3">
          <h6 className="fw-bold">
            Taux de recouvrement de la période
            <small className="text-muted fw-normal ms-2">référence sectorielle : ≥ 95 % (cycle de revenus)</small>
          </h6>
        </Card.Header>
        <Card.Body>
          <ProgressBar
            now={Math.min(100, data.totals.tauxRecouvrement)}
            variant={data.totals.tauxRecouvrement >= 95 ? 'success' : data.totals.tauxRecouvrement >= 80 ? 'warning' : 'danger'}
            label={`${data.totals.tauxRecouvrement} %`}
            style={{ height: '28px', fontSize: '0.95rem' }}
          />
          <div className="d-flex justify-content-between mt-2">
            <small className="text-muted">Réglé : {fcfa(data.totals.payeSurPeriode)}</small>
            <small className="text-muted">Facturé : {fcfa(data.totals.facture)}</small>
          </div>
        </Card.Body>
      </Card>

      <Row className="g-4 mb-4">
        <Col>
          <Card className="border-0 shadow-sm overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Types d'actes facturés sur la période — facturé vs encaissé</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={Math.max(260, data.factureParNature.length * 52)}>
                <BarChart data={natureComparee} layout="vertical" margin={{ left: 20, right: 30, top: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <YAxis dataKey="label" type="category" width={140} tick={{ fontSize: 11 }} tickFormatter={(value: string) => value.length > 20 ? `${value.substring(0, 20)}...` : value} />
                  <ReTooltip formatter={(v: any, name: any) => (name === 'Nb factures' ? v : fcfa(Number(v)))} />
                  <Legend />
                  <Bar dataKey="montant" name="Facturé" fill="#0d6efd" onClick={(e: any) => e && openDetail(`Nature : ${e.label}`, data.factureParNature.filter((n) => n.label === e.label), natureColumns, { montant: fcfa, paye: (v) => (v == null ? '-' : fcfa(v)) })} />
                  <Bar dataKey="encaisse" name="Encaissé" fill="#20c997" />
                  <Bar dataKey="paye" name="Déjà réglé" fill="#198754" />
                </BarChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Row className="g-4 mb-4">
        <Col lg={4}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Encaissements par mode de paiement</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={data.parModePaiement.filter((s) => s.value > 0)}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label
                  >
                    {data.parModePaiement.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <ReTooltip formatter={(v: any) => fcfa(Number(v))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={8}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Encaissé vs facturé (par mois)</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data.parMois} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="mois" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <ReTooltip formatter={(v: any) => fcfa(Number(v))} />
                  <Legend />
                  <Line type="monotone" dataKey="encaisse" name="Encaissé" stroke="#198754" strokeWidth={2} />
                  <Line type="monotone" dataKey="facture" name="Facturé" stroke="#0d6efd" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Row className="g-4 mb-4">
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Encaissements par caissière</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.parCaissiere} layout="vertical" margin={{ left: 20, right: 20, top: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <YAxis dataKey="nom" type="category" width={120} tick={{ fontSize: 11 }} tickFormatter={(value: string) => value.length > 16 ? `${value.substring(0, 16)}...` : value} />
                  <ReTooltip formatter={(v: any, name: any) => (name === 'Montant' ? fcfa(Number(v)) : v)} />
                  <Legend />
                  <Bar dataKey="montant" name="Montant" fill="#198754" onClick={(e: any) => e && openDetail(`Caissière : ${e.nom}`, data.parCaissiere.filter((c) => c.nom === e.nom), caissiereColumns, { montant: fcfa })} />
                </BarChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">
                Créances par ancienneté
                <Badge bg="danger" className="ms-2">{fcfa(data.totals.resteARecouvrer)}</Badge>
              </h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.creances.buckets} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <ReTooltip formatter={(v: any, name: any) => (name === 'Montant' ? fcfa(Number(v)) : v)} />
                  <Legend />
                  <Bar dataKey="montant" name="Montant" fill="#dc3545" onClick={() => openDetail('Créances (reste à recouvrer)', data.details.creances, creanceColumns, { montant: fcfa })} />
                  <Bar dataKey="nb" name="Nb créances" fill="#fd7e14" />
                </BarChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Row className="g-4 mb-4">
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Top prestations encaissées</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.topPrestations} layout="vertical" margin={{ left: 20, right: 20, top: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <YAxis dataKey="nom" type="category" width={140} tick={{ fontSize: 11 }} tickFormatter={(value: string) => value.length > 20 ? `${value.substring(0, 20)}...` : value} />
                  <ReTooltip formatter={(v: any) => fcfa(Number(v))} />
                  <Bar dataKey="montant" name="Montant" fill="#0d6efd" onClick={(e: any) => e && openDetail(`Prestation : ${e.nom}`, data.topPrestations.filter((p) => p.nom === e.nom), prestationColumns, { montant: fcfa })} />
                </BarChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold">Encaissements par jour</h6>
            </Card.Header>
            <Card.Body>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.parJour} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="jour" tick={{ fontSize: 11 }} angle={-35} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`} />
                  <ReTooltip formatter={(v: any, name: any) => (name === 'Encaissé' ? fcfa(Number(v)) : v)} />
                  <Legend />
                  <Bar dataKey="encaisse" name="Encaissé" fill="#198754" />
                  <Bar dataKey="nb" name="Nb encaissements" fill="#0dcaf0" />
                </BarChart>
              </ResponsiveContainer>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Modal show={showDetail} onHide={() => setShowDetail(false)} size="xl" fullscreen="lg-down" backdrop="static" keyboard={false}>
        <Modal.Header closeButton>
          <Modal.Title><i className="bi bi-list-check me-2"></i>{detailTitle}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailItems.length === 0 ? (
            <div className="text-center text-muted py-5">Aucun élément trouvé.</div>
          ) : (
            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <Table striped bordered hover responsive size="sm">
                <thead className="table-primary">
                  <tr>
                    <th>#</th>
                    {detailColumns.map((col) => (
                      <th key={col.key}>{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detailItems.map((item, idx) => (
                    <tr key={item._id || idx}>
                      <td>{idx + 1}</td>
                      {detailColumns.map((col) => (
                        <td key={col.key}>{item[col.key] ?? '-'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={handlePrintDetails} disabled={detailItems.length === 0}>
            <i className="bi bi-printer me-2"></i>Imprimer
          </Button>
          <Button variant="secondary" onClick={() => setShowDetail(false)}>Fermer</Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}
