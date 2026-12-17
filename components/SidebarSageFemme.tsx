'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Nav, Badge } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useState, useEffect } from 'react';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import SalleAttenteModal from '@/app/pages/serviceaccueil/components/SalleAttenteModal';
import SalleConstante from '@/app/pages/serviceaccueil/components/SalleConstante';
import { useRouter } from 'next/navigation';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';

const menu = [
  { label: 'Tableau de bord',      path: '/pages/servicesagefemme/tsagefemme',                    icon: <i className="bi bi-speedometer2 me-2 text-danger"></i> },
  { label: 'Liste des patientes',  path: '/pages/servicesagefemme/tsagefemme/patients',           icon: <i className="bi bi-people-fill me-2 text-primary"></i> },
  { label: 'Patientes hospitalisées', path: '/pages/servicesagefemme/tsagefemme/patientsHospitalises', icon: <i className="bi bi-hospital me-2 text-warning"></i> },
  { label: 'Salle d\'attente',    path: '#', isModal: true,                                      icon: <i className="bi bi-people-fill me-2 text-warning"></i> },
  { label: 'Constantes',           path: '#', isModal: true,                                      icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i> },
  { label: 'Planning des soins',   path: '/pages/servicesagefemme/tsagefemme/planning-soins',     icon: <i className="bi bi-calendar-check me-2 text-danger"></i> },
  { label: 'Prescriptions à exécuter', path: '/pages/servicesagefemme/tsagefemme/prescriptions',  icon: <i className="bi bi-capsule me-2 text-danger"></i> },
  { label: 'Statistiques',         path: '/pages/servicesagefemme/statistiques',                  icon: <i className="bi bi-bar-chart-fill me-2 text-danger"></i> },
  { label: 'Statistiques RDV',     path: '/pages/statistiques-rendezvous',                        icon: <i className="bi bi-calendar-event-fill me-2 text-danger"></i> },
  { label: 'Guide d\'utilisation', path: '/pages/servicesagefemme/guide',                         icon: <i className="bi bi-book-half me-2 text-primary"></i> },
  { label: 'Mot de passe',         path: '#', isModal: true,                                      icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
];

export default function SidebarSageFemme() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen]   = useState(false);
  const [user, setUser]   = useState('');
  const [showMotDePasseModal, setShowMotDePasseModal] = useState(false);
  const [showSalleAttenteModal, setShowSalleAttenteModal] = useState(false);
  const [showSalleConstanteModal, setShowSalleConstanteModal] = useState(false);
  const [patientsActifs, setPatientsActifs] = useState(0);

  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || '';
    setUser(storedUser);

    // Charger le nombre de patientes hospitalisées
    fetch('/api/examenhospitalisation/hospitalises')
      .then(res => res.ok ? res.json() : [])
      .then(data => setPatientsActifs(Array.isArray(data) ? data.length : 0))
      .catch(() => {});
  }, []);

  const handleLinkClick = () => setOpen(false);

  const handleMotDePasseClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowMotDePasseModal(true);
    setOpen(false);
  };

  const handleSalleAttenteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowSalleAttenteModal(true);
    setOpen(false);
  };

  const handleSalleConstanteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowSalleConstanteModal(true);
    setOpen(false);
  };

  const handleLogout = () => {
    localStorage.clear();
    router.push('/connexion');
  };

  return (
    <>
      {/* Burger mobile */}
      <button
        className="sidebar-burger-medical d-lg-none"
        aria-label="Ouvrir le menu"
        onClick={() => setOpen(true)}
      >
        <span className="sidebar-burger-bar"></span>
        <span className="sidebar-burger-bar"></span>
        <span className="sidebar-burger-bar"></span>
      </button>

      {open && <div className="sidebar-overlay-medical" onClick={() => setOpen(false)}></div>}

      <aside className={`sidebar-medical${open ? ' open' : ''}`}>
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
          {menu.map((item, index) => (
            <Nav.Item key={index} className="mb-2">
              {item.isModal ? (
                <a
                  href="#"
                  className="sidebar-link-medical d-flex align-items-center"
                  onClick={item.label === 'Salle d\'attente' ? handleSalleAttenteClick : item.label === 'Constantes' ? handleSalleConstanteClick : handleMotDePasseClick}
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
                  {item.label === 'Patientes hospitalisées' && patientsActifs > 0 && (
                    <Badge bg="danger" pill className="ms-auto">{patientsActifs}</Badge>
                  )}
                </Link>
              )}
            </Nav.Item>
          ))}
          <Nav.Item className="mb-2">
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
      </aside>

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
    </>
  );
}
