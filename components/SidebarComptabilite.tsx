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
import { useFneAcces } from '@/hooks/useFneAcces';
import { useAuthUser } from '@/hooks/useAuthUser';
import { accesCaisseComptabilite } from '@/lib/permissions';

const BASE = '/pages/servicecomptabilite';
const BASE_FACTURE_ASSUR = '/pages/factureassurance';

interface MenuItem {
  label: string;
  path: string;
  icon: string;
  color: string;
  isMdp?: boolean;
  cle?: 'fne' | 'caisse';
}

// Regroupement par parcours métier : accueil → trésorerie → honoraires →
// recouvrement → outils.
const sections: { titre: string; items: MenuItem[] }[] = [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord', path: `${BASE}/tcompta`, icon: 'bi-speedometer2', color: 'text-primary' },
    ],
  },
  {
    titre: 'Trésorerie',
    items: [
      { label: 'Caisse',               path: `${BASE}/caisse`,           icon: 'bi-cash-register',                 color: 'text-success', cle: 'caisse' },
      { label: 'État des entrées',     path: `${BASE}/etatentrees`,      icon: 'bi-arrow-down-circle-fill',        color: 'text-success', cle: 'caisse' },
      { label: 'État des sorties',     path: `${BASE}/etatsorties`,      icon: 'bi-arrow-up-circle-fill',          color: 'text-danger',  cle: 'caisse' },
      { label: 'Budget de trésorerie', path: `${BASE}/budgettresorerie`, icon: 'bi-piggy-bank-fill',               color: 'text-warning', cle: 'caisse' },
      { label: 'Recette / Dépense',    path: `${BASE}/recettedepense`,   icon: 'bi-file-earmark-bar-graph-fill',   color: 'text-primary', cle: 'caisse' },
      { label: 'Bilan financier',      path: `${BASE}/bilan`,            icon: 'bi-bar-chart-fill',                color: 'text-info',    cle: 'caisse' },
    ],
  },
  {
    titre: 'Honoraires',
    items: [
      { label: 'Honoraires médecins',   path: `${BASE}/honoraires`,            icon: 'bi-person-badge-fill', color: 'text-warning' },
      { label: 'Honoraires apporteurs', path: `${BASE}/honoraires-apporteurs`, icon: 'bi-people-fill',       color: 'text-info' },
    ],
  },
  {
    titre: 'Recouvrement',
    items: [
      { label: 'Débiteurs',             path: `${BASE}/debiteurs`,      icon: 'bi-people-fill',        color: 'text-warning' },
      { label: 'Facturation assurances', path: `${BASE_FACTURE_ASSUR}`, icon: 'bi-shield-fill-check',  color: 'text-danger' },
    ],
  },
  {
    titre: 'Conformité',
    items: [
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

export default function SidebarComptabilite() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const { autorise: fneAutorise } = useFneAcces();
  const { user: authUser, loading: authLoading } = useAuthUser();
  const caisseComptaAutorisee = !authLoading && !!authUser && accesCaisseComptabilite(authUser);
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

        <SidebarBlockOverlay module="comptabilite">
        <Nav className="flex-column px-3">
          {sections
            .map((section) => ({
              ...section,
              items: section.items.filter(
                (item) =>
                  (item.cle !== 'fne' || fneAutorise) &&
                  (item.cle !== 'caisse' || caisseComptaAutorisee)
              ),
            }))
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
            <AutresServicesLinks current={["comptabilite"]} />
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
