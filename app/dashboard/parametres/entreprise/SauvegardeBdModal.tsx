'use client';
import React, { useEffect, useState } from 'react';
import { Modal, Button, Form, Table, Spinner, Alert } from 'react-bootstrap';
import { FaSave, FaUpload, FaSync } from 'react-icons/fa';
import { Entreprise } from '@/types/entreprise';

interface SauvegardeInfo {
  dossier: string;
  base: string;
  date: string | null;
  collections: number;
  totalDocuments: number;
  tailleOctets: number;
}

interface Props {
  show: boolean;
  onHide: () => void;
  entreprises: Entreprise[];
  onNotify: (message: string, variant: 'success' | 'info' | 'danger') => void;
}

function formatTaille(octets: number): string {
  if (octets >= 1024 * 1024 * 1024) return `${(octets / (1024 * 1024 * 1024)).toFixed(1)} Go`;
  if (octets >= 1024 * 1024) return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
  if (octets >= 1024) return `${(octets / 1024).toFixed(1)} Ko`;
  return `${octets} o`;
}

export default function SauvegardeBdModal({ show, onHide, entreprises, onNotify }: Props) {
  const [dossierRacine, setDossierRacine] = useState('');
  const [sauvegardes, setSauvegardes] = useState<SauvegardeInfo[]>([]);
  const [chargementListe, setChargementListe] = useState(false);

  const [entrepriseId, setEntrepriseId] = useState('');
  const [enCours, setEnCours] = useState<'sauvegarde' | 'restauration' | null>(null);

  const [sauvegardeARestaurer, setSauvegardeARestaurer] = useState<SauvegardeInfo | null>(null);
  const [confirmation, setConfirmation] = useState('');

  const entreprisesAvecBase = entreprises.filter((e) => e._id && e.dbName);
  const entrepriseCible = entreprisesAvecBase.find((e) => e._id === entrepriseId);

  const chargerListe = async () => {
    setChargementListe(true);
    try {
      const res = await fetch('/api/adminsuper/sauvegarde', { credentials: 'include' });
      const data = await res.json();
      if (res.ok) {
        setDossierRacine(data.dossierRacine || '');
        setSauvegardes(data.sauvegardes || []);
      }
    } catch {
      // liste non disponible : le modal reste utilisable pour sauvegarder
    } finally {
      setChargementListe(false);
    }
  };

  useEffect(() => {
    if (show) {
      chargerListe();
      setSauvegardeARestaurer(null);
      setConfirmation('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const lancerSauvegarde = async () => {
    if (!entrepriseId) return;
    setEnCours('sauvegarde');
    try {
      const res = await fetch('/api/adminsuper/sauvegarde', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ entrepriseId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Échec de la sauvegarde');
      onNotify(`${data.message} — ${data.chemin}`, 'success');
      chargerListe();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Échec de la sauvegarde', 'danger');
    } finally {
      setEnCours(null);
    }
  };

  const lancerRestauration = async () => {
    if (!sauvegardeARestaurer || !entrepriseCible?.dbName) return;
    setEnCours('restauration');
    try {
      const res = await fetch('/api/adminsuper/restauration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          entrepriseId,
          dossier: sauvegardeARestaurer.dossier,
          confirmation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Échec de la restauration');
      onNotify(data.message, 'success');
      setSauvegardeARestaurer(null);
      setConfirmation('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Échec de la restauration', 'danger');
    } finally {
      setEnCours(null);
    }
  };

  return (
    <Modal show={show} onHide={() => enCours === null && onHide()} size="lg" centered backdrop="static" keyboard={false}>
      <Modal.Header closeButton={enCours === null}>
        <Modal.Title>Sauvegarde / Restauration de base</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form.Group>
          <Form.Label>Base de données (entreprise)</Form.Label>
          <Form.Select
            value={entrepriseId}
            disabled={enCours !== null}
            onChange={(e) => {
              setEntrepriseId(e.target.value);
              setSauvegardeARestaurer(null);
              setConfirmation('');
            }}
          >
            <option value="">Choisir une entreprise et sa base</option>
            {entreprisesAvecBase.map((item) => (
              <option key={item._id} value={item._id}>{item.NomSociete} — {item.dbName}</option>
            ))}
          </Form.Select>
        </Form.Group>

        <div className="d-flex align-items-center mt-3 gap-2">
          <Button
            variant="primary"
            disabled={!entrepriseId || enCours !== null}
            onClick={lancerSauvegarde}
          >
            {enCours === 'sauvegarde' ? <Spinner size="sm" animation="border" className="me-2" /> : <FaSave className="me-2" />}
            Sauvegarder cette base
          </Button>
          <Button variant="outline-secondary" size="sm" onClick={chargerListe} disabled={chargementListe || enCours !== null}>
            <FaSync className={chargementListe ? 'fa-spin' : ''} />
          </Button>
        </div>
        {dossierRacine && (
          <Form.Text className="text-muted d-block mt-1">
            Les sauvegardes sont écrites dans <strong>{dossierRacine}</strong> — un fichier JSON par collection, importable dans MongoDB Compass.
          </Form.Text>
        )}

        <hr />
        <h6>Sauvegardes disponibles</h6>
        <div className="table-responsive" style={{ maxHeight: '260px', overflowY: 'auto' }}>
          <Table bordered hover size="sm" className="mb-0 align-middle">
            <thead className="table-light" style={{ position: 'sticky', top: 0 }}>
              <tr>
                <th>Dossier</th>
                <th>Base</th>
                <th>Date</th>
                <th>Documents</th>
                <th>Taille</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sauvegardes.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-muted py-3">Aucune sauvegarde dans {dossierRacine || 'le dossier prévu'}.</td></tr>
              ) : (
                sauvegardes.map((s) => (
                  <tr key={s.dossier}>
                    <td><code>{s.dossier}</code></td>
                    <td>{s.base}</td>
                    <td>{s.date ? new Date(s.date).toLocaleString('fr-FR') : '—'}</td>
                    <td className="text-end">{s.totalDocuments.toLocaleString('fr-FR')}</td>
                    <td className="text-end">{formatTaille(s.tailleOctets)}</td>
                    <td className="text-center">
                      <Button
                        variant="outline-warning"
                        size="sm"
                        disabled={enCours !== null || !entrepriseId}
                        title={entrepriseId ? 'Restaurer cette sauvegarde dans la base sélectionnée' : 'Sélectionnez d\'abord une base cible'}
                        onClick={() => { setSauvegardeARestaurer(s); setConfirmation(''); }}
                      >
                        <FaUpload className="me-1" />Restaurer
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </div>

        {sauvegardeARestaurer && entrepriseCible && (
          <Alert variant="danger" className="mt-3 mb-0">
            <strong>Restauration destructive.</strong> La base <code>{entrepriseCible.dbName}</code> sera
            entièrement remplacée par le contenu de <code>{sauvegardeARestaurer.dossier}</code>.
            <Form.Group className="mt-2">
              <Form.Label>Saisissez <code>{entrepriseCible.dbName}</code> pour confirmer :</Form.Label>
              <div className="d-flex gap-2">
                <Form.Control
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  placeholder={entrepriseCible.dbName}
                  disabled={enCours !== null}
                  autoFocus
                />
                <Button
                  variant="danger"
                  disabled={confirmation !== entrepriseCible.dbName || enCours !== null}
                  onClick={lancerRestauration}
                >
                  {enCours === 'restauration' ? <Spinner size="sm" animation="border" className="me-2" /> : null}
                  Restaurer
                </Button>
              </div>
            </Form.Group>
          </Alert>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide} disabled={enCours !== null}>Fermer</Button>
      </Modal.Footer>
    </Modal>
  );
}
