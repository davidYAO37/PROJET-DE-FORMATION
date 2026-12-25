'use client';
import { useState, useEffect } from 'react';
import { Modal, Button, Table, Badge, Spinner, Form } from 'react-bootstrap';
import { FaMoneyBillWave, FaUser, FaCalendarAlt, FaFileInvoice } from 'react-icons/fa';
import { useProvisionPatient, isCautionMode, isCautionAvailable } from '@/hooks/useProvisionPatient';
import RecuEncaissementModal from './RecuEncaissementModal';

interface FactureNonSoldee {
  id: string;
  code: string;
  idPatient?: string;
  patient: string;
  designation: string;
  montantRestant: number;
  type: 'facturation' | 'consultation';
  statut: string;
  date: string;
  medecin?: string;
  assure?: string;
}

interface FacturesNonSoldesModalProps {
  show: boolean;
  onHide: () => void;
  onPaiementSuccess?: () => void;
}

const formatDateJMA = (value: string): string => {
  if (!value) return '-';
  const d = new Date(value);
  if (!isNaN(d.getTime())) {
    const jj = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${jj}/${mm}/${d.getFullYear()}`;
  }
  const m = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return value;
};

export default function FacturesNonSoldesModal({ show, onHide, onPaiementSuccess }: FacturesNonSoldesModalProps) {
  const [factures, setFactures] = useState<FactureNonSoldee[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Pour le tris et recherche
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'patient' | 'designation' | 'date'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // États pour le modal de paiement
  const [showPaiementModal, setShowPaiementModal] = useState(false);
  const [selectedFacture, setSelectedFacture] = useState<FactureNonSoldee | null>(null);
  const [montantClient, setMontantClient] = useState('');
  const [modesPaiement, setModesPaiement] = useState<any[]>([]);
  const [modePaiement, setModePaiement] = useState('');
  const [loadingPaiement, setLoadingPaiement] = useState(false);
  const [encaissementRecu, setEncaissementRecu] = useState<any | null>(null);
  const provision = useProvisionPatient(selectedFacture?.idPatient);
  const cautionDisponible = isCautionAvailable(provision, selectedFacture?.montantRestant || 0);

  const fetchOptsNoCache: RequestInit = {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  };

  const extraireListeFacturesApi = (data: unknown): any[] => {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)) {
      return (data as { data: any[] }).data;
    }
    return [];
  };

  useEffect(() => {
    if (show) {
      void chargerFactures();
    }
  }, [show]);

  const chargerFactures = async (options?: { retryIfSuspiciousEmpty?: boolean; countBefore?: number }) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/facturesnonsoldees', fetchOptsNoCache);
      if (response.ok) {
        const data = await response.json();
        const facturesBrutes = extraireListeFacturesApi(data);

        // Appliquer la logique de vérification des encaissements (un seul appel API)
        const facturesUtiles = facturesBrutes.filter((facture) => Number(facture.montantRestant) > 0 && facture.id);
        const factureIds: string[] = [];
        const consultationIds: string[] = [];
        for (const f of facturesUtiles) {
          const id = String(f.id).trim();
          if (f.type === 'consultation') consultationIds.push(id);
          else factureIds.push(id);
        }

        const queryParts: string[] = [];
        if (factureIds.length) queryParts.push(`idFacturations=${encodeURIComponent(factureIds.join(','))}`);
        if (consultationIds.length) queryParts.push(`idConsultations=${encodeURIComponent(consultationIds.join(','))}`);
        const encaissementsQuery = queryParts.length ? `/api/encaissementcaisse?${queryParts.join('&')}` : null;

        const encaissementsByKey: Record<string, number> = {};
        if (encaissementsQuery) {
          const encaissements = await fetch(encaissementsQuery, fetchOptsNoCache);
          if (encaissements.ok) {
            const encaissementsData = await encaissements.json();
            for (const enc of (encaissementsData.data || [])) {
              const key = enc.IDFACTURATION || enc.IDCONSULTATION;
              if (key) {
                encaissementsByKey[key] = (encaissementsByKey[key] || 0) + (Number(enc.Montantencaisse) || 0);
              }
            }
          }
        }

        const facturesFiltrees: any[] = [];
        for (const facture of facturesUtiles) {
          const sommeEncaissements = encaissementsByKey[String(facture.id).trim()] || 0;
          const resteReel = Number(facture.montantRestant) - sommeEncaissements;

          // Si le reste à payer - la somme des encaissements = 0, on n'affiche pas
          if (resteReel <= 0) continue;

          // Sinon on affiche avec le reste réel
          facturesFiltrees.push({
            ...facture,
            montantRestant: resteReel
          });
        }

        // Inclure aussi les factures sans ID connues (sans encaissement)
        for (const facture of facturesBrutes) {
          if (!facture.id && Number(facture.montantRestant) > 0) {
            facturesFiltrees.push(facture);
          }
        }

        setFactures(facturesFiltrees);

        if (
          options?.retryIfSuspiciousEmpty &&
          (options.countBefore ?? 0) > 1 &&
          facturesFiltrees.length === 0
        ) {
          await new Promise((r) => setTimeout(r, 900));
          await chargerFactures();
        }
      } else {
        setError('Erreur lors du chargement des factures');
        setFactures([]);
      }
    } catch (err) {
      setError('Erreur de connexion');
      setFactures([]);
    } finally {
      setLoading(false);
    }
  };

  // Fonction de tri et filtrage
  const getSortedAndFilteredFactures = () => {
    const term = searchTerm.toLowerCase().trim();
    let filteredFactures = factures.filter(facture =>
      facture.patient.toLowerCase().includes(term) ||
      facture.designation.toLowerCase().includes(term) ||
      (facture.code || '').toLowerCase().includes(term) 
    );

    return filteredFactures.sort((a, b) => {
      let aValue: string | number;
      let bValue: string | number;

      switch (sortBy) {
        case 'patient':
          aValue = a.patient.toLowerCase();
          bValue = b.patient.toLowerCase();
          break;
        case 'designation':
          aValue = a.designation.toLowerCase();
          bValue = b.designation.toLowerCase();
          break;
        case 'date':
          aValue = new Date(a.date).getTime();
          bValue = new Date(b.date).getTime();
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  };

  const handleSort = (field: 'patient' | 'designation' | 'date') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Fonction pour gérer le paiement
  const handleSolder = (facture: FactureNonSoldee) => {
    setSelectedFacture(facture);
    setMontantClient(facture.montantRestant.toString());
    setShowPaiementModal(true);
  };

  const handlePaiement = async () => {
    if (!selectedFacture || !montantClient || !modePaiement) {
      alert('Veuillez remplir tous les champs');
      return;
    }

    setLoadingPaiement(true);
    try {
      // utilisateur connecté
      const utilisateur = localStorage.getItem('nom_utilisateur') || '';
      const response = await fetch('/api/encaissementcaisse', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({
          type: selectedFacture.type,
          TotalapayerPatient: selectedFacture.montantRestant || 0,
          Montantencaisse: parseFloat(montantClient),
          Modepaiement: modePaiement,
          Utilisateur: utilisateur,
          IDFACTURATION: selectedFacture.type === 'consultation' ? '' : selectedFacture.id,
          IDCONSULTATION: selectedFacture.type === 'consultation' ? selectedFacture.id : undefined

        }),
      });

      if (response.ok) {
        const countAvantRefresh = factures.length;
        const resData = await response.json().catch(() => null);
        let encaissementCree = resData?.data?.encaissement || null;

        // Repli : si l'API ne renvoie pas l'encaissement, on recharge le dernier lié
        if (!encaissementCree) {
          try {
            const param = selectedFacture.type === 'consultation'
              ? `idConsultation=${encodeURIComponent(selectedFacture.id)}`
              : `idFacturation=${encodeURIComponent(selectedFacture.id)}`;
            const resEnc = await fetch(`/api/encaissementcaisse?${param}`, fetchOptsNoCache);
            if (resEnc.ok) {
              const encData = await resEnc.json();
              encaissementCree = Array.isArray(encData?.data) && encData.data.length > 0 ? encData.data[0] : null;
            }
          } catch {
            encaissementCree = null;
          }
        }

        setShowPaiementModal(false);
        setMontantClient('');
        setModePaiement('');
        setSelectedFacture(null);
        // Affiche le reçu d'encaissement (ticket 80 mm) juste après l'enregistrement
        if (encaissementCree) {
          setEncaissementRecu(encaissementCree);
        } else {
          alert('Paiement enregistré avec succès');
        }
        // Laisser le temps au POST d’être visible côté MongoDB (serverless / latence réseau).
        await new Promise((r) => setTimeout(r, 450));
        await chargerFactures({
          retryIfSuspiciousEmpty: true,
          countBefore: countAvantRefresh,
        });
        onPaiementSuccess?.();
      } else {
        alert('Erreur lors de l\'enregistrement du paiement');
      }
    } catch {
      alert('Erreur de connexion');
    } finally {
      setLoadingPaiement(false);
    }
  };

  const getTypeBadge = (type: string) => {
    const variant = type === 'facturation' ? '#0d6efd' : '#198754';
    const icon = type === 'facturation' ? <FaFileInvoice /> : <FaMoneyBillWave />;
    return (
      <span
        className="d-flex align-items-center gap-1"
        style={{
          fontSize: '0.75rem',
          padding: '0.25rem 0.5rem',
          backgroundColor: variant,
          color: 'white',
          borderRadius: '0.375rem',
          display: 'inline-flex',
          alignItems: 'center',
          fontWeight: 500
        }}
      >
        {icon}
        {type === 'facturation' ? 'Facturation' : 'Consultation'}
      </span>
    );
  };

  const getStatutBadge = (statut: string) => {
    const variant = statut === 'Payé' ? '#198754' : statut === 'En cours de Paiement' ? '#ffc107' : '#dc3545';
    return (
      <span
        style={{
          fontSize: '0.75rem',
          padding: '0.25rem 0.5rem',
          backgroundColor: variant,
          color: 'white',
          borderRadius: '0.375rem',
          display: 'inline-block',
          fontWeight: 500
        }}
      >
        {statut}
      </span>
    );
  };
  // Récupérer les modes de paiement depuis le modèle
  useEffect(() => {
    const fetchModesPaiement = async () => {
      try {
        const response = await fetch('/api/modepaiement');
        if (!response.ok) {
          setModesPaiement([]);
          return;
        }
        const result = await response.json();
        if (result?.data && Array.isArray(result.data)) {
          setModesPaiement(result.data);
        } else {
          setModesPaiement([]);
        }
      } catch {
        setModesPaiement([]);
      }
    };

    fetchModesPaiement();
  }, []);

  return (
    <Modal
 show={show}
 onHide={onHide}
 size="xl"
 centered
 
 dialogClassName="modal-90w" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="bg-primary text-white">
        <Modal.Title className="d-flex align-items-center gap-2">
          <FaMoneyBillWave size={24} />
          Factures à Solder
        </Modal.Title>
      </Modal.Header>

      <Modal.Body className="p-4">
        {/* Interface de recherche et de tri */}
        <div className="row mb-4">
          <div className="col-md-6">
            <div className="input-group">
              <span className="input-group-text">
                <FaUser />
              </span>
              <input
                type="text"
                className="form-control"
                placeholder="Rechercher par patient ou désignation..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="col-md-6">
            <div className="btn-group w-100" role="group">
              <button
                className={`btn ${sortBy === 'patient' ? 'btn-primary' : 'btn-outline-primary'}`}
                onClick={() => handleSort('patient')}
              >
                Patient {sortBy === 'patient' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
              <button
                className={`btn ${sortBy === 'designation' ? 'btn-primary' : 'btn-outline-primary'}`}
                onClick={() => handleSort('designation')}
              >
                Désignation {sortBy === 'designation' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
              <button
                className={`btn ${sortBy === 'date' ? 'btn-primary' : 'btn-outline-primary'}`}
                onClick={() => handleSort('date')}
              >
                Date {sortBy === 'date' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-5">
            <Spinner animation="border" variant="primary" className="me-2" />
            <span>Chargement des factures...</span>
          </div>
        ) : error ? (
          <div className="alert alert-danger text-center">
            {error}
          </div>
        ) : getSortedAndFilteredFactures().length === 0 ? (
          <div className="text-center py-5 text-muted">
            <FaMoneyBillWave size={48} className="mb-3" />
            <h5>Aucune facture trouvée</h5>
            <p>Essayez de modifier votre recherche ou vos filtres</p>
          </div>
        ) : (
          <div className="table-responsive">
            <Table hover className="align-middle">
              <thead className="table-light">
                <tr>
                  <th className="text-nowrap">Code</th>
                  <th className="text-nowrap">Patient</th>
                  <th className="text-nowrap">Désignation</th>
                  <th className="text-nowrap">Reste à payer</th>
                  <th className="text-nowrap">Date</th>
                  <th className="text-nowrap">Médecin</th>
                  {/* <th className="text-nowrap">Assuré</th> */}
                  <th className="text-nowrap">Action</th>
                </tr>
              </thead>
              <tbody>
                {getSortedAndFilteredFactures().map((facture) => (
                  <tr key={facture.id}>
                    <td className="text-nowrap">
                      <code className="bg-light px-2 py-1 rounded">{facture.code}</code>
                    </td>
                    <td className="text-nowrap">
                      <div className="d-flex align-items-center gap-2">
                        <FaUser className="text-muted" size={14} />
                        <span>{facture.patient}</span>
                      </div>
                    </td>
                    <td className="text-nowrap">{facture.designation}</td>
                    <td className="text-nowrap">
                      <div className="d-flex align-items-center gap-2">
                        <span className="fw-bold text-danger">
                          {facture.montantRestant.toLocaleString()} FCFA
                        </span>
                      </div>
                    </td>
                    <td className="text-nowrap">
                      <div className="d-flex align-items-center gap-1">
                        <FaCalendarAlt className="text-muted" size={14} />
                        <span>{formatDateJMA(facture.date)}</span>
                      </div>
                    </td>
                    <td className="text-nowrap text-muted">
                      {facture.medecin || '-'}
                    </td>
                    {/* <td className="text-nowrap">
                      {facture.assure ? (
                        <span 
                          style={{ 
                            fontSize: '0.75rem', 
                            padding: '0.25rem 0.5rem',
                            backgroundColor: '#0dcaf0',
                            color: 'white',
                            borderRadius: '0.375rem',
                            display: 'inline-block',
                            fontWeight: 500
                          }}
                        >
                          {facture.assure}
                        </span>
                      ) : (
                        <span 
                          style={{ 
                            fontSize: '0.75rem', 
                            padding: '0.25rem 0.5rem',
                            backgroundColor: '#6c757d',
                            color: 'white',
                            borderRadius: '0.375rem',
                            display: 'inline-block',
                            fontWeight: 500
                          }}
                        >
                          Non assuré
                        </span>
                      )}
                    </td> */}
                    <td className="text-nowrap">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => handleSolder(facture)}
                        disabled={loadingPaiement}
                      >
                        <FaMoneyBillWave className="me-1" />
                        Solder
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}

        {!loading && !error && getSortedAndFilteredFactures().length > 0 && (
          <div className="mt-3 p-3 bg-light rounded">
            <div className="row text-center">
              <div className="col-md-4">
                <h6 className="text-muted mb-1">Total des factures</h6>
                <h4 className="text-primary mb-0">{getSortedAndFilteredFactures().length}</h4>
              </div>
              <div className="col-md-4">
                <h6 className="text-muted mb-1">Montant total dû</h6>
                <h4 className="text-danger mb-0">
                  {getSortedAndFilteredFactures().reduce((sum, f) => sum + f.montantRestant, 0).toLocaleString()} FCFA
                </h4>
              </div>
              <div className="col-md-4">
                <h6 className="text-muted mb-1">Moyenne par facture</h6>
                <h4 className="text-info mb-0">
                  {Math.round(getSortedAndFilteredFactures().reduce((sum, f) => sum + f.montantRestant, 0) / getSortedAndFilteredFactures().length).toLocaleString()} FCFA
                </h4>
              </div>
            </div>
          </div>
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Fermer
        </Button>
        {!loading && !error && factures.length > 0 && (
          <Button variant="primary" onClick={() => { void chargerFactures(); }}>
            <i className="bi bi-arrow-clockwise me-2"></i>
            Actualiser
          </Button>
        )}
      </Modal.Footer>

      {/* Modal de paiement */}
      <Modal
 show={showPaiementModal}
 onHide={() => setShowPaiementModal(false)}
 size="lg"
 centered backdrop="static" keyboard={false}>
        <Modal.Header closeButton className="bg-success text-white">
          <Modal.Title>
            <FaMoneyBillWave className="me-2" />
            Solder la facture
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedFacture && (
            <div>
              <div className="alert alert-info">
                <h6 className="mb-2">Détails de la facture</h6>
                <div className="row">
                  <div className="col-md-6">
                    <strong>Patient:</strong> {selectedFacture?.patient || ''}
                  </div>
                  <div className="col-md-6">
                    <strong>Désignation:</strong> {selectedFacture?.designation || ''}
                  </div>
                  <div className="col-md-6">
                    <strong>Montant dû:</strong> {selectedFacture?.montantRestant?.toLocaleString() || '0'} FCFA
                  </div>
                  <div className="col-md-6">
                    <strong>Type:</strong> {selectedFacture?.type || ''}
                  </div>
                </div>
              </div>

              <Form>
                <Form.Group className="mb-3">
                  <Form.Label>Montant paye par le client</Form.Label>
                  <Form.Control
                    type="number"
                    value={montantClient}
                    onChange={(e: any) => setMontantClient(e.target.value)}
                    placeholder="Entrez le montant paye"
                    min="0"
                    max={selectedFacture?.montantRestant || 0}
                  />
                </Form.Group>

                <Form.Group className="mb-1">
                  <Form.Label>Mode de Paiement</Form.Label>
                  <Form.Select
                    className="border-info fw-bold text-info"
                    size="lg"
                    name="modePaiement"
                    value={modePaiement}
                    onChange={(e: any) => {
                      const selected = e.target.value;
                      if (isCautionMode(selected) && !cautionDisponible) {
                        alert('Le patient n\'a pas de caution suffisante pour ce montant. Le mode Caution n\'est pas disponible.');
                        return;
                      }
                      setModePaiement(selected);
                    }}
                  >
                    <option value="">-- Sélectionner --</option>

                    {modesPaiement.map((mode) => (
                      <option
                        key={mode._id}
                        value={mode.Modepaiement}
                        disabled={isCautionMode(mode.Modepaiement) && !cautionDisponible}
                        title={isCautionMode(mode.Modepaiement) && !cautionDisponible ? 'Le patient n\'a pas de caution suffisante pour ce montant' : undefined}
                      >
                        {mode.Modepaiement}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>

                <div className="alert alert-warning">
                  <strong>Reste à payer après paiement:</strong>{" "}
                  {((selectedFacture?.montantRestant || 0) - parseFloat(montantClient || '0')).toLocaleString()} FCFA
                </div>
              </Form>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowPaiementModal(false)}>
            Annuler
          </Button>
          <Button
            variant="success"
            onClick={handlePaiement}
            disabled={loadingPaiement || !montantClient || !modePaiement}
          >
            {loadingPaiement ? (
              <>
                <Spinner as="span" animation="border" size="sm" className="me-2" />
                Traitement...
              </>
            ) : (
              <>
                <FaMoneyBillWave className="me-2" />
                Enregistrer le paiement
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Reçu affiché juste après l'enregistrement d'une facture soldée */}
      <RecuEncaissementModal
        show={!!encaissementRecu}
        onHide={() => setEncaissementRecu(null)}
        encaissement={encaissementRecu}
        justeEnregistre
      />
    </Modal>
  );
}
