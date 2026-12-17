'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Nav } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import TransfertPatientModal from '@/app/pages/serviceaccueil/components/TransfertPatientModal';
import SalleAttenteModal from '@/app/pages/serviceaccueil/components/SalleAttenteModal';
import SalleConstante from '@/app/pages/serviceaccueil/components/SalleConstante';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import ListePlanningModal from './ListePlanningModal';
import PlanningModal from './PlanningModal';
import DisponibiliteMedecinModal from './DisponibiliteMedecinModal';
import ModalPointSaisieAccueil from './ModalPointSaisieAccueil';
import { useRouter } from 'next/navigation';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';
const menu = [
  { label: 'Tableau de bord', path: '/pages/serviceaccueil/tpatient', icon: <i className="bi bi-speedometer2 me-2 text-primary"></i> },
  { label: 'Accueil Patient', path: '/pages/serviceaccueil/patient', icon: <i className="bi bi-house-door-fill me-2 text-success"></i> },
  { label: 'Transférer un patient', path: '#', isModal: true, icon: <i className="bi bi-arrow-right-circle-fill me-2 text-info"></i> },
  { label: 'Salle d\'attente', path: '#', isModal: true, icon: <i className="bi bi-people-fill me-2 text-warning"></i> },
  { label: 'Constantes', path: '/constantes', icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i> },
  { label: 'Statistiques', path: '/pages/serviceaccueil/statistiques', icon: <i className="bi bi-bar-chart-fill me-2 text-info"></i> },
  { label: 'Planning Médecin', path: '#', isModal: true, icon: <i className="bi bi-calendar-fill me-2 text-primary"></i> },
  { label: 'Disponibilité Médecin', path: '#', isModal: true, icon: <i className="bi bi-calendar2-check-fill me-2 text-success"></i> },
  { label: 'Statistiques RDV', path: '/pages/statistiques-rendezvous', icon: <i className="bi bi-calendar-event-fill me-2 text-info"></i> },
  { label: 'Stats actes additionnels', path: '/pages/statistiques-actes-additionnels', icon: <i className="bi bi-clipboard2-data me-2 text-warning"></i> },
 // { label: 'Gestion Rendez-Vous', path: '/rendez-vous', icon: <i className="bi bi-clock-fill me-2 text-info"></i> },
  { label: 'Point de saisie', path: '#', isModal: true, icon: <i className="bi bi-pencil-square me-2 text-secondary"></i> },
  { label: 'Guide d\'utilisation', path: '/pages/serviceaccueil/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
  { label: 'Mot de passe', path: '#', isModal: true, icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
];

export default function Sidebaracceuil() {
  const pathname = usePathname();
  const router = useRouter();
  const { user: authUser } = useAuthUser();
  const salleAttenteVisible = useSalleAttenteAcces();
  const [open, setOpen] = useState(false);
  const [showTransfertModal, setShowTransfertModal] = useState(false);
  const [showSalleAttenteModal, setShowSalleAttenteModal] = useState(false);
  const [showSalleConstanteModal, setShowSalleConstanteModal] = useState(false);
  const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
  const [showListePlanningModal, setShowListePlanningModal] = useState(false);
  const [showPlanningModal, setShowPlanningModal] = useState(false);
  const [showDisponibiliteModal, setShowDisponibiliteModal] = useState(false);
  const [showPointSaisieModal, setShowPointSaisieModal] = useState(false);
  const [user, setUser] = useState('');

  // Charger l'utilisateur connecté au montage
  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || '';
    setUser(storedUser);
  }, []);

  // Ferme la sidebar quand on clique sur un lien (mobile)
  const handleLinkClick = () => setOpen(false);

  // Ouvre le modal de transfert
  const handleTransfertClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowTransfertModal(true);
    setOpen(false);
  };

  // Ouvre le modal de salle d'attente
  const handleSalleAttenteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    console.log('Salle d\'attente clicked'); // Debug log
    setShowSalleAttenteModal(true);
    setOpen(false);
  };

  // Ouvre le modal de saisie des constantes
  const handleSalleConstanteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowSalleConstanteModal(true);
    setOpen(false);
  };

  // Ouvre le modal de modification du mot de passe
  const handleMotDePasseClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowModifierMotDePasseModal(true);
    setOpen(false);
  };

  // Ouvre le modal de liste des plannings
  const handleListePlanningClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowListePlanningModal(true);
    setOpen(false);
  };

  // Ouvre le modal de disponibilité médecin
  const handleDisponibiliteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowDisponibiliteModal(true);
    setOpen(false);
  };

  // Ouvre le modal de planning médecin
  const handlePlanningClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowPlanningModal(true);
    setOpen(false);
  };

  // Ouvre le modal de point de saisie
  const handlePointSaisieClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowPointSaisieModal(true);
    setOpen(false);
  };

  const handleLogout = () => {
    localStorage.clear();
    router.push('/connexion');
  };

  return (
    <>
      {/* Bouton burger visible sur mobile */}
      <button
        className="sidebar-burger-medical d-lg-none"
        aria-label="Ouvrir le menu"
        onClick={() => setOpen(true)}
      >
        <span className="sidebar-burger-bar"></span>
        <span className="sidebar-burger-bar"></span>
        <span className="sidebar-burger-bar"></span>
      </button>

      {/* Overlay mobile */}
      {open && <div className="sidebar-overlay-medical" onClick={() => setOpen(false)}></div>}

      <aside className={`sidebar-medical${open ? ' open' : ''}`}>
        {/* Logo médical moderne */}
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
        {authUser?.type === 'accueil-caisse' && (
          <div className="px-3 mb-3 d-flex flex-column gap-2">
            <button
              className="btn btn-primary w-100 d-flex align-items-center justify-content-center gap-2"
              onClick={() => router.push('/pages/serviceaccueilcaisse/taccueilcaisse')}
            >
              <i className="bi bi-speedometer2"></i>
              <span>Tableau de bord</span>
            </button>
            <button
              className="btn btn-outline-warning w-100 d-flex align-items-center justify-content-center gap-2"
              onClick={() => router.push('/pages/servicecaisse/tcaisse')}
            >
              <i className="bi bi-cash-stack"></i>
              <span>Aller à la caisse</span>
            </button>
          </div>
        )}
        <SidebarBlockOverlay module="accueil">
        <Nav className="flex-column px-3">
          {menu.map((item, index) => (
            <Nav.Item key={index} className="mb-2">
              {item.label === 'Constantes' ? (
                <a
                  href="#"
                  className="sidebar-link-medical d-flex align-items-center"
                  onClick={handleSalleConstanteClick}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </a>
              ) : item.isModal ? (
                <a
                  href="#"
                  className="sidebar-link-medical d-flex align-items-center"
                  onClick={item.label === 'Transférer un patient' ? handleTransfertClick : item.label === 'Salle d\'attente' ? handleSalleAttenteClick : item.label === 'Mot de passe' ? handleMotDePasseClick : item.label === 'Planning Médecin' ? handleListePlanningClick : item.label === 'Disponibilité Médecin' ? handleDisponibiliteClick : item.label === 'Point de saisie' ? handlePointSaisieClick : undefined}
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
                </Link>
              )}
            </Nav.Item>
          ))}
          {salleAttenteVisible && (
            <Nav.Item className="mb-2">
              <Link href="/pages/serviceaccueil/salle-attente" className="sidebar-link-medical d-flex align-items-center">
                <i className="bi bi-megaphone-fill me-2 text-warning"></i>
                <span>Appel patients</span>
              </Link>
            </Nav.Item>
          )}
          <Nav.Item className="mb-2">
            <ParametrageEntryLink />
            <AutresServicesLinks current={["accueil"]} />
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
      </aside>

      {/* Modal de transfert de patient */}
      <TransfertPatientModal
        show={showTransfertModal}
        onHide={() => setShowTransfertModal(false)}
      />

      {/* Modal de salle d'attente */}
      <SalleAttenteModal
        show={showSalleAttenteModal}
        onHide={() => {
          console.log('Modal closed'); // Debug log
          setShowSalleAttenteModal(false);
        }}
      />

      {/* Modal de saisie des constantes */}
      <SalleConstante
        show={showSalleConstanteModal}
        onHide={() => setShowSalleConstanteModal(false)}
        user={user}
      />

      {/* Modal de modification du mot de passe */}
      <ModifierMotDePasseModal
        show={showModifierMotDePasseModal}
        onHide={() => setShowModifierMotDePasseModal(false)}
      />

      {/* Modal de liste des plannings */}
      <ListePlanningModal
        show={showListePlanningModal}
        onHide={() => setShowListePlanningModal(false)}
      />

      {/* Modal de planning médecin */}
      <PlanningModal
        show={showPlanningModal}
        onHide={() => setShowPlanningModal(false)}
      />

      {/* Modal de disponibilité médecin */}
      <DisponibiliteMedecinModal
        show={showDisponibiliteModal}
        onHide={() => setShowDisponibiliteModal(false)}
      />

      {/* Modal de point de saisie */}
      <ModalPointSaisieAccueil
        show={showPointSaisieModal}
        onHide={() => setShowPointSaisieModal(false)}
        user={user}
      />
    </>
  );
}
