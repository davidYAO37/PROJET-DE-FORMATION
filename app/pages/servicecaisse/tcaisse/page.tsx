// app/page.tsx
'use client';

import { Card, Row, Col, Button, Badge } from 'react-bootstrap';
import { FaUserCheck, FaFlask, FaFileInvoice, FaClock, FaSignOutAlt } from 'react-icons/fa';
import Page from '../patientcaisse/page';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import LicenceModuleGuard from "@/components/licence/LicenceModuleGuard";
import SessionCaisseWidget from '@/components/sessionCaisse/SessionCaisseWidget';

export default function Caisse() {
  const router = useRouter();
  const [consultations, setConsultations] = useState<any[]>([]);
  const [prestations, setPrestations] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [facturesNonSoldées, setFacturesNonSoldées] = useState<any[]>([]);
  const [utilisateur, setUtilisateur] = useState('');

  useEffect(() => {
    setUtilisateur(localStorage.getItem('nom_utilisateur') || '');
  }, []);

  // Fonction pour recharger les données
  const rechargerDonnées = async () => {
    try {
      // Charger les consultations
      const consultationsResponse = await fetch('/api/consultationFacture/consultAttentePaiement');
      if (consultationsResponse.ok) {
        const consultationsData = await consultationsResponse.json();
        setConsultations(consultationsData || []);
      }

      // Charger les prestations
      const prestationsResponse = await fetch('/api/consultationFacture/prestationAttentePaiement');
      if (prestationsResponse.ok) {
        const prestationsData = await prestationsResponse.json();
        setPrestations(prestationsData || []);
      }

      // Charger les prescriptions
      const prescriptionsResponse = await fetch('/api/consultationFacture/prescriptionAttentePaiement');
      if (prescriptionsResponse.ok) {
        const prescriptionsData = await prescriptionsResponse.json();
        setPrescriptions(prescriptionsData || []);
      }

      // Charger les factures non soldées avec vérification des encaissements (un seul appel API)
      const facturesResponse = await fetch('/api/facturesnonsoldees');
      if (facturesResponse.ok) {
        const facturesData = await facturesResponse.json();
        const facturesBrutes = Array.isArray(facturesData) ? facturesData : (facturesData.data || []);
        const facturesUtiles = (facturesBrutes || []).filter((facture: any) => Number(facture.montantRestant) > 0 && facture.id);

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
          const encaissementsResponse = await fetch(encaissementsQuery);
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

        const facturesFiltrees: any[] = [];
        for (const facture of facturesUtiles) {
          const sommeEncaissements = encaissementsByKey[String(facture.id)] || 0;
          const resteReel = Number(facture.montantRestant) - sommeEncaissements;
          if (resteReel > 0) {
            facturesFiltrees.push({ ...facture, montantRestant: resteReel });
          }
        }

        setFacturesNonSoldées(facturesFiltrees);
      }
    } catch (error) {
      console.error('Erreur de chargement:', error);
    }
  };

  // Rendre la fonction accessible globalement pour la sidebar
  useEffect(() => {
    // Stocker la fonction de rechargement dans une variable globale
    (window as any).rechargerCompteursCaisse = rechargerDonnées;
    
    return () => {
      // Nettoyer lors du démontage
      delete (window as any).rechargerCompteursCaisse;
    };
  }, []);

  // Charger les données pour les compteurs
  useEffect(() => {
    rechargerDonnées();
  }, []);

  // Styles CSS pour les cartes
  const cardStyles = `
    .card:hover {
      transform: translateY(-5px) !important;
      box-shadow: 0 10px 25px rgba(0,0,0,0.15) !important;
    }
    .badge {
      font-size: 1.5rem !important;
      padding: 0.75rem 1.5rem !important;
      border-radius: 2rem !important;
      margin: 0 1rem !important;
      min-width: 80px !important;
      text-align: center !important;
    }
  `;

 const handleLogout = () => {
    localStorage.removeItem('profil');
    localStorage.removeItem('nom_utilisateur');
    localStorage.removeItem('IdEntreprise');
    router.push('/connexion');
  };
  
  return (
    <LicenceModuleGuard module="caisse">
    <>
      <style>{cardStyles}</style>
    
      <div className="container-fluid ">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h2 className="mb-0 text-primary fw-bold">
            <FaClock className="me-2" />
            Tableau de Bord
          </h2>
          {utilisateur && (
            <span className="text-muted fw-semibold ms-auto me-3">
              <FaUserCheck className="me-1" />
              {utilisateur}
            </span>
          )}
          <Button variant="outline-danger" onClick={handleLogout}>
            Se déconnecter
          </Button>
        </div>
        <SessionCaisseWidget />
        <Row className="g-3">
          <Col md={4}>
            <Card className="shadow h-75 border-0 my-2" style={{ 
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              transition: 'transform 0.3s ease'
            }}>
              <Card.Body className=" d-flex justify-content-center align-items-center mx-3 py-4">
                <div className="mb-2">
                  <FaUserCheck size={48} className="mb-2" />
                </div>
                <Card.Title className="text-white mb-2">Consultations <br /> à facturer</Card.Title>
                <div>
                  <Badge bg="light" text="dark" className="fs-6">
                    {consultations.length}
                  </Badge>
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={4}>
            <Card className="shadow h-75 border-0 my-2" style={{ 
              background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
              color: 'white',
              transition: 'transform 0.3s ease'
            }}>
              <Card.Body className="text-center d-flex justify-content-center align-items-center mx-3 py-4">
                <div className="mb-2">
                  <FaFlask size={48} className="mb-2" />
                </div>
                <Card.Title className="text-white mb-2">Examens-Pharmacies et Autres  à facturer</Card.Title>
                <div>
                  <Badge bg="light" text="dark" className="fs-6">
                    {prestations.length + prescriptions.length}
                  </Badge>
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={4}>
            <Card className="shadow h-75 border-0 my-2" style={{ 
              background: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
              color: 'white',
              transition: 'transform 0.3s ease'
            }}>
              <Card.Body className="text-center d-flex justify-content-center align-items-center mx-3 py-4">
                <div className="mb-2">
                  <FaFileInvoice size={48} className="mb-3" />
                </div>
                <Card.Title className="text-white mb-2">Factures à solder</Card.Title>
                <div>
                  <Badge bg="light" text="dark" className="fs-6">
                    {facturesNonSoldées.length}
                  </Badge>
                </div>
                
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </div>
      <div>
        <Page />
      </div>
    </>
    </LicenceModuleGuard>
  );
}
