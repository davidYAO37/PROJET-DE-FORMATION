// app/pages/servicelaboratoire/tlaboratoire/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Card, Row, Col, Button, Container, Form, Table, Modal } from 'react-bootstrap';
import Barcode from 'react-barcode';
import SaisieResultat from '../../SaisieResultat/page';
import LicenceModuleGuard from "@/components/licence/LicenceModuleGuard";
import BoutonAppel, { SelecteurPoste, posteCourant } from "@/components/salleAttente/BoutonAppel";
import { useEtatsAppel, usePostesAppel } from "@/components/salleAttente/useEtatsAppel";
import { useAuthUser } from "@/hooks/useAuthUser";

export default function Dashboard() {
   // Par défaut : premier et dernier jour du mois en cours
    const now = new Date();
    const premierJour = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const dernierJour = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

    const [startDate, setStartDate] = useState(premierJour);
    const [endDate, setEndDate] = useState(dernierJour);

  const [activeKey, setActiveKey] = useState<string>('reception');

  const [receptions, setReceptions] = useState<any[]>([]);
  const referencesAppel = receptions.map((item) => `examen:${item._id}`).filter((r) => !r.endsWith('undefined'));
  const { moduleActif: appelActif, etats: etatsAppel, rafraichir: rafraichirAppels } = useEtatsAppel('laboratoire', referencesAppel);
  const postesAppel = usePostesAppel(appelActif);
  const [loadingReceptions, setLoadingReceptions] = useState(false);
  const [receptionError, setReceptionError] = useState<string | null>(null);
  const [receptionningId, setReceptionningId] = useState<string | null>(null);
  const [resultats, setResultats] = useState<any[]>([]);
  const [loadingResultats, setLoadingResultats] = useState(false);
  const [resultatsError, setResultatsError] = useState<string | null>(null);
  const [annulerningId, setAnnulerningId] = useState<string | null>(null);
  const [showSaisieResultatModal, setShowSaisieResultatModal] = useState(false);
  const [selectedIdHospitalisation, setSelectedIdHospitalisation] = useState<string>('');
  const [envoyerBilogisteId, setEnvoyerBilogisteId] = useState<string | null>(null);
  const [saisieInitialProps, setSaisieInitialProps] = useState({
    ProvenanceExamen: '',
    NIdentificationExamen: '',
    Externe_Interne: '',
    CONCLUSIONGENE: '',
    idMedecin: '',
  });

  // Habilitations : réception et saisie sont deux permissions distinctes.
  const { user, loading: userLoading } = useAuthUser();
  const userActions = user?.permissions?.actions || [];
  const canReception = userActions.includes("*") || userActions.includes("laboratoire_reception");
  const canSaisie = userActions.includes("*") || userActions.includes("laboratoire_saisie");
  // Une seule habilitation → la section correspondante est affichée d'office.
  const section = canReception && canSaisie
    ? activeKey
    : canReception
      ? 'reception'
      : canSaisie
        ? 'resultats'
        : null;

  const getUtilisateur = () => {
    if (typeof window !== 'undefined') {
      const user = localStorage.getItem("nom_utilisateur");
      return user;
    }
    return 'Utilisateur';
  };

  const loadReceptions = async () => {
    setReceptionError(null);
    setLoadingReceptions(true);

    const start = startDate || new Date().toISOString().slice(0, 10);
    const end = endDate || new Date().toISOString().slice(0, 10);

    try {
      const response = await fetch(
        `/api/ReceptionExamenLabo/ListeAreceptioner?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur de chargement des réceptions.');
      }

      setReceptions(data);
    } catch (error) {
      console.error('Erreur chargement réceptions :', error);
      setReceptionError((error as Error).message);
      setReceptions([]);
    } finally {
      setLoadingReceptions(false);
    }
  };

  const loadResultats = async () => {
    setResultatsError(null);
    setLoadingResultats(true);

    const start = startDate || new Date().toISOString().slice(0, 10);
    const end = endDate || new Date().toISOString().slice(0, 10);

    try {
      const response = await fetch(
        `/api/ReceptionExamenLabo/ListeAsaisir?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur de chargement des résultats à saisir.');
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

  const reloadAll = () => {
    if (!startDate || !endDate) return;
    if (canReception) loadReceptions();
    if (canSaisie) loadResultats();
  };

  useEffect(() => {
    if (userLoading) return;
    reloadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, canReception, canSaisie, userLoading]);

  const handleReceptionner = async (idHospitalisation: string) => {
    const confirmed = window.confirm('Voulez-vous réceptionner ce patient ?');
    if (!confirmed) return;

    setReceptionningId(idHospitalisation);
    try {
      const response = await fetch('/api/ReceptionExamenLabo/receptionner', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idHospitalisation,
          receptionnerPar: getUtilisateur(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur lors de la réception.');
      }

      await loadReceptions();
      if (canSaisie) await loadResultats();
      window.dispatchEvent(new Event('labo-counts-updated'));
      alert('✅ Examen réceptionné avec succès.');
    } catch (error) {
      console.error('Erreur réception :', error);
      alert(`❌ ${(error as Error).message}`);
    } finally {
      setReceptionningId(null);
    }
  };
// envoie le resultat au biologiste

  const handleEnvoyerBilogiste = async (idHospitalisation: string) => {
    const confirmed = window.confirm('Voulez-vous envoyer le resultat de ce patient au biologiste ?');
    if (!confirmed) return;

    setEnvoyerBilogisteId(idHospitalisation);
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
        throw new Error(data?.message || data?.error || 'Erreur lors de l\'envoi au biologiste.');
      }

      await loadResultats();
      window.dispatchEvent(new Event('labo-counts-updated'));
      alert('✅ Resultat envoyé au biologiste avec succès.');
    } catch (error) {
      console.error('Erreur envoi au biologiste :', error);
      alert(`❌ ${(error as Error).message}`);
    } finally {
      setEnvoyerBilogisteId(null);
    }
  };

// Annuler la réception
  const handleAnnulerReception = async (idHospitalisation: string) => {
    const confirmed = window.confirm('Voulez-vous annuler la réception de ce patient ?');
    if (!confirmed) return;

    setAnnulerningId(idHospitalisation);
    try {
      const response = await fetch('/api/ReceptionExamenLabo/AnnulerReception', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idHospitalisation,
          receptionnerPar: getUtilisateur(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Erreur lors de l\'annulation de la réception.');
      }

      await loadResultats();
      if (canReception) await loadReceptions();
      window.dispatchEvent(new Event('labo-counts-updated'));
      alert('✅ Réception annulée avec succès.');
    } catch (error) {
      console.error('Erreur annulation de la réception :', error);
      alert(`❌ ${(error as Error).message}`);
    } finally {
      setAnnulerningId(null);
    }
  };

  const handlePrintBarcodes = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <LicenceModuleGuard module="laboratoire">
    <Container className="py-4">
      {/* En-tête : titre + filtre de période */}
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <h2 className="mb-1">Tableau de bord — Laboratoire</h2>
          <div className="text-muted small">
            <i className="bi bi-person-circle me-1"></i>
            {getUtilisateur() || 'Utilisateur'}
          </div>
        </div>
        <div className="d-flex align-items-end gap-2 flex-wrap">
          <div>
            <Form.Label className="small text-muted mb-1">Du</Form.Label>
            <Form.Control
              type="date"
              size="sm"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <Form.Label className="small text-muted mb-1">Au</Form.Label>
            <Form.Control
              type="date"
              size="sm"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <Button variant="primary" size="sm" onClick={reloadAll} title="Actualiser les listes">
            <i className="bi bi-arrow-clockwise me-1"></i>Actualiser
          </Button>
        </div>
      </div>

      {userLoading ? (
        <Card className="shadow-sm border-0">
          <Card.Body className="text-center py-5">
            <span className="spinner-border text-primary" role="status" aria-hidden="true"></span>
          </Card.Body>
        </Card>
      ) : !canReception && !canSaisie ? (
        <Card className="shadow-sm border-0">
          <Card.Body className="text-center py-5">
            <i className="bi bi-shield-lock fs-1 text-warning"></i>
            <h5 className="mt-3">Aucune habilitation laboratoire</h5>
            <p className="text-muted mb-0">
              Votre compte n'est autorisé ni à la réception des échantillons ni à la saisie des résultats.
              Contactez votre administrateur pour obtenir l'une de ces permissions.
            </p>
          </Card.Body>
        </Card>
      ) : (
        <>
          {/* Cartes des deux activités : chacune n'apparaît que si l'utilisateur y est habilité */}
          <Row className="g-3 mb-4">
            {canReception && (
              <Col xs={12} md={canSaisie ? 6 : 12}>
                <Card
                  role="button"
                  onClick={() => setActiveKey('reception')}
                  className={`shadow-sm h-100 ${section === 'reception' ? 'border-success' : 'border-0'}`}
                  style={{ cursor: canSaisie ? 'pointer' : 'default', borderLeft: '4px solid #198754' }}
                >
                  <Card.Body className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center bg-success bg-opacity-10 text-success flex-shrink-0"
                      style={{ width: 52, height: 52 }}
                    >
                      <i className="bi bi-box-seam fs-4"></i>
                    </div>
                    <div className="flex-grow-1">
                      <div className="fw-semibold">Réception des échantillons</div>
                      <div className="text-muted small">Examens prescrits en attente de réception</div>
                    </div>
                    <div className="text-end flex-shrink-0">
                      <div className="fs-3 fw-bold text-success lh-1">{receptions.length}</div>
                      <div className="text-muted small">en attente</div>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            )}
            {canSaisie && (
              <Col xs={12} md={canReception ? 6 : 12}>
                <Card
                  role="button"
                  onClick={() => setActiveKey('resultats')}
                  className={`shadow-sm h-100 ${section === 'resultats' ? 'border-primary' : 'border-0'}`}
                  style={{ cursor: canReception ? 'pointer' : 'default', borderLeft: '4px solid #0d6efd' }}
                >
                  <Card.Body className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center bg-primary bg-opacity-10 text-primary flex-shrink-0"
                      style={{ width: 52, height: 52 }}
                    >
                      <i className="bi bi-clipboard2-pulse fs-4"></i>
                    </div>
                    <div className="flex-grow-1">
                      <div className="fw-semibold">Saisie des résultats</div>
                      <div className="text-muted small">Échantillons reçus à analyser ou à techniquer</div>
                    </div>
                    <div className="text-end flex-shrink-0">
                      <div className="fs-3 fw-bold text-primary lh-1">{resultats.length}</div>
                      <div className="text-muted small">à saisir</div>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            )}
          </Row>

          {/* Section réception */}
          {section === 'reception' && (
            <Card className="shadow-sm border-0">
              <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-box-seam text-success"></i>
                  <strong>Examens à réceptionner</strong>
                  <span className="badge bg-success-subtle text-success-emphasis border border-success-subtle">
                    {receptions.length}
                  </span>
                </div>
                {appelActif && <SelecteurPoste service="laboratoire" postes={postesAppel} />}
              </Card.Header>
              <Card.Body className="p-0">
                <Table responsive striped hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Saisie le</th>
                      <th>N°Prestation</th>
                      <th>Designation</th>
                      <th>Patient</th>
                      <th className="text-end pe-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingReceptions ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4">
                          <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                          Chargement des réceptions...
                        </td>
                      </tr>
                    ) : receptionError ? (
                      <tr>
                        <td colSpan={5} className="text-center text-danger py-4">
                          {receptionError}
                        </td>
                      </tr>
                    ) : receptions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted">
                          <i className="bi bi-inbox fs-4 d-block mb-1"></i>
                          Aucun examen trouvé pour la période sélectionnée.
                        </td>
                      </tr>
                    ) : (
                      receptions.map((item) => (
                        <tr key={item._id ?? item.IDHOSPITALISATION ?? JSON.stringify(item)}>
                          <td className="ps-3">{item.DatePres ? new Date(item.DatePres).toISOString().slice(0, 10) : ''}</td>
                          <td className="fw-semibold">{item.CodePrestation ?? ''}</td>
                          <td>{item.Designationtypeacte ?? item.IDTYPE_ACTE ?? ''}</td>
                          <td>{item.PatientP ?? ''}</td>
                          <td className="text-end pe-3">
                            <Button
                              variant="success"
                              size="sm"
                              disabled={receptionningId === item._id || item.StatutLaboratoire === 2}
                              onClick={() => handleReceptionner(item._id)}
                              title="Réceptionner"
                            >
                              {receptionningId === item._id ? (
                                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                              ) : (
                                <><i className="bi bi-check-circle me-1"></i>Réceptionner</>
                              )}
                            </Button>
                            {appelActif && item._id && (
                              <BoutonAppel
                                service="laboratoire"
                                reference={`examen:${item._id}`}
                                nomComplet={item.PatientP || 'Patient'}
                                codePrestation={item.CodePrestation}
                                poste={posteCourant('laboratoire', postesAppel)}
                                etat={etatsAppel[`examen:${item._id}`]}
                                onAppele={rafraichirAppels}
                              />
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}

          {/* Section saisie des résultats */}
          {section === 'resultats' && (
            <Card className="shadow-sm border-0">
              <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-clipboard2-pulse text-primary"></i>
                  <strong>Résultats à saisir ou à techniquer</strong>
                  <span className="badge bg-primary-subtle text-primary-emphasis border border-primary-subtle">
                    {resultats.length}
                  </span>
                </div>
                <Button variant="outline-info" size="sm" onClick={handlePrintBarcodes} title="Imprimer les codes barre">
                  <i className="bi bi-upc-scan me-1"></i>Codes barre
                </Button>
              </Card.Header>
              <Card.Body className="p-0">
                <Table responsive striped hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Reçu le</th>
                      <th>N°Prestation</th>
                      <th>Designation</th>
                      <th>Patient</th>
                      <th className="text-end pe-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingResultats ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4">
                          <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                          Chargement des résultats à saisir...
                        </td>
                      </tr>
                    ) : resultatsError ? (
                      <tr>
                        <td colSpan={5} className="text-center text-danger py-4">
                          {resultatsError}
                        </td>
                      </tr>
                    ) : resultats.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted">
                          <i className="bi bi-clipboard2-check fs-4 d-block mb-1"></i>
                          Aucun résultat à saisir trouvé pour la période sélectionnée.
                        </td>
                      </tr>
                    ) : (
                      resultats.map((item) => (
                        <tr key={item._id ?? item.IDHOSPITALISATION ?? JSON.stringify(item)}>
                          <td className="ps-3">{item.DATERECEPTIONNER ? new Date(item.DATERECEPTIONNER).toISOString().slice(0, 10) : ''}</td>
                          <td className="fw-semibold">{item.CodePrestation ?? ''}</td>
                          <td>{item.Designationtypeacte ?? item.IDTYPE_ACTE ?? ''}</td>
                          <td>{item.PatientP ?? ''}</td>
                          <td className="text-end pe-3 text-nowrap">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setSelectedIdHospitalisation(item._id ?? item.IDHOSPITALISATION ?? '');
                                setSaisieInitialProps({
                                  ProvenanceExamen: item.ProvenanceExamen ?? item.Provenance ?? '',
                                  NIdentificationExamen: item.NIdentificationExamen ?? item.NIdentification ?? '',
                                  Externe_Interne: item.Externe_Interne ?? item.externeInterne ?? '',
                                  CONCLUSIONGENE: item.CONCLUSIONGENE ?? item.Conclusion ?? '',
                                  idMedecin: item.idMedecin ?? item.MedecinId ?? '',
                                });
                                setShowSaisieResultatModal(true);
                              }}
                              title="Saisir les résultats"
                            >
                              <i className="bi bi-pencil-square me-1"></i>Saisir
                            </Button>
                            <Button
                              variant="outline-success"
                              size="sm"
                              className="ms-2"
                              disabled={envoyerBilogisteId === item._id}
                              onClick={() => handleEnvoyerBilogiste(item._id)}
                              title="Envoyer au biologiste"
                            >
                              {envoyerBilogisteId === item._id ? (
                                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                              ) : (
                                <i className="bi bi-send"></i>
                              )}
                            </Button>
                            <Button
                              variant="outline-danger"
                              size="sm"
                              className="ms-2"
                              disabled={annulerningId === item._id}
                              onClick={() => handleAnnulerReception(item._id)}
                              title="Annuler la réception"
                            >
                              {annulerningId === item._id ? (
                                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                              ) : (
                                <i className="bi bi-x-circle"></i>
                              )}
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}
        </>
      )}

      {typeof document !== 'undefined' && createPortal(
        <div className="barcode-print-area" style={{ display: 'none' }}>
          <h2 className="text-center">Table des Codes Barre</h2>
          <Table bordered className="align-middle">
            <thead>
              <tr>
                <th>Receptionné le</th>
                <th>N°Prestation</th>
                <th>Designation</th>
                <th>Patient</th>
                <th>Code Barre</th>
              </tr>
            </thead>
            <tbody>
              {resultats.map((item) => (
                <tr key={`print-${item._id ?? item.IDHOSPITALISATION ?? JSON.stringify(item)}`}>
                  <td>{item.DATERECEPTIONNER ? new Date(item.DATERECEPTIONNER).toISOString().slice(0, 10) : ''}</td>
                  <td>{item.CodePrestation ?? ''}</td>
                  <td>{item.Designationtypeacte ?? ''}</td>
                  <td>{item.PatientP ?? ''}</td>
                  <td>
                    {item.numeroAutomate && (
                      <Barcode
                        value={String(item.numeroAutomate)}
                        text={`${item.CodePrestation ?? ''}-${item.numeroAutomate}`}
                        width={1.5}
                        height={40}
                        fontSize={12}
                        displayValue={true}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>, document.body)}

      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          html, body {
            height: auto !important;
            overflow: visible !important;
          }
          body:has(> .barcode-print-area) > :not(.barcode-print-area) {
            display: none !important;
          }
          .barcode-print-area, .barcode-print-area * {
            visibility: visible !important;
          }
          .barcode-print-area {
            position: static;
            width: 100%;
            display: block !important;
            color: #000;
            font-size: 10px;
          }
          .barcode-print-area h2 { font-size: 18px; margin-bottom: 12px; }
          .barcode-print-area table {
            width: 100%;
            table-layout: fixed;
            border-collapse: collapse;
          }
          .barcode-print-area thead { display: table-header-group; }
          .barcode-print-area tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .barcode-print-area th, .barcode-print-area td {
            padding: 6px;
            overflow-wrap: anywhere;
          }
          .barcode-print-area th:last-child { width: 30%; }
          .barcode-print-area svg { max-width: 100%; height: auto; }
        }
      `}</style>

      {/* Modal pour Saisie des Résultats */}
      <Modal
        show={showSaisieResultatModal}
        onHide={() => setShowSaisieResultatModal(false)}
        fullscreen
        backdrop="static"
        keyboard={false}
      >
        <Modal.Header
          closeButton
          style={{
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: 'white',
            borderBottom: '2px solid #667eea',
            padding: '1.5rem'
          }}
        >
          {/* Afficher le code prestation */}
          <Modal.Title style={{ fontWeight: '600', fontSize: '1.3rem' }}>
            📋 Saisie des Résultats d'Examen
          </Modal.Title>
        </Modal.Header>
        <Modal.Body
          style={{
            maxHeight: 'calc(100vh - 160px)',
            overflowY: 'auto',
            padding: '2rem',
            background: '#f8f9fa'
          }}
        >
          <SaisieResultat
            idHospitalisation={selectedIdHospitalisation}
            ProvenanceExamen={saisieInitialProps.ProvenanceExamen}
            NIdentificationExamen={saisieInitialProps.NIdentificationExamen}
            Externe_Interne={saisieInitialProps.Externe_Interne}
            CONCLUSIONGENE={saisieInitialProps.CONCLUSIONGENE}
            idMedecin={saisieInitialProps.idMedecin}
          />
        </Modal.Body>
        <Modal.Footer
          style={{
            background: '#f1f3f5',
            borderTop: '1px solid #dee2e6',
            padding: '1rem 2rem',
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <Button
            variant="outline-secondary"
            onClick={() => setShowSaisieResultatModal(false)}
          >
            Fermer
          </Button>
        </Modal.Footer>
      </Modal>

    </Container>
    </LicenceModuleGuard>
  );
}
