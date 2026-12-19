'use client';

import { useEffect, useState } from 'react';
import { Card, Col, Container, Form, Row, Spinner, Table } from 'react-bootstrap';
import { generatePrintHeader, generatePrintFooter, createPrintWindow } from '@/utils/printRecu';
import { useEntreprise } from '@/hooks/useEntreprise';
import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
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
  CartesianGrid
} from 'recharts';

interface PieItem { label: string; value: number; color?: string }
interface MoisItem { mois: string; devis: number; actes: number; ca: number; encaisse: number }
interface NomItem { nom: string; actes: number; montant: number }

interface StatsData {
  totals: {
    odontogrammes: number;
    odontogrammesCrees: number;
    patientsSuivis: number;
    devis: number;
    devisFactures: number;
    montantDevisEmis: number;
    montantDevisAccepte: number;
    montantDevisRealise: number;
    tauxAcceptation: number;
    actesFactures: number;
    caFacture: number;
    actesPayes: number;
    caEncaisse: number;
  };
  indicateurs: {
    devisFactureTaux: number;
    panierMoyenActe: number;
    cariesMoyennesParPatient: number;
    tauxOdontoAvecCarie: number;
    encaissementTaux: number;
  };
  parStatutPlan: PieItem[];
  etatsDents: PieItem[];
  dentsLesPlusTouchees: { label: string; value: number }[];
  parMois: MoisItem[];
  topActesDevis: NomItem[];
  topActesFactures: NomItem[];
  parMedecin: NomItem[];
}

const emptyStats: StatsData = {
  totals: {
    odontogrammes: 0, odontogrammesCrees: 0, patientsSuivis: 0,
    devis: 0, devisFactures: 0, montantDevisEmis: 0, montantDevisAccepte: 0,
    montantDevisRealise: 0, tauxAcceptation: 0, actesFactures: 0,
    caFacture: 0, actesPayes: 0, caEncaisse: 0
  },
  indicateurs: {
    devisFactureTaux: 0, panierMoyenActe: 0, cariesMoyennesParPatient: 0,
    tauxOdontoAvecCarie: 0, encaissementTaux: 0
  },
  parStatutPlan: [], etatsDents: [], dentsLesPlusTouchees: [], parMois: [],
  topActesDevis: [], topActesFactures: [], parMedecin: []
};

const fmt = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} F`;

function PieCard({ titre, items, height = 260 }: { titre: string; items: PieItem[]; height?: number }) {
  const nonVides = items.filter((i) => i.value > 0);
  return (
    <Card className="border-0 shadow-sm h-100 overflow-hidden">
      <Card.Header className="bg-white border-bottom-0 pt-3">
        <h6 className="fw-bold mb-0">{titre}</h6>
      </Card.Header>
      <Card.Body>
        {nonVides.length === 0 ? (
          <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
        ) : (
          <ResponsiveContainer width="100%" height={height}>
            <PieChart>
              <Pie data={nonVides} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={85} label>
                {nonVides.map((entry, index) => (
                  <Cell key={index} fill={entry.color || '#6c757d'} />
                ))}
              </Pie>
              <ReTooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )}
      </Card.Body>
    </Card>
  );
}

function TableCard({ titre, items, colLabel }: { titre: string; items: NomItem[]; colLabel: string }) {
  return (
    <Card className="border-0 shadow-sm h-100 overflow-hidden">
      <Card.Header className="bg-white border-bottom-0 pt-3">
        <h6 className="fw-bold mb-0">{titre}</h6>
      </Card.Header>
      <Card.Body className="p-0">
        <Table hover className="mb-0" size="sm">
          <thead className="table-light">
            <tr>
              <th className="ps-3">{colLabel}</th>
              <th className="text-center">Actes</th>
              <th className="text-end pe-3">Montant</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={3} className="text-center text-muted py-4">Aucune donnée</td></tr>
            ) : items.map((it, i) => (
              <tr key={i}>
                <td className="ps-3">{it.nom}</td>
                <td className="text-center">{it.actes}</td>
                <td className="text-end pe-3 fw-bold">{fmt(it.montant)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card.Body>
    </Card>
  );
}

export default function StatistiquesDentairePage() {
  const [data, setData] = useState<StatsData>(emptyStats);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');

  const { entreprise } = useEntreprise();

  const fetchStats = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (dateDebut) params.append('dateDebut', dateDebut);
      if (dateFin) params.append('dateFin', dateFin);
      const res = await fetch(`/api/dentaire/statistiques?${params.toString()}`);
      if (!res.ok) throw new Error('Erreur lors du chargement des statistiques');
      setData(await res.json());
    } catch (err: any) {
      setError(err.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [dateDebut, dateFin]);

  const t = data.totals;
  const ind = data.indicateurs;

  const kpis = [
    { label: 'Patients suivis', value: t.patientsSuivis, icon: 'bi-person-hearts', color: 'primary' },
    { label: 'Devis créés', value: t.devis, icon: 'bi-file-earmark-text-fill', color: 'info' },
    { label: 'Devis facturés', value: t.devisFactures, icon: 'bi-receipt', color: 'success' },
    { label: 'Taux d\'acceptation', value: `${t.tauxAcceptation} %`, icon: 'bi-hand-thumbs-up-fill', color: 'warning' },
    { label: 'Montant devis émis', value: fmt(t.montantDevisEmis), icon: 'bi-cash-stack', color: 'secondary' },
    { label: 'CA facturé', value: fmt(t.caFacture), icon: 'bi-graph-up-arrow', color: 'success' },
    { label: 'CA encaissé', value: fmt(t.caEncaisse), icon: 'bi-wallet2', color: 'primary' },
    { label: 'Actes facturés', value: t.actesFactures, icon: 'bi-clipboard2-pulse-fill', color: 'info' },
  ];

  const indicateurs = [
    { label: 'Devis → facturation', value: `${ind.devisFactureTaux} %`, icon: 'bi-arrow-right-circle-fill', color: '#0d6efd' },
    { label: 'Panier moyen / acte', value: fmt(ind.panierMoyenActe), icon: 'bi-basket-fill', color: '#6f42c1' },
    { label: 'Taux d\'encaissement', value: `${ind.encaissementTaux} %`, icon: 'bi-cash-coin', color: '#20c997' },
    { label: 'Caries moy. / patient', value: String(ind.cariesMoyennesParPatient), icon: 'bi-activity', color: '#dc3545' },
    { label: 'Odonto avec carie', value: `${ind.tauxOdontoAvecCarie} %`, icon: 'bi-exclamation-circle-fill', color: '#fd7e14' },
  ];

  const imprimer = () => {
    const lignesMois = data.parMois
      .map((m) => `<tr><td>${m.mois}</td><td style="text-align:center">${m.devis}</td><td style="text-align:center">${m.actes}</td><td style="text-align:right">${fmt(m.ca)}</td><td style="text-align:right">${fmt(m.encaisse)}</td></tr>`)
      .join('');
    const lignesActes = data.topActesFactures
      .map((a) => `<tr><td>${a.nom}</td><td style="text-align:center">${a.actes}</td><td style="text-align:right">${fmt(a.montant)}</td></tr>`)
      .join('');
    const lignesDevis = data.topActesDevis
      .map((a) => `<tr><td>${a.nom}</td><td style="text-align:center">${a.actes}</td><td style="text-align:right">${fmt(a.montant)}</td></tr>`)
      .join('');
    const lignesMed = data.parMedecin
      .map((m) => `<tr><td>${m.nom}</td><td style="text-align:center">${m.actes}</td><td style="text-align:right">${fmt(m.montant)}</td></tr>`)
      .join('');

    const contenu = `
      <h3 style="text-align:center;margin:10px 0">Statistiques Cabinet dentaire</h3>
      <p style="text-align:center;color:#666">Période : ${dateDebut || 'début année'} → ${dateFin || 'aujourd\'hui'}</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:12px">
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">Patients suivis</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.patientsSuivis}</td>
            <td style="padding:6px;border:1px solid #ddd">Devis créés / facturés</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.devis} / ${t.devisFactures}</td></tr>
        <tr><td style="padding:6px;border:1px solid #ddd">Montant devis émis</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(t.montantDevisEmis)}</td>
            <td style="padding:6px;border:1px solid #ddd">Taux d'acceptation</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.tauxAcceptation} %</td></tr>
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">CA facturé</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(t.caFacture)}</td>
            <td style="padding:6px;border:1px solid #ddd">CA encaissé (${ind.encaissementTaux} %)</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(t.caEncaisse)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #ddd">Actes facturés / payés</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.actesFactures} / ${t.actesPayes}</td>
            <td style="padding:6px;border:1px solid #ddd">Panier moyen / acte</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(ind.panierMoyenActe)}</td></tr>
      </table>
      <h4>Activité par mois</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Mois</th><th style="padding:4px;border:1px solid #ddd">Devis</th><th style="padding:4px;border:1px solid #ddd">Actes</th><th style="padding:4px;border:1px solid #ddd">CA facturé</th><th style="padding:4px;border:1px solid #ddd">CA encaissé</th></tr>
        ${lignesMois}
      </table>
      ${lignesActes ? `<h4>Top actes facturés</h4><table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Acte</th><th style="padding:4px;border:1px solid #ddd">Qté</th><th style="padding:4px;border:1px solid #ddd">Montant</th></tr>${lignesActes}</table>` : ''}
      ${lignesDevis ? `<h4>Top actes en devis</h4><table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Acte</th><th style="padding:4px;border:1px solid #ddd">Qté</th><th style="padding:4px;border:1px solid #ddd">Montant</th></tr>${lignesDevis}</table>` : ''}
      ${lignesMed ? `<h4>Par praticien</h4><table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Praticien</th><th style="padding:4px;border:1px solid #ddd">Actes</th><th style="padding:4px;border:1px solid #ddd">CA</th></tr>${lignesMed}</table>` : ''}
    `;
    createPrintWindow(
      'Statistiques Cabinet dentaire',
      generatePrintHeader(entreprise),
      contenu,
      generatePrintFooter(entreprise)
    );
  };

  return (
    <LicenceModuleGuard module="dentaire">
      <Container fluid className="py-4">
        <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
          <h3 className="fw-bold text-primary m-0">
            <i className="bi bi-bar-chart-line me-2"></i>
            Statistiques Cabinet dentaire
          </h3>
          <button className="btn btn-outline-primary btn-sm" onClick={imprimer}>
            <i className="bi bi-printer me-1"></i>Imprimer le rapport
          </button>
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

        {/* KPIs */}
        <Row className="g-3 mb-4">
          {kpis.map((kpi, idx) => (
            <Col key={idx} xs={12} sm={6} md={4} lg={3}>
              <Card className={`border-0 shadow-sm h-100 border-start border-4 border-${kpi.color}`}>
                <Card.Body className="d-flex align-items-center p-3">
                  <div className={`bg-${kpi.color} bg-opacity-10 text-${kpi.color} rounded-3 p-3 me-3 flex-shrink-0`}>
                    <i className={`bi ${kpi.icon} fs-4`}></i>
                  </div>
                  <div className="flex-grow-1 min-w-0">
                    <h5 className={`fw-bold text-${kpi.color} mb-0 text-truncate`} style={{ fontSize: kpi.value.toString().length > 12 ? '0.95rem' : undefined }}>{kpi.value}</h5>
                    <small className="text-muted text-truncate d-block">{kpi.label}</small>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>

        {/* Indicateurs */}
        <Card className="border-0 shadow-sm mb-4">
          <Card.Header className="bg-white border-bottom-0 pt-3">
            <h6 className="fw-bold mb-0">Indicateurs clés</h6>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              {indicateurs.map((i, idx) => (
                <Col key={idx} xs={6} md={4} lg={3}>
                  <div className="d-flex align-items-center p-2 rounded-3" style={{ background: `${i.color}12` }}>
                    <i className={`bi ${i.icon} fs-5 me-2`} style={{ color: i.color }}></i>
                    <div>
                      <div className="fw-bold" style={{ color: i.color }}>{i.value}</div>
                      <small className="text-muted">{i.label}</small>
                    </div>
                  </div>
                </Col>
              ))}
            </Row>
          </Card.Body>
        </Card>

        {/* Activité par mois + statuts devis */}
        <Row className="g-4 mb-4">
          <Col lg={8}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Chiffre d'affaires par mois</h6>
              </Card.Header>
              <Card.Body>
                {data.parMois.length === 0 ? (
                  <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data.parMois}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="mois" fontSize={11} />
                      <YAxis allowDecimals={false} fontSize={11} tickFormatter={(v) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(v)} />
                      <ReTooltip formatter={(v: any, name: any) => name === 'ca' || name === 'encaisse' ? fmt(Number(v)) : v} />
                      <Legend formatter={(v) => v === 'ca' ? 'CA facturé' : v === 'encaisse' ? 'CA encaissé' : v === 'devis' ? 'Devis' : 'Actes'} />
                      <Bar dataKey="ca" name="ca" fill="#20c997" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="encaisse" name="encaisse" fill="#0d6efd" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={4}>
            <PieCard titre="Statuts des devis" items={data.parStatutPlan} height={300} />
          </Col>
        </Row>

        {/* Odontogrammes : états + dents touchées */}
        <Row className="g-4 mb-4">
          <Col lg={5}>
            <PieCard titre="État des dents (odontogrammes)" items={data.etatsDents} height={280} />
          </Col>
          <Col lg={7}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Dents les plus touchées (cariées / absentes / à extraire)</h6>
              </Card.Header>
              <Card.Body>
                {data.dentsLesPlusTouchees.length === 0 ? (
                  <div className="text-muted text-center py-5">Aucune donnée</div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={data.dentsLesPlusTouchees} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} fontSize={11} />
                      <YAxis dataKey="label" type="category" width={80} fontSize={11} />
                      <ReTooltip />
                      <Bar dataKey="value" name="Occurrences" fill="#dc3545" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Tables top actes + praticiens */}
        <Row className="g-4 mb-4">
          <Col lg={4}><TableCard titre="Top actes facturés" items={data.topActesFactures} colLabel="Acte" /></Col>
          <Col lg={4}><TableCard titre="Top actes en devis" items={data.topActesDevis} colLabel="Acte" /></Col>
          <Col lg={4}><TableCard titre="CA par praticien" items={data.parMedecin} colLabel="Praticien" /></Col>
        </Row>
      </Container>
    </LicenceModuleGuard>
  );
}
