'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Nav } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useEffect, useState } from 'react';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';
import { useEntreprise } from '@/hooks/useEntreprise';
import { useFneAcces } from '@/hooks/useFneAcces';

const BASE = '/pages/servicefacturation';

interface MenuItem {
  label: string;
  path: string;
  icon: string;
  color: string;
  isMdp?: boolean;
  cle?: 'fne';
}

// Regroupement par parcours métier : accueil → honoraires → facturation →
// pilotage → outils.
const getSections = (apporteurActif: boolean): { titre: string; items: MenuItem[] }[] => [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord', path: `${BASE}/tfacturation`, icon: 'bi-speedometer2', color: 'text-primary' },
    ],
  },
  {
    titre: 'Honoraires',
    items: [
      { label: 'Honoraires Médecins', path: `${BASE}/honoraires`, icon: 'bi-person-badge-fill', color: 'text-warning' },
      ...(apporteurActif ? [{ label: 'Honoraires Apporteurs', path: `${BASE}/honoraires-apporteurs`, icon: 'bi-people-fill', color: 'text-info' }] : []),
    ],
  },
  {
    titre: 'Facturation',
    items: [
      { label: 'Facturation assurances', path: `${BASE}/factureassurance`, icon: 'bi-shield-fill-check', color: 'text-danger' },
      { label: 'Factures normalisées (FNE)', path: `${BASE}/fne`, icon: 'bi-qr-code', color: 'text-success', cle: 'fne' },
    ],
  },
  {
    titre: 'Outils',
    items: [
      { label: 'Guide d\'utilisation', path: `${BASE}/guide`, icon: 'bi-book-half', color: 'text-primary' },
      { label: 'Mot de passe',         path: '#',             icon: 'bi-key-fill',  color: 'text-secondary', isMdp: true },
    ],
  },
];

export default function SidebarFacturation() {
  const pathname = usePathname();
  const router = useRouter();
  const { entreprise } = useEntreprise();
  const { autorise: fneAutorise } = useFneAcces();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [user, setUser] = useState('');
  const [showMdp, setShowMdp] = useState(false);

  useEffect(() => {
    setUser(localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || '');
  }, []);

  const handleLogout = () => {
    localStorage.clear();
    router.push('/connexion');
  };

  const handleLinkClick = () => setOpen(false);

  return (
    <>
      <SidebarBurger open={open} onToggle={toggle} />
      <SidebarOverlay open={open} onClose={close} />
      <SidebarAside open={open} onRequestClose={close}>
        {/* Logo */}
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

        {/* Titre section */}
        <div className="px-3 mb-2">
          <span style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: 2 }}>
            Service Facturation
          </span>
        </div>

        <SidebarBlockOverlay module="facturation">
        <Nav className="flex-column px-3">
          {getSections(!!entreprise?.travailleAvecApporteur)
            .map((section) => ({ ...section, items: section.items.filter((item) => item.cle !== 'fne' || fneAutorise) }))
            .filter((section) => section.items.length > 0)
            .map((section) => (
            <div key={section.titre}>
              <div className="sidebar-section-medical">{section.titre}</div>
              {section.items.map((item) => {
                const isActive = pathname === item.path || pathname.startsWith(item.path + '/');
                return (
                  <Nav.Item key={item.label} className="mb-1">
                    {item.isMdp ? (
                      <div
                        className="sidebar-link-medical d-flex align-items-center"
                        onClick={() => { setOpen(false); setShowMdp(true); }}
                        style={{ cursor: 'pointer' }}
                      >
                        <i className={`bi ${item.icon} me-2 ${item.color}`}></i>
                        <span>{item.label}</span>
                      </div>
                    ) : (
                      <Link
                        href={item.path}
                        className={`sidebar-link-medical d-flex align-items-center ${isActive ? 'active' : ''}`}
                        onClick={handleLinkClick}
                      >
                        <i className={`bi ${item.icon} me-2 ${item.color}`}></i>
                        <span>{item.label}</span>
                      </Link>
                    )}
                  </Nav.Item>
                );
              })}
            </div>
          ))}
          <Nav.Item className="mb-2">
            <ParametrageEntryLink />
            <AutresServicesLinks current={["facturation"]} />
          </Nav.Item>
        </Nav>
        </SidebarBlockOverlay>

        <div className="mt-auto px-3 pb-3">
          {user && (
            <div className="text-white-50 small mb-2 px-1">
              <i className="bi bi-person-circle me-1"></i>{user}
            </div>
          )}
          <button
            className="btn btn-danger w-100 d-flex align-items-center justify-content-center gap-2 fw-semibold"
            onClick={handleLogout}
          >
            <i className="bi bi-box-arrow-right"></i>
            <span>Se déconnecter</span>
          </button>
        </div>
      </SidebarAside>

      <ModifierMotDePasseModal show={showMdp} onHide={() => setShowMdp(false)} />
    </>
  );
}
