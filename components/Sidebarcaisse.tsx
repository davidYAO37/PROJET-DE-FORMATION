'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Nav } from 'react-bootstrap';
import ParametrageEntryLink from '@/components/ParametrageEntryLink';
import AutresServicesLinks from '@/components/AutresServicesLinks';
import { useEffect, useState } from 'react';
import ExamenHospitalisationModalCaisse from '@/app/pages/servicecaisse/components/FactureExamHospit/ExamenHospitModalCaisse';
import ExamenHospitalisationModalCaisseManuelle from '@/app/pages/servicecaisse/components/FactureExamHospitManuelle/ExamenHospitModalCaisseManuelle';
import PharmacieCaisseModal from '@/app/pages/servicecaisse/components/PharmacieCaisse/PharmacieCaisseModal';
import FacturesNonSoldesModal from '@/app/pages/servicecaisse/components/FacturesNonSoldesModal';
import PointCaisseModal from '@/app/pages/servicecaisse/components/PointCaisseModal';
import ListeEncaissementModal from '@/app/pages/servicecaisse/components/ListeEncaissementModal';
import ListeFacturesAnnuleesModal from '@/app/pages/servicecaisse/components/ListeFacturesAnnuleesModal';
import MenuImpressionFactureModal from '@/app/pages/servicecaisse/components/MenuImpressionFactureModal';
import ModifierMotDePasseModal from '@/components/ModifierMotDePasseModal';
import { useRouter } from 'next/navigation';
import { logFetchIssue } from '@/lib/clientFetchLog';
import SidebarBlockOverlay from '@/components/licence/SidebarBlockOverlay';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useSalleAttenteAcces } from '@/hooks/useSalleAttenteAcces';


const menu = [
  { label: 'Tableau de bord', path: '/pages/servicecaisse/tcaisse', icon: <i className="bi bi-speedometer2 me-2 text-primary"></i> },
  { label: 'Compte patient', path: '/pages/servicecaisse/comptePatient', icon: <i className="bi bi-wallet-fill me-2 text-success"></i> },
  { label: 'Factures en attente', path: '/pages/servicecaisse/listefactures', icon: <i className="bi bi-house-door-fill me-2 text-success"></i> },
  { label: 'Saisie Auto Facture Exam-Hospit...', path: '#', isModal: true, icon: <i className="bi bi-arrow-right-circle-fill me-2 text-info"></i>, style: { cursor: 'pointer' } },
  { label: 'Saisie Manuelle Facture Exam-Hospit...', path: '#', isModal: true, icon: <i className="bi bi-pencil-square me-2 text-info"></i>, style: { cursor: 'pointer' } },
  { label: 'Facturer une pharmacie', path: '#', isModal: true, icon: <i className="bi bi-arrow-right-circle-fill me-2 text-warning"></i>, style: { cursor: 'pointer' } },
  { label: 'Facture à solder', path: '#', isModal: true, icon: <i className="bi bi-clipboard2-pulse-fill me-2 text-danger"></i>, style: { cursor: 'pointer' } },
  { label: 'Point de caisse', path: '#', isModal: true, icon: <i className="bi bi-cash-stack me-2 text-success"></i>, style: { cursor: 'pointer' } },
  { label: 'Liste encaissement', path: '#', isModal: true, icon: <i className="bi bi-card-list me-2 text-info"></i>, style: { cursor: 'pointer' } },
  { label: 'Liste Facture Annulée', path: '#', isModal: true, icon: <i className="bi bi-receipt-cutoff me-2 text-danger"></i>, style: { cursor: 'pointer' } },
  { label: 'Imprimer Facture', path: '#', isModal: true, icon: <i className="bi bi-printer-fill me-2 text-primary"></i>, style: { cursor: 'pointer' } },
  { label: 'Stats actes additionnels', path: '/pages/statistiques-actes-additionnels', icon: <i className="bi bi-clipboard2-data me-2 text-warning"></i> },
  { label: 'Guide d\'utilisation', path: '/pages/servicecaisse/guide', icon: <i className="bi bi-book-half me-2 text-primary"></i> },
  { label: 'Mot de passe', path: '#', isModal: true, icon: <i className="bi bi-key-fill me-2 text-secondary"></i>, style: { cursor: 'pointer' } },
];

export default function Sidebarcaisse() {
  const pathname = usePathname();
  const router = useRouter();
  const { user: authUser } = useAuthUser();
  const salleAttenteVisible = useSalleAttenteAcces();
  const [open, setOpen] = useState(false);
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

  // ouvre le modal de saisir une facture et ferme la sidebar en mobile
  const handleFactureClick = () => {
    setShowFactureModal(true);
    setOpen(false);
  };

  // ouvre le modal de saisir une facture de pharmacie et ferme la sidebar en mobile
  const handlePaiementPharmacieClick = () => {
    setShowPaiementPharmacieModal(true);
    setOpen(false);
  };

  // ouvre le modal ExamenHospitalisationModal et ferme la sidebar en mobile
  const handleExamenHospitalisationClick = () => {
    setShowExamenHospitalisationModal(true);
    setOpen(false);
  };

  // ouvre le modal Facture Manuelle et ferme la sidebar en mobile
  const handleFactureManuelleClick = () => {
    setShowFactureManuelleModal(true);
    setOpen(false);
  };

  // ouvre le modal des factures non soldées et ferme la sidebar en mobile
  const handleFacturesNonSoldesClick = () => {
    setShowFacturesNonSoldesModal(true);
    setOpen(false);
  };

  // ouvre le modal Point de caisse et ferme la sidebar en mobile
  const handlePointCaisseClick = () => {
    setShowPointCaisseModal(true);
    setOpen(false);
  };

  // ouvre le modal Liste encaissement et ferme la sidebar en mobile
  const handleListeEncaissementClick = () => {
    setShowListeEncaissementModal(true);
    setOpen(false);
  };

  const handleListeFacturesAnnuleesClick = () => {
    setShowListeFacturesAnnuleesModal(true);
    setOpen(false);
  };

  // ouvre le modal Menu Impression Facture et ferme la sidebar en mobile
  const handleMenuImpressionClick = () => {
    setShowMenuImpressionModal(true);
    setOpen(false);
  };

  // ouvre le modal de modification du mot de passe et ferme la sidebar en mobile
  const handleMotDePasseClick = () => {
    setShowModifierMotDePasseModal(true);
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
          {menu.map((item, index) => (
            <Nav.Item key={index} className="mb-2" style={{ cursor: 'pointer' }}>
              {item.isModal ? (
                <div
                  className={`sidebar-link-medical d-flex align-items-center justify-content-between ${pathname === item.path ? 'active' : ''} cursor-pointer`}
                  onClick={
                    item.label === 'Saisie Auto Facture Exam-Hospit...'
                      ? handleFactureClick
                      : item.label === 'Saisie Manuelle Facture Exam-Hospit...'
                        ? handleFactureManuelleClick
                      : item.label === 'Facturer une pharmacie'
                        ? handlePaiementPharmacieClick
                        : item.label === 'Facture à solder'
                          ? handleFacturesNonSoldesClick
                          : item.label === 'Point de caisse'
                            ? handlePointCaisseClick
                            : item.label === 'Liste encaissement'
                              ? handleListeEncaissementClick
                              : item.label === 'Liste Facture Annulée'
                                ? handleListeFacturesAnnuleesClick
                                : item.label === 'Imprimer Facture'
                                ? handleMenuImpressionClick
                                : handleMotDePasseClick
                  }
                >
                  <div className="d-flex align-items-center">
                    {item.icon}
                    <span>{item.label}</span>
                  </div>
                  {item.label === 'Facture à solder' && facturesASolderCount > 0 && (
                    <span className="badge bg-danger text-white rounded-pill ms-2">
                      {facturesASolderCount}
                    </span>
                  )}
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
                  {item.label === 'Factures en attente' && facturesEnAttenteCount > 0 && (
                    <span className="badge bg-danger text-white rounded-pill ms-2">
                      {facturesEnAttenteCount}
                    </span>
                  )}
                </Link>
              )}
            </Nav.Item>
          ))}
          {salleAttenteVisible && (
            <Nav.Item className="mb-2">
              <Link href="/pages/servicecaisse/salle-attente" className="sidebar-link-medical d-flex align-items-center">
                <i className="bi bi-megaphone-fill me-2 text-warning"></i>
                <span>Appel patients</span>
              </Link>
            </Nav.Item>
          )}
          <Nav.Item className="mb-2" style={{ cursor: 'pointer' }}>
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
      </aside>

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

    </>
  );
}
