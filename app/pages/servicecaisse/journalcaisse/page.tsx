'use client';
import { useState, useEffect, useCallback } from 'react';
import { Card, Row, Col, Button, Form, Table, Badge, Spinner, Alert, InputGroup } from 'react-bootstrap';
import { FaPlus, FaPrint, FaTrash, FaEdit, FaSearch } from 'react-icons/fa';
import FicheCaisseModal from '@/app/pages/servicecomptabilite/components/FicheCaisseModal';
import ParametrageOperationsModal from '@/app/pages/servicecomptabilite/components/ParametrageOperationsModal';
import { printBonCaisse, type BonCaisseDoc } from '@/utils/printBonCaisse';
import { useEntreprise } from '@/hooks/useEntreprise';
import { useAuthUser } from '@/hooks/useAuthUser';

const today = () => new Date().toISOString().split('T')[0];

/**
 * « Opérations de caisse » — journal complet des bons d'entrée/sortie du
 * service caisse (droit « caisse_journal », donné par l'admin, accordé par
 * défaut aux comptables). La saisie des bons exige en plus
 * « caisse_operations », vérifiée aussi côté API.
 */
export default function JournalCaissePage() {
  const { entreprise } = useEntreprise();
  const { user: authUser, loading: authLoading } = useAuthUser();
  const [utilisateur, setUtilisateur] = useState('');
  const [docs, setDocs] = useState<BonCaisseDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);
  const [dateDebut, setDateDebut] = useState(today());
  const [dateFin, setDateFin] = useState(today());
  const [filtreType, setFiltreType] = useState('');
  const [recherche, setRecherche] = useState('');
  const [showFiche, setShowFiche] = useState(false);
  const [caisseIdEdition, setCaisseIdEdition] = useState<string | null>(null);
  const [showParametrageOperations, setShowParametrageOperations] = useState(false);

  const actions = authUser?.permissions?.actions || [];
  const isAdmin = authUser?.type === 'admin' || authUser?.type === 'adminsuper';
  const peutVoir = isAdmin || actions.includes('*') || actions.includes('caisse_journal') || actions.includes('caisse_operations');
  const peutSaisir = isAdmin || actions.includes('*') || actions.includes('caisse_operations');

  useEffect(() => {
    setUtilisateur(localStorage.getItem('nom_utilisateur') || '');
  }, []);

  const charger = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ dateDebut, dateFin });
      if (filtreType) params.set('typeC', filtreType);
      const res = await fetch(`/api/caisse?${params}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setDocs(json.data || []);
      }
    } finally {
      setLoading(false);
    }
  }, [dateDebut, dateFin, filtreType]);

  useEffect(() => {
    if (peutVoir) void charger();
  }, [charger, peutVoir]);

  const handleSupprimer = async (doc: BonCaisseDoc) => {
    if (doc.AjouterParC !== utilisateur && !isAdmin) {
      setMessage({ type: 'danger', text: 'Vous ne pouvez supprimer que vos propres enregistrements.' });
      return;
    }
    if (!window.confirm('Supprimer cet enregistrement ?')) return;
    const res = await fetch('/api/caisse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'supprimer', id: doc._id }),
    });
    const json = await res.json();
    if (json.success) {
      setMessage({ type: 'success', text: 'Bon annulé.' });
      void charger();
    } else {
      setMessage({ type: 'danger', text: json.message || 'Erreur.' });
    }
  };

  const docsFiltres = docs.filter(d =>
    !recherche || (d.Operation || '').toLowerCase().includes(recherche.toLowerCase()) ||
    (d.MOtif || '').toLowerCase().includes(recherche.toLowerCase()) ||
    (d.NomPrenoms || '').toLowerCase().includes(recherche.toLowerCase()) ||
    (d.AjouterParC || '').toLowerCase().includes(recherche.toLowerCase())
  );

  const totalEntrees = docsFiltres.filter(d => (d.typeC || '').includes('Entrée')).reduce((s, d) => s + (d.MOntantC || 0), 0);
  const totalSorties = docsFiltres.filter(d => (d.typeC || '').includes('Sortie')).reduce((s, d) => s + (d.MOntantC || 0), 0);

  if (authLoading) {
    return <div className="text-center py-5"><Spinner animation="border" /></div>;
  }
  if (!peutVoir) {
    return (
      <Alert variant="warning" className="text-center">
        Opérations de caisse réservées — droit « caisse_journal » requis (accordé par l'administrateur).
      </Alert>
    );
  }

  return (
    <div className="bg-light">
      <Row className="mb-3 align-items-center">
        <Col><h2>Opérations de caisse</h2></Col>
      </Row>

      <Card className="mb-3 border-0 shadow-sm">
        <Card.Body>
          <Row className="g-2 align-items-end">
            <Col md={2}>
              <Form.Label className="small fw-semibold">Du</Form.Label>
              <Form.Control type="date" size="sm" value={dateDebut} onChange={e => setDateDebut(e.target.value)} />
            </Col>
            <Col md={2}>
              <Form.Label className="small fw-semibold">Au</Form.Label>
              <Form.Control type="date" size="sm" value={dateFin} onChange={e => setDateFin(e.target.value)} />
            </Col>
            <Col md={2}>
              <Form.Label className="small fw-semibold">Type</Form.Label>
              <Form.Select size="sm" value={filtreType} onChange={e => setFiltreType(e.target.value)}>
                <option value="">Tous</option>
                <option value="Entrée de caisse">Entrée de caisse</option>
                <option value="Sortie de caisse">Sortie de caisse</option>
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Label className="small fw-semibold">Recherche</Form.Label>
              <InputGroup size="sm">
                <InputGroup.Text><FaSearch /></InputGroup.Text>
                <Form.Control
                  placeholder="Opération, motif, bénéficiaire, saisi par..."
                  value={recherche}
                  onChange={e => setRecherche(e.target.value)}
                />
              </InputGroup>
            </Col>
            <Col md={3} className="text-end">
              <Button size="sm" variant="outline-secondary" className="me-2" onClick={() => setShowParametrageOperations(true)}>
                Opérations
              </Button>
              <Button size="sm" variant="primary" className="me-2" onClick={() => void charger()} disabled={loading}>
                Actualiser
              </Button>
              {peutSaisir && (
                <Button size="sm" variant="success" onClick={() => { setCaisseIdEdition(null); setShowFiche(true); }}>
                  <FaPlus className="me-1" />Nouveau
                </Button>
              )}
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {message && (
        <Alert variant={message.type} className="py-2" dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <div className="d-flex gap-3 mb-3">
        <Badge bg="success" className="p-2">Entrées : {totalEntrees.toLocaleString('fr-FR')} F</Badge>
        <Badge bg="danger" className="p-2">Sorties : {totalSorties.toLocaleString('fr-FR')} F</Badge>
        <Badge bg="primary" className="p-2">Solde : {(totalEntrees - totalSorties).toLocaleString('fr-FR')} F</Badge>
      </div>

      <Card className="border-0 shadow-sm">
        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5"><Spinner animation="border" /></div>
          ) : docsFiltres.length === 0 ? (
            <div className="text-center py-5 text-muted">Aucun mouvement sur la période</div>
          ) : (
            <div className="table-responsive" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
              <Table striped bordered hover size="sm" className="mb-0 align-middle" style={{ fontSize: '0.85rem' }}>
                <thead className="table-dark sticky-top">
                  <tr>
                    <th>Date</th>
                    <th>Heure</th>
                    <th>Type</th>
                    <th>Opération</th>
                    <th>Motif</th>
                    <th>Bénéficiaire / Émetteur</th>
                    <th>Service</th>
                    <th className="text-end">Montant</th>
                    <th>Saisi par</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {docsFiltres.map((d) => {
                    const isEntree = (d.typeC || '').includes('Entrée');
                    return (
                      <tr key={d._id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{d.dAteC ? new Date(d.dAteC).toLocaleDateString('fr-FR') : ''}</td>
                        <td>{d.HeureC || ''}</td>
                        <td><Badge bg={isEntree ? 'success' : 'danger'}>{isEntree ? 'Entrée' : 'Sortie'}</Badge></td>
                        <td>{d.Operation || ''}</td>
                        <td>{d.MOtif || ''}</td>
                        <td>{d.NomPrenoms || ''}</td>
                        <td>{d.serviceC || ''}</td>
                        <td className={`text-end fw-bold ${isEntree ? 'text-success' : 'text-danger'}`}>
                          {(d.MOntantC || 0).toLocaleString('fr-FR')} F
                        </td>
                        <td>{d.AjouterParC || ''}</td>
                        <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                          <Button size="sm" variant="outline-dark" className="me-1 py-0 px-1" title="Imprimer le bon" onClick={() => printBonCaisse(d, entreprise)}>
                            <FaPrint />
                          </Button>
                          {peutSaisir && (
                            <>
                              <Button size="sm" variant="outline-primary" className="me-1 py-0 px-1" title="Modifier" onClick={() => { setCaisseIdEdition(d._id || null); setShowFiche(true); }}>
                                <FaEdit />
                              </Button>
                              <Button size="sm" variant="outline-danger" className="py-0 px-1" title="Annuler le bon" onClick={() => handleSupprimer(d)}>
                                <FaTrash />
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      <FicheCaisseModal
        show={showFiche}
        onHide={() => setShowFiche(false)}
        caisseId={caisseIdEdition}
        onSaved={() => void charger()}
      />
      <ParametrageOperationsModal
        show={showParametrageOperations}
        onHide={() => setShowParametrageOperations(false)}
      />
    </div>
  );
}
