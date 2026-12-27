"use client";
import { Card, Row, Col, Form } from "react-bootstrap";
import { ModeDePaiement } from "@/types/ModeDePaiement";
import { useState, useEffect } from "react";
import { useProvisionPatient, isCautionMode, isCautionAvailable } from "@/hooks/useProvisionPatient";

type ResumeMontantsProps = {
    surplus: number;
    partAssurance: number;
    Partassure: number;
    totalPatient: number;
    reduction?: number;
    montantEncaisse?: number;
    setMontantEncaisse?: (val: number) => void;
    modePaiement?: ModeDePaiement["Modepaiement"];
    setModePaiement?: React.Dispatch<React.SetStateAction<string>>;
    patientId?: string;
    /** Accord global de l'assurance : appelé quand le montant accordé est validé. */
    onAccord?: (montant: number) => void;
};

export default function ResumeMontantsUpdateCaisse({
    surplus,
    partAssurance,
    Partassure,
    totalPatient,
    reduction = 0,
    montantEncaisse = 0,
    setMontantEncaisse,
    modePaiement = "Espèce",
    setModePaiement,
    patientId,
    onAccord,
}: ResumeMontantsProps) {
    const [modesPaiement, setModesPaiement] = useState<ModeDePaiement[]>([]);
    const [accordSaisi, setAccordSaisi] = useState<string>("");
    const montantApayer = Math.max(0, totalPatient - reduction);
    const resteAPayer = Math.max(0, montantApayer - montantEncaisse);
    const provision = useProvisionPatient(patientId);
    const cautionDisponible = isCautionAvailable(provision, totalPatient);

    // Récupérer les modes de paiement depuis l'API
    useEffect(() => {
        const fetchModesPaiement = async () => {
            try {
                const response = await fetch('/api/modepaiement');
                const result = await response.json();
                setModesPaiement(result.data || []);
            } catch (error) {
                console.error('Erreur lors de la récupération des modes de paiement:', error);
            }
        };

        fetchModesPaiement();
    }, []);

    return (
        <Card
            className="p-4 mb-3 shadow-sm"
            style={{
                background: "linear-gradient(135deg, #fff3cd 0%, #ffe69c 100%)",
                border: "2px solid #ffc107",
            }}
        >
            <h6 className="text-warning-emphasis mb-3">
                <i className="bi bi-calculator me-2"></i>
                Résumé des Montants
            </h6>

            <Row className="mb-3 g-3">
                <Col md={3}>
                    <Form.Label className="fw-bold text-danger">
                        <i className="bi bi-exclamation-triangle me-1"></i>
                        Surplus patient
                    </Form.Label>
                    <Form.Control
                        className="bg-danger bg-opacity-10 border-danger fw-bold text-danger text-end"
                        type="text"
                        value={`${Math.round(surplus)} FCFA`}
                        readOnly
                        size="lg"
                    />
                </Col>

                <Col md={3}>
                    <Form.Label className="fw-bold text-primary">
                        <i className="bi bi-shield-check me-1"></i>
                        Part Assurance
                    </Form.Label>
                    <Form.Control
                        className="bg-primary bg-opacity-10 border-primary fw-bold text-primary text-end"
                        type={onAccord ? "number" : "text"}
                        min={0}
                        value={onAccord
                            ? (accordSaisi !== "" ? accordSaisi : partAssurance)
                            : `${Math.round(partAssurance)} FCFA`}
                        onChange={onAccord ? (e) => setAccordSaisi(e.target.value) : undefined}
                        onBlur={onAccord ? () => {
                            if (accordSaisi === "") return;
                            const montant = Math.max(0, Math.round(Number(accordSaisi) || 0));
                            setAccordSaisi("");
                            onAccord(montant);
                        } : undefined}
                        onKeyDown={onAccord ? (e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); } : undefined}
                        readOnly={!onAccord}
                        size="lg"
                        title={onAccord ? "Montant réellement accordé par l'assurance (plafonné à la part théorique)" : undefined}
                    />
                </Col>

                <Col md={3}>
                    <Form.Label className="fw-bold text-info">
                        <i className="bi bi-person-circle me-1"></i>
                        Part Patient
                    </Form.Label>
                    <Form.Control
                        className="bg-info bg-opacity-10 border-info fw-bold text-info text-end"
                        type="text"
                        value={`${Math.round(Partassure)} FCFA`}
                        readOnly
                        size="lg"
                    />
                </Col>

                <Col md={3}>
                    <Form.Group className="mb-3">
                        <Form.Label>Mode de Paiement</Form.Label>
                        <Form.Select
                            className="border-info fw-bold text-info"
                            name="modePaiement"
                            value={modePaiement}
                            onChange={(e) => {
                                const selected = e.target.value;
                                if (isCautionMode(selected) && !cautionDisponible) {
                                    alert('Le patient n\'a pas de caution suffisante pour ce montant. Le mode Caution n\'est pas disponible.');
                                    return;
                                }
                                setModePaiement?.(selected);
                            }}
                        >
                            {modesPaiement.map((mode) => (
                                <option
                                    key={mode._id}
                                    value={mode.Modepaiement}
                                    disabled={isCautionMode(mode.Modepaiement) && !cautionDisponible}
                                    title={isCautionMode(mode.Modepaiement) && !cautionDisponible ? 'Le patient n\'a pas de caution suffisante pour ce montant' : undefined}
                                >
                                    {mode.Modepaiement}
                                </option>
                            ))}
                        </Form.Select>
                    </Form.Group>
                </Col>
            </Row>

            <Row
                className="text-center p-3 rounded"
                style={{ background: "rgba(255, 193, 7, 0.2)" }}
            >
                <Col
                    md={5}
                    className="mb-3 d-flex align-items-center justify-content-center"
                >
                    <h5 className="mb-0">
                        <i className="bi bi-cash-coin me-2 text-success"></i>
                        Total à Payer par le Patient:
                        <span className="badge bg-success ms-2 fs-5 px-3 py-2">
                            {Math.round(montantApayer)} FCFA
                        </span>
                    </h5>
                </Col>

                <Col md={3}>
                    <Form.Label className="fw-bold text-info">
                        <i className="bi bi-person-circle me-1"></i>
                        Reste à Payer
                    </Form.Label>
                    <Form.Control
                        className="bg-info bg-opacity-10 border-info fw-bold text-info text-end"
                        type="text"
                        value={`${Math.round(resteAPayer)} FCFA`}
                        readOnly
                        size="lg"
                    />
                </Col>

                <Col md={4}>
                    <Form.Label className="fw-semibold">
                        <i className="bi bi-currency-exchange"></i>
                        Montant Encaissé
                    </Form.Label>
                    <Form.Control
                        type="number"
                        value={montantEncaisse}
                        onChange={(e) => {
                            const parsed = Number(e.target.value);
                            if (!Number.isNaN(parsed)) {
                                // Appliquer la formule de calcul
                                const montantRegle = Math.max(0, (totalPatient || 0) - reduction);
                                let encaisse = Math.max(0, parsed);

                                if (encaisse > montantRegle && parsed !== montantRegle) {
                                    setMontantEncaisse?.(montantRegle);
                                    encaisse = montantRegle;
                                } else {
                                    setMontantEncaisse?.(encaisse);
                                }
                            } else {
                                setMontantEncaisse?.(0);
                            }
                        }}
                        size="lg"
                        className="text-center fw-bold"
                    />
                </Col>
            </Row>
        </Card>
    );
}
