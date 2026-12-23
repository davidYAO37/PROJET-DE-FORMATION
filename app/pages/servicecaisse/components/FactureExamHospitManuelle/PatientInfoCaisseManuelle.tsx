"use client";

import { defaultFormData, ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { useEffect, useState } from "react";
import { Card, Form } from "react-bootstrap";

type Props = {
    formData: ExamenHospitalisationForm;
    setFormData: React.Dispatch<React.SetStateAction<ExamenHospitalisationForm>>;
    onCodePrestationChange?: (code: string) => void;
    initialPatientP?: string;
    initialCodeDossier?: string;
    examenDirect?: boolean;
};

export default function PatientInfoCaisseManuelle({ formData, setFormData, onCodePrestationChange, initialPatientP, initialCodeDossier, examenDirect = false }: Props) {
    const [CodePrestation, setCodePrestation] = useState(formData.CodePrestation || "");
    const [patientNom, setPatientNom] = useState(initialPatientP || formData.PatientP || "");
    const [codeDossier, setCodeDossier] = useState(initialCodeDossier || formData.Code_dossier || "");
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Initialiser le code prestation et charger les données si la prop CodePrestation est fournie
    useEffect(() => {
        if (formData.CodePrestation && formData.CodePrestation !== CodePrestation) {
            setCodePrestation(formData.CodePrestation);
        }
    }, [formData.CodePrestation]);

    // Fonction pour vider complètement le formulaire
    const resetForm = () => {
        setPatientNom("");
        setCodeDossier("");
        setFormData(defaultFormData);
        setInfoMessage(null);
        setErrorMessage(null);
    };

    useEffect(() => {
        if (CodePrestation.trim() === "") {
            // Examen direct : le code n'existe pas encore — ne pas vider le
            // formulaire pré-rempli depuis le patient ni appeler l'API.
            if (!examenDirect) resetForm();
            return;
        }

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

                // Mettre à jour le code dossier
                setCodeDossier(data.Code_dossier || "");

                // Charger les données de la consultation
                setFormData((prev) => ({
                    ...prev,
                    patientId: data.patientId || data.patient || prev.patientId,
                    PatientP: data.patient || "",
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
                    Code_dossier: data.Code_dossier || prev.Code_dossier,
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
            });
    }, [CodePrestation, setFormData, examenDirect]);


    return (
        <Card className="mb-1 shadow-sm">
            <Card.Header className="bg-light">Information Patient</Card.Header>
            <Card.Body>
                {/* N° Prestation : saisi en flux classique, généré en examen direct */}
                {examenDirect ? (
                    <div className={`alert ${CodePrestation || formData.CodePrestation ? "alert-success" : "alert-info"} mb-1 py-2`}>
                        {CodePrestation || formData.CodePrestation
                            ? <>EXAMEN DIRECT — N° Prestation : <b>{CodePrestation || formData.CodePrestation}</b></>
                            : "EXAMEN DIRECT — le N° Prestation sera généré à l'enregistrement"}
                    </div>
                ) : (
                <Form.Group className="mb-1">
                    <Form.Label>N° Prestation</Form.Label>
                    <Form.Control
                        value={CodePrestation || formData.CodePrestation}
                        onChange={(e) => {
                            const v = e.target.value;
                            setCodePrestation(v);
                            if (onCodePrestationChange) onCodePrestationChange(v);
                        }}
                        placeholder="Saisir le code prestation"
                        isInvalid={!!errorMessage}
                        readOnly={!!initialPatientP || !!initialCodeDossier}
                        style={initialPatientP || initialCodeDossier ? { backgroundColor: '#e9ecef', cursor: 'not-allowed' } : {}}
                    />
                    {errorMessage && <div className="invalid-feedback d-block">{errorMessage}</div>}
                </Form.Group>
                )}

                {/* Message info */}
                {infoMessage && <div className="alert alert-info mt-2">{infoMessage}</div>}

                {/* Nom du patient */}
                <Form.Group className="mb-1">
                    <Form.Label>Patient</Form.Label>
                    <Form.Control value={patientNom} readOnly />
                </Form.Group>
                {/* Code dossier patient */}
                <Form.Group className="mb-1">
                    <Form.Label>Code dossier</Form.Label>
                    <Form.Control value={codeDossier} readOnly />
                </Form.Group>

            </Card.Body>
        </Card>
    );
}
