// app/pages/ResultatValides/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Dropdown, Form, Modal, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { ArrowCounterclockwise, CheckCircle, FileEarmark, Funnel, Person, Printer, Search, Send } from 'react-bootstrap-icons';
import BoutonAppel, { SelecteurPoste, posteCourant } from "@/components/salleAttente/BoutonAppel";
import { useEtatsAppel, usePostesAppel } from "@/components/salleAttente/useEtatsAppel";
import type { ServiceFile } from "@/lib/salleAttente";
import { useAuthUser } from "@/hooks/useAuthUser";

export default function ListeResultatValides({ serviceAppel = "biologiste" }: { serviceAppel?: ServiceFile }) {
  // Le renvoi du résultat au laboratoire exige l'action laboratoire_saisie.
  const { user } = useAuthUser();
  const userActions = user?.permissions?.actions || [];
  const canSaisie = userActions.includes("*") || userActions.includes("laboratoire_saisie");
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [resultats, setResultats] = useState<any[]>([]);
  const [loadingResultats, setLoadingResultats] = useState(false);
  const [resultatsError, setResultatsError] = useState<string | null>(null);
  const [renvoiId, setRenvoiId] = useState<string | null>(null);
  const [codePrestationFilter, setCodePrestationFilter] = useState('');
  const [patientFilter, setPatientFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [remiseItem, setRemiseItem] = useState<any>(null);
  const [recuPar, setRecuPar] = useState('');
  const [telephone, setTelephone] = useState('');
  const [savingRemise, setSavingRemise] = useState(false);
  const [remiseError, setRemiseError] = useState('');

  const enregistrerRemise = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingRemise(true);
    setRemiseError('');
    try {
      const response = await fetch('/api/ReceptionExamenLabo/resultatValides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idHospitalisation: getItemId(remiseItem), resultatRecuPar: recuPar, telephoneReceptionResultat: telephone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Enregistrement impossible');
      setResultats((items) => items.map((item) => getItemId(item) === getItemId(remiseItem) ? { ...item, ...data.remise } : item));
      setRemiseItem(null);
    } catch (error) {
      setRemiseError(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSavingRemise(false);
    }
  };

  useEffect(() => {
    const today = new Date();
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(today);
    monday.setDate(diff);
    const sunday = new Date(today);
    sunday.setDate(diff + 6);

    setStartDate(monday.toISOString().slice(0, 10));
    setEndDate(sunday.toISOString().slice(0, 10));
  }, []);

  useEffect(() => {
    if (startDate && endDate) {
      loadResultats();
    }
  }, [startDate, endDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [codePrestationFilter, patientFilter, resultats]);

  const getUtilisateur = () => {
    if (typeof window !== 'undefined') {
      const user = localStorage.getItem("nom_utilisateur");
      return user;
    }
    return 'Utilisateur';
  };

  const getItemId = (item: any): string => {
    if (!item) return '';
    if (typeof item._id === 'string') return item._id;
    if (item._id && typeof item._id.toString === 'function') return item._id.toString();
    return '';
  };

  const referencesAppel = resultats.filter((item) => !item.dateRemiseResultat).map((item) => `examen:${getItemId(item)}`).filter((r) => !r.endsWith(':'));
  const { moduleActif: appelActif, etats: etatsAppel, rafraichir: rafraichirAppels } = useEtatsAppel(serviceAppel, referencesAppel);
  const postesAppel = usePostesAppel(appelActif);

  const loadResultats = async () => {
    setResultatsError(null);
    setLoadingResultats(true);

    const start = startDate || new Date().toISOString().slice(0, 10);
    const end = endDate || new Date().toISOString().slice(0, 10);

    try {
      const response = await fetch(
        `/api/ReceptionExamenLabo/resultatValides?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur de chargement des résultats validés.');
      }

      setResultats(data);
    } catch (error) {
      console.error('Erreur chargement resultats :', error);
      setResultatsError((error as Error).message);
      setResultats([]);
    } finally {
      setLoadingResultats(false);
    }
  };

  const handleImprimer = (idHospitalisation: string) => {
    if (!idHospitalisation) return;
    window.open(
      `/api/laboratoire/resultat/${idHospitalisation}/pdf?avecEntete=true`,
      '_blank'
    );
  };

  const handleImprimerSansEntete = (idHospitalisation: string) => {
    if (!idHospitalisation) return;
    window.open(
      `/api/laboratoire/resultat/${idHospitalisation}/pdf?avecEntete=false`,
      '_blank'
    );
  };

  const handleRenvoyerResultat = async (idHospitalisation: string) => {
    const confirmed = window.confirm('Voulez-vous renvoyer le résultat de ce patient ?');
    if (!confirmed) return;

    setRenvoiId(idHospitalisation);
    try {
      const response = await fetch('/api/ReceptionExamenLabo/envoyerResultat', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idHospitalisation,
          Transferepar: getUtilisateur(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur lors du renvoi du résultat.');
      }

      alert('✅ Renvoi du résultat effectué avec succès.');
      await loadResultats();
    } catch (error) {
      console.error('Erreur renvoi du résultat :', error);
      alert(`❌ ${(error as Error).message}`);
    } finally {
      setRenvoiId(null);
    }
  };

  const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '-';
  const formatDateTime = (value?: string) => value ? new Date(value).toLocaleString('fr-FR') : '-';

  const filteredResultats = resultats.filter((item) => {
    const code = (item.CodePrestation ?? '').toLowerCase();
    const patient = (item.PatientP ?? '').toLowerCase();
    const matchCode = !codePrestationFilter || code.includes(codePrestationFilter.toLowerCase());
    const matchPatient = !patientFilter || patient.includes(patientFilter.toLowerCase());
    return matchCode && matchPatient;
  });

  const totalPages = Math.ceil(filteredResultats.length / itemsPerPage) || 1;
  const firstItemIndex = (currentPage - 1) * itemsPerPage;
  const lastItemIndex = Math.min(firstItemIndex + itemsPerPage, filteredResultats.length);
  const paginatedResultats = filteredResultats.slice(firstItemIndex, lastItemIndex);
  const visiblePages = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 2
  );
  const resultatsRemis = resultats.filter((item) => item.dateRemiseResultat).length;
  const enAttenteRemise = resultats.length - resultatsRemis;

  const reinitialiserFiltres = () => {
    setCodePrestationFilter('');
    setPatientFilter('');
    setCurrentPage(1);
  };

  return (
    <div className="resultats-valides-page">
      <Container fluid className="py-3 px-md-3 h-100">
        <Row className="g-3 mb-3">
          <Col md={4}>
            <Card className="stat-card border-0 shadow-sm h-100">
              <Card.Body>
                <div className="stat-label">Résultats validés</div>
                <div className="stat-value">{resultats.length}</div>
                <div className="stat-caption">Période sélectionnée</div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={4}>
            <Card className="stat-card border-0 shadow-sm h-100 stat-success">
              <Card.Body>
                <div className="stat-label">Résultats remis</div>
                <div className="stat-value">{resultatsRemis}</div>
                <div className="stat-caption">Réception enregistrée</div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={4}>
            <Card className="stat-card border-0 shadow-sm h-100 stat-warning">
              <Card.Body>
                <div className="stat-label">En attente de remise</div>
                <div className="stat-value">{enAttenteRemise}</div>
                <div className="stat-caption">Action de remise disponible</div>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <Card className="filter-card border-0 shadow-sm mb-4">
          <Card.Body>
            <div className="d-flex align-items-center gap-2 mb-3">
              <Funnel className="text-primary" />
              <h2 className="h6 fw-bold mb-0">Recherche et filtres</h2>
            </div>
            <Form onSubmit={(event) => { event.preventDefault(); loadResultats(); }}>
              <Row className="g-3 align-items-end">
                <Col md={3}>
                  <Form.Label className="filter-label">Date de début</Form.Label>
                  <Form.Control type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
                </Col>
                <Col md={3}>
                  <Form.Label className="filter-label">Date de fin</Form.Label>
                  <Form.Control type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
                </Col>
                <Col md={2}>
                  <Form.Label className="filter-label">N° prestation</Form.Label>
                  <Form.Control type="text" placeholder="Code" value={codePrestationFilter} onChange={(e) => setCodePrestationFilter(e.target.value)} />
                </Col>
                <Col md={2}>
                  <Form.Label className="filter-label">Patient</Form.Label>
                  <Form.Control type="text" placeholder="Nom ou prénom" value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)} />
                </Col>
                <Col md={2} className="d-flex gap-2">
                  <Button type="submit" variant="primary" className="flex-fill" disabled={loadingResultats}>
                    <Search className="me-1" /> Rechercher
                  </Button>
                  <Button type="button" variant="outline-secondary" onClick={reinitialiserFiltres} title="Réinitialiser les filtres">
                    <ArrowCounterclockwise />
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>

        <Card className="table-card border-0 shadow-sm">
          <Card.Header className="table-card-header">
            <div>
              <h2 className="h6 fw-bold mb-0">Liste des résultats validés</h2>
              <small className="text-muted">{filteredResultats.length} résultat{filteredResultats.length > 1 ? 's' : ''} trouvé{filteredResultats.length > 1 ? 's' : ''}</small>
            </div>
            {loadingResultats && <Spinner animation="border" size="sm" variant="primary" />}
            {appelActif && <SelecteurPoste service={serviceAppel} postes={postesAppel} />}
          </Card.Header>
          <div className="table-scroll">
            <Table hover className="resultats-table align-middle mb-0">
              <thead>
                <tr>
                  <th>Validé le</th>
                  <th>N° prestation</th>
                  <th>Examen</th>
                  <th>Patient</th>
                  <th>Saisi par</th>
                  <th>Validé par</th>
                  <th>Statut</th>
                  <th className="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingResultats ? (
                  <tr>
                    <td colSpan={8} className="text-center py-5">
                      <Spinner animation="border" size="sm" className="me-2" /> Chargement des résultats validés…
                    </td>
                  </tr>
                ) : resultatsError ? (
                  <tr>
                    <td colSpan={8} className="text-center text-danger py-5">{resultatsError}</td>
                  </tr>
                ) : filteredResultats.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-5 text-muted">
                      <div className="empty-state">
                        <FileEarmark size={34} />
                        <div className="fw-semibold mt-2">Aucun résultat validé</div>
                        <small>Modifiez la période ou les critères de recherche.</small>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedResultats.map((item) => {
                    const itemId = getItemId(item);
                    const remis = Boolean(item.dateRemiseResultat);
                    return (
                      <tr key={itemId}>
                        <td className="text-nowrap">{formatDate(item.DateValidation)}</td>
                        <td><Badge bg="light" text="dark" className="code-badge">{item.CodePrestation ?? '-'}</Badge></td>
                        <td className="fw-medium">{item.Designationtypeacte ?? item.IDTYPE_ACTE ?? '-'}</td>
                        <td><span className="patient-name">{item.PatientP ?? '-'}</span></td>
                        <td className="text-muted">{item.resultatSaisiePar ?? '-'}</td>
                        <td className="text-muted">{item.Biologiste ?? '-'}</td>
                        <td>
                          <Badge bg={remis ? 'success' : 'warning'} text={remis ? undefined : 'dark'} className="status-badge">
                            {remis ? 'Remis' : 'À remettre'}
                          </Badge>
                        </td>
                        <td>
                          {remis && (
                            <div className="remise-box mb-2">
                              <div><strong>Remis par :</strong> {item.resultatRemisPar}</div>
                              <div><strong>Le :</strong> {formatDateTime(item.dateRemiseResultat)}</div>
                              <div><strong>Reçu par :</strong> {item.resultatRecuPar}</div>
                              <div><strong>Tél. :</strong> {item.telephoneReceptionResultat}</div>
                            </div>
                          )}
                          <div className="d-flex flex-wrap gap-2">
                            {!remis && (
                              <Button variant="success" size="sm" onClick={() => { setRemiseItem(item); setRecuPar(''); setTelephone(''); setRemiseError(''); }}>
                                <CheckCircle className="me-1" /> Remise
                              </Button>
                            )}
                            {!remis && appelActif && itemId && (
                              <BoutonAppel
                                service={serviceAppel}
                                reference={`examen:${itemId}`}
                                nomComplet={item.PatientP || 'Patient'}
                                codePrestation={item.CodePrestation}
                                poste={posteCourant(serviceAppel, postesAppel)}
                                etat={etatsAppel[`examen:${itemId}`]}
                                onAppele={rafraichirAppels}
                              />
                            )}
                            <Dropdown>
                              <Dropdown.Toggle variant="outline-primary" size="sm">
                                <Printer className="me-1" /> Imprimer
                              </Dropdown.Toggle>
                              <Dropdown.Menu>
                                <Dropdown.Item onClick={() => handleImprimer(itemId)}>
                                  <FileEarmark className="me-2" /> Avec entête
                                </Dropdown.Item>
                                <Dropdown.Item onClick={() => handleImprimerSansEntete(itemId)}>
                                  <FileEarmark className="me-2" /> Sans entête
                                </Dropdown.Item>
                              </Dropdown.Menu>
                            </Dropdown>
                            {!remis && canSaisie && (
                              <Button variant="outline-danger" size="sm" disabled={renvoiId === itemId} onClick={() => handleRenvoyerResultat(itemId)}>
                                {renvoiId === itemId ? <Spinner animation="border" size="sm" /> : <><Send className="me-1" /> Renvoyer</>}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          </div>

          {filteredResultats.length > 0 && (
            <Card.Footer className="table-footer">
              <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3">
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <small className="text-muted">
                    Affichage de <strong>{firstItemIndex + 1}</strong> à <strong>{lastItemIndex}</strong> sur <strong>{filteredResultats.length}</strong>
                  </small>
                  <div className="d-flex align-items-center gap-2">
                    <Form.Label htmlFor="resultats-par-page" className="mb-0 small text-muted text-nowrap">Par page</Form.Label>
                    <Form.Select id="resultats-par-page" size="sm" value={itemsPerPage} onChange={(event) => { setItemsPerPage(Number(event.target.value)); setCurrentPage(1); }} style={{ width: '80px' }} aria-label="Nombre de résultats par page">
                      {[25, 50, 75, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                    </Form.Select>
                  </div>
                </div>
                <Pagination className="mb-0 flex-wrap" size="sm">
                  <Pagination.First onClick={() => setCurrentPage(1)} disabled={currentPage === 1} />
                  <Pagination.Prev onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1} />
                  {visiblePages.map((page, index) => (
                    <React.Fragment key={page}>
                      {index > 0 && page - visiblePages[index - 1] > 1 && <Pagination.Ellipsis disabled />}
                      <Pagination.Item active={page === currentPage} onClick={() => setCurrentPage(page)}>{page}</Pagination.Item>
                    </React.Fragment>
                  ))}
                  <Pagination.Next onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} disabled={currentPage === totalPages} />
                  <Pagination.Last onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} />
                </Pagination>
              </div>
            </Card.Footer>
          )}
        </Card>
      </Container>

      <Modal show={!!remiseItem} onHide={() => { if (!savingRemise) setRemiseItem(null); }} centered size="xl" className="remise-modal" backdrop="static" keyboard={false}>
        <Modal.Header closeButton={!savingRemise} className="border-bottom-0 pb-0">
          <Modal.Title className="h5 fw-bold">Confirmer la remise du résultat</Modal.Title>
        </Modal.Header>
        <Form onSubmit={enregistrerRemise}>
          <Modal.Body className="pt-3">
            <div className="modal-patient-card mb-3">
              <Person className="text-primary" size={22} />
              <div>
                <div className="fw-semibold">{remiseItem?.PatientP}</div>
                <small className="text-muted">{remiseItem?.CodePrestation} — {remiseItem?.Designationtypeacte}</small>
              </div>
            </div>
            <p className="small text-muted">L’utilisateur connecté, la date et l’heure seront enregistrés automatiquement.</p>
            {remiseError && <Alert variant="danger" role="alert">{remiseError}</Alert>}
            <Form.Group className="mb-3" controlId="resultat-recu-par">
              <Form.Label className="filter-label">Résultat reçu par *</Form.Label>
              <Form.Control value={recuPar} onChange={(e) => setRecuPar(e.target.value)} required maxLength={150} disabled={savingRemise} placeholder="Nom et prénoms du réceptionnaire" />
            </Form.Group>
            <Form.Group controlId="resultat-recu-telephone">
              <Form.Label className="filter-label">Téléphone du réceptionnaire *</Form.Label>
              <Form.Control type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} required maxLength={30} disabled={savingRemise} placeholder="Numéro de téléphone" />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer className="border-top-0">
            <Button variant="outline-secondary" onClick={() => setRemiseItem(null)} disabled={savingRemise}>Annuler</Button>
            <Button variant="success" type="submit" disabled={savingRemise}>
              {savingRemise ? <Spinner animation="border" size="sm" /> : 'Confirmer la remise'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <style jsx>{`
        .resultats-valides-page {
          width: 100%;
          height: 100dvh;
          overflow: auto;
          background: linear-gradient(180deg, #f4f8fc 0%, #eef3f8 100%);
        }
        .stat-card {
          border-left: 4px solid #2d6ea3 !important;
        }
        .stat-card.stat-success { border-left-color: #198754 !important; }
        .stat-card.stat-warning { border-left-color: #e7a400 !important; }
        .stat-label {
          color: #61758a;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }
        .stat-value {
          color: #173f66;
          font-size: 2rem;
          font-weight: 800;
          line-height: 1.2;
        }
        .stat-caption { color: #8495a8; font-size: 0.85rem; }
        .filter-card, .table-card { border-radius: 16px; overflow: hidden; }
        .filter-label {
          color: #526b84;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }
        .table-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: #fff;
          padding: 1rem 1.25rem;
          border-bottom: 1px solid #e6edf4;
        }
        .table-scroll {
          max-height: calc(100dvh - 390px);
          min-height: 320px;
          overflow: auto;
        }
        .resultats-table {
          font-size: 0.95rem;
          min-width: 1220px;
        }
        .resultats-table thead th {
          position: sticky;
          top: 0;
          z-index: 2;
          background: #f2f6fa;
          color: #36536f;
          border-bottom: 2px solid #d9e4ee;
          font-size: 0.75rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          white-space: nowrap;
        }
        .resultats-table tbody td {
          padding: 1rem 0.85rem;
          vertical-align: top;
        }
        .resultats-table tbody tr:hover { background: #f6f9fc; }
        .code-badge {
          border: 1px solid #d7e3ee;
          border-radius: 8px;
          color: #1d5d95 !important;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-weight: 700;
          padding: 0.45rem 0.55rem;
        }
        .patient-name { color: #173f66; font-weight: 700; }
        .status-badge { border-radius: 999px; padding: 0.45rem 0.7rem; }
        .actions-col { min-width: 280px; }
        .remise-box {
          max-width: 360px;
          padding: 0.65rem 0.75rem;
          border: 1px solid #cbe7d8;
          border-radius: 10px;
          background: #f0fbf5;
          color: #275c3d;
          font-size: 0.78rem;
          line-height: 1.45;
        }
        .table-footer {
          background: #fbfcfe;
          border-top: 1px solid #e6edf4;
          padding: 1rem 1.25rem;
        }
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          color: #71869a;
        }
        .remise-modal .modal-dialog { max-width: min(1100px, 94vw); }
        .remise-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; }
        .remise-modal .modal-body { padding: 1.4rem 1.6rem; }
        .modal-patient-card {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 16px;
          border-radius: 14px;
          background: #f2f7fb;
          border: 1px solid #dce8f2;
        }
        @media (max-width: 767.98px) {
          .resultats-valides-page .container-fluid { padding-left: 12px !important; padding-right: 12px !important; }
          .hero-icon { width: 48px; height: 48px; }
          .period-chip { white-space: normal; }
          .stat-value { font-size: 1.65rem; }
          .table-scroll { max-height: 520px; }
        }
      `}</style>
    </div>
  );
}
