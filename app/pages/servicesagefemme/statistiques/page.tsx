'use client';

import { useEffect, useMemo, useState } from 'react';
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
  CartesianGrid,
  LineChart,
  Line
} from 'recharts';

interface PieItem { label: string; value: number; color?: string }
interface MoisItem { mois: string; visites: number; accouchements: number; grossesses: number; ordonnances: number }
interface SageFemmeItem { nom: string; accouchements: number }

interface StatsData {
  totals: {
    grossessesEnCours: number;
    grossessesCreees: number;
    grossessesAccouchees: number;
    grossessesInterrompues: number;
    visitesCpn: number;
    preparations: number;
    accouchements: number;
    accouchementsEnTravail: number;
    nouveauNes: number;
    ordonnances: number;
  };
  parModeAccouchement: PieItem[];
  parNiveauRisque: PieItem[];
  nouveauNesParSexe: PieItem[];
  nouveauNesParEtat: PieItem[];
  interruptionsParMethode: PieItem[];
  dechiruresParType: PieItem[];
  preparationsParTheme: PieItem[];
  trimestrePremiereVisite: PieItem[];
  parMois: MoisItem[];
  indicateurs: {
    poidsMoyenNN: number | null;
    apgar5Moyen: number | null;
    dureeTravailMoyenneMin: number | null;
    tauxEpisiotomie: number;
    tauxComplications: number;
    tauxAllaitementPrecoce: number;
    tauxGemellaire: number;
    tauxCesarienne: number;
    primipares: number;
    multipares: number;
  };
  parSageFemme: SageFemmeItem[];
  parTrancheAge: { label: string; value: number }[];
}

const emptyStats: StatsData = {
  totals: {
    grossessesEnCours: 0, grossessesCreees: 0, grossessesAccouchees: 0,
    grossessesInterrompues: 0, visitesCpn: 0, preparations: 0,
    accouchements: 0, accouchementsEnTravail: 0, nouveauNes: 0, ordonnances: 0
  },
  parModeAccouchement: [], parNiveauRisque: [], nouveauNesParSexe: [],
  nouveauNesParEtat: [], interruptionsParMethode: [], dechiruresParType: [],
  preparationsParTheme: [], trimestrePremiereVisite: [], parMois: [],
  indicateurs: {
    poidsMoyenNN: null, apgar5Moyen: null, dureeTravailMoyenneMin: null,
    tauxEpisiotomie: 0, tauxComplications: 0, tauxAllaitementPrecoce: 0,
    tauxGemellaire: 0, tauxCesarienne: 0, primipares: 0, multipares: 0
  },
  parSageFemme: [], parTrancheAge: []
};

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

export default function StatistiquesSageFemmePage() {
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
      const res = await fetch(`/api/sagefemme/statistiques?${params.toString()}`);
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
    { label: 'Grossesses en cours', value: t.grossessesEnCours, icon: 'bi-heart-pulse-fill', color: 'danger' },
    { label: 'CPN réalisées', value: t.visitesCpn, icon: 'bi-calendar2-check-fill', color: 'primary' },
    { label: 'Accouchements', value: t.accouchements, icon: 'bi-hospital-fill', color: 'success' },
    { label: 'En travail actuellement', value: t.accouchementsEnTravail, icon: 'bi-stopwatch-fill', color: 'warning' },
    { label: 'Nouveau-nés', value: t.nouveauNes, icon: 'bi-person-hearts', color: 'info' },
    { label: 'Préparations', value: t.preparations, icon: 'bi-mortarboard-fill', color: 'secondary' },
    { label: 'Interruptions', value: t.grossessesInterrompues, icon: 'bi-x-octagon-fill', color: 'dark' },
    { label: 'Ordonnances', value: t.ordonnances, icon: 'bi-prescription2', color: 'primary' },
  ];

  const indicateurs = [
    { label: 'Taux de césarienne', value: `${ind.tauxCesarienne} %`, icon: 'bi-scissors', color: '#dc3545' },
    { label: 'Taux épisiotomie', value: `${ind.tauxEpisiotomie} %`, icon: 'bi-bandaid', color: '#fd7e14' },
    { label: 'Accouchements compliqués', value: `${ind.tauxComplications} %`, icon: 'bi-exclamation-triangle-fill', color: '#b02a37' },
    { label: 'Allaitement précoce', value: `${ind.tauxAllaitementPrecoce} %`, icon: 'bi-droplet-fill', color: '#0dcaf0' },
    { label: 'Poids moyen NN', value: ind.poidsMoyenNN != null ? `${ind.poidsMoyenNN} g` : '—', icon: 'bi-speedometer', color: '#0d6efd' },
    { label: 'APGAR 5 min moyen', value: ind.apgar5Moyen != null ? `${ind.apgar5Moyen}/10` : '—', icon: 'bi-heart-fill', color: '#e83e8c' },
    { label: 'Durée travail moyenne', value: ind.dureeTravailMoyenneMin != null ? `${ind.dureeTravailMoyenneMin} min` : '—', icon: 'bi-hourglass-split', color: '#6f42c1' },
    { label: 'Grossesses gémellaires', value: `${ind.tauxGemellaire} %`, icon: 'bi-people-fill', color: '#20c997' },
    { label: 'Primipares / Multipares', value: `${ind.primipares} / ${ind.multipares}`, icon: 'bi-diagram-3-fill', color: '#6c757d' },
  ];

  const imprimer = () => {
    const lignesIndicateurs = indicateurs
      .map((i) => `<tr><td>${i.label}</td><td style="text-align:right;font-weight:600">${i.value}</td></tr>`)
      .join('');
    const lignesMois = data.parMois
      .map((m) => `<tr><td>${m.mois}</td><td style="text-align:center">${m.grossesses}</td><td style="text-align:center">${m.visites}</td><td style="text-align:center">${m.accouchements}</td><td style="text-align:center">${m.ordonnances}</td></tr>`)
      .join('');
    const lignesModes = data.parModeAccouchement
      .map((m) => `<tr><td>${m.label}</td><td style="text-align:right">${m.value}</td></tr>`)
      .join('');
    const lignesSf = data.parSageFemme
      .map((s) => `<tr><td>${s.nom}</td><td style="text-align:right">${s.accouchements}</td></tr>`)
      .join('');

    const contenu = `
      <h3 style="text-align:center;margin:10px 0">Statistiques Maternité / Sage-Femme</h3>
      <p style="text-align:center;color:#666">Période : ${dateDebut || 'début année'} → ${dateFin || 'aujourd\'hui'}</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:12px">
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">Grossesses en cours</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.grossessesEnCours}</td>
            <td style="padding:6px;border:1px solid #ddd">Nouvelles grossesses</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.grossessesCreees}</td></tr>
        <tr><td style="padding:6px;border:1px solid #ddd">CPN réalisées</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.visitesCpn}</td>
            <td style="padding:6px;border:1px solid #ddd">Préparations</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.preparations}</td></tr>
        <tr style="background:#f0f0f0"><td style="padding:6px;border:1px solid #ddd">Accouchements</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.accouchements}</td>
            <td style="padding:6px;border:1px solid #ddd">Nouveau-nés</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.nouveauNes}</td></tr>
        <tr><td style="padding:6px;border:1px solid #ddd">Interruptions</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.grossessesInterrompues}</td>
            <td style="padding:6px;border:1px solid #ddd">Ordonnances</td><td style="padding:6px;border:1px solid #ddd;text-align:right;font-weight:700">${t.ordonnances}</td></tr>
      </table>
      <h4>Indicateurs</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">${lignesIndicateurs}</table>
      <h4>Modes d'accouchement</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">${lignesModes}</table>
      <h4>Activité par mois</h4>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <tr style="background:#f0f0f0"><th style="padding:4px;border:1px solid #ddd">Mois</th><th style="padding:4px;border:1px solid #ddd">Grossesses</th><th style="padding:4px;border:1px solid #ddd">CPN</th><th style="padding:4px;border:1px solid #ddd">Accouchements</th><th style="padding:4px;border:1px solid #ddd">Ordonnances</th></tr>
        ${lignesMois}
      </table>
      ${lignesSf ? `<h4>Accouchements par praticien</h4><table style="width:100%;border-collapse:collapse;font-size:12px">${lignesSf}</table>` : ''}
    `;
    createPrintWindow(
      'Statistiques Sage-Femme',
      generatePrintHeader(entreprise),
      contenu,
      generatePrintFooter(entreprise)
    );
  };

  return (
    <LicenceModuleGuard module="sagefemme">
      <Container fluid className="py-4">
        <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
          <h3 className="fw-bold text-danger m-0">
            <i className="bi bi-bar-chart-line me-2"></i>
            Statistiques Maternité — Sage-Femme
          </h3>
          <button className="btn btn-outline-danger btn-sm" onClick={imprimer}>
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
                <button className="btn btn-danger w-100" onClick={fetchStats} disabled={loading}>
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
                    <h5 className={`fw-bold text-${kpi.color} mb-0 text-truncate`}>{kpi.value}</h5>
                    <small className="text-muted text-truncate d-block">{kpi.label}</small>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>

        {/* Indicateurs clés */}
        <Card className="border-0 shadow-sm mb-4">
          <Card.Header className="bg-white border-bottom-0 pt-3">
            <h6 className="fw-bold mb-0">Indicateurs clés de la période</h6>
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

        {/* Activité par mois + mode accouchement */}
        <Row className="g-4 mb-4">
          <Col lg={8}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Activité par mois</h6>
              </Card.Header>
              <Card.Body>
                {data.parMois.length === 0 ? (
                  <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data.parMois}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="mois" fontSize={11} />
                      <YAxis allowDecimals={false} fontSize={11} />
                      <ReTooltip />
                      <Legend />
                      <Bar dataKey="grossesses" name="Grossesses" fill="#e83e8c" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="visites" name="CPN" fill="#0d6efd" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="accouchements" name="Accouchements" fill="#20c997" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="ordonnances" name="Ordonnances" fill="#fd7e14" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={4}>
            <PieCard titre="Modes d'accouchement" items={data.parModeAccouchement} height={300} />
          </Col>
        </Row>

        {/* CPN / risque / nouveau-nés */}
        <Row className="g-4 mb-4">
          <Col md={6} lg={3}><PieCard titre="Niveau de risque (grossesses en cours)" items={data.parNiveauRisque} /></Col>
          <Col md={6} lg={3}><PieCard titre="Trimestre de la 1re CPN" items={data.trimestrePremiereVisite} /></Col>
          <Col md={6} lg={3}><PieCard titre="Nouveau-nés par sexe" items={data.nouveauNesParSexe} /></Col>
          <Col md={6} lg={3}><PieCard titre="Issue des nouveau-nés" items={data.nouveauNesParEtat} /></Col>
        </Row>

        {/* Interruptions / déchirures / préparations / âge */}
        <Row className="g-4 mb-4">
          <Col md={6} lg={3}><PieCard titre="Interruptions par méthode" items={data.interruptionsParMethode} /></Col>
          <Col md={6} lg={3}><PieCard titre="Déchirures" items={data.dechiruresParType} /></Col>
          <Col md={6} lg={3}><PieCard titre="Préparations par thème" items={data.preparationsParTheme} /></Col>
          <Col md={6} lg={3}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Âge des patientes suivies</h6>
              </Card.Header>
              <Card.Body>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={data.parTrancheAge} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} fontSize={11} />
                    <YAxis dataKey="label" type="category" width={80} fontSize={11} />
                    <ReTooltip />
                    <Bar dataKey="value" name="Patientes" fill="#e83e8c" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Courbe CPN + top praticiens */}
        <Row className="g-4 mb-4">
          <Col lg={7}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Évolution des accouchements</h6>
              </Card.Header>
              <Card.Body>
                {data.parMois.length === 0 ? (
                  <div className="text-muted text-center py-5">Aucune donnée sur la période</div>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={data.parMois}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="mois" fontSize={11} />
                      <YAxis allowDecimals={false} fontSize={11} />
                      <ReTooltip />
                      <Legend />
                      <Line type="monotone" dataKey="accouchements" name="Accouchements" stroke="#20c997" strokeWidth={2} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="visites" name="CPN" stroke="#0d6efd" strokeWidth={2} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={5}>
            <Card className="border-0 shadow-sm h-100 overflow-hidden">
              <Card.Header className="bg-white border-bottom-0 pt-3">
                <h6 className="fw-bold mb-0">Accouchements par praticien</h6>
              </Card.Header>
              <Card.Body className="p-0">
                <Table hover className="mb-0" size="sm">
                  <thead className="table-light">
                    <tr><th className="ps-3">Praticien</th><th className="text-end pe-3">Accouchements</th></tr>
                  </thead>
                  <tbody>
                    {data.parSageFemme.length === 0 ? (
                      <tr><td colSpan={2} className="text-center text-muted py-4">Aucun accouchement enregistré</td></tr>
                    ) : data.parSageFemme.map((s, i) => (
                      <tr key={i}>
                        <td className="ps-3">{s.nom}</td>
                        <td className="text-end pe-3 fw-bold">{s.accouchements}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </LicenceModuleGuard>
  );
}
