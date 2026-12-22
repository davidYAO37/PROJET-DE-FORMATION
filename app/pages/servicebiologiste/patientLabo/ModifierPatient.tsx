"use client";

import { useEffect, useState } from "react";
import { Modal, Button, Form, Alert, Spinner, Row, Col } from "react-bootstrap";
import SocietePatientModal from "@/components/SocietePatientModal";
import { logFetchIssue } from "@/lib/clientFetchLog";
import { ageEnAnnees, dateDuJourISO, erreurDateNaissance, formaterAgePatient } from "@/lib/agePatient";

interface Assurance {
  _id: string;
  nom: string;
  designationassurance?: string;
}

interface ModifierPatientProps {
  show: boolean;
  handleClose: () => void;
  patient: any;
  onUpdate: (updatedPatient: any) => void;
}

const SECTION: React.CSSProperties = {
  border: '1px solid #e9ecef',
  borderRadius: 12,
  padding: '16px 16px 4px',
  marginBottom: 16,
  background: '#fff',
};

const SECTION_TITRE: React.CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: '#0d6efd',
  marginBottom: 12,
};

function initiales(nom?: string, prenoms?: string): string {
  const n = (nom || '').trim();
  const p = (prenoms || '').trim();
  return `${p ? p[0] : ''}${n ? n[0] : ''}`.toUpperCase() || '?';
}

export default function ModifierPatient({ show, handleClose, patient, onUpdate }: ModifierPatientProps) {
  const [form, setForm] = useState<any>({});
  const [assurances, setAssurances] = useState<Assurance[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doublonPatients, setDoublonPatients] = useState<any[] | null>(null);

  // Modal société patient
  const [showSocieteModal, setShowSocieteModal] = useState(false);

  // Callback pour sélection société
  const handleSelectSociete = (societe: { _id: string; societe: string }) => {
    setForm((prev: any) => ({
      ...prev,
      SOCIETE_PATIENT: societe.societe,
      IDSOCIETEASSURANCE: societe._id
      // Le champ Assurance reste inchangé (il contient la designationassurance de l'assurance)
    }));
  };

  useEffect(() => {
    const fetchAssurances = async () => {
      try {
        const res = await fetch("/api/assurances");
        if (!res.ok) {
          logFetchIssue(res.status, "Erreur lors du chargement des assurances");
          setAssurances([]);
          return;
        }
        const data = await res.json();
        setAssurances(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Erreur lors du chargement des assurances", err);
        setAssurances([]);
      }
    };
    fetchAssurances();
  }, []);

  useEffect(() => {
    if (patient) {
      setForm({
        Nom: patient.Nom || '',
        Prenoms: patient.Prenoms || '',
        Age_partient: patient.Age_partient ?? '',
        sexe: patient.sexe || '',
        Contact: patient.Contact || '',
        TarifPatient: patient.TarifPatient || '',
        Assurance: patient.Assurance || '',
        IDASSURANCE: patient.IDASSURANCE || '',
        Taux: patient.Taux || '',
        Matricule: patient.Matricule || '',
        Date_naisse: patient.Date_naisse ? new Date(patient.Date_naisse).toISOString().split('T')[0] : '',
        SOCIETE_PATIENT: patient.SOCIETE_PATIENT || '',
        IDSOCIETEASSURANCE: patient.IDSOCIETEASSURANCE || '',
        Souscripteur: patient.Souscripteur || '',
      });
      setErrorMsg(null);
      setDoublonPatients(null);
    }
  }, [patient]);

  const handleChange = (e: React.ChangeEvent<any>) => {
    const { name, value, type } = e.target;
    let val: any = value;
    if (type === 'number') val = value === '' ? undefined : Number(value);
    setForm((prev: any) => {
      let updatedForm = { ...prev, [name]: val };
      if (name === "Date_naisse" && value) {
        updatedForm.Age_partient = ageEnAnnees(value) ?? 0;
      }
      if (name === "TarifPatient" && value === "Non Assuré") {
        updatedForm.IDASSURANCE = '';
        updatedForm.Assurance = '';
        updatedForm.Taux = '';
        updatedForm.Matricule = '';
        updatedForm.SOCIETE_PATIENT = '';
        updatedForm.IDSOCIETEASSURANCE = '';
        updatedForm.Souscripteur = '';
      }
      // Ouvrir le modal si on sélectionne une assurance
      if (name === "IDASSURANCE" && value) {
        // Mettre à jour le champ Assurance avec la designationassurance de l'assurance sélectionnée
        const selectedAssurance = assurances.find(ass => ass._id === value);
        if (selectedAssurance) {
          updatedForm.Assurance = selectedAssurance.designationassurance || selectedAssurance.nom || '';
        }
        setShowSocieteModal(true);
      }
      return updatedForm;
    });
  };

  const validateForm = () => {
    if (!form.Nom || !form.Prenoms || form.Age_partient === undefined || form.Age_partient === '' || Number(form.Age_partient) < 0 || !form.Contact) {
      setErrorMsg('Veuillez remplir tous les champs obligatoires.');
      return false;
    }
    const erreurDate = erreurDateNaissance(form.Date_naisse);
    if (erreurDate) {
      setErrorMsg(erreurDate);
      return false;
    }
    if ((form.TarifPatient === "Mutualiste" || form.TarifPatient === "Préférentiel")) {
      if (!form.IDASSURANCE || !form.Taux || !form.Matricule) {
        setErrorMsg("Veuillez renseigner l'assurance, le taux et le matricule.");
        return false;
      }
    }
    setErrorMsg(null);
    return true;
  };

  const envoyer = async (corps: any): Promise<void> => {
    const res = await fetch(`/api/patients/${patient._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) {
      onUpdate(data);
      handleClose();
      return;
    }
    if (res.status === 409 && data?.code === "DOUBLON_PATIENT") {
      setDoublonPatients(Array.isArray(data?.doublons) ? data.doublons : []);
      return;
    }
    setErrorMsg(data?.message || data?.error || "Erreur lors de la mise à jour du patient");
  };

  const handleSubmit = async (confirmerDoublon = false) => {
    if (!patient || saving) return;
    if (!validateForm()) return;
    setSaving(true);
    try {
      let payload = { ...form };
      if (payload.TarifPatient === "Non Assuré") {
        payload.IDASSURANCE = undefined;
        payload.Assurance = '';
        payload.Taux = undefined;
        payload.Matricule = '';
        payload.SOCIETE_PATIENT = '';
        payload.IDSOCIETEASSURANCE = '';
        payload.Souscripteur = '';
      }
      Object.keys(payload).forEach((k) => {
        if (
          payload[k] === undefined ||
          payload[k] === null ||
          (typeof payload[k] === "string" && payload[k].trim() === "")
        ) {
          delete payload[k];
        }
      });
      if (confirmerDoublon) payload.confirmerDoublon = true;
      await envoyer(payload);
    } catch (err) {
      console.error("Erreur réseau lors de la mise à jour du patient", err);
      setErrorMsg("Erreur réseau.");
    } finally {
      setSaving(false);
    }
  };

  const assure = form.TarifPatient !== "Non Assuré";

  return (
    <Modal show={show} onHide={handleClose} size="lg" centered backdrop="static" keyboard={false}>
      {/* En-tête : dégradé bleu + avatar du patient */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0d6efd 0%, #0a58ca 55%, #084298 100%)',
          borderRadius: '8px 8px 0 0',
          padding: '20px 24px',
          color: '#fff',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          disabled={saving}
          aria-label="Fermer"
          style={{
            position: 'absolute', top: 14, right: 16,
            background: 'rgba(255,255,255,0.18)', border: 'none', borderRadius: 8,
            color: '#fff', width: 32, height: 32, fontSize: '1.05rem', lineHeight: 1,
          }}
        >
          ×
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'rgba(255,255,255,0.2)',
              border: '2px solid rgba(255,255,255,0.5)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.25rem', fontWeight: 700, flexShrink: 0,
            }}
          >
            {initiales(form.Nom, form.Prenoms)}
          </div>
          <div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>Fiche patient</div>
            <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
              {form.Prenoms || form.Nom
                ? `${form.Prenoms} ${form.Nom}`.trim()
                : 'Modification du dossier'}
              {patient?.Code_dossier ? ` — ${patient.Code_dossier}` : ''}
            </div>
            <span
              style={{
                display: 'inline-block', marginTop: 6, padding: '2px 10px',
                borderRadius: 999, fontSize: '0.72rem', fontWeight: 600,
                background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.35)',
              }}
            >
              {form.TarifPatient || 'Non Assuré'}
            </span>
          </div>
        </div>
      </div>

      <Modal.Body style={{ background: '#f4f6fb', padding: '18px 22px' }}>
        {errorMsg && <Alert variant="danger" className="py-2">{errorMsg}</Alert>}
        {doublonPatients && doublonPatients.length > 0 && (
          <div
            style={{
              border: '1px solid #f5c2c7', borderLeft: '4px solid #dc3545',
              borderRadius: 10, background: '#fff5f5', padding: '12px 14px', marginBottom: 16,
            }}
          >
            <div style={{ fontWeight: 700, color: '#842029', marginBottom: 6 }}>
              Patient similaire déjà enregistré
            </div>
            <ul className="mb-2" style={{ fontSize: '0.85rem', color: '#5c2126' }}>
              {doublonPatients.map((p: any) => (
                <li key={p.Code_dossier}>
                  {p.Code_dossier} — {p.Nom} {p.Prenoms} — {p.Contact}
                  {p.Date_naisse ? ` — ${new Date(p.Date_naisse).toLocaleDateString('fr-FR')}` : ''}
                </li>
              ))}
            </ul>
            <div style={{ fontSize: '0.82rem', color: '#842029', marginBottom: 8 }}>
              Un autre dossier avec le même nom, prénom, contact et date de naissance existe déjà.
            </div>
            <Button variant="danger" size="sm" onClick={() => handleSubmit(true)} disabled={saving}>
              Enregistrer quand même
            </Button>{' '}
            <Button variant="outline-secondary" size="sm" onClick={() => setDoublonPatients(null)}>
              Annuler
            </Button>
          </div>
        )}

        {/* Identité */}
        <div style={SECTION}>
          <div style={SECTION_TITRE}>Identité</div>
          <Row>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Nom <span className="text-danger">*</span></Form.Label>
                <Form.Control
                  name="Nom"
                  value={form.Nom || ""}
                  onChange={handleChange}
                  required
                />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Prénoms <span className="text-danger">*</span></Form.Label>
                <Form.Control
                  name="Prenoms"
                  value={form.Prenoms || ""}
                  onChange={handleChange}
                  required
                />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col md={4}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Âge <span className="text-danger">*</span></Form.Label>
                <Form.Control
                  type="number"
                  name="Age_partient"
                  value={form.Age_partient ?? ''}
                  onChange={handleChange}
                  min={0}
                  required
                />
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Date de naissance</Form.Label>
                <Form.Control
                  type="date"
                  name="Date_naisse"
                  value={form.Date_naisse || ''}
                  onChange={handleChange}
                  max={dateDuJourISO()}
                />
                {form.Date_naisse && (
                  <Form.Text muted>{formaterAgePatient(form.Date_naisse)}</Form.Text>
                )}
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Sexe</Form.Label>
                <Form.Select
                  name="sexe"
                  value={form.sexe || ''}
                  onChange={handleChange}
                  required
                >
                  <option value="">-- Sélectionner --</option>
                  <option value="Masculin">Masculin</option>
                  <option value="Féminin">Féminin</option>
                  <option value="Autre">Autre</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
        </div>

        {/* Coordonnées */}
        <div style={SECTION}>
          <div style={SECTION_TITRE}>Coordonnées</div>
          <Row>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Contact <span className="text-danger">*</span></Form.Label>
                <Form.Control
                  name="Contact"
                  value={form.Contact || ''}
                  onChange={handleChange}
                  required
                />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold text-muted">Type de visiteur</Form.Label>
                <Form.Select
                  name="TarifPatient"
                  value={form.TarifPatient || ''}
                  onChange={handleChange}
                  required
                >
                  <option value="">-- Sélectionner --</option>
                  <option value="Non Assuré">Non Assuré</option>
                  <option value="Mutualiste">Mutualiste</option>
                  <option value="Préférentiel">Préférentiel</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
        </div>

        {/* Couverture assurance */}
        {assure && (
          <div style={{ ...SECTION, background: '#f0f6ff', borderColor: '#cfe2ff' }}>
            <div style={{ ...SECTION_TITRE, color: '#084298' }}>Couverture assurance</div>
            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold text-muted">Assurance <span className="text-danger">*</span></Form.Label>
                  <Form.Select
                    name="IDASSURANCE"
                    value={form.IDASSURANCE || ''}
                    onChange={handleChange}
                  >
                    <option value="">-- Sélectionner une assurance --</option>
                    {assurances.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.nom || a.designationassurance || ''}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold text-muted">Société patient</Form.Label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Form.Control
                      name="SOCIETE_PATIENT"
                      value={form.SOCIETE_PATIENT || ''}
                      readOnly
                      placeholder="Sélectionner une société"
                      onClick={() => form.IDASSURANCE && setShowSocieteModal(true)}
                      style={{ cursor: form.IDASSURANCE ? 'pointer' : 'not-allowed', background: '#f8f9fa' }}
                    />
                    <Button
                      variant="outline-primary"
                      onClick={() => form.IDASSURANCE && setShowSocieteModal(true)}
                      disabled={!form.IDASSURANCE}
                      title="Choisir une société"
                    >
                      +
                    </Button>
                  </div>
                </Form.Group>
              </Col>
            </Row>
            <Row>
              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold text-muted">Taux (%) <span className="text-danger">*</span></Form.Label>
                  <Form.Control
                    type="number"
                    name="Taux"
                    value={form.Taux ?? ''}
                    onChange={handleChange}
                    placeholder="Ex : 80"
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold text-muted">Matricule <span className="text-danger">*</span></Form.Label>
                  <Form.Control
                    name="Matricule"
                    value={form.Matricule || ''}
                    onChange={handleChange}
                    placeholder="Numéro matricule"
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold text-muted">Souscripteur</Form.Label>
                  <Form.Control
                    name="Souscripteur"
                    value={form.Souscripteur || ''}
                    onChange={handleChange}
                    placeholder="Nom du souscripteur"
                  />
                </Form.Group>
              </Col>
            </Row>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer style={{ background: '#f4f6fb', borderTop: '1px solid #e9ecef' }}>
        <Button variant="outline-secondary" onClick={handleClose} disabled={saving}>
          Annuler
        </Button>
        <Button
          onClick={() => handleSubmit()}
          disabled={saving}
          style={{
            background: 'linear-gradient(135deg, #0d6efd, #0a58ca)',
            border: 'none',
            paddingLeft: 22,
            paddingRight: 22,
            fontWeight: 600,
          }}
        >
          {saving ? (
            <>
              <Spinner as="span" animation="border" size="sm" /> Enregistrement...
            </>
          ) : (
            'Enregistrer les modifications'
          )}
        </Button>
      </Modal.Footer>

      {/* Modal Société Patient */}
      <SocietePatientModal
        show={showSocieteModal}
        onHide={() => setShowSocieteModal(false)}
        onSelect={handleSelectSociete}
        assuranceId={form.IDASSURANCE || ""}
      />
    </Modal>
  );
}
