'use client';
import { useEffect, useState } from 'react';
import { Modal, Table, Button, Spinner, Alert } from 'react-bootstrap';
import SalleConstante from './SalleConstante';
import BoutonAppel, { SelecteurPoste, posteCourant } from '@/components/salleAttente/BoutonAppel';
import { useEtatsAppel, usePostesAppel } from '@/components/salleAttente/useEtatsAppel';
import { numeroTicketAffiche } from '@/lib/salleAttente';

interface SalleAttenteModalProps {
    show: boolean;
    onHide: () => void;
    /** File d'appel utilisée par le bouton « Appeler » (accueil, infirmerie ou maternité). */
    serviceAppel?: 'accueil' | 'infirmier' | 'sagefemme';
}

interface Consultation {
    IDCONSULTATION: string;
    Date_consulation: string;
    Heure_Consultation: string;
    MedecinNom: string;
    PatientNom: string;
    CodePrestation: string;
    designationC: string;
    IDMEDECIN?: string | null;
}

export default function SalleAttenteModal({ show, onHide, serviceAppel = 'accueil' }: SalleAttenteModalProps) {
    const [consultations, setConsultations] = useState<Consultation[]>([]);
    // Références suivies seulement quand la fenêtre est ouverte (aucun polling sinon).
    const referencesAppel = show ? consultations.map((c) => `consultation:${c.IDCONSULTATION}`) : [];
    const { moduleActif: appelActif, etats: etatsAppel, rafraichir: rafraichirAppels } = useEtatsAppel(serviceAppel, referencesAppel);
    const postesAppel = usePostesAppel(appelActif && show);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showConstanteModal, setShowConstanteModal] = useState(false);
    const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(null);
    const [user, setUser] = useState<string>('');
    const [tickets, setTickets] = useState<Record<string, string>>({});
    const [ticketLoading, setTicketLoading] = useState<string | null>(null);

    // Charger les consultations du jour à l'ouverture du modal et configurer le rafraîchissement automatique
    useEffect(() => {
        if (show) {
            fetchConsultations();
            const userData = localStorage.getItem('profil');
            if (userData) {
                const parsedUser = JSON.parse(userData);
                setUser(parsedUser.nom_utilisateur);
            }
            
            // Configurer le rafraîchissement automatique toutes les 30 secondes
            const intervalId = setInterval(fetchConsultations, 30000);
            
            // Nettoyer l'intervalle lors de la fermeture du modal
            return () => clearInterval(intervalId);
        }
    }, [show]);

    useEffect(() => {
        // Charger l'utilisateur connecté depuis le localStorage
        const storedUser = localStorage.getItem('userName');
        if (storedUser) {
            setUser(storedUser);
        }
    }, []);

    const fetchConsultations = async () => {
        try {
            setLoading(true);
            setError(null);

            const res = await fetch('/api/consultation/date', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            });

            if (!res.ok) {
                throw new Error('Erreur lors du chargement des consultations');
            }

            const data = await res.json();
            setConsultations(data);
        } catch (err: any) {
            console.error('Erreur chargement consultations:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleShowConstanteModal = (consultation: Consultation) => {
        setSelectedConsultation(consultation);
        setShowConstanteModal(true);
    };

    const handleCloseConstanteModal = () => {
        setShowConstanteModal(false);
    };

    // Crée (ou récupère, idempotent) le ticket d'appel de la consultation.
    const handleTicket = async (consultation: Consultation) => {
        setTicketLoading(consultation.IDCONSULTATION);
        setError(null);
        try {
            const res = await fetch('/api/salle-attente/tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nomComplet: consultation.PatientNom,
                    codePrestation: consultation.CodePrestation,
                    consultationId: consultation.IDCONSULTATION,
                    reference: `consultation:${consultation.IDCONSULTATION}`,
                    service: 'medecin',
                    medecinId: consultation.IDMEDECIN || undefined,
                    medecinNom: consultation.MedecinNom || undefined,
                }),
            });
            const corps = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(corps.error || "Impossible de créer le ticket.");
                return;
            }
            setTickets((prev) => ({ ...prev, [consultation.IDCONSULTATION]: numeroTicketAffiche(corps.data || { numero: 0 }) }));
        } catch {
            setError("Erreur réseau lors de la création du ticket.");
        } finally {
            setTicketLoading(null);
        }
    };

    return (
        <>
            <Modal show={show} onHide={onHide} size="lg" centered backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>👥 Salle d’attente du jour</Modal.Title>
                </Modal.Header>

                <Modal.Body>
                    {loading && (
                        <div className="text-center py-4">
                            <Spinner animation="border" /> <span className="ms-2">Chargement...</span>
                        </div>
                    )}

                    {error && (
                        <Alert variant="danger" className="text-center">
                            {error}
                        </Alert>
                    )}

                    {!loading && !error && consultations.length === 0 && (
                        <p className="text-center text-muted">Aucune consultation prévue aujourd’hui.</p>
                    )}

                    {appelActif && consultations.length > 0 && (
                        <div className="d-flex justify-content-end align-items-center gap-2 mb-2">
                            <small className="text-muted">Poste d&apos;appel :</small>
                            <SelecteurPoste service={serviceAppel} postes={postesAppel} />
                        </div>
                    )}

                    {!loading && consultations.length > 0 && (
                        <Table striped bordered hover responsive>
                            <thead className="table-primary">
                                <tr>
                                    <th>Heure</th>
                                    <th>Patient</th>
                                    <th>Médecin</th>
                                    <th>Code prestation</th>
                                    <th>Désignation</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {consultations.map((c) => (
                                    <tr key={c.IDCONSULTATION}>
                                        <td>{c.Heure_Consultation || '--:--'}</td>
                                        <td>{c.PatientNom}</td>
                                        <td>{c.MedecinNom}</td>
                                        <td>{c.CodePrestation}</td>
                                        <td>{c.designationC}</td>
                                        <td>
                                            <div className="d-flex flex-column gap-1">
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                onClick={() => handleShowConstanteModal(c)}
                                            >
                                                Ajouter Constante
                                            </Button>
                                            {appelActif && (
                                                <BoutonAppel
                                                    service={serviceAppel}
                                                    reference={`consultation:${c.IDCONSULTATION}`}
                                                    nomComplet={c.PatientNom}
                                                    codePrestation={c.CodePrestation}
                                                    medecinId={c.IDMEDECIN || undefined}
                                                    medecinNom={c.MedecinNom || undefined}
                                                    poste={posteCourant(serviceAppel, postesAppel)}
                                                    etat={etatsAppel[`consultation:${c.IDCONSULTATION}`]}
                                                    onAppele={rafraichirAppels}
                                                />
                                            )}
                                            {appelActif && serviceAppel === 'accueil' && !etatsAppel[`consultation:${c.IDCONSULTATION}`] && (
                                                tickets[c.IDCONSULTATION] ? (
                                                    <span className="badge bg-warning text-dark fs-6">
                                                        Ticket {tickets[c.IDCONSULTATION]}
                                                    </span>
                                                ) : (
                                                    <Button
                                                        variant="outline-secondary"
                                                        size="sm"
                                                        disabled={ticketLoading === c.IDCONSULTATION}
                                                        onClick={() => handleTicket(c)}
                                                    >
                                                        {ticketLoading === c.IDCONSULTATION ? '…' : '🎫 Ticket'}
                                                    </Button>
                                                )
                                            )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Modal.Body>

                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        Fermer
                    </Button>
                    <Button variant="primary" onClick={fetchConsultations}>
                        🔄 Actualiser
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* Modal pour SalleConstante - sans imbrication de modals */}
            <SalleConstante
                show={showConstanteModal}
                onHide={handleCloseConstanteModal}
                consultation={selectedConsultation}
                user={user}
            />
        </>
    );
}
