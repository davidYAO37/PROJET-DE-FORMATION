'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Button, Modal, Nav } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import ActeBiochimie from '@/app/dashboard/parametres/acteBiochimie/page';
import ActeBiologie from '@/app/dashboard/parametres/acteBiologie/page';
import ListeResultatValides from '@/app/pages/ResultatValides/page';
import AutomatExamen from './AutomatExamen';
import { useRouter } from 'next/navigation';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';
import { useIntrantsAcces } from '@/hooks/useIntrantsAcces';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';



type MenuAction = 'examensValides' | 'automates' | 'paramExamens' | 'paramBiochimie' | 'motdepasse';

interface Item {
    label: string;
    path: string;
    icon: React.ReactNode;
    isModal?: boolean;
    action?: MenuAction;
    badge?: 'aValider';
    cle?: 'appelPatients' | 'intrants';
}

// Regroupement par parcours métier : accueil → validation → paramétrage →
// gestion → pilotage → outils.
const sections: { titre: string; items: Item[] }[] = [
    {
        titre: 'Accueil',
        items: [
            { label: 'Accueil Patient',    path: '/pages/servicebiologiste/patientLabo',   icon: <i className="bi bi-house-door-fill me-2 text-success"></i> },
            { label: 'Examens à valider',  path: '/pages/servicebiologiste/tbiologiste',   icon: <i className="bi bi-speedometer2 me-2 text-primary"></i>, badge: 'aValider' },
            { label: 'Appel patients',     path: '/pages/servicebiologiste/salle-attente', cle: 'appelPatients', icon: <i className="bi bi-megaphone-fill me-2 text-warning"></i> },
        ],
    },
    {
        titre: 'Validation',
        items: [
            { label: 'Liste Examens Validés', path: '#', isModal: true, action: 'examensValides', icon: <i className="bi bi-arrow-right-circle-fill me-2 text-info"></i> },
        ],
    },
    {
        titre: 'Paramétrage',
        items: [
            { label: 'Gestion des automates', path: '#', isModal: true, action: 'automates',      icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i> },
            { label: 'Paramètres Examens',    path: '#', isModal: true, action: 'paramExamens',   icon: <i className="bi bi-calendar-fill me-2 text-primary"></i> },
            { label: 'Paramètres Biochimie',  path: '#', isModal: true, action: 'paramBiochimie', icon: <i className="bi bi-calendar2-check-fill me-2 text-success"></i> },
        ],
    },
    {
        titre: 'Gestion',
        items: [
            { label: 'Intrants',          path: '/pages/servicebiologiste/intrants',     cle: 'intrants', icon: <i className="bi bi-eyedropper me-2 text-primary"></i> },
            { label: 'Relevé de Compte',  path: '/pages/servicebiologiste/releveCompte', icon: <i className="bi bi-receipt me-2 text-success"></i> },
        ],
    },
    {
        titre: 'Pilotage',
        items: [
            { label: 'Statistiques Labo', path: '/pages/servicebiologiste/statistiques', icon: <i className="bi bi-bar-chart-fill me-2 text-info"></i> },
        ],
    },
    {
        titre: 'Outils',
        items: [
            { label: 'Guide d\'utilisation', path: '/pages/servicebiologiste/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
            { label: 'Mot de passe',         path: '#', isModal: true, action: 'motdepasse', icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
        ],
    },
];

export default function SidebarBiologiste() {
    const pathname = usePathname();
    const router = useRouter();
    const { autorise: intrantsAutorise } = useIntrantsAcces();
    const salleAttenteVisible = useSalleAttenteAcces();
    const { open, setOpen, toggle, close } = useSidebarDrawer();
    const [nbAValider, setNbAValider] = useState(0);

    useEffect(() => {
        const fetchNbAValider = async () => {
            try {
                const now = new Date();
                const debut = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
                const fin = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
                const res = await fetch(`/api/examens/aValider?dateDebut=${debut}&dateFin=${fin}`);
                const data = await res.json();
                setNbAValider(data.total || 0);
            } catch { setNbAValider(0); }
        };
        fetchNbAValider();
        const interval = setInterval(fetchNbAValider, 60000);
        // Écouter les mises à jour après validation/retour
        window.addEventListener('examens-avalider-updated', fetchNbAValider);
        return () => {
            clearInterval(interval);
            window.removeEventListener('examens-avalider-updated', fetchNbAValider);
        };
    }, []);
    const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
    const [showParametreExamenModal, setShowParametreExamenModal] = useState(false);
    const [showParametreBiochimieModal, setShowParametreBiochimieModal] = useState(false);
    const [showResultatsValidésModal, setShowResultatsValidésModal] = useState(false);
    const [showExamensValidésModal, setShowExamensValidésModal] = useState(false);
    const [showAutomateModal, setShowAutomateModal] = useState(false);

    const handleLinkClick = () => setOpen(false);

    const handleActionClick = (e: React.MouseEvent, action?: MenuAction) => {
        e.preventDefault();
        setOpen(false);
        if (action === 'examensValides') setShowExamensValidésModal(true);
        else if (action === 'automates') setShowAutomateModal(true);
        else if (action === 'paramExamens') setShowParametreExamenModal(true);
        else if (action === 'paramBiochimie') setShowParametreBiochimieModal(true);
        else if (action === 'motdepasse') setShowModifierMotDePasseModal(true);
    };

    const handleLogout = () => {
        localStorage.clear();
        router.push('/connexion');
    };

    return (
        <>
            <SidebarBurger open={open} onToggle={toggle} />
            <SidebarOverlay open={open} onClose={close} />
            <SidebarAside open={open} onRequestClose={close}>
                <div className="sidebar-logo-medical mb-4">
                    <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                        <rect x="20" y="8" width="8" height="32" rx="4" fill="#fff" />
                        <rect x="8" y="20" width="32" height="8" rx="4" fill="#fff" />
                        <rect x="22" y="10" width="4" height="28" rx="2" fill="#38bdf8" />
                        <rect x="10" y="22" width="28" height="4" rx="2" fill="#38bdf8" />
                    </svg>
                    <span className="sidebar-title-medical ms-2">EasyMedical</span>
                </div>
                <hr className="sidebar-separator-medical" />
                <SidebarBlockOverlay module="biologiste">
                <Nav className="flex-column px-3">
                    {sections.map((section) => {
                        const items = section.items.filter((item) => item.cle !== 'intrants' || intrantsAutorise);
                        if (items.length === 0) return null;
                        return (
                            <div key={section.titre}>
                                <div className="sidebar-section-medical">{section.titre}</div>
                                {items.map((item) => {
                                    if (item.cle === 'appelPatients' && !salleAttenteVisible) return null;
                                    return (
                                        <Nav.Item key={item.label} className="mb-1">
                                            {item.isModal ? (
                                                <a
                                                    href="#"
                                                    className="sidebar-link-medical d-flex align-items-center"
                                                    onClick={(e) => handleActionClick(e, item.action)}
                                                >
                                                    {item.icon}
                                                    <span>{item.label}</span>
                                                </a>
                                            ) : (
                                                <Link
                                                    href={item.path}
                                                    className={`sidebar-link-medical d-flex align-items-center ${pathname === item.path ? 'active' : ''}`}
                                                    onClick={handleLinkClick}
                                                >
                                                    {item.icon}
                                                    <span>{item.label}</span>
                                                    {item.badge === 'aValider' && nbAValider > 0 && (
                                                        <span className="badge bg-danger ms-auto">{nbAValider}</span>
                                                    )}
                                                </Link>
                                            )}
                                        </Nav.Item>
                                    );
                                })}
                            </div>
                        );
                    })}
                        <Nav.Item className="mb-2">
                          <ParametrageEntryLink />
                          <AutresServicesLinks current={["biologiste"]} />
                        </Nav.Item>
                </Nav>
                </SidebarBlockOverlay>
                <div className="mt-auto px-3 pb-3">
                    <button
                        className="btn btn-danger w-100 d-flex align-items-center justify-content-center gap-2 fw-semibold"
                        onClick={handleLogout}
                        style={{ cursor: 'pointer' }}
                    >
                        <i className="bi bi-box-arrow-right"></i>
                        <span>Se déconnecter</span>
                    </button>
                </div>
            </SidebarAside>

            {/* Modal Paramètres Examens */}
            <Modal show={showParametreExamenModal} onHide={() => setShowParametreExamenModal(false)} centered size="xl" dialogClassName="modal-xxl" scrollable contentClassName="border-0 shadow-lg rounded-4" className="modal-modern" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Paramètres Examens</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-light p-4 rounded-3">
                    <ActeBiologie />
                </Modal.Body>
                <Modal.Footer className="border-0">
                    <Button variant="secondary" onClick={() => setShowParametreExamenModal(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

            {/* Modal Paramètres Biochimie */}
            <Modal show={showParametreBiochimieModal} onHide={() => setShowParametreBiochimieModal(false)} centered size="xl" dialogClassName="modal-xxl" scrollable contentClassName="border-0 shadow-lg rounded-4" className="modal-modern" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Paramètres Biochimie</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-light p-4 rounded-3">
                    <ActeBiochimie />
                </Modal.Body>
                <Modal.Footer className="border-0">
                    <Button variant="secondary" onClick={() => setShowParametreBiochimieModal(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

            {/* Modal Résultats Validés */}
            <Modal show={showResultatsValidésModal} onHide={() => setShowResultatsValidésModal(false)} centered size="xl" dialogClassName="modal-xxl" scrollable contentClassName="border-0 shadow-lg rounded-4" className="modal-modern" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Résultats Validés</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-light p-4 rounded-3">
                    <ListeResultatValides serviceAppel="biologiste" />
                </Modal.Body>
                <Modal.Footer className="border-0">
                    <Button variant="secondary" onClick={() => setShowResultatsValidésModal(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

            {/* Modal Liste Examens Validés */}
            <Modal show={showExamensValidésModal} onHide={() => setShowExamensValidésModal(false)} centered size="xl" dialogClassName="modal-xxl" scrollable contentClassName="border-0 shadow-lg rounded-4" className="modal-modern" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Liste Examens Validés</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-light p-4 rounded-3">
                    <ListeResultatValides serviceAppel="biologiste" />
                </Modal.Body>
                <Modal.Footer className="border-0">
                    <Button variant="secondary" onClick={() => setShowExamensValidésModal(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

            {/* Modal Automate */}
            <Modal show={showAutomateModal} onHide={() => setShowAutomateModal(false)} centered size="xl" dialogClassName="modal-xxl" scrollable contentClassName="border-0 shadow-lg rounded-4" className="modal-modern" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Gestion des automates</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-light p-4 rounded-3">
                    <AutomatExamen />
                </Modal.Body>
                <Modal.Footer className="border-0">
                    <Button variant="secondary" onClick={() => setShowAutomateModal(false)}>Fermer</Button>
                </Modal.Footer>
            </Modal>

            {/* Modal Modifier Mot de passe */}
            <ModifierMotDePasseModal
                show={showModifierMotDePasseModal}
                onHide={() => setShowModifierMotDePasseModal(false)}
            />
        </>
    );
}
