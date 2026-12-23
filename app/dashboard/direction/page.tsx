'use client';

import { useEffect, useState } from 'react';
import { Card, Col, Container, Form, Row, Spinner, Table, Badge, ProgressBar } from 'react-bootstrap';
import { generatePrintHeader, generatePrintFooter, createPrintWindow } from '@/utils/printRecu';
import { useEntreprise } from '@/hooks/useEntreprise';
import {  ResponsiveContainer, PieChart, Pie, Cell, Tooltip as ReTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid} from 'recharts';
interface PieItem { label: string; value: number; color?: string }
interface MoisItem { mois: string; encaisse: number; facture: number; actes: number }
interface NomItem { nom: string; actes: number; montant: number }
interface MedecinItem { nom: string; nb: number; montant: number }
interface BucketItem { label: string; montant: number; nb: number }
interface StatsData {
  totals: {
    caEncaisse: number;
    caFacture: number;
    nbFactures: number;
    payeSurPeriode: number;
    tauxRecouvrement: number;
    panierMoyen: number;
    nbEncaissements: number;
    caEncaissePrecedent: number;
    variationEncaissePct: number | null;
    resteARecouvrer: number;
    nbCreances: number;
    remises: number;
    annulations: number;
    montantAnnule: number;
    sessions: number;
    sessionsAvecEcart: number;
    ecartCaisse: number;
    litsTotal: number;
    litsOccupes: number;
    tauxOccupation: number;
    alosJours: number;
    sorties: number;
    consultations: number;
    nouveauxPatients: number;
    totalPatients: number;
    rdvAujourdhui: number;
    hospitalisationsEnCours: number;
    actesNonPayes: number;
    montantNonEncaisse: number;
  };
  alertesStock: {
    ruptures: number;
    sousSeuil: number;
    lotsPerimes: number;
    lotsProchesPeremption: number;
    details: { nom: string; detail: string }[];
  };
  parMois: MoisItem[];
  parModePaiement: PieItem[];
  parService: PieItem[];
  topPrestations: NomItem[];
  parMedecin: MedecinItem[];
  encaisseParNature: PieItem[];
  creances: { total: number; buckets: BucketItem[]; details: any[] };
  annulationsParType: { label: string; value: number }[];
  details: { creances: any[]; annulations: any[]; sessions: any[] };
}

const emptyStats: StatsData = {
  totals: {
    caEncaisse: 0, caFacture: 0, nbFactures: 0, payeSurPeriode: 0, tauxRecouvrement: 0,
    panierMoyen: 0, nbEncaissements: 0, caEncaissePrecedent: 0, variationEncaissePct: null,
    resteARecouvrer: 0, nbCreances: 0, remises: 0, annulations: 0, montantAnnule: 0,
    sessions: 0, sessionsAvecEcart: 0, ecartCaisse: 0, litsTotal: 0, litsOccupes: 0,
    tauxOccupation: 0, alosJours: 0, sorties: 0, consultations: 0, nouveauxPatients: 0,
    totalPatients: 0, rdvAujourdhui: 0, hospitalisationsEnCours: 0,
    actesNonPayes: 0, montantNonEncaisse: 0
  },
  alertesStock: { ruptures: 0, sousSeuil: 0, lotsPerimes: 0, lotsProchesPeremption: 0, details: [] },
  parMois: [], parModePaiement: [], parService: [], topPrestations: [],
  parMedecin: [], encaisseParNature: [],
  creances: { total: 0, buckets: [], details: [] }, annulationsParType: [],
  details: { creances: [], annulations: [], sessions: [] }
};

const fmt = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} F`;
const fmtCompact = (n: number) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(n);

function PieCard({ titre, items, height = 280 }: { titre: string; items: PieItem[]; height?: number }) {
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
              <Pie data={nonVides} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={85}
                label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}>
                {nonVides.map((entry, index) => (
                  <Cell key={index} fill={entry.color || '#6c757d'} />
                ))}
              </Pie>
              <ReTooltip formatter={(v: any) => fmt(Number(v))} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )}
      </Card.Body>
    </Card>
  );
}

export default function DirectionPage() {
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
      const res = await fetch(`/api/direction/statistiques?${params.toString()}`);
      if (!res.ok) throw new Error('Erreur lors du chargement des statistiques');
      const json = await res.json();
      setData({ ...emptyStats, ...json, totals: { ...emptyStats.totals, ...(json.totals || {}) } });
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
  const a = data.alertesStock;
  const nbAlertes = a.ruptures + a.sousSeuil + a.lotsPerimes + a.lotsProchesPeremption;

  const variation = t.variationEncaissePct;
  const kpis = [
    {
      label: 'CA encaissé', value: fmt(t.caEncaisse), icon: 'bi-cash-stack', color: 'success',
      sub: variation != null
        ? `${variation >= 0 ? '+' : ''}${variation} % vs période préc. (${fmt(t.caEncaissePrecedent)})`
        : undefined,
    },
    { label: 'CA facturé', value: fmt(t.caFacture), icon: 'bi-file-earmark-text-fill', color: 'primary', sub: `${t.nbFactures} facture(s)` },
    { label: 'Taux de recouvrement', value: `${t.tauxRecouvrement} %`, icon: 'bi-percent', color: t.tauxRecouvrement >= 95 ? 'success' : t.tauxRecouvrement >= 80 ? 'warning' : 'danger', sub: `Réglé : ${fmt(t.payeSurPeriode)}` },
    { label: 'Reste à recouvrer', value: fmt(t.resteARecouvrer), icon: 'bi-hourglass-split', color: 'danger', sub: `${t.nbCreances} créance(s)` },
    { label: 'Panier moyen encaissé', value: fmt(t.panierMoyen), icon: 'bi-basket-fill', color: 'secondary', sub: `${t.nbEncaissements} encaissement(s)` },
    { label: 'Remises accordées', value: fmt(t.remises), icon: 'bi-tag-fill', color: 'warning' },
    { label: 'Annulations', value: t.annulations, icon: 'bi-x-octagon-fill', color: 'danger', sub: `${fmt(t.montantAnnule)} annulés` },
    { label: 'Écart de caisse', value: fmt(t.ecartCaisse), icon: 'bi-scale', color: t.ecartCaisse === 0 ? 'success' : 'danger', sub: `${t.sessionsAvecEcart}/${t.sessions} session(s) avec écart` },
    { label: 'Occupation lits', value: `${t.tauxOccupation} %`, icon: 'bi-hospital-fill', color: 'info', sub: `${t.litsOccupes}/${t.litsTotal} lits occupés` },
    { label: 'Durée moy. séjour', value: `${t.alosJours} j`, icon: 'bi-moon-stars-fill', color: 'primary', sub: `${t.sorties} sortie(s) sur la période` },
    { label: 'Consultations', value: t.consultations, icon: 'bi-clipboard2-pulse-fill', color: 'primary' },
    { label: 'Nouveaux patients', value: t.nouveauxPatients, icon: 'bi-person-plus-fill', color: 'info' },
    { label: 'Patients au total', value: t.totalPatients, icon: 'bi-people-fill', color: 'secondary' },
    { label: 'RDV aujourd\'hui', value: t.rdvAujourdhui, icon: 'bi-calendar-event-fill', color: 'primary' },
    { label: 'Hospitalisés en cours', value: t.hospitalisationsEnCours, icon: 'bi-hospital-fill', color: 'danger' },
    { label: 'Actes non payés', value: t.actesNonPayes, icon: 'bi-exclamation-circle-fill', color: 'warning', sub: `${fmt(t.montantNonEncaisse)} non encaissé` },
  ];

  const imprimer = () => {
    const lignesMois = data.parMois
      .map((m) => `<tr><td>${m.mois}</td><td style="text-align:right">${fmt(m.encaisse)}</td><td style="text-align:center">${m.actes}</td></tr>`)
      .join('');
    const lignesServices = data.parService
      .map((s) => `<tr><td>${s.label}</td><td style="text-align:right">${fmt(s.value)}</td></tr>`)
      .join('');
    const lignesTop = data.topPrestations
      .map((p) => `<tr><td>${p.nom}</td><td style="text-align:center">${p.actes}</td><td style="text-align:right">${fmt(p.montant)}</td></tr>`)
      .join('');

    const contenu = `
      <h3 style="text-align:center;margin:10px 0">Rapport de direction</h3>
      <p style="text-align:center;color:#666">Période : ${dateDebut || 'début année'} → ${dateFin || 'aujourd\'hui'}</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:12px">
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">CA encaissé</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(t.caEncaisse)}</td>
            <td style="padding:6px;border:1px solid #ddd">Reste à encaisser</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${fmt(t.montantNonEncaisse)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #ddd">Consultations</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.consultations}</td>
            <td style="padding:6px;border:1px solid #ddd">Nouveaux patients</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.nouveauxPatients}</td></tr>
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">Hospitalisés en cours</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.hospitalisationsEnCours}</td>
            <td style="padding:6px;border:1px solid #ddd">Alertes stock</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${nbAlertes}</td></tr>
      </table>
      <h4>CA par service</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">${lignesServices}</table>
      <h4>Activité par mois</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Mois</th><th style="padding:4px;border:1px solid #ddd">CA encaissé</th><th style="padding:4px;border:1px solid #ddd">Actes</th></tr>
        ${lignesMois}
      </table>
      ${lignesTop ? `<h4>Top prestations</h4><table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Prestation</th><th style="padding:4px;border:1px solid #ddd">Qté</th><th style="padding:4px;border:1px solid #ddd">Montant</th></tr>${lignesTop}</table>` : ''}
    `;
    createPrintWindow(
      'Rapport de direction',
      generatePrintHeader(entreprise),
      contenu,
      generatePrintFooter(entreprise)
    );
  };

  return (
    <Container fluid className="py-4">
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h3 className="fw-bold text-primary m-0">
          <i className="bi bi-speedometer me-2"></i>
          Vue Direction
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
                  <h5 className={`fw-bold text-${kpi.color} mb-0 text-truncate`} style={{ fontSize: String(kpi.value).length > 12 ? '0.95rem' : undefined }}>{kpi.value}</h5>
                  <small className="text-muted text-truncate d-block">{kpi.label}</small>
                  {kpi.sub && <small className="text-muted d-block text-truncate" style={{ fontSize: '0.72rem' }}>{kpi.sub}</small>}
                </div>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Santé financière : recouvrement + créances */}
      <Row className="g-4 mb-4">
        <Col lg={5}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">
                Taux de recouvrement
                <small className="text-muted fw-normal ms-2">référence : ≥ 95 %</small>
              </h6>
            </Card.Header>
            <Card.Body>
              <ProgressBar
                now={Math.min(100, t.tauxRecouvrement)}
                variant={t.tauxRecouvrement >= 95 ? 'success' : t.tauxRecouvrement >= 80 ? 'warning' : 'danger'}
                label={`${t.tauxRecouvrement} %`}
                style={{ height: '28px', fontSize: '0.95rem' }}
              />
              <div className="d-flex justify-content-between mt-2">
                <small className="text-muted">Réglé : {fmt(t.payeSurPeriode)}</small>
                <small className="text-muted">Facturé : {fmt(t.caFacture)}</small>
              </div>
              {variation != null && (
                <div className="mt-3">
                  <Badge bg={variation >= 0 ? 'success' : 'danger'}>
                    <i className={`bi bi-arrow-${variation >= 0 ? 'up' : 'down'}-right me-1`}></i>
                    {variation >= 0 ? '+' : ''}{variation} % d'encaissements vs période précédente
                  </Badge>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
        <Col lg={7}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">
                Créances par ancienneté
                <Badge bg="danger" className="ms-2">{fmt(t.resteARecouvrer)}</Badge>
              </h6>
            </Card.Header>
            <Card.Body>
              {data.creances.buckets.every((b) => b.montant === 0) ? (
                <div className="text-muted text-center py-5">Aucune créance en cours</div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.creances.buckets}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v) => fmtCompact(v)} />
                    <ReTooltip formatter={(v: any, name: any) => (name === 'Montant' ? fmt(Number(v)) : v)} />
                    <Legend />
                    <Bar dataKey="montant" name="Montant" fill="#dc3545" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="nb" name="Nb créances" fill="#fd7e14" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Contrôle interne : annulations + écarts de caisse */}
      {(data.details.annulations.length > 0 || data.details.sessions.length > 0) && (
        <Row className="g-4 mb-4">
          <Col lg={6}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Header className="bg-white border-bottom-0 pt-3 d-flex justify-content-between align-items-center">
                <h6 className="fw-bold mb-0">
                  <i className="bi bi-x-octagon-fill me-2 text-danger"></i>
                  Annulations de la période
                </h6>
                <Badge bg="danger">{t.annulations} · {fmt(t.montantAnnule)}</Badge>
              </Card.Header>
              <Card.Body className="p-0" style={{ maxHeight: 240, overflowY: 'auto' }}>
                {data.details.annulations.length === 0 ? (
                  <div className="text-muted text-center py-4">Aucune annulation</div>
                ) : (
                  <Table hover className="mb-0" size="sm">
                    <tbody>
                      {data.details.annulations.slice(0, 15).map((a: any, i: number) => (
                        <tr key={i}>
                          <td className="ps-3">{a.patient}</td>
                          <td className="text-muted">{a.designation}</td>
                          <td><Badge bg="secondary">{a.type}</Badge></td>
                          <td className="text-end pe-3 fw-bold text-danger">{fmt(a.montant)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={6}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Header className="bg-white border-bottom-0 pt-3 d-flex justify-content-between align-items-center">
                <h6 className="fw-bold mb-0">
                  <i className="bi bi-scale me-2 text-info"></i>
                  Sessions de caisse — écarts
                </h6>
                <Badge bg={t.ecartCaisse === 0 ? 'success' : 'danger'}>{t.sessionsAvecEcart}/{t.sessions} avec écart</Badge>
              </Card.Header>
              <Card.Body className="p-0" style={{ maxHeight: 240, overflowY: 'auto' }}>
                {data.details.sessions.length === 0 ? (
                  <div className="text-muted text-center py-4">Aucune session sur la période</div>
                ) : (
                  <Table hover className="mb-0" size="sm">
                    <tbody>
                      {data.details.sessions.slice(0, 15).map((s: any, i: number) => (
                        <tr key={i}>
                          <td className="ps-3">{s.caissiere}</td>
                          <td className="text-muted">{s.ouverture ? new Date(s.ouverture).toLocaleDateString('fr-FR') : '-'}</td>
                          <td><Badge bg={s.statut === 'ouverte' ? 'info' : 'secondary'}>{s.statut}</Badge></td>
                          <td className="text-end pe-3 fw-bold">{fmt(s.totalEncaisse)}</td>
                          <td className={`text-end pe-3 fw-bold ${s.ecart !== 0 ? 'text-danger' : 'text-success'}`}>{fmt(s.ecart)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* Alertes stock */}
      <Card className={`border-0 shadow-sm mb-4 ${nbAlertes > 0 ? 'border-start border-4 border-danger' : ''}`}>
        <Card.Header className="bg-white border-bottom-0 pt-3 d-flex justify-content-between align-items-center">
          <h6 className="fw-bold mb-0">
            <i className="bi bi-exclamation-triangle-fill me-2 text-danger"></i>
            Alertes pharmacie / stock
          </h6>
          <div className="d-flex gap-2 flex-wrap">
            <Badge bg="danger">Ruptures : {a.ruptures}</Badge>
            <Badge bg="warning" text="dark">Sous seuil : {a.sousSeuil}</Badge>
            <Badge bg="dark">Périmés : {a.lotsPerimes}</Badge>
            <Badge bg="info">Péremption ≤ 30 j : {a.lotsProchesPeremption}</Badge>
          </div>
        </Card.Header>
        {a.details.length > 0 && (
          <Card.Body className="p-0">
            <Table hover className="mb-0" size="sm">
              <tbody>
                {a.details.slice(0, 10).map((d, i) => (
                  <tr key={i}>
                    <td className="ps-3">{d.nom}</td>
                    <td className="text-muted">{d.detail}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        )}
      </Card>

      {/* CA par mois + par service */}
      <Row className="g-4 mb-4">
        <Col lg={8}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">Facturé vs encaissé par mois</h6>
            </Card.Header>
            <Card.Body>
              {data.parMois.length === 0 ? (
                <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={data.parMois}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="mois" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v) => fmtCompact(v)} />
                    <ReTooltip formatter={(v: any) => fmt(Number(v))} />
                    <Legend />
                    <Bar dataKey="facture" name="Facturé" fill="#0d6efd" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="encaisse" name="Encaissé" fill="#20c997" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card.Body>
          </Card>
        </Col>
        <Col lg={4}>
          <PieCard titre="CA facturé par service" items={data.parService} height={300} />
        </Col>
      </Row>

      {/* Encaissé par nature + CA par médecin */}
      <Row className="g-4 mb-4">
        <Col lg={5}>
          <PieCard titre="Encaissé par nature d'acte" items={data.encaisseParNature} height={280} />
        </Col>
        <Col lg={7}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">CA facturé par médecin</h6>
            </Card.Header>
            <Card.Body>
              {data.parMedecin.length === 0 ? (
                <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.parMedecin} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" fontSize={11} tickFormatter={(v) => fmtCompact(v)} />
                    <YAxis dataKey="nom" type="category" width={130} tick={{ fontSize: 11 }} tickFormatter={(v: string) => (v.length > 18 ? `${v.substring(0, 18)}…` : v)} />
                    <ReTooltip formatter={(v: any) => fmt(Number(v))} />
                    <Bar dataKey="montant" name="CA facturé" fill="#6f42c1" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Modes de paiement + actes par mois */}
      <Row className="g-4 mb-4">
        <Col lg={5}>
          <PieCard titre="Encaissements par mode de paiement" items={data.parModePaiement} height={280} />
        </Col>
        <Col lg={7}>
          <Card className="border-0 shadow-sm h-100 overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">Volume d'actes par mois</h6>
            </Card.Header>
            <Card.Body>
              {data.parMois.length === 0 ? (
                <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.parMois}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="mois" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <ReTooltip />
                    <Bar dataKey="actes" name="Actes" fill="#0d6efd" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Top prestations */}
      <Row className="g-4 mb-4">
        <Col lg={12}>
          <Card className="border-0 shadow-sm overflow-hidden">
            <Card.Header className="bg-white border-bottom-0 pt-3">
              <h6 className="fw-bold mb-0">Top prestations par chiffre d'affaires</h6>
            </Card.Header>
            <Card.Body className="p-0">
              <Table hover className="mb-0" size="sm">
                <thead className="table-light">
                  <tr>
                    <th className="ps-3">Prestation</th>
                    <th className="text-center">Quantité</th>
                    <th className="text-end pe-3">CA</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topPrestations.length === 0 ? (
                    <tr><td colSpan={3} className="text-center text-muted py-4">Aucune prestation sur la période</td></tr>
                  ) : data.topPrestations.map((p, i) => (
                    <tr key={i}>
                      <td className="ps-3">{p.nom}</td>
                      <td className="text-center">{p.actes}</td>
                      <td className="text-end pe-3 fw-bold">{fmt(p.montant)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
