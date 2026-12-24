"use client";

import { defaultFormData, ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { useEffect, useState } from "react";
import { Card, Form } from "react-bootstrap";

type Props = {
    formData: ExamenHospitalisationForm;
    setFormData: React.Dispatch<React.SetStateAction<ExamenHospitalisationForm>>;
    onCodePrestationChange?: (code: string) => void;
    // Code pré-rempli à l'ouverture (ex. depuis le modal service patient)
    initialCodePrestation?: string;
    // Remonte l'état de chargement au parent (skeleton de la fiche)
    onLoadingChange?: (loading: boolean) => void;
};

export default function PatientInfo({ formData, setFormData, onCodePrestationChange, initialCodePrestation, onLoadingChange }: Props) {
    const [CodePrestation, setCodePrestation] = useState("");
    const [patientNom, setPatientNom] = useState("");
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [chargement, setChargement] = useState(false);

    // Quand un code arrive par la prop (ouverture avec code pré-rempli), on
    // l'injecte dans le champ : l'effet de recherche ci-dessous le traite alors
    // comme une saisie et on notifie le parent (qui initialise dates et resets).
    useEffect(() => {
        if (initialCodePrestation && initialCodePrestation !== CodePrestation) {
            setCodePrestation(initialCodePrestation);
            if (onCodePrestationChange) onCodePrestationChange(initialCodePrestation);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialCodePrestation]);

    // Fonction pour vider complètement le formulaire
    const resetForm = () => {
        setPatientNom("");
        setFormData(defaultFormData);
        setInfoMessage(null);
        setErrorMessage(null);
    };

    // Remonter l'état de chargement au parent (skeleton de la fiche)
    useEffect(() => {
        if (onLoadingChange) onLoadingChange(chargement);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chargement]);

    useEffect(() => {
        if (CodePrestation.trim() === "") {
            resetForm();
            return;
        }

        setChargement(true);
        fetch(`/api/codeconsultation?CodePrestation=${encodeURIComponent(CodePrestation)}`)
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) {
                    resetForm();
                    setErrorMessage(data.error || "Code prestation invalide");
                    return null;
                }
                return data;
            })
            .then((data) => {
                if (!data) return;

                setErrorMessage(null);
                setInfoMessage(data.info || null);

                // Masquer le message info après 10 secondes
                if (data.info) {
                    setTimeout(() => {
                        setInfoMessage(null);
                    }, 10000);
                }

                // Nom complet du patient
                setPatientNom(data.patient || "");

                // Charger les données de la consultation
                setFormData((prev) => ({
                    ...prev,
                    patientId: data.patient._id || prev.patientId,
                    Assure: data.Assure || data.assure || prev.Assure,
                    medecinPrescripteur: data.typePassage === "EXAMEN_DIRECT"
                        ? (data.nomPrescripteur || prev.medecinPrescripteur)
                        : data.medecinPrescripteur || prev.medecinPrescripteur,
                    medecinPrescripteurId: data.typePassage === "EXAMEN_DIRECT" && data.idPrescripteurExterne
                        ? String(data.idPrescripteurExterne)
                        : prev.medecinPrescripteurId,
                    medecinPrescripteurExterne: data.typePassage === "EXAMEN_DIRECT"
                        ? !!data.medecinExterne
                        : prev.medecinPrescripteurExterne,
                    apporteurPassageId: data.idApporteurPassage ? String(data.idApporteurPassage) : prev.apporteurPassageId,
                    Rclinique: data.Rclinique || prev.Rclinique,
                    societePatient: data.SOCIETE_PATIENT || data.societe || prev.societePatient,
                    IDSOCIETEASSURANCE: data.numero || prev.IDSOCIETEASSURANCE,
                    assurance: {
                        assuranceId: data.idAssurance || prev.assurance.assuranceId,
                        designationassurance: data.assurance || prev.assurance.designationassurance,
                        type: data.Assure || data.assure || prev.assurance.type,
                        taux: data.tauxAssurance ?? data.taux ?? prev.assurance.taux,
                        matricule: data.matricule || prev.assurance.matricule,
                        numeroBon: data.NumBon || data.numeroBon || prev.assurance.numeroBon,
                        societe: data.SOCIETE_PATIENT || data.societe || prev.assurance.societe,
                        societeId: data.numero || prev.assurance.societeId,
                        numero: data.numero || prev.assurance.numero,
                        adherent: data.Souscripteur || data.souscripteur || prev.assurance.adherent,
                    },
                }));
            })
            .catch(() => {
                resetForm();
                setErrorMessage("Impossible de récupérer les informations, veuillez réessayer.");
            })
            .finally(() => setChargement(false));
    }, [CodePrestation, setFormData]);


    return (
        <Card className="mb-1 shadow-sm">
            <Card.Header className="bg-light">Information Patient</Card.Header>
            <Card.Body>
                {/* N° Prestation */}
                <Form.Group className="mb-1">
                    <Form.Label>N° Prestation</Form.Label>
                    <Form.Control
                        value={CodePrestation}
                        onChange={(e) => {
                            const v = e.target.value;
                            setCodePrestation(v);
                            if (onCodePrestationChange) onCodePrestationChange(v);
                        }}
                        placeholder="Saisir le code prestation"
                        isInvalid={!!errorMessage}
                    />
                    {errorMessage && <div className="invalid-feedback d-block">{errorMessage}</div>}
                </Form.Group>

                {/* Message info */}
                {infoMessage && <div className="alert alert-info mt-2">{infoMessage}</div>}

                {/* Nom du patient */}
                <Form.Group className="mb-1">
                    <Form.Label>Patient</Form.Label>
                    <Form.Control value={patientNom} readOnly />
                </Form.Group>


            </Card.Body>
        </Card>
    );
}
