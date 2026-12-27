"use client";

import { ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { useState } from "react";
import { Card, Form } from "react-bootstrap";

type Props = {
    formData: ExamenHospitalisationForm;
    setFormData: React.Dispatch<React.SetStateAction<ExamenHospitalisationForm>>;
    /** Accord global de l'assurance : appelé quand le montant accordé est validé. */
    onAccord?: (montant: number) => void;
};

export default function PaiementInfo({ formData, onAccord }: Props) {
    const [accordSaisi, setAccordSaisi] = useState<string>("");
    return (
        <Card className="mt-3 shadow-sm">
            <Card.Header>Informations Paiement</Card.Header>
            <Card.Body>
                {/* Total facture */}
                <Form.Group className="mb-1">
                    <Form.Label>Total facture</Form.Label>
                    <Form.Control
                        type="number"
                        value={formData.factureTotal}
                        readOnly
                    />
                </Form.Group>


                <div className="d-flex justify-content-between align-items-center mb-2">
                    <div className="col-6 p-0 me-1">
                        {/* Part Patient */}
                        <Form.Group className="mb-1">
                            <Form.Label>Part Patient</Form.Label>
                            <Form.Control
                                type="number"
                                value={formData.Partassure ?? 0}  // ← corrige ici
                                readOnly
                            />
                        </Form.Group>
                    </div>
                    <div className="col-6 p-0 me-1">
                        {/* Part Assurance : modifiable pour saisir l'accord réel de l'assurance */}
                        <Form.Group className="mb-1">
                            <Form.Label className="fw-semibold">Part Assurance <small className="text-muted fw-normal">(accord saisissable)</small></Form.Label>
                            <Form.Control
                                type="number"
                                size="lg"
                                min={0}
                                className="fw-bold text-end border-primary"
                                style={{ fontSize: "1.4rem" }}
                                value={accordSaisi !== "" ? accordSaisi : formData.partAssurance}
                                onChange={(e) => setAccordSaisi(e.target.value)}
                                onBlur={() => {
                                    if (accordSaisi === "") return;
                                    const montant = Math.max(0, Math.round(Number(accordSaisi) || 0));
                                    setAccordSaisi("");
                                    onAccord?.(montant);
                                }}
                                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                                readOnly={!onAccord}
                                title="Montant réellement accordé par l'assurance : il sera réparti au prorata sur les lignes non refusées"
                            />
                        </Form.Group>
                    </div>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-2">
                    <div className="col-6 p-0 me-1">
                        {/* Surplus */}
                        <Form.Group className="mb-1">
                            <Form.Label>Surplus</Form.Label>
                            <Form.Control
                                type="number"
                                value={formData.surplus}
                                readOnly
                            />
                        </Form.Group>
                    </div>
                    <div className="col-6 p-0 me-1">

                        {/* Reste à payer */}
                        <Form.Group className="mb-1">
                            <Form.Label>Reste à payer</Form.Label>
                            <Form.Control
                                type="number"
                                value={formData.resteAPayer}
                                readOnly
                            />
                        </Form.Group>
                    </div>
                </div>
            </Card.Body>
        </Card>
    );
}
