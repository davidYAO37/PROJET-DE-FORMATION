"use client";

import React, { useEffect, useState } from 'react';
import { Modal, Tabs, Tab, Button, Spinner, Alert, Table, OverlayTrigger, Tooltip } from 'react-bootstrap';
import {
    FaUserInjured, FaStethoscope, FaPills, FaHospital, FaEye, FaPencilAlt,
    FaFileContract, FaReceipt, FaProcedures, FaSyncAlt,
} from 'react-icons/fa';
import RecuConsultationPrint from '@/app/pages/MesImpressions/recusacte/RecuConsultationPrint';
import FicheConsultationUpdateCaisse from './factureAttenteConsult/FicheConsultationUpdateCaisse';
import PharmacieCaisseModal from './PharmacieCaisse/PharmacieCaisseModal';
import ListeFactureModal from './PharmacieCaisse/ListeFacturePescriptionModal';
import ExamenHospitalisationModalCaisse from './FactureExamHospit/ExamenHospitModalCaisse';
import ListeFactureExamenModal from './FactureExamHospit/ListeFactureModal';

interface PatientServicesModalProps {
    show: boolean;
    onHide: () => void;
    patientId: string;
}

interface Consultation {
    _id: string;
    designationC: string;
    montantapayer?: number;
    PrixClinique?: number;
    Date_consulation: string;
    Recupar: string;
    CodePrestation: string;
    Medecin?: string;
    StatutC?: boolean;
    IdPatient?: string;
    Statutfacturation?: boolean; // Ajout du champ pour vérifier si la consultation est facturée
    Ordonnerlannulation?: boolean | number; // Champ pour indiquer si l'annulation est ordonnée
    AnnulOrdonnerPar?: string; // Utilisateur qui a ordonné l'annulation
    AnnulationOrdonneLe?: Date; // Date de l'annulation
    StatutAnnulation?: 'en_cours' | 'refusee' | 'validee';
}

interface Prescription {
    _id: string;
    designation: string;
    montant: number;
    date: string | Date;
    statut: boolean;
    patientId: string;
    codePrestation: string;
    code: string; // Ajout du champ code pour compatibilité
    designationTypeActe: string;
    dateDebut?: string | Date;
    dateFin?: string | Date;
    remarques?: string;
}

interface Prestation {
    _id: string;
    designation: string;
    montant: number;
    date: string;
    statut: string;
    codePrestation: string;
    Entrele?: string | Date;
    SortieLe?: string | Date;
    Rclinique?: string;
}

const GRADIENT_HEADER: React.CSSProperties = {
    background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)',
    color: '#fff',
    border: 'none',
};

const THEAD_STYLE: React.CSSProperties = {
    backgroundColor: '#f1f5f4',
    fontSize: '0.78rem',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: '#475569',
    position: 'sticky',
    top: 0,
    zIndex: 1,
};

const PillStatut = ({ variant, children }: { variant: 'success' | 'warning' | 'secondary'; children: React.ReactNode }) => {
    const styles = {
        success: { backgroundColor: 'rgba(25,135,84,0.12)', color: '#146c43' },
        warning: { backgroundColor: 'rgba(255,193,7,0.22)', color: '#997404' },
        secondary: { backgroundColor: 'rgba(108,117,125,0.12)', color: '#495057' },
    }[variant];
    return (
        <span
            className="d-inline-flex align-items-center rounded-pill px-2 py-1 fw-semibold"
            style={{ fontSize: '0.75rem', ...styles }}
        >
            {children}
        </span>
    );
};

export default function PatientServicesModal({ show, onHide, patientId }: PatientServicesModalProps) {
    const [activeTab, setActiveTab] = useState('consultations');
    const [selectedPatient, setSelectedPatient] = useState<any>(null);

    // États pour les consultations
    const [consultations, setConsultations] = useState<Consultation[]>([]);
    const [consultationsLoading, setConsultationsLoading] = useState(false);
    const [consultationsError, setConsultationsError] = useState('');
    const [selectedConsult, setSelectedConsult] = useState<Consultation | null>(null);
    const [showRecuModal, setShowRecuModal] = useState(false);
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    // Reçu affiché après fermeture automatique de la fiche de facturation
    const [recuValidation, setRecuValidation] = useState<any | null>(null);
    // Consultation dont on facture la prestation / l'ordonnance liée
    const [consultAction, setConsultAction] = useState<Consultation | null>(null);

    // États pour les prescriptions
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [prescriptionsLoading, setPrescriptionsLoading] = useState(false);
    const [prescriptionsError, setPrescriptionsError] = useState('');
    const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);
    const [showFactureModal, setShowFactureModal] = useState(false);
    const [showListeFactureModal, setShowListeFactureModal] = useState(false);
    const [prescriptionModalKey, setPrescriptionModalKey] = useState(0);

    // États pour les prestations
    const [prestations, setPrestations] = useState<Prestation[]>([]);
    const [prestationsLoading, setPrestationsLoading] = useState(false);
    const [prestationsError, setPrestationsError] = useState('');
    const [selectedPrestation, setSelectedPrestation] = useState<Prestation | null>(null);
    const [showPrestationFactureModal, setShowPrestationFactureModal] = useState(false);
    const [showPrestationListeFactureModal, setShowPrestationListeFactureModal] = useState(false);
    const [prestationModalKey, setPrestationModalKey] = useState(0);

    // Charger les informations du patient
    useEffect(() => {
        if (!show || !patientId) {
            setSelectedPatient(null);
            return;
        }

        const loadPatient = async () => {
            try {
                const response = await fetch(`/api/patients/${patientId}`);
                if (response.ok) {
                    const data = await response.json();
                    setSelectedPatient(data);
                }
            } catch (error) {
                console.error('Erreur chargement patient:', error);
            }
        };

        loadPatient();
    }, [show, patientId]);

    // Charger les consultations
    const loadConsultations = async () => {
        if (!patientId) return;

        setConsultationsLoading(true);
        setConsultationsError('');

        try {
            const response = await fetch(`/api/consultation?patientId=${patientId}`);
            if (!response.ok) {
                throw new Error('Erreur lors du chargement des consultations');
            }

            const data = await response.json();
            setConsultations(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Erreur consultations:', error);
            setConsultationsError('Impossible de charger les consultations');
            setConsultations([]);
        } finally {
            setConsultationsLoading(false);
        }
    };

    // Charger les prescriptions
    const loadPrescriptions = async () => {
        if (!patientId) return;

        setPrescriptionsLoading(true);
        setPrescriptionsError('');

        try {
            const response = await fetch(`/api/ListePrescription?patientId=${patientId}`);
            if (!response.ok) {
                throw new Error('Erreur lors du chargement des prescriptions');
            }

            const data = await response.json();
            const formattedPrescriptions = Array.isArray(data)
                ? data.map((p: any) => ({
                    ...p,
                    code: p.codePrestation || p.CodePrestation || "", // Ajout du champ code pour compatibilité
                    date: p.date ? new Date(p.date) : new Date(),
                    dateDebut: p.dateDebut ? new Date(p.dateDebut) : null,
                    dateFin: p.dateFin ? new Date(p.dateFin) : null,
                    remarques: p.remarques || ''
                }))
                : [];
            setPrescriptions(formattedPrescriptions);
        } catch (error) {
            console.error('Erreur prescriptions:', error);
            setPrescriptionsError('Impossible de charger les prescriptions');
            setPrescriptions([]);
        } finally {
            setPrescriptionsLoading(false);
        }
    };

    // Charger les prestations
    const loadPrestations = async () => {
        if (!patientId) return;

        setPrestationsLoading(true);
        setPrestationsError('');

        try {
            const response = await fetch(`/api/ListeAutreActes?patientId=${patientId}`);
            if (!response.ok) {
                throw new Error('Erreur lors du chargement des prestations');
            }

            const data = await response.json();
            const formattedPrestations = Array.isArray(data)
                ? data.map((p: any) => ({
                    ...p,
                    date: p.date ? new Date(p.date) : new Date(),
                    Entrele: p.Entrele ? new Date(p.Entrele) : null,
                    SortieLe: p.SortieLe ? new Date(p.SortieLe) : null,
                    Rclinique: p.Rclinique || ''
                }))
                : [];
            setPrestations(formattedPrestations);
        } catch (error) {
            console.error('Erreur prestations:', error);
            setPrestationsError('Impossible de charger les prestations');
            setPrestations([]);
        } finally {
            setPrestationsLoading(false);
        }
    };

    // Fonctions de gestion des actions pour les consultations
    const handleVoirRecu = (consultation: Consultation) => {
        setSelectedConsult(consultation);
        setShowRecuModal(true);
    };

    const handleModifierConsultation = (consult: Consultation) => {
        if (consult.StatutC) {
            alert("⚠️ Cette consultation est déjà validée et ne peut plus être facturée.");
            return;
        }

        setSelectedConsult(consult);
        setShowUpdateModal(true);
    };

    const handleCloseUpdateModal = () => {
        setShowUpdateModal(false);
        setSelectedConsult(null);
        // Recharger les consultations après modification
        if (patientId) {
            loadConsultations();
        }
    };

    // Facturation de la prestation / de l'ordonnance liées à une consultation :
    // mêmes modales que le bouton « Facturer » de servicecaisse/listefactures.
    const handleFacturerPrestationConsult = (consult: Consultation) => {
        setConsultAction(consult);
        setShowPrestationFactureModal(true);
    };

    const handleFacturerPrescriptionConsult = (consult: Consultation) => {
        setConsultAction(consult);
        setShowFactureModal(true);
    };

    // Fonction pour annuler une consultation
    const handleAnnulerConsultation = async (consultation: Consultation) => {
        // Vérifier si la consultation est déjà facturée (StatutC = true)
        if (consultation.Statutfacturation) {
            alert("Impossible d'ordonner cette annulation\nFacture du mois fermé pour cette prestation");
            return;
        }

        // Demander confirmation
        const confirmAnnulation = window.confirm("Voulez-vous ordonner l'annulation de cette facture ?");
        if (!confirmAnnulation) return;

        // Confirmer à nouveau
        const confirmFinal = window.confirm("Voulez-vous confirmer cette annulation ?");
        if (!confirmFinal) return;

        try {
            const utilisateur = localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || 'Utilisateur inconnu';

            const response = await fetch(`/api/consultation/${consultation._id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    Ordonnerlannulation: 1,
                    StatutAnnulation: 'en_cours',
                    AnnulOrdonnerPar: utilisateur,
                    AnnulationOrdonneLe: new Date(),
                }),
            });

            if (response.ok) {
                alert("Annulation ordonnée avec succès");
                // Recharger les consultations
                loadConsultations();
            } else {
                alert("Erreur lors de l'annulation");
            }
        } catch (error) {
            console.error('Erreur annulation:', error);
            alert("Erreur de connexion");
        }
    };

    const handleAnnulerOrdonnancementConsultation = async (consultation: Consultation) => {
        if (!window.confirm("Voulez-vous annuler l'ordonnancement de cette annulation ?")) return;

        try {
            const response = await fetch(`/api/consultation/${consultation._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    Ordonnerlannulation: 0,
                    StatutAnnulation: null,
                    AnnulOrdonnerPar: '',
                    AnnulationOrdonneLe: null,
                }),
            });

            if (!response.ok) throw new Error();
            alert("Ordonnancement d'annulation annulé avec succès");
            loadConsultations();
        } catch (error) {
            console.error('Erreur annulation ordonnancement:', error);
            alert("Erreur lors de l'annulation de l'ordonnancement");
        }
    };

    const getStatutAnnulation = (consultation: Consultation) => {
        if (consultation.StatutAnnulation === 'validee' || consultation.Ordonnerlannulation === 2) return 'validee';
        if (consultation.StatutAnnulation === 'refusee') return 'refusee';
        if (consultation.StatutAnnulation === 'en_cours' || consultation.Ordonnerlannulation === 1 || consultation.Ordonnerlannulation === true) return 'en_cours';
        return undefined;
    };

    // Fonctions de gestion des actions pour les prescriptions
    const handleFacturerPrescription = (prescription: Prescription) => {
        if (prescription.statut) {
            alert("⚠️ Cette prescription est déjà validée et ne peut plus être facturée.");
            return;
        }


        setSelectedPrescription(prescription);
        setShowFactureModal(true);
    };

    const handleAfficherFactures = (prescription: Prescription) => {
        setSelectedPrescription(prescription);
        setShowListeFactureModal(true);
    };

    const handleFactureSuccess = () => {
        // Recharger les prescriptions après facturation réussie
        if (patientId) {
            loadPrescriptions();
        }
        setShowFactureModal(false);
        setPrescriptionModalKey(prev => prev + 1); // Forcer le rechargement du modal
    };

    // Fonctions de gestion des actions pour les prestations
    const handleFacturerPrestation = (prestation: Prestation) => {
        if (prestation.statut === 'Validé') {
            alert("⚠️ Cette prestation est déjà validée et ne peut plus être facturée.");
            return;
        }
        setSelectedPrestation(prestation);
        setShowPrestationFactureModal(true);
    };

    const handleAfficherFacturesPrestation = (prestation: Prestation) => {
        setSelectedPrestation(prestation);
        setShowPrestationListeFactureModal(true);
    };

    const handlePrestationFactureSuccess = () => {
        // Recharger les prestations après facturation réussie
        if (patientId) {
            loadPrestations();
        }
        setShowPrestationFactureModal(false);
        setPrestationModalKey(prev => prev + 1); // Forcer le rechargement du modal
    };

    // Réinitialiser les données quand le patient change
    useEffect(() => {
        if (!show || !patientId) return;

        // Réinitialiser toutes les données quand le patient change
        setConsultations([]);
        setPrescriptions([]);
        setPrestations([]);
        setConsultationsError('');
        setPrescriptionsError('');
        setPrestationsError('');
    }, [patientId, show]);

    // Charger les données quand on change d'onglet
    useEffect(() => {
        if (!show || !patientId) return;

        switch (activeTab) {
            case 'consultations':
                loadConsultations(); // Toujours charger quand on accède à l'onglet
                break;
            case 'prescriptions':
                loadPrescriptions(); // Toujours charger quand on accède à l'onglet
                break;
            case 'prestations':
                loadPrestations(); // Toujours charger quand on accède à l'onglet
                break;
        }
    }, [activeTab, show, patientId]);

    const handleTabSelect = (tab: string | null) => {
        if (tab) setActiveTab(tab);
    };

    const handleActualiser = () => {
        switch (activeTab) {
            case 'consultations':
                loadConsultations();
                break;
            case 'prescriptions':
                loadPrescriptions();
                break;
            case 'prestations':
                loadPrestations();
                break;
        }
    };

    const patientName = selectedPatient
        ? `${selectedPatient.Nom || ''} ${selectedPatient.Prenoms || ''}`.trim()
        : '';

    const initials = patientName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('') || '?';

    const renderLoading = (label: string) => (
        <div className="text-center py-5 text-muted">
            <Spinner animation="border" variant="success" className="mb-2" />
            <div>{label}</div>
        </div>
    );

    const renderEmpty = (icon: React.ReactNode, message: string) => (
        <div className="text-center py-5 text-muted">
            <div className="mb-2 opacity-50" style={{ fontSize: '2rem' }}>{icon}</div>
            <div>{message}</div>
        </div>
    );

    return (
        <Modal show={show} onHide={onHide} size="xl" centered scrollable backdrop="static" keyboard={false}>
            <Modal.Header closeButton closeVariant="white" style={GRADIENT_HEADER}>
                <Modal.Title className="d-flex align-items-center gap-3 w-100">
                    <div
                        className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                        style={{ width: 46, height: 46, background: 'rgba(255,255,255,0.15)', fontWeight: 700, fontSize: '1.1rem' }}
                    >
                        {patientName ? initials : <FaUserInjured />}
                    </div>
                    <div className="flex-grow-1">
                        <div className="fs-5 fw-bold lh-1">{patientName || 'Chargement…'}</div>
                        <div className="small mt-1" style={{ opacity: 0.8 }}>
                            Services du patient
                            {selectedPatient?.Code_dossier && (
                                <span
                                    className="ms-2 rounded-pill px-2 py-1 small fw-normal"
                                    style={{ backgroundColor: 'rgba(255,255,255,0.85)', color: '#1e293b' }}
                                >
                                    {selectedPatient.Code_dossier}
                                </span>
                            )}
                        </div>
                    </div>
                </Modal.Title>
            </Modal.Header>

            <Modal.Body className="bg-light">
                <Tabs
                    activeKey={activeTab}
                    onSelect={handleTabSelect}
                    variant="pills"
                    className="mb-3"
                >
                    <Tab
                        eventKey="consultations"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaStethoscope />
                                Consultations
                            </span>
                        }
                    >
                        {consultationsLoading ? (
                            renderLoading('Chargement des consultations…')
                        ) : consultationsError ? (
                            <Alert variant="danger">{consultationsError}</Alert>
                        ) : consultations.length === 0 ? (
                            renderEmpty(<FaStethoscope />, 'Aucune consultation trouvée pour ce patient.')
                        ) : (
                            <div className="table-responsive bg-white rounded shadow-sm">
                                <Table hover className="align-middle mb-0">
                                    <thead>
                                        <tr>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Ajouté par</th>
                                            <th style={THEAD_STYLE}>Médecin</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                            <th style={{ ...THEAD_STYLE, textAlign: 'center' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {consultations.map((consult) => (
                                            <tr
                                                key={consult._id}
                                                style={{
                                                    backgroundColor: getStatutAnnulation(consult) === 'en_cours' ? '#fff3cd' : getStatutAnnulation(consult) === 'refusee' ? '#f1f3f5' : getStatutAnnulation(consult) === 'validee' ? '#d1e7dd' : 'inherit',
                                                    borderLeft: getStatutAnnulation(consult) === 'en_cours' ? '4px solid #ffc107' : getStatutAnnulation(consult) === 'refusee' ? '4px solid #6c757d' : getStatutAnnulation(consult) === 'validee' ? '4px solid #198754' : 'none'
                                                }}
                                            >
                                                <td><code className="fw-semibold">{consult.CodePrestation}</code></td>
                                                <td>{consult.designationC}</td>
                                                <td className="text-nowrap">{(consult.montantapayer || consult.PrixClinique || 0).toLocaleString()} FCFA</td>
                                                <td className="text-nowrap">{new Date(consult.Date_consulation).toLocaleDateString()}</td>
                                                <td>{consult.Recupar || '-'}</td>
                                                <td>{consult.Medecin || '-'}</td>
                                                <td>
                                                    {getStatutAnnulation(consult) ? (
                                                        <PillStatut variant={getStatutAnnulation(consult) === 'en_cours' ? 'warning' : getStatutAnnulation(consult) === 'refusee' ? 'secondary' : 'success'}>
                                                            {getStatutAnnulation(consult) === 'en_cours' ? 'Annulation en cours' : getStatutAnnulation(consult) === 'refusee' ? 'Annulation refusée' : 'Annulation validée'}
                                                        </PillStatut>
                                                    ) : (
                                                        <PillStatut variant={consult.StatutC ? 'success' : 'warning'}>
                                                            {consult.StatutC ? (
                                                                <>
                                                                    <i className="bi bi-check-circle-fill me-1"></i>
                                                                    Facturée
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <i className="bi bi-clock-fill me-1"></i>
                                                                    En attente
                                                                </>
                                                            )}
                                                        </PillStatut>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="d-flex gap-1 justify-content-center flex-nowrap">
                                                        <Button
                                                            size="sm"
                                                            variant="outline-primary"
                                                            className="rounded-pill px-2"
                                                            onClick={() => handleVoirRecu(consult)}
                                                            title="Voir le reçu de la consultation"
                                                        >
                                                            <FaEye />
                                                        </Button>
                                                        {consult.StatutC ? (
                                                            <OverlayTrigger
                                                                placement="top"
                                                                overlay={<Tooltip>Cette consultation est validée et ne peut plus être modifiée</Tooltip>}
                                                            >
                                                                <span className="d-inline-block">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline-secondary"
                                                                        className="rounded-pill px-2"
                                                                        disabled
                                                                        style={{ pointerEvents: 'none' }}
                                                                    >
                                                                        <FaPencilAlt />
                                                                    </Button>
                                                                </span>
                                                            </OverlayTrigger>
                                                        ) : (
                                                            <Button
                                                                size="sm"
                                                                variant="outline-warning"
                                                                className="rounded-pill px-2"
                                                                onClick={() => handleModifierConsultation(consult)}
                                                                title="Facturer la consultation"
                                                            >
                                                                <FaPencilAlt />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            size="sm"
                                                            variant="outline-info"
                                                            className="rounded-pill px-2"
                                                            disabled={!consult.CodePrestation}
                                                            onClick={() => handleFacturerPrestationConsult(consult)}
                                                            title="Facturer la prestation (examen / hospitalisation) liée à cette consultation"
                                                        >
                                                            <FaProcedures />
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline-success"
                                                            className="rounded-pill px-2"
                                                            disabled={!consult.CodePrestation}
                                                            onClick={() => handleFacturerPrescriptionConsult(consult)}
                                                            title="Facturer l'ordonnance (pharmacie) liée à cette consultation"
                                                        >
                                                            <FaPills />
                                                        </Button>
                                                        {getStatutAnnulation(consult) === 'en_cours' ? (
                                                            <Button
                                                                size="sm"
                                                                variant="outline-warning"
                                                                className="rounded-pill px-2"
                                                                onClick={() => handleAnnulerOrdonnancementConsultation(consult)}
                                                                title="Annuler l'ordonnancement"
                                                            >
                                                                <i className="bi bi-arrow-counterclockwise"></i>
                                                            </Button>
                                                        ) : getStatutAnnulation(consult) === 'validee' ? (
                                                            <Button size="sm" variant="outline-secondary" className="rounded-pill px-2" disabled title="Annulation validée">
                                                                <i className="bi bi-check-circle"></i>
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                size="sm"
                                                                variant="outline-danger"
                                                                className="rounded-pill px-2"
                                                                onClick={() => handleAnnulerConsultation(consult)}
                                                                title="Ordonner l'annulation de la consultation"
                                                            >
                                                                <i className="bi bi-x-circle"></i>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        )}
                    </Tab>

                    <Tab
                        eventKey="prescriptions"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaPills />
                                Prescriptions
                            </span>
                        }
                    >
                        {prescriptionsLoading ? (
                            renderLoading('Chargement des prescriptions…')
                        ) : prescriptionsError ? (
                            <Alert variant="danger">{prescriptionsError}</Alert>
                        ) : prescriptions.length === 0 ? (
                            renderEmpty(<FaPills />, 'Aucune prescription trouvée pour ce patient.')
                        ) : (
                            <div className="table-responsive bg-white rounded shadow-sm">
                                <Table hover className="align-middle mb-0">
                                    <thead>
                                        <tr>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                            <th style={{ ...THEAD_STYLE, textAlign: 'center' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {prescriptions.map((presc) => (
                                            <tr key={presc._id}>
                                                <td className="text-nowrap">{new Date(presc.date).toLocaleDateString()}</td>
                                                <td><code className="fw-semibold">{presc.codePrestation}</code></td>
                                                <td>{presc.designation}</td>
                                                <td className="text-nowrap">{presc.montant.toLocaleString()} FCFA</td>
                                                <td>
                                                    <PillStatut variant={presc.statut ? 'success' : 'warning'}>
                                                        {presc.statut ? (
                                                            <>
                                                                <i className="bi bi-check-circle-fill me-1"></i>
                                                                Validé
                                                            </>
                                                        ) : (
                                                            <>
                                                                <i className="bi bi-clock-fill me-1"></i>
                                                                En attente
                                                            </>
                                                        )}
                                                    </PillStatut>
                                                </td>
                                                <td>
                                                    <div className="d-flex gap-1 justify-content-center flex-nowrap">
                                                        <Button
                                                            variant="outline-warning"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            disabled={presc.statut}
                                                            onClick={() => handleFacturerPrescription(presc)}
                                                            title="Facturer la prescription"
                                                        >
                                                            <FaFileContract />
                                                        </Button>
                                                        <Button
                                                            variant="outline-info"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            onClick={() => handleAfficherFactures(presc)}
                                                            title="Liste des factures de la prescription"
                                                        >
                                                            <FaReceipt />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        )}
                    </Tab>

                    <Tab
                        eventKey="prestations"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaHospital />
                                Prestations
                            </span>
                        }
                    >
                        {prestationsLoading ? (
                            renderLoading('Chargement des prestations…')
                        ) : prestationsError ? (
                            <Alert variant="danger">{prestationsError}</Alert>
                        ) : prestations.length === 0 ? (
                            renderEmpty(<FaHospital />, 'Aucune prestation trouvée pour ce patient.')
                        ) : (
                            <div className="table-responsive bg-white rounded shadow-sm">
                                <Table hover className="align-middle mb-0">
                                    <thead>
                                        <tr>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                            <th style={{ ...THEAD_STYLE, textAlign: 'center' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {prestations.map((prest) => (
                                            <tr key={prest._id}>
                                                <td className="text-nowrap">{new Date(prest.date).toLocaleDateString()}</td>
                                                <td><code className="fw-semibold">{prest.codePrestation}</code></td>
                                                <td>{prest.designation}</td>
                                                <td className="text-nowrap">{prest.montant.toLocaleString()} FCFA</td>
                                                <td>
                                                    <PillStatut variant={prest.statut === 'Validé' ? 'success' : 'warning'}>
                                                        {prest.statut === 'Validé' ? (
                                                            <>
                                                                <i className="bi bi-check-circle-fill me-1"></i>
                                                                Validé
                                                            </>
                                                        ) : (
                                                            <>
                                                                <i className="bi bi-clock-fill me-1"></i>
                                                                En attente
                                                            </>
                                                        )}
                                                    </PillStatut>
                                                </td>
                                                <td>
                                                    <div className="d-flex gap-1 justify-content-center flex-nowrap">
                                                        <Button
                                                            variant="outline-warning"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            disabled={prest.statut === 'Validé'}
                                                            onClick={() => handleFacturerPrestation(prest)}
                                                            title="Facturer la prestation"
                                                        >
                                                            <FaFileContract />
                                                        </Button>
                                                        <Button
                                                            variant="outline-info"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            onClick={() => handleAfficherFacturesPrestation(prest)}
                                                            title="Liste des factures de la prestation"
                                                        >
                                                            <FaReceipt />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        )}
                    </Tab>
                </Tabs>
            </Modal.Body>

            <Modal.Footer className="bg-white border-top-0 pt-2">
                <Button variant="outline-secondary" onClick={onHide}>
                    Fermer
                </Button>
                <Button variant="outline-success" onClick={handleActualiser}>
                    <FaSyncAlt className="me-2" /> Actualiser
                </Button>
            </Modal.Footer>

            {/* Modal pour voir le reçu de consultation - VRAI COMPOSANT */}
            <Modal
 show={showRecuModal}
 onHide={() => {
                    setShowRecuModal(false);
                    setRecuValidation(null);
                }}
 size="lg" centered backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Reçu de consultation</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {(recuValidation || selectedConsult) && (
                        <RecuConsultationPrint consultation={recuValidation || selectedConsult} />
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => {
                        setShowRecuModal(false);
                        setRecuValidation(null);
                    }}>
                        Fermer
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* Modal pour facturer la consultation - VRAI COMPOSANT (comme dans listefactures) */}
            <Modal
 show={showUpdateModal}
 onHide={handleCloseUpdateModal}
 size="xl" backdrop="static" keyboard={false}>
                <Modal.Body className="p-0">
                    <FicheConsultationUpdateCaisse
                        patient={selectedPatient || null}
                        onClose={handleCloseUpdateModal}
                        consultationId={selectedConsult?._id || ''}
                        onFactureValidee={(recu) => {
                            setRecuValidation(recu);
                            setShowRecuModal(true);
                        }}
                    />
                </Modal.Body>
            </Modal>

            {/* Modal pour facturer la prescription - VRAI COMPOSANT */}
            <PharmacieCaisseModal
                show={showFactureModal}
                onHide={() => {
                    setShowFactureModal(false);
                    setConsultAction(null);
                    handleFactureSuccess();
                }}
                codePrestation={consultAction?.CodePrestation || selectedPrescription?.codePrestation || selectedPrescription?.code || ""}
                key={prescriptionModalKey}
            />

            {/* Modal pour voir les factures de prescription - VRAI COMPOSANT */}
            <ListeFactureModal
                show={showListeFactureModal}
                onHide={() => setShowListeFactureModal(false)}
                IDPRESCRIPTION={selectedPrescription?._id || ''}
                key={`liste-facture-prescription-${selectedPrescription?._id || 'none'}`}
            />

            {/* Modal pour facturer la prestation - VRAI COMPOSANT */}
            <ExamenHospitalisationModalCaisse
                show={showPrestationFactureModal}
                onHide={() => {
                    setShowPrestationFactureModal(false);
                    setConsultAction(null);
                }}
                onSuccess={handlePrestationFactureSuccess}
                CodePrestation={consultAction?.CodePrestation || selectedPrestation?.codePrestation}
                Designationtypeacte={consultAction ? consultAction.designationC : selectedPrestation?.designation}
                PatientP={selectedPatient ? `${selectedPatient.Nom} ${selectedPatient.Prenoms}` : ''}
                examenHospitId={consultAction ? undefined : selectedPrestation?._id}
                dateEntree={selectedPrestation?.Entrele ? new Date(selectedPrestation.Entrele).toISOString() : null}
                dateSortie={selectedPrestation?.SortieLe ? new Date(selectedPrestation.SortieLe).toISOString() : null}
                Rclinique={selectedPrestation?.Rclinique}
                key={`prestation-${prestationModalKey}`}
            />

            {/* Modal pour voir les factures de prestation - VRAI COMPOSANT */}
            <ListeFactureExamenModal
                show={showPrestationListeFactureModal}
                onHide={() => setShowPrestationListeFactureModal(false)}
                idHospitalisation={selectedPrestation?._id || ''}
                codePrestation={selectedPrestation?.codePrestation || ''}
                patientId={patientId}
                key={`liste-facture-prestation-${selectedPrestation?._id || 'none'}`}
            />
        </Modal>
    );
}
