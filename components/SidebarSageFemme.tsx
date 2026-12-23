'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Nav, Badge } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useState, useEffect, type ReactNode } from 'react';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import SalleAttenteModal from '@/app/pages/serviceaccueil/components/SalleAttenteModal';
import SalleConstante from '@/app/pages/serviceaccueil/components/SalleConstante';
import DocumentsSageFemmeModal from '@/app/pages/servicesagefemme/tsagefemme/components/DocumentsSageFemmeModal';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';
import { useRouter } from 'next/navigation';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';

type MenuAction = 'salleAttente' | 'constantes' | 'motdepasse' | 'documents';
type MenuBadge = 'hospitalisees' | 'travaux';

interface Item {
  label: string;
  path: string;
  icon: ReactNode;
  isModal?: boolean;
  action?: MenuAction;
  badge?: MenuBadge;
  cle?: 'appelPatients';
}

// Regroupement par parcours métier : accueil → suivi obstétrical →
// soins & prescriptions → pilotage → outils.
const sections: { titre: string; items: Item[] }[] = [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord',    path: '/pages/servicesagefemme/tsagefemme',                icon: <i className="bi bi-speedometer2 me-2 text-danger"></i> },
      { label: 'Patients en attente', path: '/pages/servicesagefemme/ListePatientsAttente',      icon: <i className="bi bi-clock-fill me-2 text-warning"></i> },
      { label: 'Salle d\'attente',   path: '#', isModal: true, action: 'salleAttente',           icon: <i className="bi bi-people-fill me-2 text-warning"></i> },
      { label: 'Appel patients',     path: '/pages/servicesagefemme/salle-attente', cle: 'appelPatients', icon: <i className="bi bi-megaphone-fill me-2 text-warning"></i> },
    ],
  },
  {
    titre: 'Suivi obstétrical',
    items: [
      { label: 'Liste des patientes',     path: '/pages/servicesagefemme/tsagefemme/patients',           icon: <i className="bi bi-person-hearts me-2 text-primary"></i> },
      { label: 'Carnet de grossesse',     path: '/pages/servicesagefemme/tsagefemme/grossesses',         icon: <i className="bi bi-journal-medical me-2 text-danger"></i> },
      { label: 'Travaux en cours',        path: '/pages/servicesagefemme/tsagefemme/travail',            icon: <i className="bi bi-heart-pulse-fill me-2 text-danger"></i>, badge: 'travaux' },
      { label: 'Patientes hospitalisées', path: '/pages/servicesagefemme/tsagefemme/patientsHospitalises', icon: <i className="bi bi-hospital me-2 text-warning"></i>, badge: 'hospitalisees' },
    ],
  },
  {
    titre: 'Soins & prescriptions',
    items: [
      { label: 'Constantes',                path: '#', isModal: true, action: 'constantes',              icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i> },
      { label: 'Planning des soins',        path: '/pages/servicesagefemme/tsagefemme/planning-soins',   icon: <i className="bi bi-calendar-check me-2 text-danger"></i> },
      { label: 'Prescriptions à exécuter',  path: '/pages/servicesagefemme/tsagefemme/prescriptions',    icon: <i className="bi bi-capsule me-2 text-danger"></i> },
      { label: 'Ordonnance ambulatoire',    path: '/pages/servicesagefemme/tsagefemme/ordonnances',      icon: <i className="bi bi-prescription2 me-2 text-danger"></i> },
      { label: 'Documents médicaux',        path: '#', isModal: true, action: 'documents',               icon: <i className="bi bi-file-earmark-medical me-2 text-danger"></i> },
    ],
  },
  {
    titre: 'Pilotage',
    items: [
      { label: 'Statistiques',     path: '/pages/servicesagefemme/statistiques',  icon: <i className="bi bi-bar-chart-fill me-2 text-danger"></i> },
    ],
  },
  {
    titre: 'Outils',
    items: [
      { label: 'Guide d\'utilisation', path: '/pages/servicesagefemme/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
      { label: 'Mot de passe',         path: '#', isModal: true, action: 'motdepasse', icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
    ],
  },
];

export default function SidebarSageFemme() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [user, setUser]   = useState('');
  const [showMotDePasseModal, setShowMotDePasseModal] = useState(false);
  const [showSalleAttenteModal, setShowSalleAttenteModal] = useState(false);
  const [showSalleConstanteModal, setShowSalleConstanteModal] = useState(false);
  const [showDocumentsModal, setShowDocumentsModal] = useState(false);
  const [patientsActifs, setPatientsActifs] = useState(0);
  const [travauxEnCours, setTravauxEnCours] = useState(0);
  const salleAttenteVisible = useSalleAttenteAcces();

  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || '';
    setUser(storedUser);

    // Charger le nombre de patientes hospitalisées et de travaux en cours
    fetch('/api/examenhospitalisation/hospitalises')
      .then(res => res.ok ? res.json() : [])
      .then(data => setPatientsActifs(Array.isArray(data) ? data.length : 0))
      .catch(() => {});
    fetch('/api/accouchements?statut=en_travail')
      .then(res => res.ok ? res.json() : [])
      .then(data => setTravauxEnCours(Array.isArray(data) ? data.length : 0))
      .catch(() => {});
  }, []);

  const handleLinkClick = () => setOpen(false);

  const handleActionClick = (e: React.MouseEvent, action?: MenuAction) => {
    e.preventDefault();
    setOpen(false);
    if (action === 'salleAttente') setShowSalleAttenteModal(true);
    else if (action === 'constantes') setShowSalleConstanteModal(true);
    else if (action === 'motdepasse') setShowMotDePasseModal(true);
    else if (action === 'documents') setShowDocumentsModal(true);
  };

  const handleLogout = () => {
    localStorage.clear();
    router.push('/connexion');
  };

  const badgeDe = (badge?: MenuBadge) =>
    badge === 'hospitalisees' ? patientsActifs : badge === 'travaux' ? travauxEnCours : 0;

  return (
    <>
      <SidebarBurger open={open} onToggle={toggle} />
      <SidebarOverlay open={open} onClose={close} />
      <SidebarAside open={open} onRequestClose={close}>
        <div className="sidebar-logo-medical mb-4">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <rect x="20" y="8"  width="8"  height="32" rx="4" fill="#fff" />
            <rect x="8"  y="20" width="32" height="8"  rx="4" fill="#fff" />
            <rect x="22" y="10" width="4"  height="28" rx="2" fill="#dc3545" />
            <rect x="10" y="22" width="28" height="4"  rx="2" fill="#dc3545" />
          </svg>
          <span className="sidebar-title-medical ms-2">EasyMedical</span>
        </div>

        {user && (
          <div className="px-3 mb-3">
            <small className="text-white-50">Connecté(e) en tant que</small>
            <div className="fw-bold text-white" style={{ fontSize: '0.9rem' }}>
              <i className="bi bi-person-hearts me-1 text-danger"></i>
              {user}
            </div>
            <div>
              <small className="text-white-50">Sage-Femme</small>
            </div>
          </div>
        )}

        <hr className="sidebar-separator-medical" />

        <SidebarBlockOverlay module="sagefemme">
        <Nav className="flex-column px-3">
          {sections.map((section) => (
            <div key={section.titre}>
              <div className="sidebar-section-medical">{section.titre}</div>
              {section.items.map((item) => {
                if (item.cle === 'appelPatients' && !salleAttenteVisible) return null;
                const compteur = badgeDe(item.badge);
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
                        {compteur > 0 && (
                          <Badge bg="danger" pill className="ms-auto">{compteur}</Badge>
                        )}
                      </Link>
                    )}
                  </Nav.Item>
                );
              })}
            </div>
          ))}
          <Nav.Item className="mb-2 mt-2">
            <ParametrageEntryLink />
            <AutresServicesLinks current={["sagefemme"]} />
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

      <ModifierMotDePasseModal
        show={showMotDePasseModal}
        onHide={() => setShowMotDePasseModal(false)}
      />

      <SalleAttenteModal
        show={showSalleAttenteModal}
        onHide={() => setShowSalleAttenteModal(false)}
        serviceAppel="sagefemme"
      />

      <SalleConstante
        show={showSalleConstanteModal}
        onHide={() => setShowSalleConstanteModal(false)}
        user={user}
      />

      <DocumentsSageFemmeModal
        show={showDocumentsModal}
        onHide={() => setShowDocumentsModal(false)}
      />
    </>
  );
}
