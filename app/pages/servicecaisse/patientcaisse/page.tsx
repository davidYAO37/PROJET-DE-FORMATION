'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Table, Container, Form, InputGroup, Row, Col, Toast, ToastContainer, Spinner, Badge } from 'react-bootstrap';
import { cleDoublonPatient } from '@/lib/doublonPatient';
import Pagination from '@/components/Pagination';
import { FaEdit, FaTrash, FaHospitalUser, FaPrescription, FaList, FaLock, FaWallet } from 'react-icons/fa';

import { Patient } from '@/types/patient';
import { CgAbstract, CgUserList } from 'react-icons/cg';
import { Modal } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import ModifierPatientCaisse from './ModifierPatientCaisse';
import PatientServicesModal from '../components/PatientServicesModal';
import FicheConsultationUpdateCaisse from '../components/factureAttenteConsult/FicheConsultationUpdateCaisse';
import ExamenDirectModal from '@/components/examenDirect/ExamenDirectModal';
import RecuConsultationPrint from '@/app/pages/MesImpressions/recusacte/RecuConsultationPrint';


export default function Page() {
  const router = useRouter();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [afficherDoublons, setAfficherDoublons] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const [toastMessage, setToastMessage] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [toastVariant, setToastVariant] = useState<'success' | 'info' | 'danger'>('info');

  // État pour le modal unifié des services patient
  const [showPatientServicesModal, setShowPatientServicesModal] = useState(false);
  const [patientIdServicesModal, setPatientIdServicesModal] = useState<string | null>(null);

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

  // ✅ Charger les patients depuis MongoDB via API
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        const res = await fetch('/api/patients');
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
  }, []);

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
  const [showConsultationModal, setShowConsultationModal] = useState(false);
  const [showExamenDirectModal, setShowExamenDirectModal] = useState(false);
  const [consultationJour, setConsultationJour] = useState<string | null>(null);
  // Reçu affiché après fermeture automatique de la fiche de facturation
  const [recuConsultation, setRecuConsultation] = useState<any | null>(null);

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

      {/* Barre de recherche et bouton ajout */}
      <Row className="mb-3 align-items-center">
        <Col xs={12} md={6}>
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
      {loading ? (
        <div className="text-center">
          <Spinner animation="border" /> Chargement...
        </div>
      ) : error ? (
        <div className="text-danger text-center">{error}</div>
      ) : (
        <div className="table-responsive">
          <Table bordered hover className="text-center">
            <thead className="table-primary">
              <tr>
                <th>#</th>
                <th>Nom</th>
                <th>Prénoms</th>
                <th>Âge</th>
                <th>Sexe</th>
                <th>Contact</th>
                <th>Code Dossier</th>
                <th>Montant en cours</th>
                <th>Liste Prestations</th>
                <th>Gestion Patient</th>
                <th>Compte</th>
              </tr>
            </thead>
            <tbody>
              {paginatedPatients.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center">
                    Aucun patient trouvé.
                  </td>
                </tr>
              ) : (
                paginatedPatients.map((patient, index) => (
                  <tr
                    key={patient._id}
                    className={estDoublon(patient) ? 'table-danger fw-semibold' : ''}
                    style={estDoublon(patient) ? { boxShadow: 'inset 4px 0 0 var(--bs-danger)' } : undefined}
                  >
                    <td>{index + 1 + (currentPage - 1) * itemsPerPage}</td>
                    <td>{patient.Nom}</td>
                    <td>{patient.Prenoms}</td>
                    <td>{patient.Age_partient}</td>
                    <td>{patient.sexe}</td>
                    <td>{patient.Contact}</td>
                    <td>
                      {patient.Code_dossier}
                      {patient._id && doublonIds.has(String(patient._id)) && (
                        <Badge bg="danger" className="ms-2" title="Doublon probable : même nom, prénom, contact et date de naissance">
                          Doublon
                        </Badge>
                      )}
                    </td>
                    <td className="fw-bold text-primary">
                      {(patient.ProvisionClient || 0).toLocaleString()} F CFA
                    </td>
                    <td className={estDoublon(patient) ? '' : 'bg-secondary bg-opacity-10'}>
                      <Button
                        variant="outline-primary"
                        title="Voir tous les services du patient (consultations, prescriptions, prestations)"
                        size="sm"
                        className="me-3"
                        onClick={() => {
                          setPatientIdServicesModal(patient._id?.toString() || '');
                          setShowPatientServicesModal(true);
                        }}
                      >
                        <FaList className="me-2" />
                        Services Patient
                      </Button>
                      <Button
                        variant="outline-info"
                        title="Examen direct (sans consultation)"
                        size="sm"
                        className="ms-2"
                        onClick={() => {
                          setSelectedPatient(patient);
                          setShowExamenDirectModal(true);
                        }}
                      >
                        <FaHospitalUser className="me-1" />
                        Examen direct
                      </Button>
                    </td>

                    <td className={estDoublon(patient) ? '' : 'bg-primary bg-opacity-10'}>
                      <Button
                        variant="outline-primary"
                        title="Modifier le patient"
                        size="sm"
                        className="me-4"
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
                              <FaLock />
                            ) : (
                              <FaTrash />
                            )}
                          </>
                        )}
                      </Button>
                    </td>

                    <td className={estDoublon(patient) ? '' : 'bg-success bg-opacity-10'}>
                      <Button
                        variant="outline-success"
                        size="sm"
                        title="Gérer le compte patient"
                        onClick={() => router.push('/pages/servicecaisse/comptePatient')}
                      >
                        <FaWallet className="me-1" />
                        Compte
                      </Button>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </div>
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

      <ModifierPatientCaisse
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
          {consultationJour ? (
            <div className="text-center p-4">
              <h4 className="text-success">Ce patient a déjà une consultation aujourd'hui.</h4>
              <p>Code Prestation : <b>{consultationJour}</b></p>
            </div>
          ) : (
            <FicheConsultationUpdateCaisse
              patient={selectedPatient}
              onClose={() => setShowConsultationModal(false)}
              onFactureValidee={(recu) => setRecuConsultation(recu)}
            />
          )}
        </Modal.Body>
      </Modal>

      <ExamenDirectModal
        show={showExamenDirectModal}
        onHide={() => setShowExamenDirectModal(false)}
        onReopen={() => setShowExamenDirectModal(true)}
        patient={selectedPatient}
      />

      {/* Reçu affiché après validation de la fiche de facturation */}
      <Modal
        show={!!recuConsultation}
        onHide={() => setRecuConsultation(null)}
        size="lg"
        centered
        backdrop="static"
        keyboard={false}
      >
        <Modal.Header closeButton>
          <Modal.Title>Reçu de consultation</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {recuConsultation && (
            <RecuConsultationPrint consultation={recuConsultation} />
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setRecuConsultation(null)}>
            Fermer
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Modal unifié des services patient */}
      <PatientServicesModal
        show={showPatientServicesModal}
        onHide={() => setShowPatientServicesModal(false)}
        patientId={patientIdServicesModal || ''}
      />
    </Container>

  );
}
