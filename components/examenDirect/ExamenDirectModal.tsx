"use client";
import React, { useEffect, useRef, useState } from "react";
import { Modal, Button } from "react-bootstrap";
import dynamic from "next/dynamic";
import HospitalisationPageCaisse from "@/app/pages/servicecaisse/components/FactureExamHospitManuelle/HospitalisationPageCaisse";
import { Patient } from "@/types/patient";

// Chargement dynamique du reçu d'examen (côté client uniquement)
const RecuExamenPrint = dynamic(
    () => import("@/app/pages/MesImpressions/recusacte/RecuExamenPrint"),
    { ssr: false }
);

interface ExamenDirectModalProps {
    show: boolean;
    onHide: () => void;
    patient: Patient | null;
    // Appelé après validation réussie (reçoit le N° prestation généré)
    // ou à la fermeture du reçu.
    onSuccess?: (codePrestation?: string) => void;
    // Rouvre la fiche pour enchaîner un autre acte sur le même N° prestation.
    onReopen?: () => void;
    // Accueil : saisie seule, sans encaissement ni reçu — l'examen est mis
    // en attente de paiement pour la caisse.
    sansPaiement?: boolean;
}

export default function ExamenDirectModal({
    show,
    onHide,
    patient,
    onSuccess,
    onReopen,
    sansPaiement = false
}: ExamenDirectModalProps) {

    const [key, setKey] = useState(0);
    const [codeGenere, setCodeGenere] = useState("");
    const [showRecu, setShowRecu] = useState(false);
    const [recuFactureId, setRecuFactureId] = useState<string | null>(null);
    // Le N° prestation arrive via onCodePrestationGenere juste avant
    // onSuccess : le state n'est pas encore à jour, d'où le ref.
    const codeGenereRef = useRef("");
    // Vrai quand on rouvre la fiche pour enchaîner sur le même N° prestation.
    const enchainementRef = useRef(false);

    // À chaque ouverture (ou changement de patient) : repartir d'une fiche
    // vierge — le code du passage précédent ne doit pas être réutilisé.
    // Exception : si le patient a déjà une visite d'examen aujourd'hui, son
    // N° prestation est réutilisé (affiché et hydraté) pour ne pas générer
    // un deuxième code le même jour.
    useEffect(() => {
        if (!show) return;
        if (enchainementRef.current) {
            // Réouverture « Enchaîner » : même N° prestation, fiche vierge
            enchainementRef.current = false;
            setKey(prevKey => prevKey + 1);
            return;
        }
        setCodeGenere("");
        codeGenereRef.current = "";
        setShowRecu(false);
        setRecuFactureId(null);
        setKey(prevKey => prevKey + 1);

        const patientId = patient?._id;
        if (!patientId) return;
        let actif = true;
        fetch(`/api/consultation?patientId=${encodeURIComponent(String(patientId))}&visiteExamenJour=1`)
            .then((r) => (r.ok ? r.json() : null))
            .then((visite) => {
                if (actif && visite?.CodePrestation) {
                    codeGenereRef.current = visite.CodePrestation;
                    setCodeGenere(visite.CodePrestation);
                }
            })
            .catch(() => { /* pas de visite du jour : fiche vierge */ });
        return () => { actif = false; };
    }, [show, patient?._id]);

    // Fermeture définitive du modal : notifie la page parente puis ferme
    const terminer = () => {
        setShowRecu(false);
        setRecuFactureId(null);
        onSuccess?.();
        onHide();
    };

    // Validation réussie : la fiche se ferme automatiquement. À la caisse le
    // reçu s'affiche ensuite ; à l'accueil le N° prestation est remonté à la
    // page parente qui l'affiche.
    const handleOnSuccess = (factureId?: string) => {
        if (factureId && !sansPaiement) {
            setRecuFactureId(factureId);
            setShowRecu(true);
            onHide();
            return;
        }
        onSuccess?.(codeGenereRef.current || undefined);
        onHide();
    };

    // « Enchaîner » : le reçu se ferme et la fiche se rouvre vierge avec le
    // même N° Prestation pour saisir un autre type d'acte sur le même
    // passage « VISITE D'EXAMEN ».
    const fermerRecu = () => {
        setShowRecu(false);
        setRecuFactureId(null);
        if (onReopen) {
            enchainementRef.current = true;
            onReopen();
        } else {
            terminer();
        }
    };

    return (
        <>
        <Modal
 show={show}
 onHide={terminer}
 fullscreen
 scrollable backdrop="static" keyboard={false}>
            <Modal.Header
                closeButton
                className="bg-primary text-white"
                style={{ padding: '1rem' }}
            >
                <Modal.Title>
                    {`EXAMEN DIRECT — ${patient ? `${patient.Nom || ""} ${patient.Prenoms || ""}`.trim() : ""}`}
                    {codeGenere && (
                        <span className="ms-2 small fst-italic text-light">
                            (N° PRESTATION : {codeGenere})
                        </span>
                    )}
                </Modal.Title>
            </Modal.Header>

            <Modal.Body style={{ padding: '0.5rem', overflow: 'auto' }}>
                <HospitalisationPageCaisse
                    key={`${key}-${codeGenere}`}
                    params={{
                        id: "",
                        CodePrestation: codeGenere,
                    }}
                    searchParams={{}}
                    examenDirect
                    patientDirect={patient}
                    onCodePrestationGenere={(code) => {
                        codeGenereRef.current = code;
                        setCodeGenere(code);
                    }}
                    onSuccess={handleOnSuccess}
                    sansPaiement={sansPaiement}
                />
            </Modal.Body>

            <Modal.Footer>
                <Button variant="secondary" onClick={terminer}>
                    Fermer
                </Button>
            </Modal.Footer>
        </Modal>

        {/* Modal pour l'aperçu du reçu d'examen */}
        <Modal
 show={showRecu}
 onHide={fermerRecu}
 size="xl"
 centered
 fullscreen="lg-down" backdrop="static" keyboard={false}>
            <Modal.Header closeButton>
                <Modal.Title>Reçu d'examen</Modal.Title>
            </Modal.Header>
            <Modal.Body style={{ minHeight: '80vh' }}>
                {recuFactureId && (
                    <RecuExamenPrint params={{ id: recuFactureId }} />
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="primary" onClick={fermerRecu}>
                    Enchaîner sur le même N° Prestation
                </Button>
                <Button variant="secondary" onClick={terminer}>
                    Fermer
                </Button>
            </Modal.Footer>
        </Modal>
        </>
    );
}
