'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Nav, Badge } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useState, useEffect } from 'react';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import DisponibilitePrescriptuerModal from '@/app/pages/servicemedecin/tmedecin/components/DisponibilitePrescripteurModal';
import ServiceRadioModal from '@/components/ServiceRadioModal';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';
import { useRouter } from 'next/navigation';

interface Statistiques {
  patientsEnAttente: number;
  rendezVousDuJour: number;
}

interface Item {
  label: string;
  path: string;
  icon: React.ReactNode;
  isModal?: boolean;
  modalType?: 'rendezvous' | 'serviceradio';
  showNotification?: boolean;
  notificationKey?: 'patientsEnAttente' | 'rendezVousDuJour';
  cle?: 'appelPatients' | 'dentaire';
}

// Regroupement par parcours métier : accueil → activité clinique → pilotage → outils.
const sections: { titre: string; items: Item[] }[] = [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord',    path: '/pages/servicemedecin/tmedecin',               icon: <i className="bi bi-speedometer2 me-2 text-primary"></i> },
      { label: 'Patient en attente', path: '/pages/servicemedecin/ListePatientAttentes',   icon: <i className="bi bi-clock-fill me-2 text-warning"></i>, showNotification: true, notificationKey: 'patientsEnAttente' },
      { label: 'Mes Rendez-Vous',    path: '#', isModal: true, modalType: 'rendezvous',    icon: <i className="bi bi-calendar-check-fill me-2 text-success"></i>, showNotification: true, notificationKey: 'rendezVousDuJour' },
      { label: 'Appel patients',     path: '/pages/servicemedecin/salle-attente', cle: 'appelPatients', icon: <i className="bi bi-megaphone-fill me-2 text-warning"></i> },
      { label: 'Cabinet dentaire',   path: '/pages/servicedentaire/tdentaire', cle: 'dentaire', icon: <i className="bi bi-clipboard2-pulse me-2 text-info"></i> },
    ],
  },
  {
    titre: 'Activité clinique',
    items: [
      { label: 'Saisir fiche prescription', path: '/pages/servicemedecin/FichePrescriptionMedecinAsaisie', icon: <i className="bi bi-file-earmark-text-fill me-2 text-primary"></i> },
      { label: 'Comptes rendus Radio',      path: '#', isModal: true, modalType: 'serviceradio',           icon: <i className="bi bi-file-earmark-text-fill me-2 text-secondary"></i> },
    ],
  },
  {
    titre: 'Pilotage',
    items: [
      { label: 'Statistiques', path: '/pages/servicemedecin/Statistiques', icon: <i className="bi bi-bar-chart-fill me-2 text-info"></i> },
    ],
  },
  {
    titre: 'Outils',
    items: [
      { label: 'Guide d\'utilisation', path: '/pages/servicemedecin/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
      { label: 'Mot de passe',         path: '#', isModal: true,            icon: <i className="bi bi-key-fill me-2 text-dark"></i> },
    ],
  },
];

export default function SidebarMedecin() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
  const [user, setUser] = useState('');
  const [showDisponibiliteModal, setShowDisponibiliteModal] = useState(false);
  const [showServiceRadioModal, setShowServiceRadioModal] = useState(false);
  const [statistiques, setStatistiques] = useState<Statistiques>({
    patientsEnAttente: 0,
    rendezVousDuJour: 0
  });
  const [loading, setLoading] = useState(true);
  const [dentaireVisible, setDentaireVisible] = useState(false);
  const salleAttenteVisible = useSalleAttenteAcces();

  // Le lien "Cabinet dentaire" ne s'affiche que si le module est licencié
  useEffect(() => {
    fetch('/api/licence/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setDentaireVisible(
          !!data && !data.isBlocked && (!data.modules?.length || data.modules.includes('dentaire'))
        );
      })
      .catch(() => setDentaireVisible(false));
  }, []);

  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || '';
    setUser(storedUser);
  }, []);

  // Récupérer les statistiques pour les notifications
  useEffect(() => {
    const fetchStatistiques = async () => {
      try {
        const profilStr = localStorage.getItem('profil');

        if (profilStr) {
          const profil = JSON.parse(profilStr);

          // Récupérer tous les médecins pour trouver le médecin connecté
          const medecinsResponse = await fetch('/api/medecins');
          if (medecinsResponse.ok) {
            const allMedecins = await medecinsResponse.json();
            const connectedMedecin = allMedecins.find((medecin: any) =>
              medecin._id.toString() === profil._id ||
              (medecin.nom === profil.nom && medecin.prenoms === profil.prenom)
            );

            if (connectedMedecin) {
              // Récupérer les statistiques des consultations
              const consultationsResponse = await fetch(`/api/consultations/statistiques?medecinId=${connectedMedecin._id}`);
              const consultationsData = await consultationsResponse.json();

              // Récupérer les statistiques des rendez-vous
              const rendezVousResponse = await fetch(`/api/rendez-vous/statistiques?medecinId=${connectedMedecin._id}`);
              const rendezVousData = await rendezVousResponse.json();

              setStatistiques({
                patientsEnAttente: consultationsData.patientsEnAttente || 0,
                rendezVousDuJour: rendezVousData.rendezVousDuJour || 0
              });
            }
          }
        }
      } catch (error) {
        console.error('Erreur lors de la récupération des statistiques:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStatistiques();
    // Rafraîchir les statistiques toutes les 30 secondes
    const interval = setInterval(fetchStatistiques, 30000);
    return () => clearInterval(interval);
  }, []);

  // Ferme la sidebar quand on clique sur un lien (mobile)
  const handleLinkClick = () => setOpen(false);

  // Ouvre le modal de modification du mot de passe
  const handleMotDePasseClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowModifierMotDePasseModal(true);
    setOpen(false);
  };

  // ouvre le modal de disponibilité du médecin
  const handleDisponibiliteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowDisponibiliteModal(true);
    setOpen(false);
  };

  // Gestionnaire pour les clics sur les modaux
  const handleModalClick = (e: React.MouseEvent, modalType: string) => {
    e.preventDefault();
    if (modalType === 'rendezvous') {
      setShowDisponibiliteModal(true);
    } else if (modalType === 'serviceradio') {
      setShowServiceRadioModal(true);
    }
    setOpen(false);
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
        <SidebarBlockOverlay module="medecin">
        <Nav className="flex-column px-3">
          {sections.map((section) => (
            <div key={section.titre}>
              <div className="sidebar-section-medical">{section.titre}</div>
              {section.items.map((item) => {
                if (item.cle === 'appelPatients' && !salleAttenteVisible) return null;
                if (item.cle === 'dentaire' && !dentaireVisible) return null;
                const badge = item.showNotification && !loading && (
                  <Badge
                    bg={item.notificationKey === 'patientsEnAttente' ? 'warning' : 'success'}
                    pill
                    className="ms-2"
                  >
                    {statistiques[item.notificationKey as keyof Statistiques]}
                  </Badge>
                );
                const estActif = item.cle === 'dentaire'
                  ? pathname.startsWith('/pages/servicedentaire')
                  : pathname === item.path;
                return (
                  <Nav.Item key={item.label} className="mb-1">
                    {item.isModal ? (
                      <a
                        href="#"
                        className="sidebar-link-medical d-flex align-items-center justify-content-between"
                        onClick={(e) => item.modalType ? handleModalClick(e, item.modalType) : handleMotDePasseClick(e)}
                      >
                        <div className="d-flex align-items-center">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        {badge}
                      </a>
                    ) : (
                      <Link
                        href={item.path}
                        className={`sidebar-link-medical d-flex align-items-center justify-content-between ${estActif ? 'active' : ''}`}
                        onClick={handleLinkClick}
                      >
                        <div className="d-flex align-items-center">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        {badge}
                      </Link>
                    )}
                  </Nav.Item>
                );
              })}
            </div>
          ))}
          <Nav.Item className="mb-2">
            <ParametrageEntryLink />
            <AutresServicesLinks current={["medecin"]} />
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

      {/* Modal de modification du mot de passe */}
      <ModifierMotDePasseModal
        show={showModifierMotDePasseModal}
        onHide={() => setShowModifierMotDePasseModal(false)}
      />

      {/* Modal de disponibilité médecin prescripteur */}
      <DisponibilitePrescriptuerModal
        show={showDisponibiliteModal}
        onHide={() => setShowDisponibiliteModal(false)}
      />

      {/* Modal du service radio */}
      <ServiceRadioModal
        show={showServiceRadioModal}
        onHide={() => setShowServiceRadioModal(false)}
      />
    </>
  );
}
