'use client';
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { Button, Table, Container, Form, InputGroup, Row, Col, Pagination, Toast, ToastContainer, Spinner, Modal } from 'react-bootstrap';
import { FaEdit, FaTrash, FaPlus, FaEye, FaUsers, FaSync, FaStop, FaDatabase } from 'react-icons/fa';
import AjouterEntreprise from './AjouterEntreprise';
import ModifierEntreprise from './ModifierEntreprise';
import GererUtilisateursEntreprise from './GererUtilisateursEntreprise';
import SauvegardeBdModal from './SauvegardeBdModal';
import { Entreprise } from '@/types/entreprise';


const ITEMS_PER_PAGE = 10;

export default function Entreprises() {
  const router = useRouter();
  const [isAdminSuper, setIsAdminSuper] = useState(false);
  const [entreprises, setEntreprises] = useState<Entreprise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [entrepriseForUsers, setEntrepriseForUsers] = useState<Entreprise | null>(null);
  const [selectedEntreprise, setSelectedEntreprises] = useState<Entreprise | null>(null);
  const [entrepriseToDelete, setEntrepriseToDelete] = useState<string | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showSauvegardeModal, setShowSauvegardeModal] = useState(false);
  const [updateEntrepriseId, setUpdateEntrepriseId] = useState('');
  const [updateLoading, setUpdateLoading] = useState(false);
  const [updateJob, setUpdateJob] = useState<{ _id?: string; status?: string; progress?: number; currentStep?: string; error?: string } | null>(null);
  const [updateFiles, setUpdateFiles] = useState<File[]>([]);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [toastMessage, setToastMessage] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [toastVariant, setToastVariant] = useState<'success' | 'info' | 'danger'>('info');

  const showNotification = (message: string, variant: 'success' | 'info' | 'danger') => {
    setToastMessage(message);
    setToastVariant(variant);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  useEffect(() => {
    let isSuper = false;
    try {
      const profil = JSON.parse(localStorage.getItem('profil') || 'null');
      isSuper = profil?.type === 'adminsuper';
    } catch {
      isSuper = false;
    }
    setIsAdminSuper(isSuper);

    // L'écran (gestion multi-entreprises, impersonation, sauvegardes) est
    // réservé au super-administrateur : on évite l'appel 403 systématique.
    if (!isSuper) {
      setLoading(false);
      return;
    }

    const fetchEntreprises = async () => {
      try {
        const res = await fetch('/api/entreprise');
        if (!res.ok) throw new Error('Erreur de chargement');
        const data = await res.json();
        setEntreprises(data);
      } catch {
        setError('Impossible de charger les entreprises');
      } finally {
        setLoading(false);
      }
    };
    fetchEntreprises();
  }, []);

  const handleConsulterEntreprise = async (entrepriseId?: string) => {
    if (!entrepriseId) return;
    try {
      const res = await fetch('/api/adminsuper/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrepriseId }),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erreur');
      router.push('/dashboard');
    } catch {
      showNotification("Impossible de consulter cette entreprise", 'danger');
    }
  };


  const handleAddEntreprise = (Entreprise: Entreprise) => {
    setEntreprises((prev) => [...prev, Entreprise]);
    showNotification(`✅ l'Entreprise "${Entreprise.NomSociete}" ajoutée.`, 'success');
  };

  const handleEditClick = (Entreprise: Entreprise) => {
    setSelectedEntreprises(Entreprise);
    setShowEditModal(true);
  };

  const handleGererUtilisateurs = (Entreprise: Entreprise) => {
    setEntrepriseForUsers(Entreprise);
    setShowUsersModal(true);
  };

  const handleSaveEntreprise = (updated: Entreprise) => {
    const updatedList = entreprises.map((m) => (m._id === updated._id ? updated : m));
    setEntreprises(updatedList);
    showNotification(`📝 l'Entreprise "${updated.NomSociete}" modifiée.`, 'info');
  };

  const handleDeleteEntreprise = (id?: string) => {
    setEntrepriseToDelete(id || null);
    setShowDeleteModal(true);
  };

  const confirmDeleteEntreprise = async () => {
    if (!entrepriseToDelete) return;
    
    try {
      const response = await fetch(`/api/entreprise/${entrepriseToDelete}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setEntreprises((prev) => prev.filter((m) => m._id !== entrepriseToDelete));
        showNotification(`🗑️ l'Entreprise supprimée.`, 'danger');
        setShowDeleteModal(false);
        setEntrepriseToDelete(null);
      } else {
        showNotification(data?.error || 'Erreur suppression', 'danger');
        setShowDeleteModal(false);
        setEntrepriseToDelete(null);
      }
    } catch {
      showNotification('Erreur suppression', 'danger');
    }
  };

  const refreshUpdateStatus = async (entrepriseId: string) => {
    const response = await fetch(`/api/adminsuper/windev-update?entrepriseId=${entrepriseId}`, { credentials: 'include' });
    if (!response.ok) return;
    const data = await response.json();
    setUpdateJob(data.job || null);
    if (['running', 'pending', 'cancelling'].includes(data.job?.status)) {
      setTimeout(() => refreshUpdateStatus(entrepriseId), 3000);
    } else {
      setUpdateLoading(false);
      if (data.job?.status === 'completed') showNotification('Mise à jour terminée avec succès', 'success');
      if (data.job?.status === 'failed') showNotification(data.job.error || 'Échec de la mise à jour', 'danger');
      if (data.job?.status === 'cancelled') showNotification('Mise à jour arrêtée', 'info');
    }
  };

  const startUpdate = async () => {
    if (!updateEntrepriseId) return;
    setUpdateLoading(true);
    setUpdateJob({ status: 'pending', progress: 0 });
    try {
      let message: string;
      if (updateFiles.length) {
        const form = new FormData();
        form.append('entrepriseId', updateEntrepriseId);
        updateFiles.forEach((file) => form.append('files', file));
        const response = await axios.post('/api/adminsuper/windev-update', form, {
          withCredentials: true,
          onUploadProgress: (event) => setUploadPercent(event.total ? Math.round((event.loaded * 100) / event.total) : null),
        });
        message = response.data?.message;
      } else {
        const response = await fetch('/api/adminsuper/windev-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ entrepriseId: updateEntrepriseId }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Impossible de lancer la mise à jour');
        message = data.message;
      }
      showNotification(message || 'Mise à jour lancée', 'info');
      setUploadPercent(null);
      refreshUpdateStatus(updateEntrepriseId);
    } catch (err) {
      setUpdateLoading(false);
      setUploadPercent(null);
      const axiosMessage = axios.isAxiosError(err) ? err.response?.data?.message : null;
      showNotification(axiosMessage || (err instanceof Error ? err.message : 'Erreur de mise à jour'), 'danger');
    }
  };

  const stopUpdate = async () => {
    if (!updateJob?._id) return;
    try {
      const response = await fetch(`/api/adminsuper/windev-update?jobId=${updateJob._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Impossible d\'arrêter la mise à jour');
      showNotification(data.message, 'info');
      setUpdateJob((prev) => (prev ? { ...prev, status: 'cancelling' } : null));
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Erreur lors de l\'arrêt', 'danger');
    }
  };

  const filtered = entreprises.filter((m) =>
    m?.NomSociete?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  return (
    <div className="flex-grow-1 bg-light">
      <Container className="py-4">
        <Row className="mb-3 align-items-center">
          <Col><h2>Liste des Entreprises</h2></Col>
        </Row>
        <Row className="mb-3">
          <Col md={6}>
            <InputGroup>
              <Form.Control placeholder="Rechercher..." value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }} />
            </InputGroup>
          </Col>
          <Col md={6} className="text-end">
            {isAdminSuper && (
              <Button variant="primary" className="me-2" onClick={() => setShowUpdateModal(true)}>
                <FaSync className="me-2" />Mise à jour
              </Button>
            )}
            {isAdminSuper && (
              <Button variant="warning" className="me-2" onClick={() => setShowSauvegardeModal(true)}>
                <FaDatabase className="me-2" />Sauvegarde BD
              </Button>
            )}
            {isAdminSuper && (
              <Button variant="success" onClick={() => setShowAddModal(true)}><FaPlus className="me-2" />Ajouter une Entreprise</Button>
            )}
          </Col>
        </Row>

        {loading ? (
          <div className="text-center"><Spinner animation="border" /> Chargement...</div>
        ) : !isAdminSuper ? (
          <div className="alert alert-warning text-center">
            Écran réservé au super-administrateur de la plateforme.
          </div>
        ) : error ? (
          <div className="text-danger text-center">{error}</div>
        ) : (
          <div className="table-responsive">
            <Table bordered hover className="text-center">
              <thead className="table-primary">
                <tr>
                  <th>#</th>
                  <th>Nom de centre</th> 
                  <th>Entete</th>
                  <th>Pied de page</th> 
                  <th>NCC</th>
                  <th>LogoE</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center">
                      Aucune entreprise trouvée.
                    </td>
                  </tr>
                ) : (
                  paginated.map((Entreprise, idx) => (
                    <tr key={Entreprise._id}>
                      <td>{idx + 1 + (currentPage - 1) * ITEMS_PER_PAGE}</td>
                      <td>{Entreprise.NomSociete}</td>
                      <td>
                        <div 
                          dangerouslySetInnerHTML={{ 
                            __html: Entreprise.EnteteSociete ? 
                              Entreprise.EnteteSociete.length > 100 ? 
                                Entreprise.EnteteSociete.substring(0, 100) + '...' : 
                                Entreprise.EnteteSociete 
                              : '<span class="text-muted">Aucun</span>'
                          }}
                          style={{ 
                            maxWidth: '200px',
                            maxHeight: '60px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        />
                      </td>
                      <td>
                        <div 
                          dangerouslySetInnerHTML={{ 
                            __html: Entreprise.PiedPageSociete ? 
                              Entreprise.PiedPageSociete.length > 100 ? 
                                Entreprise.PiedPageSociete.substring(0, 100) + '...' : 
                                Entreprise.PiedPageSociete 
                              : '<span class="text-muted">Aucun</span>'
                          }}
                          style={{ 
                            maxWidth: '200px',
                            maxHeight: '60px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        />
                      </td>
                      <td>{Entreprise.NCC || 0}</td>
                      <td>
                        {Entreprise.LogoE && typeof Entreprise.LogoE === 'string' ? (
                          <img 
                            src={
                              Entreprise.LogoE.startsWith('data:') ? Entreprise.LogoE :
                              Entreprise.LogoE.startsWith('/uploads/') ? Entreprise.LogoE :
                              `/uploads/logos/${Entreprise.LogoE}`
                            }
                            alt={`Logo de ${Entreprise.NomSociete}`}
                            style={{ 
                              maxWidth: '50px', 
                              maxHeight: '50px',
                              objectFit: 'cover',
                              border: '1px solid #ddd',
                              borderRadius: '4px'
                            }}
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              console.log('Erreur chargement image:', Entreprise.LogoE);
                              
                              // Cacher l'image et afficher un message
                              target.style.display = 'none';
                              const parent = target.parentElement;
                              if (parent) {
                                parent.innerHTML = '<span class="text-muted">Image non trouvée</span>';
                                      }
                            }}
                          />
                        ) : (
                          <div 
                            style={{ 
                              width: '50px', 
                              height: '50px',
                              backgroundColor: '#f8f9fa',
                              border: '1px dashed #dee2e6',
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              margin: '0 auto'
                            }}
                            title="Aucun logo"
                          >
                            <span style={{ fontSize: '12px', color: '#6c757d' }}>∅</span>
                          </div>
                        )}
                      </td>
                      <td className="bg-primary bg-opacity-10">
                        {isAdminSuper && (
                          <>
                            <Button
                              variant="outline-success"
                              size="sm"
                              className="me-2"
                              title="Consulter les données de cette entreprise"
                              onClick={() => handleConsulterEntreprise(Entreprise._id)}
                            >
                              <FaEye />
                            </Button>
                            <Button
                              variant="outline-secondary"
                              size="sm"
                              className="me-2"
                              title="Gérer les utilisateurs de cette entreprise"
                              onClick={() => handleGererUtilisateurs(Entreprise)}
                            >
                              <FaUsers />
                            </Button>
                          </>
                        )}
                        <Button 
                          variant="outline-primary" 
                          size="sm" 
                          className="me-2" 
                          title="Modifier l'entreprise"
                          onClick={() => handleEditClick(Entreprise)}
                        >
                          <FaEdit />
                        </Button>
                        <Button 
                          variant="outline-danger" 
                          size="sm"
                          title="Supprimer le médecin"
                          onClick={() => handleDeleteEntreprise(Entreprise._id)}
                        >
                          <FaTrash />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="d-flex justify-content-center mt-3">
            <Pagination>
              <Pagination.Prev disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>Précédent</Pagination.Prev>
              <Pagination.Next disabled={currentPage === totalPages} onClick={() => setCurrentPage(currentPage + 1)}>Suivant</Pagination.Next>
            </Pagination>
          </div>
        )}

        <ToastContainer position="bottom-end" className="p-3">
          <Toast show={showToast} bg={toastVariant} delay={3000} autohide>
            <Toast.Body className="text-white">{toastMessage}</Toast.Body>
          </Toast>
        </ToastContainer>

        <AjouterEntreprise show={showAddModal} onHide={() => setShowAddModal(false)} onAdd={handleAddEntreprise} />
        <ModifierEntreprise show={showEditModal} onHide={() => setShowEditModal(false)} entreprise={selectedEntreprise} onSave={handleSaveEntreprise} />
        <GererUtilisateursEntreprise
          show={showUsersModal}
          onHide={() => setShowUsersModal(false)}
          entreprise={entrepriseForUsers}
        />
        <SauvegardeBdModal
          show={showSauvegardeModal}
          onHide={() => setShowSauvegardeModal(false)}
          entreprises={entreprises}
          onNotify={showNotification}
        />
        
        <Modal show={showUpdateModal} onHide={() => !updateLoading && setShowUpdateModal(false)} centered backdrop="static" keyboard={false}>
          <Modal.Header closeButton={!updateLoading}>
            <Modal.Title>Mise à jour des données WinDev</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group>
              <Form.Label>Base de données à mettre à jour</Form.Label>
              <Form.Select
                value={updateEntrepriseId}
                disabled={updateLoading}
                onChange={(event) => {
                  setUpdateEntrepriseId(event.target.value);
                  setUpdateJob(null);
                }}
              >
                <option value="">Choisir une entreprise et sa base</option>
                {entreprises.filter(item => item._id && item.dbName).map(item => (
                  <option key={item._id} value={item._id}>{item.NomSociete} — {item.dbName}</option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group className="mt-3">
              <Form.Label>Dossier d'export WinDev</Form.Label>
              <Form.Control
                type="file"
                multiple
                disabled={updateLoading}
                ref={(el: HTMLInputElement | null) => { if (el) el.setAttribute('webkitdirectory', ''); }}
                onChange={(event) => setUpdateFiles(Array.from((event.target as HTMLInputElement).files || []))}
              />
              <Form.Text className="text-muted">
                {updateFiles.length > 0
                  ? `${updateFiles.length} fichier(s) sélectionné(s) — ils seront envoyés au serveur.`
                  : "Sélectionnez le dossier contenant les exports .xlsx/.csv depuis ce poste. Si vide, le dossier configuré sur le serveur (WINDEV_EXPORT_DIR) est utilisé."}
              </Form.Text>
            </Form.Group>
            <div className="alert alert-warning mt-3 mb-0">
              Vérifiez la base sélectionnée avant de continuer. L’import ne copie jamais les mots de passe WinDev.
            </div>
            {uploadPercent !== null && (
              <div className="mt-3">
                <div className="d-flex justify-content-between">
                  <span>Envoi des fichiers vers le serveur</span>
                  <span>{uploadPercent}%</span>
                </div>
                <div className="progress">
                  <div className="progress-bar" style={{ width: `${uploadPercent}%` }} />
                </div>
              </div>
            )}
            {updateJob && (
              <div className="mt-3">
                <div className="d-flex justify-content-between">
                  <span>{updateJob.currentStep || updateJob.status}</span>
                  <span>{updateJob.progress || 0}%</span>
                </div>
                <div className="progress">
                  <div className="progress-bar" style={{ width: `${updateJob.progress || 0}%` }} />
                </div>
                {updateJob.error && <div className="text-danger mt-2">{updateJob.error}</div>}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" disabled={updateLoading} onClick={() => setShowUpdateModal(false)}>Annuler</Button>
            {updateJob?._id && ['running', 'pending', 'cancelling'].includes(updateJob.status || '') && (
              <Button variant="danger" onClick={stopUpdate} disabled={updateJob.status === 'cancelling'}>
                <FaStop className="me-2" />Arrêter
              </Button>
            )}
            <Button variant="primary" disabled={!updateEntrepriseId || updateLoading} onClick={startUpdate}>
              {updateLoading ? <><Spinner animation="border" size="sm" className="me-2" />Mise à jour en cours</> : <><FaSync className="me-2" />Lancer la mise à jour</>}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Modal de confirmation de suppression */}
        <Modal 
 show={showDeleteModal} 
 onHide={() => {
 setShowDeleteModal(false);
 setEntrepriseToDelete(null);
 }}
 centered backdrop="static" keyboard={false}>
          <Modal.Header closeButton className="border-0">
            <Modal.Title className="text-danger">
              <i className="bi bi-exclamation-triangle me-2"></i>
              Confirmation de suppression
            </Modal.Title>
          </Modal.Header>
          <Modal.Body className="text-center">
            <div className="mb-3">
              <i className="bi bi-trash display-1 text-danger"></i>
            </div>
            <h5 className="mb-3">Êtes-vous sûr de vouloir supprimer cette entreprise ?</h5>
            <p className="text-muted">
              Cette action est irréversible. Toutes les données associées à cette entreprise seront définitivement perdues.
            </p>
          </Modal.Body>
          <Modal.Footer className="border-0 justify-content-center">
            <Button 
              variant="secondary" 
              onClick={() => {
                setShowDeleteModal(false);
                setEntrepriseToDelete(null);
              }}
              className="px-4"
            >
              <i className="bi bi-x-circle me-2"></i>
              Non
            </Button>
            <Button 
              variant="danger" 
              onClick={confirmDeleteEntreprise}
              className="px-4"
            >
              <i className="bi bi-check-circle me-2"></i>
              Oui
            </Button>
          </Modal.Footer>
        </Modal>
      </Container>
    </div>

  );
}