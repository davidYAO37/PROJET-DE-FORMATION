'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Nav } from 'react-bootstrap';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useState, useEffect } from 'react';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';

const menu = [
  { label: 'Tableau de bord', path: '/pages/servicedentaire/tdentaire', icon: <i className="bi bi-speedometer2 me-2 text-primary"></i> },
  { label: 'Statistiques', path: '/pages/servicedentaire/statistiques', icon: <i className="bi bi-bar-chart-fill me-2 text-info"></i> },
  { label: 'Guide d\'utilisation', path: '/pages/servicedentaire/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
  { label: 'Mot de passe', path: '#', isModal: true, icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
];

export default function SidebarDentaire() {
  const pathname = usePathname();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
  const [user, setUser] = useState('');

  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || '';
    setUser(storedUser);
  }, []);

  return (
    <>
      <SidebarBurger open={open} onToggle={toggle} />
      <SidebarOverlay open={open} onClose={close} />

      <SidebarAside
        open={open}
        onRequestClose={close}
        className="bg-white shadow-sm sidebar-collapsible"
        style={{ width: open ? '200px' : '80px', minHeight: '100vh' }}
      >
      <div className="d-flex align-items-center justify-content-between p-3 border-bottom">
        {open && <span className="fw-bold text-primary">Dentaire</span>}
        <button className="btn btn-sm btn-outline-secondary" onClick={() => setOpen(!open)}>
          <i className={`bi bi-chevron-${open ? 'left' : 'right'}`}></i>
        </button>
      </div>
      <SidebarBlockOverlay module="dentaire">
        <Nav className="flex-column p-2">
          {menu.map((item) =>
            item.isModal ? (
              <Nav.Link key={item.label} onClick={() => setShowModifierMotDePasseModal(true)} className="sidebar-link-medical d-flex align-items-center mb-2" style={{ cursor: 'pointer' }}>
                {item.icon}
                {open && <span>{item.label}</span>}
              </Nav.Link>
            ) : (
              <Nav.Link as={Link} href={item.path} key={item.label} className={`sidebar-link-medical d-flex align-items-center mb-2 ${pathname === item.path ? 'active' : ''}`}>
                {item.icon}
                {open && <span>{item.label}</span>}
              </Nav.Link>
            )
          )}
          {open && <AutresServicesLinks current={["dentaire"]} />}
        </Nav>
      </SidebarBlockOverlay>
      {open && user && (
        <div className="p-3 border-top mt-auto small text-muted">{user}</div>
      )}
      <ModifierMotDePasseModal show={showModifierMotDePasseModal} onHide={() => setShowModifierMotDePasseModal(false)} />
      </SidebarAside>
    </>
  );
}
