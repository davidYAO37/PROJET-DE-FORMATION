'use client';

import { useState, useEffect } from 'react';
import SocietePatientModal from '@/components/SocietePatientModal';
import { Modal, Button, Form, Alert, Spinner, Row, Col } from 'react-bootstrap';
import { Patient } from '@/types/patient';
import { logFetchIssue } from '@/lib/clientFetchLog';
import { ageEnAnnees, dateDuJourISO, erreurDateNaissance, formaterAgePatient } from '@/lib/agePatient';

type Assurance = {
  _id: string;
  nom: string;
  designationassurance?: string;
};

type Props = {
  show: boolean;
  onHide: () => void;
  onAdd: (patient: Patient) => void;
};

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

export default function AjouterPatient({ show, onHide, onAdd }: Props) {
  const [formData, setFormData] = useState<any>({
    Nom: '',
    Prenoms: '',
    Age_partient: 0,
    sexe: 'Masculin',
    Contact: '',
    TarifPatient: 'Non Assuré',
    Code_dossier: '',
    Matricule: '',
    Date_naisse: '',
    Taux: '',
    Assurance: '',
    IDASSURANCE: '',
    SOCIETE_PATIENT: '',
    IDSOCIETEASSURANCE: '',
    Souscripteur: '',
  });

  // Modal société patient
  const [showSocieteModal, setShowSocieteModal] = useState(false);

  // Callback pour sélection société
  const handleSelectSociete = (societe: { _id: string; societe: string }) => {
    setFormData((prev: any) => ({
      ...prev,
      SOCIETE_PATIENT: societe.societe,
      IDSOCIETEASSURANCE: societe._id
      // Le champ Assurance reste inchangé (il contient la designationassurance de l'assurance)
    }));
  };

  const [assurances, setAssurances] = useState<Assurance[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [doublonPatients, setDoublonPatients] = useState<any[] | null>(null);

  // Charger les assurances depuis l’API
  useEffect(() => {
    const fetchAssurances = async () => {
      try {
        const res = await fetch('/api/assurances');
        if (res.ok) {
          const data = await res.json();
          setAssurances(Array.isArray(data) ? data : []);
        } else {
          logFetchIssue(res.status, "Erreur de chargement des assurances");
        }
      } catch (err) {
        console.error("Erreur de chargement des assurances", err);
      }
    };
    fetchAssurances();
  }, []);

  // Réinitialiser le formulaire à chaque ouverture
  useEffect(() => {
    if (show) {
      setFormData({
        Nom: '',
        Prenoms: '',
        Age_partient: 0,
        sexe: 'Masculin',
        Contact: '',
        TarifPatient: 'Non Assuré',
        Code_dossier: '',
        Matricule: '',
        Date_naisse: '',
        Taux: '',
        Assurance: '',
        IDASSURANCE: '',
        SOCIETE_PATIENT: '',
        IDSOCIETEASSURANCE: '',
        Souscripteur: '',
      });
      setErrorMsg(null);
      setSuccessMsg(null);
      setDoublonPatients(null);
    }
  }, [show]);

  // Gestion des champs + logique âge ↔ dateNaissance
  const handleChange = (e: React.ChangeEvent<any>) => {
    const { name, value } = e.target;
    setFormData((prev: any) => {
      let newData = { ...prev, [name]: value };

      if (name === "Date_naisse" && value) {
        const age = ageEnAnnees(value);
        newData.Age_partient = age ?? 0;
      }

      if (name === "Age_partient" && value > 0) {
        const today = new Date();
        const birthYear = today.getFullYear() - parseInt(value, 10);
        const birthDate = new Date(birthYear, today.getMonth(), today.getDate());
        newData.Date_naisse = birthDate.toISOString().split('T')[0];
      }
      // Logique TarifPatient
      if (name === "TarifPatient" && value === "Non Assuré") {
        newData.IDASSURANCE = '';
        newData.Assurance = '';
        newData.Taux = '';
        newData.Matricule = '';
        newData.SOCIETE_PATIENT = '';
        newData.IDSOCIETEASSURANCE = '';
        newData.Souscripteur = '';
      }

      // Ouvre le modal société si on sélectionne une assurance
      if (name === "IDASSURANCE" && value) {
        // Mettre à jour le champ Assurance avec la designationassurance de l'assurance sélectionnée
        const selectedAssurance = assurances.find(ass => ass._id === value);
        if (selectedAssurance) {
          newData.Assurance = selectedAssurance.designationassurance || selectedAssurance.nom || '';
        }
        setShowSocieteModal(true);
      }

      return newData;
    });
  };

  const validateForm = async () => {
    if (!formData.Nom || !formData.Prenoms || !formData.Contact) {
      setErrorMsg('Veuillez remplir tous les champs obligatoires.');
      return false;
    }

    if (Number(formData.Age_partient) < 0) {
      setErrorMsg("L'âge ne peut pas être négatif.");
      return false;
    }

    const erreurDate = erreurDateNaissance(formData.Date_naisse);
    if (erreurDate) {
      setErrorMsg(erreurDate);
      return false;
    }

    // Vérification unicité Code_dossier côté API (uniquement si un code est saisi)
    if (formData.Code_dossier) {
      try {
        const res = await fetch(`/api/patients?Code_dossier=${encodeURIComponent(formData.Code_dossier)}`);
        if (res.ok) {
          const patients = await res.json();
          if (Array.isArray(patients) && patients.length > 0) {
            setErrorMsg('Ce code dossier existe déjà. Veuillez en choisir un autre.');
            return false;
          }
        }
      } catch { }
    }

    // Vérification des champs pour Mutualiste et Préférentiel
    if ((formData.TarifPatient === "Mutualiste" || formData.TarifPatient === "Préférentiel")) {
      if (!formData.IDASSURANCE || !formData.Taux || !formData.Matricule) {
        setErrorMsg("Veuillez renseigner l'assurance, le taux et le matricule.");
        return false;
      }
    }

    setErrorMsg(null);
    return true;
  };

  const handleSubmit = async (confirmerDoublon = false) => {
    setLoading(true);
    const isValid = await validateForm();
    if (!isValid) {
      setLoading(false);
      return;
    }

    try {
      let payload = { ...formData };

      if (payload.TarifPatient === "Non Assuré") {
        payload.IDASSURANCE = undefined;
        payload.Assurance = '';
        payload.Taux = undefined;
        payload.Matricule = '';
        payload.SOCIETE_PATIENT = '';
        payload.IDSOCIETEASSURANCE = '';
        payload.Souscripteur = '';
      }

      // Nettoyage des champs undefined ou vides
      Object.keys(payload).forEach((k) => {
        if (
          payload[k] === undefined ||
          payload[k] === null ||
          (typeof payload[k] === "string" && payload[k].trim() === "")
        ) {
          delete payload[k];
        }
      });

      if (confirmerDoublon) {
        payload.confirmerDoublon = true;
      }

      const response = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const newPatient = await response.json();
        setSuccessMsg('Patient ajouté avec succès !');
        onAdd(newPatient);
        setTimeout(() => {
          setSuccessMsg(null);
          onHide();
        }, 1500);
      } else {
        const errData = await response.json().catch(() => null);
        if (response.status === 409 && errData?.code === "DOUBLON_PATIENT") {
          setDoublonPatients(Array.isArray(errData.doublons) ? errData.doublons : []);
          setLoading(false);
          return;
        }
        setErrorMsg(errData?.error || 'Erreur lors de l\'ajout du patient.');
      }
    } catch (error) {
      setErrorMsg('Erreur réseau.');
    } finally {
      setLoading(false);
    }
  };

  const assure = formData.TarifPatient !== 'Non Assuré';

  return (
    <>
      <Modal show={show} onHide={onHide} size="lg" centered backdrop="static" keyboard={false}>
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
            onClick={onHide}
            disabled={loading}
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
              {initiales(formData.Nom, formData.Prenoms)}
            </div>
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>Nouvelle fiche patient</div>
              <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
                {formData.Prenoms || formData.Nom
                  ? `${formData.Prenoms} ${formData.Nom}`.trim()
                  : 'Création d’un dossier patient'}
                {formData.Code_dossier ? ` — ${formData.Code_dossier}` : ''}
              </div>
              <span
                style={{
                  display: 'inline-block', marginTop: 6, padding: '2px 10px',
                  borderRadius: 999, fontSize: '0.72rem', fontWeight: 600,
                  background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.35)',
                }}
              >
                {formData.TarifPatient || 'Non Assuré'}
              </span>
            </div>
          </div>
        </div>

        <Modal.Body style={{ background: '#f4f6fb', padding: '18px 22px' }}>
          {errorMsg && <Alert variant="danger" className="py-2">{errorMsg}</Alert>}
          {successMsg && <Alert variant="success" className="py-2">{successMsg}</Alert>}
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
                Le nom, le prénom, le contact et la date de naissance correspondent exactement à un dossier existant.
              </div>
              <Button variant="danger" size="sm" onClick={() => handleSubmit(true)} disabled={loading}>
                Créer quand même
              </Button>{' '}
              <Button variant="outline-secondary" size="sm" onClick={() => setDoublonPatients(null)}>
                Annuler
              </Button>
            </div>
          )}

          <Form>
            {/* Identité */}
            <div style={SECTION}>
              <div style={SECTION_TITRE}>Identité</div>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Code dossier</Form.Label>
                    <Form.Control
                      name="Code_dossier"
                      value={formData.Code_dossier}
                      onChange={handleChange}
                      placeholder="Automatique si vide"
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Sexe</Form.Label>
                    <Form.Select name="sexe" value={formData.sexe} onChange={handleChange}>
                      <option value="Masculin">Masculin</option>
                      <option value="Féminin">Féminin</option>
                    </Form.Select>
                  </Form.Group>
                </Col>
              </Row>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Nom <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      name="Nom"
                      value={formData.Nom}
                      onChange={handleChange}
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Prénoms <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      name="Prenoms"
                      value={formData.Prenoms}
                      onChange={handleChange}
                    />
                  </Form.Group>
                </Col>
              </Row>
              <Row>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Âge</Form.Label>
                    <Form.Control
                      type="number"
                      name="Age_partient"
                      value={formData.Age_partient}
                      onChange={handleChange}
                      min={0}
                    />
                  </Form.Group>
                </Col>
                <Col md={8}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Date de naissance</Form.Label>
                    <Form.Control
                      type="date"
                      name="Date_naisse"
                      value={formData.Date_naisse}
                      onChange={handleChange}
                      max={dateDuJourISO()}
                    />
                    {formData.Date_naisse && (
                      <Form.Text muted>{formaterAgePatient(formData.Date_naisse)}</Form.Text>
                    )}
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
                      value={formData.Contact}
                      onChange={handleChange}
                      placeholder="Téléphone du patient"
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold text-muted">Type de visiteur</Form.Label>
                    <Form.Select name="TarifPatient" value={formData.TarifPatient} onChange={handleChange}>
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
                        value={formData.IDASSURANCE}
                        onChange={handleChange}
                      >
                        <option value="">-- Sélectionner --</option>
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
                          value={formData.SOCIETE_PATIENT}
                          readOnly
                          placeholder="Sélectionner une société"
                          onClick={() => formData.IDASSURANCE && setShowSocieteModal(true)}
                          style={{ cursor: formData.IDASSURANCE ? 'pointer' : 'not-allowed', background: '#f8f9fa' }}
                        />
                        <Button
                          variant="outline-primary"
                          onClick={() => formData.IDASSURANCE && setShowSocieteModal(true)}
                          disabled={!formData.IDASSURANCE}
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
                        value={formData.Taux}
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
                        value={formData.Matricule}
                        onChange={handleChange}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group className="mb-3">
                      <Form.Label className="small fw-semibold text-muted">Souscripteur / Adhérent</Form.Label>
                      <Form.Control
                        name="Souscripteur"
                        value={formData.Souscripteur}
                        onChange={handleChange}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>
            )}
          </Form>
        </Modal.Body>
        <Modal.Footer style={{ background: '#f4f6fb', borderTop: '1px solid #e9ecef' }}>
          <Button variant="outline-secondary" onClick={onHide} disabled={loading}>
            Annuler
          </Button>
          <Button
            onClick={() => handleSubmit()}
            disabled={loading}
            style={{
              background: 'linear-gradient(135deg, #0d6efd, #0a58ca)',
              border: 'none',
              paddingLeft: 22,
              paddingRight: 22,
              fontWeight: 600,
            }}
          >
            {loading ? (
              <>
                <Spinner as="span" animation="border" size="sm" /> Enregistrement...
              </>
            ) : (
              'Ajouter le patient'
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Modal Société Patient */}
      <SocietePatientModal
        show={showSocieteModal}
        onHide={() => setShowSocieteModal(false)}
        assuranceId={formData.IDASSURANCE}
        onSelect={handleSelectSociete}
      />
    </>
  );
}
