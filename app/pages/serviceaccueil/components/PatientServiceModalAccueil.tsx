import React, { useEffect, useState } from 'react';
import { Modal, Tabs, Tab, Button, Spinner, Alert, Table, Badge } from 'react-bootstrap';
import {
    FaEdit, FaSyncAlt, FaUserInjured, FaProcedures, FaPills,
    FaFilePrescription, FaHospitalAlt, FaStethoscope,
} from 'react-icons/fa';
import type { Patient } from '@/types/patient';
import FicheConsultationUpdate from './ConsultationUpdate/FicheConsultationUpdate';
import ExamenHospitalisationModal from './ExamenHospitModal';
import PharmacieModalPharmAccueil from '../../PharmacieAccueil/PharmacieModalPharmAccueil';

interface PatientServiceModalAccueilProps {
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
    statutPrescriptionMedecin?: number;
}

interface Prescription {
    _id: string;
    designation: string;
    montant: number;
    date: string | Date;
    statut: boolean;
    codePrestation: string;
    Numfacture?: string;
    NomMed?: string;
}

interface Examen {
    _id: string;
    designationTypeActe: string;
    montant: number;
    date: string;
    statut: boolean;
    codePrestation: string;
    NomMed?: string;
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

export default function PatientServiceModalAccueil({ show, onHide, patientId }: PatientServiceModalAccueilProps) {
    const [activeTab, setActiveTab] = useState('consultations');
    const [patientName, setPatientName] = useState('');

    const [consultations, setConsultations] = useState<Consultation[]>([]);
    const [consultationsLoading, setConsultationsLoading] = useState(false);
    const [consultationsError, setConsultationsError] = useState('');

    const [patientData, setPatientData] = useState<Patient | null>(null);
    const [showUpdateConsultation, setShowUpdateConsultation] = useState(false);
    const [selectedConsult, setSelectedConsult] = useState<Consultation | null>(null);

    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [prescriptionsLoading, setPrescriptionsLoading] = useState(false);
    const [prescriptionsError, setPrescriptionsError] = useState('');

    const [examens, setExamens] = useState<Examen[]>([]);
    const [examensLoading, setExamensLoading] = useState(false);
    const [examensError, setExamensError] = useState('');

    // Actions rapides sur une consultation : examen/hospitalisation, ordonnance
    const [consultAction, setConsultAction] = useState<Consultation | null>(null);
    const [showExamenModal, setShowExamenModal] = useState(false);
    const [showOrdonnanceModal, setShowOrdonnanceModal] = useState(false);

    useEffect(() => {
        if (!show || !patientId) return;

        const loadPatientInfo = async () => {
            try {
                const response = await fetch(`/api/patients/${patientId}`);
                if (!response.ok) throw new Error('Erreur patient');
                const data = await response.json();
                setPatientName(`${data.Nom || ''} ${data.Prenoms || ''}`.trim());
                setPatientData(data);
            } catch (error) {
                console.error('Erreur chargement patient:', error);
                setPatientName('Patient');
            }
        };

        loadPatientInfo();
    }, [show, patientId]);

    const loadConsultations = async () => {
        if (!patientId) return;
        setConsultationsLoading(true);
        setConsultationsError('');

        try {
            const response = await fetch(`/api/consultation?patientId=${patientId}`);
            if (!response.ok) throw new Error('Erreur lors du chargement des consultations');
            const data = await response.json();
            setConsultations(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Erreur consultations:', error);
            setConsultationsError('Impossible de charger les consultations.');
            setConsultations([]);
        } finally {
            setConsultationsLoading(false);
        }
    };

    const loadPrescriptions = async () => {
        if (!patientId) return;
        setPrescriptionsLoading(true);
        setPrescriptionsError('');

        try {
            const response = await fetch(`/api/ListePrescription?patientId=${patientId}`);
            if (!response.ok) throw new Error('Erreur lors du chargement des prescriptions');
            const data = await response.json();
            setPrescriptions(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Erreur prescriptions:', error);
            setPrescriptionsError('Impossible de charger les prescriptions.');
            setPrescriptions([]);
        } finally {
            setPrescriptionsLoading(false);
        }
    };

    const loadExamens = async () => {
        if (!patientId) return;
        setExamensLoading(true);
        setExamensError('');

        try {
            const response = await fetch(`/api/ListeAutreActes?patientId=${patientId}`);
            if (!response.ok) throw new Error('Erreur lors du chargement des examens');
            const data = await response.json();
            setExamens(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Erreur examens:', error);
            setExamensError('Impossible de charger les examens.');
            setExamens([]);
        } finally {
            setExamensLoading(false);
        }
    };

    useEffect(() => {
        if (!show || !patientId) return;
        switch (activeTab) {
            case 'consultations':
                loadConsultations();
                break;
            case 'prescriptions':
                loadPrescriptions();
                break;
            case 'examens':
                loadExamens();
                break;
        }
    }, [activeTab, show, patientId]);

    const handleTabSelect = (tab: string | null) => {
        if (tab) setActiveTab(tab);
    };

    const handleModifierConsultation = (consultation: Consultation) => {
        if ((consultation.statutPrescriptionMedecin ?? 2) >= 3) {
            alert("⚠️ Cette consultation est déjà facturée et ne peut plus être modifiée.");
            return;
        }
        setSelectedConsult(consultation);
        setShowUpdateConsultation(true);
    };

    const handleCloseUpdateConsultation = () => {
        setShowUpdateConsultation(false);
        setSelectedConsult(null);
        loadConsultations();
    };

    const handleOpenExamen = (consultation: Consultation) => {
        setConsultAction(consultation);
        setShowExamenModal(true);
    };

    const handleOpenOrdonnance = (consultation: Consultation) => {
        setConsultAction(consultation);
        setShowOrdonnanceModal(true);
    };

    const handleActualiser = () => {
        switch (activeTab) {
            case 'consultations':
                loadConsultations();
                break;
            case 'prescriptions':
                loadPrescriptions();
                break;
            case 'examens':
                loadExamens();
                break;
        }
    };

    const initials = patientName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('') || '?';

    const renderStatutConsultation = (consult: Consultation) => {
        const statut = consult.statutPrescriptionMedecin ?? 1;
        if (statut >= 3) {
            return <Badge bg="success" className="px-2">Facturé</Badge>;
        }
        if (statut === 2) {
            return consult.StatutC
                ? <Badge bg="secondary" className="px-2">Pas Facturé</Badge>
                : <Badge bg="warning" text="dark" className="px-2">En attente</Badge>;
        }
        return <Badge bg="secondary" className="px-2">Pas Facturé</Badge>;
    };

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
        <>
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
                            Service Patient
                            {patientData?.Code_dossier && (
                                <Badge bg="light" text="dark" className="ms-2 fw-normal">
                                    {patientData.Code_dossier}
                                </Badge>
                            )}
                        </div>
                    </div>
                </Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-light">
                <Tabs activeKey={activeTab} onSelect={handleTabSelect} variant="pills" className="mb-3">
                    <Tab
                        eventKey="consultations"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaStethoscope /> Consultations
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
                                        <tr style={THEAD_STYLE}>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Médecin</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                            <th style={{ ...THEAD_STYLE, textAlign: 'center' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {consultations.map((consult) => {
                                            const facturee = (consult.statutPrescriptionMedecin ?? 2) >= 3;
                                            return (
                                            <tr key={consult._id}>
                                                <td className="text-nowrap">{new Date(consult.Date_consulation).toLocaleDateString()}</td>
                                                <td><code className="fw-semibold">{consult.CodePrestation}</code></td>
                                                <td>{consult.designationC}</td>
                                                <td className="text-nowrap">{(consult.montantapayer ?? consult.PrixClinique ?? 0).toLocaleString()} FCFA</td>
                                                <td>{consult.Medecin || '-'}</td>
                                                <td>{renderStatutConsultation(consult)}</td>
                                                <td>
                                                    <div className="d-flex gap-1 justify-content-center flex-nowrap">
                                                        <Button
                                                            variant="outline-primary"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            disabled={facturee}
                                                            onClick={() => handleModifierConsultation(consult)}
                                                            title={facturee ? "Consultation déjà facturée" : "Modifier la consultation"}
                                                        >
                                                            <FaEdit />
                                                        </Button>
                                                        <Button
                                                            variant="outline-info"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            disabled={!consult.CodePrestation}
                                                            onClick={() => handleOpenExamen(consult)}
                                                            title="Acte/examen / hospitalisation (prestation)"
                                                        >
                                                            <FaProcedures />
                                                        </Button>
                                                        <Button
                                                            variant="outline-success"
                                                            size="sm"
                                                            className="rounded-pill px-2"
                                                            disabled={!consult.CodePrestation}
                                                            onClick={() => handleOpenOrdonnance(consult)}
                                                            title="Nouvelle ordonnance (pharmacie)"
                                                        >
                                                            <FaPills />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                            );
                                        })}
                                    </tbody>
                                </Table>
                            </div>
                        )}
                    </Tab>
                    <Tab
                        eventKey="prescriptions"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaFilePrescription /> Prescriptions
                            </span>
                        }
                    >
                        {prescriptionsLoading ? (
                            renderLoading('Chargement des prescriptions…')
                        ) : prescriptionsError ? (
                            <Alert variant="danger">{prescriptionsError}</Alert>
                        ) : prescriptions.length === 0 ? (
                            renderEmpty(<FaFilePrescription />, 'Aucune prescription trouvée pour ce patient.')
                        ) : (
                            <div className="table-responsive bg-white rounded shadow-sm">
                                <Table hover className="align-middle mb-0">
                                    <thead>
                                        <tr>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Médecin prescripteur</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {prescriptions.map((presc) => (
                                            <tr key={presc._id}>
                                                <td className="text-nowrap">{new Date(presc.date).toLocaleDateString()}</td>
                                                <td><code className="fw-semibold">{presc.codePrestation}</code></td>
                                                <td>{presc.designation}</td>
                                                <td className="text-nowrap">{presc.montant.toLocaleString()} FCFA</td>
                                                <td>{presc.NomMed || '-'}</td>
                                                <td>
                                                    <Badge bg={presc.statut ? 'success' : 'warning'} text={presc.statut ? undefined : 'dark'} className="px-2">
                                                        {presc.statut ? 'Validée' : 'En attente'}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        )}
                    </Tab>
                    <Tab
                        eventKey="examens"
                        title={
                            <span className="d-inline-flex align-items-center gap-2">
                                <FaHospitalAlt /> Examens / Hospitalisations
                            </span>
                        }
                    >
                        {examensLoading ? (
                            renderLoading('Chargement des examens…')
                        ) : examensError ? (
                            <Alert variant="danger">{examensError}</Alert>
                        ) : examens.length === 0 ? (
                            renderEmpty(<FaHospitalAlt />, "Aucun examen d'hospitalisation trouvé pour ce patient.")
                        ) : (
                            <div className="table-responsive bg-white rounded shadow-sm">
                                <Table hover className="align-middle mb-0">
                                    <thead>
                                        <tr>
                                            <th style={THEAD_STYLE}>Date</th>
                                            <th style={THEAD_STYLE}>Code</th>
                                            <th style={THEAD_STYLE}>Désignation</th>
                                            <th style={THEAD_STYLE}>Montant</th>
                                            <th style={THEAD_STYLE}>Médecin prescripteur</th>
                                            <th style={THEAD_STYLE}>Statut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {examens.map((examen) => (
                                            <tr key={examen._id}>
                                                <td className="text-nowrap">{new Date(examen.date).toLocaleDateString()}</td>
                                                <td><code className="fw-semibold">{examen.codePrestation}</code></td>
                                                <td>{examen.designationTypeActe}</td>
                                                <td className="text-nowrap">{examen.montant.toLocaleString()} FCFA</td>
                                                <td>{examen.NomMed || '-'}</td>
                                                <td>
                                                    <Badge bg={examen.statut ? 'success' : 'warning'} text={examen.statut ? undefined : 'dark'} className="px-2">
                                                        {examen.statut ? 'Validé' : 'En attente'}
                                                    </Badge>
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
                <Button variant="outline-secondary" onClick={onHide}>Fermer</Button>
                <Button variant="outline-success" onClick={handleActualiser}>
                    <FaSyncAlt className="me-2" /> Actualiser
                </Button>
            </Modal.Footer>
        </Modal>

        {/* Modal de modification de consultation */}
        <Modal show={showUpdateConsultation} onHide={handleCloseUpdateConsultation} size="xl" centered scrollable backdrop="static" keyboard={false}>
            <Modal.Header closeButton>
                <Modal.Title>
                    Modifier la consultation - {selectedConsult?.CodePrestation}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {patientData && (
                    <FicheConsultationUpdate
                        patient={patientData}
                        consultationId={selectedConsult?._id}
                        onClose={handleCloseUpdateConsultation}
                    />
                )}
            </Modal.Body>
        </Modal>

        {/* Examen / Hospitalisation pré-rempli avec le code de la consultation */}
        <ExamenHospitalisationModal
            show={showExamenModal}
            onHide={() => setShowExamenModal(false)}
            CodePrestation={consultAction?.CodePrestation || ''}
            onSuccess={() => {
                setShowExamenModal(false);
                loadExamens();
            }}
        />

        {/* Ordonnance (pharmacie accueil) pré-remplie avec le code de la consultation */}
        <PharmacieModalPharmAccueil
            show={showOrdonnanceModal}
            onHide={() => {
                setShowOrdonnanceModal(false);
                loadPrescriptions();
            }}
            codePrestation={consultAction?.CodePrestation || ''}
        />
        </>
    );
}
