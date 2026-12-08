'use client';

import { useState } from 'react';
import { Container, Row, Col, Card, Button, ProgressBar, Spinner, Modal, Table, Nav, Form} from 'react-bootstrap';
import { ArrowClockwise, ClockHistory, Trash, Link45deg} from 'react-bootstrap-icons';
import GestionLienAutomate from './GestionLienAutomate';

type HistoriqueKey = 'nfs' | 'hormones' | 'vs' | 'biochimie' | 'labo';

interface HistoriqueSection {
    total: number;
    limite?: number;
    data: any[];
}

const HISTORIQUE_VIDE: Record<HistoriqueKey, HistoriqueSection> = {
    nfs: { total: 0, data: [] },
    hormones: { total: 0, data: [] },
    vs: { total: 0, data: [] },
    biochimie: { total: 0, data: [] },
    labo: { total: 0, data: [] },
};

const dateFr = (v?: string) => (v ? new Date(v).toLocaleString('fr-FR') : '-');

const COLONNES: Record<HistoriqueKey, { label: string; render: (i: any) => React.ReactNode }[]> = {
    nfs: [
        { label: 'N° NFS', render: (i) => i.NumNFs || '-' },
        { label: 'Patient', render: (i) => i.PatientP || '-' },
        { label: 'N° Dossier', render: (i) => i.Patient_numDossier || '-' },
        { label: 'Date analyse', render: (i) => dateFr(i.NFS_dateAnalyse) },
        { label: 'Service', render: (i) => i.NFS_service || '-' },
        { label: 'Paramètre', render: (i) => i.NFS_parametres || '-' },
        { label: 'Résultat', render: (i) => `${i.NFS_resultat ?? '-'} ${i.NFS_unite || ''}` },
        { label: 'Statut', render: (i) => i.NFS_status || '-' },
    ],
    hormones: [
        { label: 'N° Patient', render: (i) => i.numPatient || '-' },
        { label: 'Article', render: (i) => i.article || '-' },
        { label: 'Échantillon', render: (i) => i.echantillon || '-' },
        { label: 'Résultat', render: (i) => `${i.resultathor ?? '-'} ${i.unitehorm || ''}` },
        { label: 'Plage', render: (i) => i.plagehormone || '-' },
        { label: 'Date', render: (i) => dateFr(i.dateHormone) },
        { label: 'Statut', render: (i) => i.status || '-' },
    ],
    vs: [
        { label: 'N° Dossier', render: (i) => i.CodePrestation || '-' },
        { label: 'Paramètre', render: (i) => i.parametres || '-' },
        { label: 'Résultat', render: (i) => `${i.resultat ?? '-'} ${i.unite || ''}` },
        { label: 'Date', render: (i) => dateFr(i.dateVitesse) },
    ],
    biochimie: [
        { label: 'N° Échantillon', render: (i) => i.CodePrestation || '-' },
        { label: 'Patient', render: (i) => i.id_patient || '-' },
        { label: 'Service', render: (i) => i.service || '-' },
        { label: 'Paramètre', render: (i) => i.chim || '-' },
        { label: 'Résultat', render: (i) => `${i.resultat ?? '-'} ${i.unite || ''}` },
        { label: 'Plage', render: (i) => i.plage || '-' },
        { label: 'Date', render: (i) => dateFr(i.date_analyse) },
    ],
    labo: [
        { label: 'N° Échantillon', render: (i) => i.CodePrestation || '-' },
        { label: 'Paramètre', render: (i) => i.param || '-' },
        { label: 'Résultat', render: (i) => `${i.resultat ?? '-'} ${i.unite || ''}` },
        { label: 'Plage', render: (i) => i.plage || '-' },
        { label: 'Statut', render: (i) => i.statut || '-' },
        { label: 'Date', render: (i) => dateFr(i.dateAnalyse) },
    ],
};

const TITRES: Record<HistoriqueKey, string> = {
    nfs: 'NFS',
    hormones: 'Hormones',
    vs: 'VS',
    biochimie: 'Biochimie',
    labo: 'Labo (autres examens)',
};

export default function AutomatExamen() {
    const [loadingGlobal, setLoadingGlobal] = useState(false);
    const [loadingNfs, setLoadingNfs] = useState(false);
    const [loadingHormone, setLoadingHormone] = useState(false);
    const [loadingVs, setLoadingVs] = useState(false);
    const [loadingBiochimie, setLoadingBiochimie] = useState(false);
    const [loadingLabo, setLoadingLabo] = useState(false);
    const [nfsProgress, setNfsProgress] = useState(0);
    const [hormoneProgress, setHormoneProgress] = useState(0);
    const [vsProgress, setVsProgress] = useState(0);
    const [biochimieProgress, setBiochimieProgress] = useState(0);
    const [laboProgress, setLaboProgress] = useState(0);
    const [showHistorique, setShowHistorique] = useState(false);
    const [showLiens, setShowLiens] = useState(false);
    const [historique, setHistorique] = useState<Record<HistoriqueKey, HistoriqueSection>>(HISTORIQUE_VIDE);
    const [ongletHistorique, setOngletHistorique] = useState<HistoriqueKey>('nfs');
    const [loadingHistorique, setLoadingHistorique] = useState(false);
    const [vidageHistorique, setVidageHistorique] = useState(false);
    const [filtresHistorique, setFiltresHistorique] = useState({ dateDebut: '', dateFin: '', codePrestation: '' });
    const [filtresAppliques, setFiltresAppliques] = useState(filtresHistorique);
    const chargerHistorique = async (filtres = filtresAppliques) => {
        try {
            setLoadingHistorique(true);
            const params = new URLSearchParams(filtres);
            const res = await fetch(`/api/automates/historique?${params}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Erreur de chargement');
            setHistorique({
                nfs: data.nfs || { total: 0, data: [] },
                hormones: data.hormones || { total: 0, data: [] },
                vs: data.vs || { total: 0, data: [] },
                biochimie: data.biochimie || { total: 0, data: [] },
                labo: data.labo || { total: 0, data: [] },
            });
        } catch (error: any) {
            alert(error.message);
        } finally {
            setLoadingHistorique(false);
        }
    };

    const ouvrirHistorique = () => {
        setShowHistorique(true);
        chargerHistorique();
    };

    const viderHistorique = async (type: HistoriqueKey | 'all') => {
        const libelle = type === 'all' ? 'tous les automates' : TITRES[type];
        if (!window.confirm(`Voulez-vous vider l'historique ${libelle} ?`)) return;
        try {
            setVidageHistorique(true);
            const res = await fetch(`/api/automates/historique?type=${type}`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Erreur lors du vidage');
            alert(data.message || 'Historique vidé.');
            if (type === 'all') {
                setHistorique(HISTORIQUE_VIDE);
            } else {
                setHistorique((prev) => ({ ...prev, [type]: { total: 0, data: [] } }));
            }
        } catch (error: any) {
            alert(error.message);
        } finally {
            setVidageHistorique(false);
        }
    };

    // ====================================
    // NFS
    // ====================================

    const actualiserNFS = async () => {

        if (!window.confirm(
            'Voulez-vous actualiser les résultats NFS uniquement ?'
        )) return;

        try {

            setLoadingNfs(true);

            const response =
                await fetch(
                    '/api/automates/nfs/import',
                    {
                        method: 'POST'
                    }
                );

            const data =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message
                );
            }

            setNfsProgress(
                data.progression ?? 0
            );

            await chargerHistorique();

            alert(data.message || 'Résultats actualisés.');

        } catch (error: any) {

            alert(error.message);

        } finally {

            setLoadingNfs(false);
        }
    };

    // ====================================
    // HORMONES
    // ====================================

    const actualiserHormones =
        async () => {

        if (!window.confirm(
            'Voulez-vous actualiser les résultats Hormones uniquement ?'
        )) return;

        try {

            setLoadingHormone(true);

            const response =
                await fetch(
                    '/api/automates/hormones/import',
                    {
                        method: 'POST'
                    }
                );

            const data =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message
                );
            }

            setHormoneProgress(
                data.progression ?? 0
            );

            await chargerHistorique();

            alert(data.message || 'Résultats actualisés.');

        } catch (error: any) {

            alert(error.message);

        } finally {

            setLoadingHormone(false);
        }
    };

    // ====================================
    // VS
    // ====================================

    const actualiserVS =
        async () => {

        if (!window.confirm(
            'Voulez-vous actualiser les résultats VS uniquement ?'
        )) return;

        try {

            setLoadingVs(true);

            const response =
                await fetch(
                    '/api/automates/vs/import',
                    {
                        method: 'POST'
                    }
                );

            const data =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message
                );
            }

            setVsProgress(
                data.progression ?? 0
            );

            await chargerHistorique();

            alert(data.message || 'Résultats actualisés.');

        } catch (error: any) {

            alert(error.message);

        } finally {

            setLoadingVs(false);
        }
    };

    // ====================================
    // BIOCHIMIE
    // ====================================

    const actualiserBiochimie =
        async () => {

        if (!window.confirm(
            'Voulez-vous actualiser les résultats Biochimie uniquement ?'
        )) return;

        try {

            setLoadingBiochimie(true);

            const response =
                await fetch(
                    '/api/automates/biochimies/import',
                    {
                        method: 'POST'
                    }
                );

            const data =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message
                );
            }

            setBiochimieProgress(
                data.progression ?? 0
            );

            await chargerHistorique();

            alert(data.message || 'Résultats actualisés.');

        } catch (error: any) {

            alert(error.message);

        } finally {

            setLoadingBiochimie(false);
        }
    };

    // ====================================
    // LABO (autres examens : immunologie, bactériologie…)
    // ====================================

    const actualiserLabo =
        async () => {

        if (!window.confirm(
            'Voulez-vous actualiser les résultats Labo (autres examens) uniquement ?'
        )) return;

        try {

            setLoadingLabo(true);

            const response =
                await fetch(
                    '/api/automates/labo/import',
                    {
                        method: 'POST'
                    }
                );

            const data =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message
                );
            }

            setLaboProgress(
                data.progression ?? 0
            );

            await chargerHistorique();

            alert(data.message || 'Résultats actualisés.');

        } catch (error: any) {

            alert(error.message);

        } finally {

            setLoadingLabo(false);
        }
    };

    // ====================================
    // ACTUALISER TOUT
    // ====================================

    const actualiserTout =
        async () => {

        if (loadingGlobal || loadingNfs || loadingHormone || loadingVs || loadingBiochimie || loadingLabo) return;
        if (!window.confirm(
            'Voulez-vous actualiser tous les résultats ?'
        )) return;

        try {

            setLoadingGlobal(true);

            const response = await fetch('/api/automates/actualiser-tout', { method: 'POST' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Erreur d’actualisation');
            const bilan = data.resultat || {};
            setNfsProgress(bilan.nfs?.success ? bilan.nfs.progression ?? 0 : 0);
            setHormoneProgress(bilan.hormones?.success ? bilan.hormones.progression ?? 0 : 0);
            setVsProgress(bilan.vs?.success ? bilan.vs.progression ?? 0 : 0);
            setBiochimieProgress(bilan.biochimie?.success ? bilan.biochimie.progression ?? 0 : 0);
            setLaboProgress(bilan.labo?.success ? bilan.labo.progression ?? 0 : 0);
            await chargerHistorique();
            alert([data.message, ...(Object.keys(TITRES) as HistoriqueKey[]).map((key) => `${TITRES[key]} : ${bilan[key]?.message || 'Réponse absente'}`)].join('\n'));

        } catch (error: any) {

            alert('Erreur lors de l\'actualisation : ' + error.message);

        } finally {

            setLoadingGlobal(false);
        }
    };

    return (

        <Container fluid>

            <div
                className="text-center text-white fw-bold py-3 mb-3"
                style={{
                    background:
                        'linear-gradient(#5db8ff,#0078d7)',
                    fontSize: 28
                }}
            >
                SUIVI D'IMPORTATION
                AUTOMATIQUE
                D'EXAMENS DISPONIBLES
            </div>

            <Row>

                {/* gauche */}

                <Col md={3}>

                    <Button
                        variant="warning"
                        className="w-100 mb-4 fw-bold"
                        onClick={ouvrirHistorique}
                    >
                        <ClockHistory
                            size={30}
                        />
                        <br />
                        Historique téléchargement
                    </Button>

                    <Button
                        variant="outline-primary"
                        className="w-100 mb-4 fw-bold"
                        onClick={() => setShowLiens(!showLiens)}
                    >
                        <Link45deg size={30} />
                        <br />
                        Liens automates {showLiens ? '▲' : '▼'}
                    </Button>

                    <Card
                        className="text-center p-4"
                        style={{
                            cursor: 'pointer'
                        }}
                        onClick={
                            actualiserTout
                        }
                    >
                        {loadingGlobal ? (

                            <Spinner />

                        ) : (

                            <>
                                <ArrowClockwise
                                    size={70}
                                    className="text-success"
                                />

                                <h5>
                                    Actualiser
                                    tous les
                                    résultats ici
                                </h5>
                            </>
                        )}
                    </Card>

                </Col>

                {/* centre */}

                <Col md={6}>

                    <ProgressCard
                        title="SUIVI IMPORTATION DES EXAMENS NFS"
                        value={nfsProgress}
                    />

                    <ProgressCard
                        title="SUIVI IMPORTATION DES EXAMENS HORMONES"
                        value={hormoneProgress}
                    />

                    <ProgressCard
                        title="SUIVI IMPORTATION DES EXAMENS VS"
                        value={vsProgress}
                    />

                    <ProgressCard
                        title="SUIVI IMPORTATION DES EXAMENS BIOCHIMIES"
                        value={biochimieProgress}
                    />

                    <ProgressCard
                        title="SUIVI IMPORTATION AUTRES EXAMENS (LABO)"
                        value={laboProgress}
                    />

                </Col>

                {/* droite */}

                <Col md={3}>

                    <ActionButton
                        label="RESULTAT NFS"
                        loading={loadingNfs || loadingGlobal}
                        onClick={
                            actualiserNFS
                        }
                    />

                    <ActionButton
                        label="RESULTAT HORMONES"
                        loading={
                            loadingHormone || loadingGlobal
                        }
                        onClick={
                            actualiserHormones
                        }
                    />

                    <ActionButton
                        label="RESULTAT VS"
                        loading={loadingVs || loadingGlobal}
                        onClick={
                            actualiserVS
                        }
                    />

                    <ActionButton
                        label="BIOCHIMIE"
                        loading={
                            loadingBiochimie || loadingGlobal
                        }
                        onClick={
                            actualiserBiochimie
                        }
                    />

                    <ActionButton
                        label="AUTRES EXAMENS"
                        loading={
                            loadingLabo || loadingGlobal
                        }
                        onClick={
                            actualiserLabo
                        }
                    />

                </Col>

            </Row>

            {/* Paramétrage des liens automates (affiché au besoin) */}
            {showLiens && (
                <Row className="mt-4">
                    <Col xs={12}>
                        <GestionLienAutomate />
                    </Col>
                </Row>
            )}

            {/* Modal Historique des téléchargements */}
            <Modal
 show={showHistorique}
 onHide={() => setShowHistorique(false)}
 centered
 size="xl"
 scrollable backdrop="static" keyboard={false} className="historique-medical">
                <style>{`
                    .historique-medical .modal-dialog { width: calc(100% - 32px); max-width: 1800px; margin: 16px auto; min-height: calc(100% - 32px); }
                    .historique-medical .modal-content { height: calc(100dvh - 32px); max-height: calc(100dvh - 32px); border: 0; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 80px #16324f30; }
                    .historique-medical .modal-header { background: #f0f7fb; border-bottom: 1px solid #dce9f1; padding: 24px; color: #183e57; }
                    .historique-medical .modal-title { font-size: 1.2rem; font-weight: 700; }
                    .historique-medical .modal-body { background: #f7fafc; padding: 24px; }
                    .historique-medical form { background: white; padding: 20px; border: 1px solid #e2eaf0; border-radius: 12px; }
                    .historique-medical .form-label { color: #526579; font-size: .8rem; font-weight: 600; }
                    .historique-medical .form-control { border-color: #dce5ed; border-radius: 8px; min-height: 42px; }
                    .historique-medical .form-control:focus { border-color: #3c8eae; box-shadow: 0 0 0 3px #3c8eae20; }
                    .historique-medical .btn { border-radius: 8px; font-size: .85rem; min-height: 40px; }
                    .historique-medical .btn-primary { background: #176b8c; border-color: #176b8c; }
                    .historique-medical .btn-primary:hover { background: #125672; }
                    .historique-medical .nav-tabs { gap: 6px; border: 0; }
                    .historique-medical .nav-link { border: 1px solid transparent; border-radius: 9px; color: #526579; font-size: .85rem; font-weight: 600; padding: 10px 14px; }
                    .historique-medical .nav-link.active { color: #176b8c; background: #e6f3f8; border-color: #b9dce9; }
                    .historique-medical .table-responsive { max-height: 60vh; border: 1px solid #e2eaf0; border-radius: 12px; background: white; }
                    .historique-medical table { margin: 0; font-size: .85rem; --bs-table-hover-bg: #f0f8fb; }
                    .historique-medical thead th { position: sticky; top: 0; z-index: 1; background: #edf4f8; color: #526579; font-size: .75rem; letter-spacing: .03em; white-space: nowrap; padding: 14px 16px; border-bottom: 1px solid #dce5ed; }
                    .historique-medical tbody td { padding: 14px 16px; vertical-align: middle; color: #334b5f; border-color: #edf2f6; }
                    .historique-medical tbody tr:last-child td { border-bottom: 0; }
                    .historique-medical .historique-resultat { font-weight: 700; color: #176b8c; font-variant-numeric: tabular-nums; }
                    .historique-medical .historique-statut { display: inline-block; background: #eef3f7; color: #435d72; border: 1px solid #dae5ed; border-radius: 20px; padding: 4px 10px; font-size: .75rem; white-space: nowrap; }
                    .historique-medical .historique-resume { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 18px 0 12px; color: #63788b; font-size: .8rem; }
                    .historique-medical .historique-resume strong { color: #183e57; }
                    .historique-medical .historique-vide { border: 1px dashed #ccdce7; border-radius: 12px; background: white; padding: 40px 16px; }
                    .historique-medical .modal-footer { border-top: 1px solid #e2eaf0; padding: 16px 24px; background: white; }
                    @media (max-width: 767px) { .historique-medical .modal-body, .historique-medical .modal-header { padding: 16px; } .historique-medical form { padding: 14px; } }
                `}</style>
                <Modal.Header closeButton>
                    <Modal.Title>
                        <ClockHistory className="me-2" />
                        Historique des résultats téléchargés
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form onSubmit={(event) => {
                        event.preventDefault();
                        setFiltresAppliques(filtresHistorique);
                        chargerHistorique(filtresHistorique);
                    }} className="mb-3">
                        <Row className="g-2 align-items-end">
                            <Col md={3}>
                                <Form.Group controlId="historique-date-debut">
                                    <Form.Label>Date analyse du</Form.Label>
                                    <Form.Control type="date" value={filtresHistorique.dateDebut} max={filtresHistorique.dateFin || undefined} onChange={(e) => setFiltresHistorique({ ...filtresHistorique, dateDebut: e.target.value })} />
                                </Form.Group>
                            </Col>
                            <Col md={3}>
                                <Form.Group controlId="historique-date-fin">
                                    <Form.Label>Au</Form.Label>
                                    <Form.Control type="date" value={filtresHistorique.dateFin} min={filtresHistorique.dateDebut || undefined} onChange={(e) => setFiltresHistorique({ ...filtresHistorique, dateFin: e.target.value })} />
                                </Form.Group>
                            </Col>
                            <Col md={3}>
                                <Form.Group controlId="historique-code-prestation">
                                    <Form.Label>Recherche</Form.Label>
                                    <Form.Control value={filtresHistorique.codePrestation} placeholder="Code, échantillon ou patient" onChange={(e) => setFiltresHistorique({ ...filtresHistorique, codePrestation: e.target.value })} />
                                </Form.Group>
                            </Col>
                            <Col md={3} className="d-flex gap-2">
                                <Button type="submit" disabled={loadingHistorique}>Filtrer</Button>
                                <Button variant="outline-secondary" disabled={loadingHistorique} onClick={() => {
                                    const filtres = { dateDebut: '', dateFin: '', codePrestation: '' };
                                    setFiltresHistorique(filtres);
                                    setFiltresAppliques(filtres);
                                    chargerHistorique(filtres);
                                }}>Réinitialiser</Button>
                            </Col>
                        </Row>
                    </Form>
                    <div className="small text-muted mb-2">Filtres sur la date d’analyse. Jusqu’à 500 résultats par automate. Le vidage supprime tout l’historique concerné, même avec des filtres.</div>
                    <Nav
                        variant="tabs"
                        activeKey={ongletHistorique}
                        onSelect={(k) => setOngletHistorique(k as HistoriqueKey)}
                        className="mb-3"
                    >
                        {(Object.keys(TITRES) as HistoriqueKey[]).map((key) => (
                            <Nav.Item key={key}>
                                <Nav.Link eventKey={key}>
                                    {TITRES[key]} ({historique[key].total})
                                </Nav.Link>
                            </Nav.Item>
                        ))}
                    </Nav>
                    <div className="historique-resume">
                        <strong>{TITRES[ongletHistorique]}</strong>
                        <span aria-live="polite">{historique[ongletHistorique].data.length} affiché(s) sur {historique[ongletHistorique].total} résultat(s)</span>
                    </div>
                    {loadingHistorique ? (
                        <div className="text-center py-4" role="status"><Spinner animation="border" /><span className="visually-hidden">Chargement de l’historique</span></div>
                    ) : historique[ongletHistorique].data.length === 0 ? (
                        <div className="historique-vide text-center text-muted">
                            <ClockHistory size={28} className="d-block mx-auto mb-3" />
                            Aucun résultat {TITRES[ongletHistorique]} importé.
                        </div>
                    ) : (
                        <Table hover responsive aria-label={`Historique des résultats ${TITRES[ongletHistorique]}`}>
                            <thead>
                                <tr>
                                    {COLONNES[ongletHistorique].map((c) => <th key={c.label} scope="col">{c.label}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {historique[ongletHistorique].data.map((item, idx) => (
                                    <tr key={item._id || idx}>
                                        {COLONNES[ongletHistorique].map((c) => <td key={c.label}><span className={c.label === 'Résultat' ? 'historique-resultat' : c.label === 'Statut' ? 'historique-statut' : undefined}>{c.render(item)}</span></td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        variant="outline-danger"
                        onClick={() => viderHistorique(ongletHistorique)}
                        disabled={vidageHistorique || historique[ongletHistorique].total === 0}
                    >
                        <Trash className="me-2" />Vider {TITRES[ongletHistorique]}
                    </Button>
                    <Button
                        variant="danger"
                        onClick={() => viderHistorique('all')}
                        disabled={vidageHistorique || (Object.keys(TITRES) as HistoriqueKey[]).every((k) => historique[k].total === 0)}
                    >
                        {vidageHistorique ? <><Spinner size="sm" className="me-2" />Vidage...</> : <><Trash className="me-2" />Tout vider</>}
                    </Button>
                    <Button variant="secondary" onClick={() => setShowHistorique(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

        </Container>
    );
}

// ====================================

function ProgressCard({
    title,
    value
}: {
    title: string;
    value: number;
}) {

    return (

        <Card className="mb-4">

            <Card.Body>

                <h5>{title}</h5>

                <ProgressBar
                    now={value}
                    label={`${value}%`}
                    style={{
                        height: 40,
                        fontSize: 18
                    }}
                />

            </Card.Body>

        </Card>
    );
}

// ====================================

function ActionButton({
    label,
    loading,
    onClick
}: {
    label: string;
    loading: boolean;
    onClick: () => void;
}) {

    return (

        <Button
            variant="light"
            className="w-100 mb-3 border fw-bold"
            style={{
                height: 85,
                fontSize: 20
            }}
            onClick={onClick}
            disabled={loading}
        >
            {loading ? (
                <Spinner
                    size="sm"
                />
            ) : (
                label
            )}
        </Button>
    );
}