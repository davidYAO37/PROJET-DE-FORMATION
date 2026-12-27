'use client';

import { PrescriptionForm } from "@/types/Prescription";
import { Card, Form } from "react-bootstrap";
import { ModeDePaiement } from "@/types/ModeDePaiement";
import { useState, useEffect } from "react";

type Props = {
    formData: PrescriptionForm;
    setFormData: React.Dispatch<React.SetStateAction<PrescriptionForm>>;
    totaux?: {
        montantTotal: number;
        partAssurance: number;
        partAssure: number;
    };
    /** Accord global de l'assurance : appelé quand le montant accordé est validé. */
    onAccord?: (montant: number) => void;
};

export default function ModePaiementPharmAccueil({
    formData,
    setFormData,
    totaux,
    onAccord
}: Props) {
    const [modesPaiement, setModesPaiement] = useState<ModeDePaiement[]>([]);
    const [accordSaisi, setAccordSaisi] = useState<string>("");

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

    // Synchroniser les totaux quand ils changent
    useEffect(() => {
        if (totaux) {
            console.log('ModePaiement - Totaux reçus:', totaux);
        }
    }, [totaux]);

    return (
        <Card className="mt-3 shadow-sm">
            <Card.Header>Informations Paiement</Card.Header>
            <Card.Body>

                <div className="d-flex justify-content-between align-items-center mb-2">
                    {/* Total facture */}
                    <div className="col-3 p-0 me-1">
                        <Form.Group className="mb-1">
                            <Form.Label>Total facture</Form.Label>
                            <Form.Control
                                type="number"
                                step={1}
                                value={Math.round(totaux?.montantTotal || 0)}
                                readOnly
                            />
                        </Form.Group>
                    </div>
                    <div className="col-5 p-0 me-1">
                        {/* Part Assurance : modifiable pour saisir l'accord réel de l'assurance */}
                        <Form.Group className="mb-1">
                            <Form.Label className="fw-semibold">Part Assurance <small className="text-muted fw-normal">(accord saisissable)</small></Form.Label>
                            <Form.Control
                                type="number"
                                size="lg"
                                step={1}
                                min={0}
                                className="fw-bold text-end border-primary"
                                style={{ fontSize: "1.4rem" }}
                                value={accordSaisi !== "" ? accordSaisi : Math.round(totaux?.partAssurance || 0)}
                                onChange={(e) => setAccordSaisi(e.target.value)}
                                onBlur={() => {
                                    if (accordSaisi === "") return;
                                    const montant = Math.max(0, Math.round(Number(accordSaisi) || 0));
                                    setAccordSaisi("");
                                    onAccord?.(montant);
                                }}
                                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                                readOnly={!onAccord}
                                title="Montant réellement accordé par l'assurance : il sera réparti au prorata sur les lignes non exclues"
                            />
                        </Form.Group>
                    </div>
                    <div className="col-3 p-0 me-1">
                        {/* Part Patient */}
                        <Form.Group className="mb-1">
                            <Form.Label>Part Patient</Form.Label>
                            <Form.Control
                                type="number"
                                step={1}
                                value={Math.round(totaux?.partAssure || 0)}
                                readOnly
                            />
                        </Form.Group>
                    </div>

                </div>
                <div className="d-flex justify-content-between align-items-center mb-2 bg-info">
                    {/* total a payer patient */}
                    <Form.Group className="col-3 p-0 me-1 ">
                        <Form.Label>Montant à Regler</Form.Label>
                        <Form.Control
                            type="number"
                            step={1}
                            className="bg-info-subtle"
                            value={Math.round(Math.max(0, (totaux?.partAssure || 0)))}
                            readOnly
                        />
                    </Form.Group>
                    <Form.Group className="col-8 p-0 me-1">
                        <Form.Label>Renseignement clinique</Form.Label>
                        <Form.Control
                            type="textarea"
                            value={formData.Rclinique || ""}
                            onChange={(e) => setFormData({ ...formData, Rclinique: e.target.value })}
                        />
                    </Form.Group>
                   
                </div>
            </Card.Body>
        </Card>
    );
}