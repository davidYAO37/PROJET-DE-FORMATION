'use client';

import { useState } from 'react';
import { Alert, Button, Form, Modal, Table } from 'react-bootstrap';
import MedicamentSearchSelect from '@/components/MedicamentSearchSelect';
import { useEntreprise } from '@/hooks/useEntreprise';
import { createPrintWindowA4, generatePrintFooter, generatePrintHeader } from '@/utils/printRecu';

interface LigneOrdonnance {
  designation: string;
  posologie: string;
  duree: string;
  qte: number;
}

interface OrdonnanceDentaireModalProps {
  show: boolean;
  onHide: () => void;
  patientNom: string;
  patientPrenoms: string;
  patientCodeDossier?: string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function OrdonnanceDentaireModal({
  show,
  onHide,
  patientNom,
  patientPrenoms,
  patientCodeDossier,
}: OrdonnanceDentaireModalProps) {
  const { entreprise } = useEntreprise();
  const [lignes, setLignes] = useState<LigneOrdonnance[]>([]);
  const [medicament, setMedicament] = useState<any | null>(null);
  const [designationLibre, setDesignationLibre] = useState('');
  const [posologie, setPosologie] = useState('');
  const [duree, setDuree] = useState('');
  const [qte, setQte] = useState(1);
  const [erreur, setErreur] = useState('');
  const medecin = typeof window !== 'undefined' ? localStorage.getItem('nom_utilisateur') || '' : '';

  const ajouterLigne = () => {
    const designation = medicament?.Designation || designationLibre.trim();
    if (!designation) { setErreur('Précisez un médicament ou une désignation'); return; }
    setLignes((prev) => [...prev, { designation, posologie, duree, qte: Math.max(1, qte) }]);
    setMedicament(null);
    setDesignationLibre('');
    setPosologie('');
    setDuree('');
    setQte(1);
    setErreur('');
  };

  const imprimer = () => {
    if (lignes.length === 0) { setErreur('Ajoutez au moins une ligne'); return; }
    const lignesHtml = lignes.map((l, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td><strong>${esc(l.designation)}</strong></td>
        <td>${esc(l.posologie) || '—'}</td>
        <td style="text-align:center">${esc(l.duree) || '—'}</td>
        <td style="text-align:center">${l.qte}</td>
      </tr>`).join('');
    const html = `
      <h2 style="text-align:center;margin-bottom:4px">ORDONNANCE</h2>
      <div class="info-grid" style="margin-top:16px">
        <div><strong>Patient :</strong> ${esc(patientNom)} ${esc(patientPrenoms)}</div>
        <div><strong>Dossier :</strong> ${esc(patientCodeDossier || '—')}</div>
        <div><strong>Date :</strong> ${new Date().toLocaleDateString('fr-FR')}</div>
      </div>
      <table class="table" style="margin-top:16px">
        <thead>
          <tr>
            <th style="width:5%">N°</th>
            <th style="width:45%">Produit</th>
            <th style="width:25%">Posologie</th>
            <th style="width:15%">Durée</th>
            <th style="width:10%">Qté</th>
          </tr>
        </thead>
        <tbody>${lignesHtml}</tbody>
      </table>
      <div style="margin-top:60px;display:flex;justify-content:flex-end">
        <div style="text-align:center;min-width:240px">
          <strong>Le praticien</strong><br/>${esc(medecin)}<br/><br/><br/>
          <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
        </div>
      </div>`;
    createPrintWindowA4(
      `Ordonnance — ${patientNom} ${patientPrenoms}`,
      generatePrintHeader(entreprise),
      html,
      generatePrintFooter(entreprise)
    );
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered backdrop="static">
      <Modal.Header closeButton>
        <Modal.Title>Ordonnance</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {erreur && <Alert variant="danger" dismissible onClose={() => setErreur('')}>{erreur}</Alert>}
        <div className="text-muted small mb-3">
          Patient : <strong>{patientNom} {patientPrenoms}</strong>
        </div>

        <Form.Group className="mb-2">
          <Form.Label>Produit (catalogue pharmacie)</Form.Label>
          <MedicamentSearchSelect
            value={medicament}
            onSelect={setMedicament}
            placeholder="Rechercher un produit..."
          />
        </Form.Group>
        <Form.Group className="mb-2">
          <Form.Label>Ou désignation libre</Form.Label>
          <Form.Control
            size="sm"
            placeholder="Ex. Amoxicilline 500 mg gélule"
            value={designationLibre}
            onChange={(e) => { setDesignationLibre(e.target.value); if (e.target.value) setMedicament(null); }}
          />
        </Form.Group>
        <div className="d-flex gap-2 mb-2">
          <Form.Group className="flex-grow-1">
            <Form.Label>Posologie</Form.Label>
            <Form.Control
              size="sm" placeholder="Ex. 1 gélule x 3 / jour"
              value={posologie} onChange={(e) => setPosologie(e.target.value)}
            />
          </Form.Group>
          <Form.Group>
            <Form.Label>Durée</Form.Label>
            <Form.Control
              size="sm" style={{ width: 110 }} placeholder="7 jours"
              value={duree} onChange={(e) => setDuree(e.target.value)}
            />
          </Form.Group>
          <Form.Group>
            <Form.Label>Qté</Form.Label>
            <Form.Control
              size="sm" type="number" min={1} style={{ width: 80 }}
              value={qte} onChange={(e) => setQte(Number(e.target.value) || 1)}
            />
          </Form.Group>
        </div>
        <Button size="sm" variant="outline-primary" onClick={ajouterLigne}>
          <i className="bi bi-plus-lg me-1"></i>Ajouter la ligne
        </Button>

        {lignes.length > 0 && (
          <Table size="sm" bordered hover className="mt-3">
            <thead className="table-light">
              <tr><th>N°</th><th>Produit</th><th>Posologie</th><th>Durée</th><th>Qté</th><th></th></tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={i}>
                  <td className="text-center">{i + 1}</td>
                  <td>{l.designation}</td>
                  <td>{l.posologie || '—'}</td>
                  <td className="text-center">{l.duree || '—'}</td>
                  <td className="text-center">{l.qte}</td>
                  <td className="text-center">
                    <Button size="sm" variant="outline-danger" onClick={() => setLignes((p) => p.filter((_, j) => j !== i))}>
                      <i className="bi bi-trash"></i>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>Fermer</Button>
        <Button variant="primary" onClick={imprimer} disabled={lignes.length === 0}>
          <i className="bi bi-printer me-1"></i>Imprimer l'ordonnance
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
