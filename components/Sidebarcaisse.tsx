'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Nav } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useCallback, useEffect, useState } from 'react';
import ExamenHospitalisationModalCaisse from '@/app/pages/servicecaisse/components/FactureExamHospit/ExamenHospitModalCaisse';
import ExamenHospitalisationModalCaisseManuelle from '@/app/pages/servicecaisse/components/FactureExamHospitManuelle/ExamenHospitModalCaisseManuelle';
import PharmacieCaisseModal from '@/app/pages/servicecaisse/components/PharmacieCaisse/PharmacieCaisseModal';
import FacturesNonSoldesModal from '@/app/pages/servicecaisse/components/FacturesNonSoldesModal';
import PointCaisseModal from '@/app/pages/servicecaisse/components/PointCaisseModal';
import SessionCaisseModal from '@/components/sessionCaisse/SessionCaisseModal';
import ListeEncaissementModal from '@/app/pages/servicecaisse/components/ListeEncaissementModal';
import ListeFacturesAnnuleesModal from '@/app/pages/servicecaisse/components/ListeFacturesAnnuleesModal';
import MenuImpressionFactureModal from '@/app/pages/servicecaisse/components/MenuImpressionFactureModal';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import { useRouter } from 'next/navigation';
import { logFetchIssue } from '@/lib/clientFetchLog';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from '@/components/SidebarShell';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';


type MenuAction = 'factureAuto' | 'factureManuelle' | 'pharmacie' | 'aSolder' | 'pointCaisse' | 'encaissements' | 'annulees' | 'impression' | 'motdepasse' | 'sessionCaisse';

interface Item {
  label: string;
  path: string;
  icon: React.ReactNode;
  isModal?: boolean;
  action?: MenuAction;
  badge?: 'facturesEnAttente' | 'aSolder';
  cle?: 'appelPatients' | 'sessionCaisse' | 'journalCaisse';
}

// Regroupement par parcours métier : accueil → facturation → encaissements →
// pilotage → outils.
const sections: { titre: string; items: Item[] }[] = [
  {
    titre: 'Accueil',
    items: [
      { label: 'Tableau de bord', path: '/pages/servicecaisse/tcaisse',      icon: <i className="bi bi-speedometer2 me-2 text-primary"></i> },
      { label: 'Appel patients',  path: '/pages/servicecaisse/salle-attente', cle: 'appelPatients', icon: <i className="bi bi-megaphone-fill me-2 text-warning"></i> },
    ],
  },
  {
    titre: 'Facturation',
    items: [
      { label: 'Compte patient',                        path: '/pages/servicecaisse/comptePatient',  icon: <i className="bi bi-wallet-fill me-2 text-success"></i> },
      { label: 'Factures en attente',                   path: '/pages/servicecaisse/listefactures',  icon: <i className="bi bi-house-door-fill me-2 text-success"></i>, badge: 'facturesEnAttente' },
      { label: 'Saisie Auto Facture Exam-Hospit...',    path: '#', isModal: true, action: 'factureAuto',     icon: <i className="bi bi-arrow-right-circle-fill me-2 text-info"></i> },
      { label: 'Saisie Manuelle Facture Exam-Hospit...', path: '#', isModal: true, action: 'factureManuelle', icon: <i className="bi bi-pencil-square me-2 text-info"></i> },
      { label: 'Facturer une pharmacie',                path: '#', isModal: true, action: 'pharmacie',       icon: <i className="bi bi-arrow-right-circle-fill me-2 text-warning"></i> },
      { label: 'Imprimer Facture',                      path: '#', isModal: true, action: 'impression',      icon: <i className="bi bi-printer-fill me-2 text-primary"></i> },
    ],
  },
  {
    titre: 'Encaissements',
    items: [
      { label: 'Ma session de caisse', path: '#', isModal: true, action: 'sessionCaisse', cle: 'sessionCaisse', icon: <i className="bi bi-cash-register me-2 text-success"></i> },
      { label: 'Facture à solder',      path: '#', isModal: true, action: 'aSolder',       icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i>, badge: 'aSolder' },
      { label: 'Point de caisse',       path: '#', isModal: true, action: 'pointCaisse',   icon: <i className="bi bi-cash-stack me-2 text-success"></i> },
      { label: 'Opérations de caisse', path: '/pages/servicecaisse/journalcaisse', cle: 'journalCaisse', icon: <i className="bi bi-arrow-left-right me-2 text-warning"></i> },
      { label: 'Liste encaissement',    path: '#', isModal: true, action: 'encaissements', icon: <i className="bi bi-card-list me-2 text-info"></i> },
      { label: 'Liste Facture Annulée', path: '#', isModal: true, action: 'annulees',      icon: <i className="bi bi-receipt-cutoff me-2 text-danger"></i> },
    ],
  },
  {
    titre: 'Pilotage',
    items: [
      { label: 'Statistiques', path: '/pages/servicecaisse/statistiques', icon: <i className="bi bi-bar-chart-line me-2 text-primary"></i> },
    ],
  },
  {
    titre: 'Outils',
    items: [
      { label: 'Guide d\'utilisation', path: '/pages/servicecaisse/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
      { label: 'Mot de passe',         path: '#', isModal: true, action: 'motdepasse', icon: <i className="bi bi-key-fill me-2 text-secondary"></i> },
    ],
  },
];

export default function Sidebarcaisse() {
  const pathname = usePathname();
  const router = useRouter();
  const { user: authUser } = useAuthUser();
  const salleAttenteVisible = useSalleAttenteAcces();
  const { open, setOpen, toggle, close } = useSidebarDrawer();
  const [user, setUser] = useState('');
  const [showFactureModal, setShowFactureModal] = useState(false);
  const [showPaiementPharmacieModal, setShowPaiementPharmacieModal] = useState(false);
  const [showFacturesNonSoldesModal, setShowFacturesNonSoldesModal] = useState(false);
  const [showExamenHospitalisationModal, setShowExamenHospitalisationModal] = useState(false);
  const [showFactureManuelleModal, setShowFactureManuelleModal] = useState(false);
  const [showPointCaisseModal, setShowPointCaisseModal] = useState(false);
  const [showListeEncaissementModal, setShowListeEncaissementModal] = useState(false);
  const [showListeFacturesAnnuleesModal, setShowListeFacturesAnnuleesModal] = useState(false);
  const [showMenuImpressionModal, setShowMenuImpressionModal] = useState(false);
  const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
  const [showSessionCaisseModal, setShowSessionCaisseModal] = useState(false);
  const [sessionCaisseActive, setSessionCaisseActive] = useState(false);
  const [sessionOuverte, setSessionOuverte] = useState<boolean | null>(null);
  const [facturesEnAttenteCount, setFacturesEnAttenteCount] = useState(0);
  const [facturesASolderCount, setFacturesASolderCount] = useState(0);

  const chargerFacturesASolder = async () => {
    try {
      const response = await fetch('/api/facturesnonsoldees', { cache: 'no-store' });
      if (!response.ok) {
        logFetchIssue(response.status, 'Erreur lors du chargement des factures à solder');
        setFacturesASolderCount(0);
        return;
      }

      const data = await response.json();
      const factures = Array.isArray(data) ? data : Array.isArray(data.data) ? data.data : [];
      const facturesUtiles = factures.filter((facture: any) => Number(facture.montantRestant) > 0 && facture.id);
      if (facturesUtiles.length === 0) {
        setFacturesASolderCount(0);
        return;
      }

      const factureIds: string[] = [];
      const consultationIds: string[] = [];
      for (const f of facturesUtiles) {
        if (f.type === 'consultation') consultationIds.push(String(f.id));
        else factureIds.push(String(f.id));
      }

      const queryParts: string[] = [];
      if (factureIds.length) queryParts.push(`idFacturations=${encodeURIComponent(factureIds.join(','))}`);
      if (consultationIds.length) queryParts.push(`idConsultations=${encodeURIComponent(consultationIds.join(','))}`);
      const encaissementsQuery = queryParts.length ? `/api/encaissementcaisse?${queryParts.join('&')}` : null;

      const encaissementsByKey: Record<string, number> = {};
      if (encaissementsQuery) {
        const encaissementsResponse = await fetch(encaissementsQuery, { cache: 'no-store' });
        if (encaissementsResponse.ok) {
          const encaissementsData = await encaissementsResponse.json();
          for (const enc of (encaissementsData.data || [])) {
            const key = enc.IDFACTURATION || enc.IDCONSULTATION;
            if (key) {
              encaissementsByKey[key] = (encaissementsByKey[key] || 0) + (Number(enc.Montantencaisse) || 0);
            }
          }
        }
      }

      const count = facturesUtiles.reduce((acc: number, facture: any) => {
        const montantEncaisse = encaissementsByKey[String(facture.id)] || 0;
        return acc + (Number(facture.montantRestant) - montantEncaisse > 0 ? 1 : 0);
      }, 0);

      setFacturesASolderCount(count);
    } catch (error) {
      console.error('Erreur lors du chargement des factures à solder:', error);
      setFacturesASolderCount(0);
    }
  };


  // Charger l'utilisateur connecté au montage
  useEffect(() => {
    const storedUser = localStorage.getItem('nom_utilisateur') || localStorage.getItem('userName') || '';
    setUser(storedUser);
  }, []);

  // L'entrée « Ma session de caisse » n'est visible que si l'entreprise a
  // activé les sessions de caisse (opt-in caisseSessions). Tant que le flag
  // est actif sans session ouverte, le reste de la sidebar est verrouillé.
  const chargerSessionCaisse = useCallback(async () => {
    try {
      const res = await fetch('/api/sessioncaisse', { cache: 'no-store' });
      const json = res.ok ? await res.json() : null;
      setSessionCaisseActive(json?.active === true);
      setSessionOuverte(json?.active === true ? !!json?.data : null);
    } catch {}
  }, []);

  useEffect(() => {
    chargerSessionCaisse();
    const onSessionChange = () => chargerSessionCaisse();
    window.addEventListener('session-caisse-changed', onSessionChange);
    return () => window.removeEventListener('session-caisse-changed', onSessionChange);
  }, [chargerSessionCaisse]);

  // Droits caisse : saisie des bons (« caisse_operations ») et journal
  // complet (« caisse_journal ») — accordés par l'admin, par défaut aux
  // comptables et admins.
  const actionsCaisseUser = authUser?.permissions?.actions || [];
  const isAdminCaisse = authUser?.type === 'admin' || authUser?.type === 'adminsuper';
  const peutJournalCaisse = isAdminCaisse || actionsCaisseUser.includes('*') || actionsCaisseUser.includes('caisse_operations') || actionsCaisseUser.includes('caisse_journal');

  // Caisse fermée : tout est bloqué tant que la caissière n'a pas ouvert sa session.
  const caisseBloquee = sessionCaisseActive && sessionOuverte === false;

  // Ouvre automatiquement la modale de session quand la caisse est fermée :
  // la caissière est invitée à ouvrir sa caisse dès l'arrivée sur l'écran.
  useEffect(() => {
    if (caisseBloquee) setShowSessionCaisseModal(true);
  }, [caisseBloquee]);

  // Charger le nombre de factures en attente
  useEffect(() => {
    const fetchFacturesEnAttente = async () => {
      try {
        // Récupérer les consultations en attente
        const consultRes = await fetch('/api/consultationFacture/consultAttentePaiement');
        const consultations = consultRes.ok ? await consultRes.json() : [];

        // Récupérer les prestations en attente
        const prestRes = await fetch('/api/consultationFacture/prestationAttentePaiement');
        const prestations = prestRes.ok ? await prestRes.json() : [];

        // Récupérer les prescriptions en attente
        const prescRes = await fetch('/api/consultationFacture/prescriptionAttentePaiement');
        const prescriptions = prescRes.ok ? await prescRes.json() : [];

        // Calculer le total
        const totalCount =
          (Array.isArray(consultations) ? consultations.length : 0) +
          (Array.isArray(prestations) ? prestations.length : 0) +
          (Array.isArray(prescriptions) ? prescriptions.length : 0);

        setFacturesEnAttenteCount(totalCount);
        await chargerFacturesASolder();
      } catch (error) {
        console.error('Erreur lors du chargement des factures en attente:', error);
        setFacturesEnAttenteCount(0);
      }
    };

    fetchFacturesEnAttente();

    // Rafraîchir toutes les 30 secondes
    const interval = setInterval(fetchFacturesEnAttente, 30000);

    return () => clearInterval(interval);
  }, []);

  // Fonction de rechargement locale pour la sidebar
  const rechargerCompteursLocaux = async () => {
    try {
      // Récupérer les consultations en attente
      const consultRes = await fetch('/api/consultationFacture/consultAttentePaiement');
      const consultations = consultRes.ok ? await consultRes.json() : [];

      // Récupérer les prestations en attente
      const prestRes = await fetch('/api/consultationFacture/prestationAttentePaiement');
      const prestations = prestRes.ok ? await prestRes.json() : [];

      // Récupérer les prescriptions en attente
      const prescRes = await fetch('/api/consultationFacture/prescriptionAttentePaiement');
      const prescriptions = prescRes.ok ? await prescRes.json() : [];

      // Calculer le total
      const totalCount =
        (Array.isArray(consultations) ? consultations.length : 0) +
        (Array.isArray(prestations) ? prestations.length : 0) +
        (Array.isArray(prescriptions) ? prescriptions.length : 0);

      setFacturesEnAttenteCount(totalCount);
      await chargerFacturesASolder();

      // Appeler la fonction globale si elle existe (pour la page tcaisse)
      if (typeof window !== 'undefined' && (window as any).rechargerCompteursCaisse) {
        (window as any).rechargerCompteursCaisse();
      }
    } catch (error) {
      console.error('Erreur lors du rechargement des compteurs:', error);
    }
  };


  // Ferme la sidebar quand on clique sur un lien (mobile)
  const handleLinkClick = () => {
    setOpen(false);
    // Recharger les compteurs locaux de la sidebar
    rechargerCompteursLocaux();
  };

  const handleActionClick = (action?: MenuAction) => {
    if (caisseBloquee && action !== 'sessionCaisse') return;
    setOpen(false);
    if (action === 'factureAuto') setShowFactureModal(true);
    else if (action === 'factureManuelle') setShowFactureManuelleModal(true);
    else if (action === 'pharmacie') setShowPaiementPharmacieModal(true);
    else if (action === 'aSolder') setShowFacturesNonSoldesModal(true);
    else if (action === 'pointCaisse') setShowPointCaisseModal(true);
    else if (action === 'encaissements') setShowListeEncaissementModal(true);
    else if (action === 'annulees') setShowListeFacturesAnnuleesModal(true);
    else if (action === 'impression') setShowMenuImpressionModal(true);
    else if (action === 'motdepasse') setShowModifierMotDePasseModal(true);
    else if (action === 'sessionCaisse') setShowSessionCaisseModal(true);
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
              className="btn btn-outline-info w-100 d-flex align-items-center justify-content-center gap-2"
              onClick={() => router.push('/pages/serviceaccueil/tpatient')}
            >
              <i className="bi bi-arrow-left"></i>
              <span>Retour à l&apos;accueil</span>
            </button>
          </div>
        )}
        <SidebarBlockOverlay module="caisse">
        <Nav className="flex-column px-3">
          {caisseBloquee && (
            <div
              className="alert alert-warning d-flex align-items-center mb-2 py-2 px-2"
              style={{ fontSize: '0.72rem', borderRadius: 6 }}
            >
              <i className="bi bi-lock-fill me-2"></i>
              <span>
                <strong>Caisse fermée</strong> — ouvrez votre session pour encaisser.
              </span>
            </div>
          )}
          {sections.map((section) => (
            <div key={section.titre}>
              <div className="sidebar-section-medical">{section.titre}</div>
              {section.items.map((item) => {
                if (item.cle === 'appelPatients' && !salleAttenteVisible) return null;
                if (item.cle === 'sessionCaisse' && !sessionCaisseActive) return null;
                if (item.cle === 'journalCaisse' && !peutJournalCaisse) return null;
                const compteur = item.badge === 'facturesEnAttente' ? facturesEnAttenteCount
                  : item.badge === 'aSolder' ? facturesASolderCount : 0;
                const bloque = caisseBloquee && item.action !== 'sessionCaisse';
                return (
                  <Nav.Item key={item.label} className="mb-1" style={{ cursor: bloque ? 'not-allowed' : 'pointer' }}>
                    {item.isModal ? (
                      <div
                        className={`sidebar-link-medical d-flex align-items-center justify-content-between ${pathname === item.path ? 'active' : ''} cursor-pointer`}
                        style={bloque ? { opacity: 0.4, cursor: 'not-allowed' } : item.action === 'sessionCaisse' && caisseBloquee ? { boxShadow: '0 0 0 2px #f59e0b', borderRadius: 6 } : undefined}
                        title={bloque ? 'Ouvrez votre session de caisse' : undefined}
                        onClick={() => handleActionClick(item.action)}
                      >
                        <div className="d-flex align-items-center">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        {bloque ? (
                          <i className="bi bi-lock-fill ms-2" style={{ fontSize: '0.7rem' }}></i>
                        ) : compteur > 0 && (
                          <span className="badge bg-danger text-white rounded-pill ms-2">
                            {compteur}
                          </span>
                        )}
                      </div>
                    ) : bloque ? (
                      <div
                        className="sidebar-link-medical d-flex align-items-center justify-content-between"
                        style={{ opacity: 0.4, cursor: 'not-allowed' }}
                        title="Ouvrez votre session de caisse"
                      >
                        <div className="d-flex align-items-center">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        <i className="bi bi-lock-fill ms-2" style={{ fontSize: '0.7rem' }}></i>
                      </div>
                    ) : (
                      <Link
                        href={item.path}
                        className={`sidebar-link-medical d-flex align-items-center justify-content-between ${pathname === item.path ? 'active' : ''}`}
                        onClick={handleLinkClick}
                      >
                        <div className="d-flex align-items-center">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        {compteur > 0 && (
                          <span className="badge bg-danger text-white rounded-pill ms-2">
                            {compteur}
                          </span>
                        )}
                      </Link>
                    )}
                  </Nav.Item>
                );
              })}
            </div>
          ))}
          <Nav.Item className="mb-2" style={{ cursor: caisseBloquee ? 'not-allowed' : 'pointer', ...(caisseBloquee ? { opacity: 0.4, pointerEvents: 'none' as const } : {}) }}>
            <ParametrageEntryLink />
            <AutresServicesLinks current={["caisse"]} />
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

      {/* Modal pour la facture */}
      <ExamenHospitalisationModalCaisse
        show={showFactureModal}
        onHide={() => setShowFactureModal(false)}
        onPaiementSuccess={chargerFacturesASolder}
      />

      {/* Modal pour la facture manuelle */}
      <ExamenHospitalisationModalCaisseManuelle
        show={showFactureManuelleModal}
        onHide={() => setShowFactureManuelleModal(false)}
        onPaiementSuccess={chargerFacturesASolder}
      />

      {/* Modal pour le paiement de pharmacie */}
      <PharmacieCaisseModal
        show={showPaiementPharmacieModal}
        onHide={() => setShowPaiementPharmacieModal(false)}
        onPaiementSuccess={chargerFacturesASolder}
      />

      {/* Modal pour les factures non soldées */}
      <FacturesNonSoldesModal
        show={showFacturesNonSoldesModal}
        onHide={() => setShowFacturesNonSoldesModal(false)}
        onPaiementSuccess={chargerFacturesASolder}
      />

      {/* Modal pour le point de caisse */}
      <PointCaisseModal
        show={showPointCaisseModal}
        onHide={() => setShowPointCaisseModal(false)}
      />

      {/* Modal pour la liste des encaissements */}
      <ListeEncaissementModal
        show={showListeEncaissementModal}
        onHide={() => setShowListeEncaissementModal(false)}
      />

      <ListeFacturesAnnuleesModal
        show={showListeFacturesAnnuleesModal}
        onHide={() => setShowListeFacturesAnnuleesModal(false)}
      />

      {/* Modal pour le menu impression facture */}
      <MenuImpressionFactureModal
        show={showMenuImpressionModal}
        onHide={() => setShowMenuImpressionModal(false)}
      />

      {/* Modal pour modifier le mot de passe */}
      <ModifierMotDePasseModal
        show={showModifierMotDePasseModal}
        onHide={() => setShowModifierMotDePasseModal(false)}
      />

      {/* Modal session de caisse (ouverture/fermeture de poste) */}
      <SessionCaisseModal
        show={showSessionCaisseModal}
        onHide={() => { setShowSessionCaisseModal(false); chargerSessionCaisse(); }}
      />

    </>
  );
}
