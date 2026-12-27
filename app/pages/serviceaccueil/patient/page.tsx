'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Container, Form, InputGroup, Row, Col, Toast, ToastContainer, Spinner } from 'react-bootstrap';
import { cleDoublonPatient } from '@/lib/doublonPatient';
import Pagination from '@/components/Pagination';
import TablePatients from '@/components/TablePatients';
import FiltrePatientsJour from '@/components/FiltrePatientsJour';
import { FaEdit, FaTrash, FaPlus, FaPlusCircle, FaObjectGroup } from 'react-icons/fa';
import { useAuthUser } from '@/hooks/useAuthUser';
import FusionPatientModal from '@/components/FusionPatientModal';
import AjouterPatient from './AjouterPatient';
import { Patient } from '@/types/patient';
import { BiSolidBookAdd } from 'react-icons/bi';
import { CgUserList } from 'react-icons/cg';
import { Modal } from 'react-bootstrap';
import ExamenHospitalisationModal from '../components/ExamenHospitModal';
import ModifierPatient from './ModifierPatient';
import FicheConsultation from '../components/ConsultationAdd/FicheConsultation';
import ExamenDirectModal from '@/components/examenDirect/ExamenDirectModal';
import CodePrestationModal from '@/components/CodePrestationModal';
import PassageEnCoursModal, { PassageEnCoursInfo } from '@/components/PassageEnCoursModal';
import PharmacieModalPharmAccueil from '../../PharmacieAccueil/PharmacieModalPharmAccueil';
import PatientServiceModalAccueil from '../components/PatientServiceModalAccueil';
import ExamenHospitalisationModalBilan from '../components/ExamenHospitModalBilan';

export default function Page() {
  const { user } = useAuthUser();
  const isAdmin = user?.type === 'admin' || user?.type === 'adminsuper';
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  // true = n'affiche que les patients ayant reçu au moins une consultation aujourd'hui
  const [duJour, setDuJour] = useState(false);
  const [afficherDoublons, setAfficherDoublons] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const [toastMessage, setToastMessage] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [toastVariant, setToastVariant] = useState<'success' | 'info' | 'danger'>('info');

  const [showPharmacieModalPharmAccueil, setShowPharmacieModalPharmAccueil] = useState(false);
  const [showExamenHospitalisationModal, setShowExamenHospitalisationModal] = useState(false);
  const [showConsultationModal, setShowConsultationModal] = useState(false);
  const [showExamenDirectModal, setShowExamenDirectModal] = useState(false);
  const [showExamenHospitalisationModalBilan, setShowExamenHospitalisationModalBilan] = useState(false);
  // États pour le modal PatientServiceModalAccueil
  const [showPatientServiceModal, setShowPatientServiceModal] = useState(false);
  const [patientIdServiceModal, setPatientIdServiceModal] = useState<string | null>(null);
  const [showFusionModal, setShowFusionModal] = useState(false);
  const [fusionPatient, setFusionPatient] = useState<Patient | null>(null);
  // N° prestation affiché après fermeture automatique d'une fiche validée
  const [codePrestationGenere, setCodePrestationGenere] = useState<string | null>(null);
  // Code prestation injecté dans les fiches examen / ordonnance ouvertes depuis
  // le modal de confirmation (vide = ouverture libre sans code pré-rempli)
  const [codePrestationAction, setCodePrestationAction] = useState<string>('');
  // Passage ouvert détecté avant la création d'une consultation (un seul N° par passage)
  const [passageEnCours, setPassageEnCours] = useState<PassageEnCoursInfo | null>(null);
  // Motif transmis à la fiche quand l'utilisateur force un nouveau N°
  const [motifNouveauPassage, setMotifNouveauPassage] = useState<string | undefined>(undefined);
  const [checkingPassage, setCheckingPassage] = useState(false);

  // Avant d'ouvrir la fiche de consultation, on vérifie si le patient a déjà
  // un passage ouvert (hospitalisation en cours ou consultation du jour) :
  // si oui, on propose d'ajouter sur le N° existant plutôt que d'en créer un.
  const ouvrirNouvelleConsultation = async (patient: Patient) => {
    setSelectedPatient(patient);
    setMotifNouveauPassage(undefined);
    if (!patient._id) {
      setShowConsultationModal(true);
      return;
    }
    setCheckingPassage(true);
    try {
      const res = await fetch(`/api/consultation?patientId=${encodeURIComponent(String(patient._id))}&passageEnCours=1`);
      const data = res.ok ? await res.json() : null;
      if (data?.passage) {
        setPassageEnCours(data.passage);
        return;
      }
      setShowConsultationModal(true);
    } catch {
      // Erreur réseau : on ouvre la fiche comme avant, le serveur garde la main
      setShowConsultationModal(true);
    } finally {
      setCheckingPassage(false);
    }
  };

  const showNotification = (message: string, variant: 'success' | 'info' | 'danger') => {
    setToastMessage(message);
    setToastVariant(variant);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };


  // Patients en doublon : même nom + prénom + contact + date de naissance
  const clePatient = (p: Patient) =>
    cleDoublonPatient({
      nom: p.Nom,
      prenoms: p.Prenoms,
      contact: p.Contact,
      dateNaissance: p.Date_naisse,
    });

  const doublonIds = useMemo(() => {
    const groupes = new Map<string, number>();
    for (const p of patients) {
      const cle = clePatient(p);
      if (cle) groupes.set(cle, (groupes.get(cle) || 0) + 1);
    }
    const ids = new Set<string>();
    for (const p of patients) {
      if (!p._id) continue;
      const cle = clePatient(p);
      if (cle && (groupes.get(cle) || 0) > 1) ids.add(String(p._id));
    }
    return ids;
  }, [patients]);

  // Seuls les dossiers en doublon avec le patient choisi sont proposés à la fusion
  const patientsFusion = useMemo(() => {
    const cle = fusionPatient ? clePatient(fusionPatient) : null;
    return cle ? patients.filter((p) => clePatient(p) === cle) : [];
  }, [patients, fusionPatient]);

  // ✅ Charger les patients depuis MongoDB via API
  // (?duJour=1 = uniquement les patients consultés aujourd'hui)
  useEffect(() => {
    const fetchPatients = async () => {
      setLoading(true);
      try {
        const res = await fetch(duJour ? '/api/patients?duJour=1' : '/api/patients');
        if (!res.ok) throw new Error('Erreur de chargement');
        const data = await res.json();
        setPatients(data);
      } catch (err) {
        setError('Impossible de charger les patients');
      } finally {
        setLoading(false);
      }
    };
    fetchPatients();
  }, [duJour]);

  // ✅ Ajouter patient (local + MongoDB)
  const handleAddPatient = (patient: Patient) => {
    setPatients((prev) => [patient, ...prev]);
    showNotification(`✅ Patient "${patient.Nom}" ajouté.`, 'success');
  };

  // ✅ Modifier patient
  const handleEditClick = (patient: Patient) => {
    setSelectedPatient(patient);
    setShowEditModal(true);
  };

  const handleSavePatient = (updatedPatient: Patient) => {
    const updatedList = patients.map((p) => (p._id === updatedPatient._id ? updatedPatient : p));
    setPatients(updatedList);
    showNotification(`📝 Patient "${updatedPatient.Nom}" modifié.`, 'info');
  };

  // ✅ Supprimer patient avec loader par id
  const [deleteLoadingId, setDeleteLoadingId] = useState<string | null>(null);
  const [patientsWithConsultations, setPatientsWithConsultations] = useState<Set<string>>(new Set());

  // Vérifier quels patients ont des consultations (un seul appel API pour éviter N+1)
  useEffect(() => {
    const checkPatientsConsultations = async () => {
      try {
        const response = await fetch('/api/consultation');
        if (!response.ok) return;
        const consultations = await response.json();
        const consultationPatientIds = new Set<string>();
        for (const c of consultations) {
          const id = c.IdPatient?._id?.toString?.() || c.IdPatient?.toString?.();
          if (id) consultationPatientIds.add(String(id));
        }
        const patientsWithConsults = new Set<string>();
        for (const patient of patients) {
          if (patient._id && consultationPatientIds.has(String(patient._id))) {
            patientsWithConsults.add(patient._id as string);
          }
        }
        setPatientsWithConsultations(patientsWithConsults);
      } catch (error) {
        console.error('Erreur vérification consultations:', error);
      }
    };

    if (patients.length > 0) {
      checkPatientsConsultations();
    }
  }, [patients]);

  const handleFusionne = (supprimeId: string) => {
    setPatients((prev) => prev.filter((p) => String(p._id) !== supprimeId));
    showNotification(`🔗 Dossiers patients fusionnés avec succès.`, 'success');
  };

  const handleDeletePatient = async (id?: string) => {
    if (!id) return;
    
    // Demander confirmation avant suppression
    const confirmDelete = window.confirm("Êtes-vous sûr de vouloir supprimer ce patient ?");
    if (!confirmDelete) return;
    
    setDeleteLoadingId(id);
    try {
      const response = await fetch(`/api/patients/${id}`, { method: 'DELETE' });
      const data = await response.json();
      
      if (response.ok) {
        setPatients((prev) => prev.filter((p) => p._id !== id));
        showNotification(`🗑️ Patient supprimé avec succès.`, 'success');
      } else {
        if (response.status === 400 && data.message.includes("consultations")) {
          showNotification(`❌ ${data.message}`, 'danger');
        } else {
          showNotification(`❌ Erreur lors de la suppression: ${data.message}`, 'danger');
        }
      }
    } catch (error) {
      console.error('Erreur suppression patient:', error);
      showNotification('❌ Erreur de connexion lors de la suppression', 'danger');
    } finally {
      setDeleteLoadingId(null);
    }
  };

  // ✅ Filtrage + Pagination
  const estDoublon = (p: Patient) => !!p._id && doublonIds.has(String(p._id));

  const patientsRecherche = patients.filter((p) =>
    p.Nom?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Prenoms?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.sexe?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Contact?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Code_dossier?.toLowerCase().includes(searchTerm.toLowerCase())

  );

  // En mode « doublons », les dossiers identiques sont regroupés côte à côte
  const filteredPatients = afficherDoublons && doublonIds.size > 0
    ? patientsRecherche
        .filter(estDoublon)
        .sort((a, b) => (clePatient(a) || '').localeCompare(clePatient(b) || ''))
    : patientsRecherche;

  const totalPages = Math.ceil(filteredPatients.length / itemsPerPage);
  const paginatedPatients = filteredPatients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );



  return (
    <Container className="py-4">
      <Row className="mb-3 align-items-center">
        <Col xs={12} md={6}>
          <h2>Liste des Patients</h2>
        </Col>
      </Row>

      {/* Barre de recherche, filtre du jour et boutons d'action */}
      <Row className="mb-3 align-items-center">
        <Col xs={12} md={4}>
          <InputGroup>
            <Form.Control
              placeholder="Rechercher par nom, prénom ou code dossier..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </InputGroup>
        </Col>
        <Col xs={12} md="auto" className="mt-2 mt-md-0">
          <FiltrePatientsJour
            duJour={duJour}
            onChange={(v) => { setDuJour(v); setCurrentPage(1); }}
            nombre={filteredPatients.length}
          />
        </Col>
        <Col xs={12} md={2} className="mt-2 mt-md-0">
          <Button
            variant="outline-warning"
            title="Facturer un nouvel acte, examen ou une hospitalisation"
            size="sm"
            className="w-100"
            onClick={() => { setCodePrestationAction(''); setShowExamenHospitalisationModal(true); }}
          >
            Acte/examen / hospitalisation
          </Button>
          {/* Modal ajouter examens*hospit ... */}
          <ExamenHospitalisationModal
            show={showExamenHospitalisationModal}
            onHide={() => setShowExamenHospitalisationModal(false)}
            CodePrestation={codePrestationAction}
          />
        </Col>
        {/* Bouton pour ouvrir PharmacieAccueil */}
        <Col xs={12} md={2} className="mt-2 mt-md-0">
          <Button
            variant="outline-warning"
            title="Ajouter une ordonnance"
            size="sm"
            className="w-100"
            onClick={() => { setCodePrestationAction(''); setShowPharmacieModalPharmAccueil(true); }}
          >
            Ajouter une ordonnance
          </Button>
          {/* Modal ajouter pharmacie ... */}
          <PharmacieModalPharmAccueil
            show={showPharmacieModalPharmAccueil}
            onHide={() => setShowPharmacieModalPharmAccueil(false)}
            codePrestation={codePrestationAction}
          />
        </Col>
        {/* Bouton pour ajouter un bilan */}
        <Col xs={12} md={2} className="mt-2 mt-md-0">
          <Button
            variant="outline-warning"
            title="Facturer un nouveau bilan"
            size="sm"
            className="w-100"
            onClick={() => setShowExamenHospitalisationModalBilan(true)}
          >
            Nouveau bilan
          </Button>
          {/* Modal ajouter bilan ... */}
          <ExamenHospitalisationModalBilan
            show={showExamenHospitalisationModalBilan}
            onHide={() => setShowExamenHospitalisationModalBilan(false)}
          />
        </Col>
        <Col xs={12} md={2} className="mt-2 mt-md-0 text-md-end text-start">
          <Button variant="success" className="w-100" onClick={() => setShowAddModal(true)}>
            <FaPlus className="me-2" />
            Ajouter un Patient
          </Button>
        </Col>
      </Row>

      {doublonIds.size > 0 && (
        <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center py-2">
          <span>
            <strong>{doublonIds.size}</strong> dossier(s) en doublon (même nom, prénoms, contact et date de naissance) sont surlignés en rouge.
          </span>
          <Button
            size="sm"
            variant={afficherDoublons ? 'danger' : 'outline-danger'}
            onClick={() => {
              setAfficherDoublons((v) => !v);
              setCurrentPage(1);
            }}
          >
            {afficherDoublons ? 'Afficher tous les patients' : 'Afficher uniquement les doublons'}
          </Button>
        </div>
      )}

      {/* Table */}
      {error ? (
        <div className="text-danger text-center">{error}</div>
      ) : (
        <TablePatients
          patients={paginatedPatients}
          loading={loading}
          doublonIds={doublonIds}
          messageVide={duJour ? "Aucun patient consulté aujourd'hui." : 'Aucun patient trouvé.'}
          rendreActions={(patient) => (
            <div className="d-flex flex-wrap gap-1">
              <Button
                variant="outline-primary"
                title="Nouvelle Consultation ou visite"
                size="sm"
                disabled={checkingPassage}
                onClick={() => { void ouvrirNouvelleConsultation(patient); }}
              >
                <BiSolidBookAdd />
              </Button>

              <Button
                variant="outline-info"
                title="Examen direct (sans consultation)"
                size="sm"
                onClick={() => {
                  setSelectedPatient(patient);
                  setShowExamenDirectModal(true);
                }}
              >
                <FaPlusCircle />
              </Button>

              <Button
                variant="outline-success"
                title="Voir les consultations- Prestations-Prescriptions du patient"
                size="sm"
                onClick={() => {
                  setPatientIdServiceModal(patient._id || '');
                  setShowPatientServiceModal(true);
                }}
              >
                <CgUserList className="me-1" />
                Service Patient
              </Button>

              {isAdmin && patient._id && doublonIds.has(String(patient._id)) && (
                <Button
                  variant="outline-warning"
                  title="Fusionner ce dossier avec un autre patient"
                  size="sm"
                  onClick={() => {
                    setFusionPatient(patient);
                    setShowFusionModal(true);
                  }}
                >
                  <FaObjectGroup />
                </Button>
              )}

              <Button
                variant="outline-primary"
                title="Modifier le patient"
                size="sm"
                onClick={() => handleEditClick(patient)}
              >
                <FaEdit />
              </Button>

              <Button
                variant={patient._id && patientsWithConsultations.has(patient._id) ? "outline-secondary" : "outline-danger"}
                title={patient._id && patientsWithConsultations.has(patient._id)
                  ? "Ce patient a des consultations et ne peut pas être supprimé"
                  : "Supprimer le patient"}
                size="sm"
                onClick={() => handleDeletePatient(patient._id)}
                disabled={deleteLoadingId === patient._id || Boolean(patient._id && patientsWithConsultations.has(patient._id))}
              >
                {deleteLoadingId === patient._id ? (
                  <Spinner as="span" animation="border" size="sm" />
                ) : (
                  <>
                    {patient._id && patientsWithConsultations.has(patient._id) ? (
                      <i className="bi bi-lock-fill"></i>
                    ) : (
                      <FaTrash />
                    )}
                  </>
                )}
              </Button>
            </div>
          )}
        />
      )}

      {/* Pagination */}
      <div className="d-flex justify-content-center align-items-center gap-3 mt-3 flex-wrap">
        <Form.Select
          value={String(itemsPerPage)}
          onChange={(e) => {
            setItemsPerPage(Number(e.target.value));
            setCurrentPage(1);
          }}
          style={{ width: 'auto' }}
        >
          <option value="25">25 lignes</option>
          <option value="50">50 lignes</option>
          <option value="75">75 lignes</option>
          <option value="100">100 lignes</option>
        </Form.Select>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Toast */}
      <ToastContainer position="bottom-end" className="p-3">
        <Toast
          show={showToast}
          onClose={() => setShowToast(false)}
          bg={toastVariant}
          delay={3000}
          autohide
        >
          <Toast.Body className="text-white">{toastMessage}</Toast.Body>
        </Toast>
      </ToastContainer>

      {/* Modal PatientServiceModalAccueil */}
      <PatientServiceModalAccueil
        show={showPatientServiceModal}
        onHide={() => setShowPatientServiceModal(false)}
        patientId={patientIdServiceModal || ''}
      />

      {/* Modales */}
      <AjouterPatient
        show={showAddModal}
        onHide={() => setShowAddModal(false)}
        onAdd={handleAddPatient}
      />

      <FusionPatientModal
        show={showFusionModal}
        onHide={() => setShowFusionModal(false)}
        patientA={fusionPatient}
        patients={patientsFusion}
        onFusionne={handleFusionne}
      />

      <ModifierPatient
        show={showEditModal}
        handleClose={() => setShowEditModal(false)}
        patient={selectedPatient}
        onUpdate={handleSavePatient}
      />
      {/* on vérifie si le patient selection a un CodePrestation pour la journée */}


      <Modal
 show={showConsultationModal}
 onHide={() => setShowConsultationModal(false)}
 size="xl"
 centered
 scrollable backdrop="static" keyboard={false}>
        <Modal.Header closeButton>
          <Modal.Title>
            Nouvelle Consultation - {selectedPatient?.Nom} {selectedPatient?.Prenoms} - Age : {selectedPatient?.Age_partient} ans
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <FicheConsultation
            patient={selectedPatient}
            motifNouveauPassage={motifNouveauPassage}
            onClose={(code) => {
              setShowConsultationModal(false);
              setMotifNouveauPassage(undefined);
              if (code) setCodePrestationGenere(code);
            }}
          />
        </Modal.Body>
      </Modal>

      <PassageEnCoursModal
        passage={passageEnCours}
        onHide={() => setPassageEnCours(null)}
        onExamen={(code) => {
          setPassageEnCours(null);
          setCodePrestationAction(code);
          setShowExamenHospitalisationModal(true);
        }}
        onOrdonnance={(code) => {
          setPassageEnCours(null);
          setCodePrestationAction(code);
          setShowPharmacieModalPharmAccueil(true);
        }}
        onServicePatient={() => {
          setPassageEnCours(null);
          setPatientIdServiceModal(selectedPatient?._id || '');
          setShowPatientServiceModal(true);
        }}
        onNouveauNumero={(motif) => {
          setPassageEnCours(null);
          setMotifNouveauPassage(motif);
          setShowConsultationModal(true);
        }}
      />

      <ExamenDirectModal
        show={showExamenDirectModal}
        onHide={() => setShowExamenDirectModal(false)}
        patient={selectedPatient}
        sansPaiement
        onSuccess={(code) => {
          if (code) setCodePrestationGenere(code);
        }}
      />

      <CodePrestationModal
        code={codePrestationGenere}
        onHide={() => setCodePrestationGenere(null)}
        onExamen={() => {
          // Le modal de confirmation reste ouvert sous la fiche (pas de fermeture automatique)
          setCodePrestationAction(codePrestationGenere || '');
          setShowExamenHospitalisationModal(true);
        }}
        onOrdonnance={() => {
          // Le modal de confirmation reste ouvert sous la fiche (pas de fermeture automatique)
          setCodePrestationAction(codePrestationGenere || '');
          setShowPharmacieModalPharmAccueil(true);
        }}
      />
    </Container>

  );
}
