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
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';
import { useRouter } from 'next/navigation';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';

type MenuAction = 'salleAttente' | 'constantes' | 'motdepasse';

interface Item {
  label: string;
  path: string;
  icon: React.ReactNode;
  isModal?: boolean;
  action?: MenuAction;
  badge?: 'hospitalises';
  cle?: 'appelPatients';
}

// Regroupement par parcours métier : accueil → patients → soins → pilotage → outils.
const sections: { titre: string; items: Item[] }[] = [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord',      path: '/pages/serviceinfirmier/tinfirmier',               icon: <i className="bi bi-speedometer2 me-2 text-info"></i> },
      { label: 'Patients en attente',  path: '/pages/serviceinfirmier/ListePatientsAttente',     icon: <i className="bi bi-clock-fill me-2 text-warning"></i> },
      { label: 'Salle d\'attente',     path: '#', isModal: true, action: 'salleAttente',         icon: <i className="bi bi-people-fill me-2 text-warning"></i> },
      { label: 'Appel patients',       path: '/pages/serviceinfirmier/salle-attente', cle: 'appelPatients', icon: <i className="bi bi-megaphone-fill me-2 text-warning"></i> },
    ],
  },
  {
    titre: 'Patients',
    items: [
      { label: 'Liste des patients',    path: '/pages/serviceinfirmier/tinfirmier/patients',            icon: <i className="bi bi-people-fill me-2 text-primary"></i> },
      { label: 'Patients hospitalisés', path: '/pages/serviceinfirmier/tinfirmier/patientsHospitalises', icon: <i className="bi bi-hospital me-2 text-warning"></i>, badge: 'hospitalises' },
    ],
  },
  {
    titre: 'Soins',
    items: [
      { label: 'Constantes', path: '#', isModal: true, action: 'constantes', icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i> },
    ],
  },
  {
    titre: 'Pilotage',
    items: [
      { label: 'Statistiques',     path: '/pages/serviceinfirmier/statistiques',  icon: <i className="bi bi-bar-chart-fill me-2 text-info"></i> },
    ],
  },
  {
    titre: 'Outils',
    items: [
      { label: 'Guide d\'utilisation', path: '/pages/serviceinfirmier/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
      { label: 'Mot de passe',         path: '#', isModal: true, action: 'motdepasse', icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
    ],
  },
];

export default function SidebarInfirmier() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [user, setUser]   = useState('');
  const [showMotDePasseModal, setShowMotDePasseModal] = useState(false);
  const [showSalleAttenteModal, setShowSalleAttenteModal] = useState(false);
  const [showSalleConstanteModal, setShowSalleConstanteModal] = useState(false);
  const [patientsActifs, setPatientsActifs] = useState(0);
  const salleAttenteVisible = useSalleAttenteAcces();

  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || '';
    setUser(storedUser);

    // Charger le nombre de patients actifs
    fetch('/api/examenhospitalisation/hospitalises')
      .then(res => res.ok ? res.json() : [])
      .then(data => setPatientsActifs(Array.isArray(data) ? data.length : 0))
      .catch(() => {});
  }, []);

  const handleLinkClick = () => setOpen(false);

  const handleActionClick = (e: React.MouseEvent, action?: MenuAction) => {
    e.preventDefault();
    setOpen(false);
    if (action === 'salleAttente') setShowSalleAttenteModal(true);
    else if (action === 'constantes') setShowSalleConstanteModal(true);
    else if (action === 'motdepasse') setShowMotDePasseModal(true);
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
            <rect x="20" y="8"  width="8"  height="32" rx="4" fill="#fff" />
            <rect x="8"  y="20" width="32" height="8"  rx="4" fill="#fff" />
            <rect x="22" y="10" width="4"  height="28" rx="2" fill="#0dcaf0" />
            <rect x="10" y="22" width="28" height="4"  rx="2" fill="#0dcaf0" />
          </svg>
          <span className="sidebar-title-medical ms-2">EasyMedical</span>
        </div>

        {user && (
          <div className="px-3 mb-3">
            <small className="text-white-50">Connecté(e) en tant que</small>
            <div className="fw-bold text-white" style={{ fontSize: '0.9rem' }}>
              <i className="bi bi-person-badge-fill me-1 text-info"></i>
              {user}
            </div>
            <div>
              <small className="text-white-50">Infirmier(e)</small>
            </div>
          </div>
        )}

        <hr className="sidebar-separator-medical" />

        <SidebarBlockOverlay module="infirmier">
        <Nav className="flex-column px-3">
          {sections.map((section) => (
            <div key={section.titre}>
              <div className="sidebar-section-medical">{section.titre}</div>
              {section.items.map((item) => {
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
                        {item.badge === 'hospitalises' && patientsActifs > 0 && (
                          <Badge bg="danger" pill className="ms-auto">{patientsActifs}</Badge>
                        )}
                      </Link>
                    )}
                  </Nav.Item>
                );
              })}
            </div>
          ))}
          <Nav.Item className="mb-2">
            <ParametrageEntryLink />
            <AutresServicesLinks current={["infirmier"]} />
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
        serviceAppel="infirmier"
      />

      <SalleConstante
        show={showSalleConstanteModal}
        onHide={() => setShowSalleConstanteModal(false)}
        user={user}
      />
    </>
  );
}
