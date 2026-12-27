'use client';

import { PrescriptionForm } from "@/types/Prescription";
import { Card, Form } from "react-bootstrap";
import { ModeDePaiement } from "@/types/ModeDePaiement";
import { useState, useEffect } from "react";
import { useProvisionPatient, isCautionMode, isCautionAvailable } from "@/hooks/useProvisionPatient";

type Props = {
    formData: PrescriptionForm;
    setFormData: React.Dispatch<React.SetStateAction<PrescriptionForm>>;
    modePaiement: ModeDePaiement["Modepaiement"];
    setModePaiement: React.Dispatch<React.SetStateAction<string>>;
    montantEncaisse: number;
    setMontantEncaisse: (value: number) => void;
    totaux?: {
        montantTotal: number;
        partAssurance: number;
        partAssure: number;
        montantRecu: number;
        resteAPayer: number;
    };
    patientId?: string;
    /** Accord global de l'assurance : appelé quand le montant accordé est validé. */
    onAccord?: (montant: number) => void;
};

export default function ModePaiement({
    formData,
    setFormData,
    modePaiement,
    setModePaiement,
    montantEncaisse,
    setMontantEncaisse,
    totaux,
    patientId,
    onAccord
}: Props) {
    const [modesPaiement, setModesPaiement] = useState<ModeDePaiement[]>([]);
    const [accordSaisi, setAccordSaisi] = useState<string>("");
    const provision = useProvisionPatient(patientId);
    const totalAPayer = Math.round(Math.max(0, (totaux?.partAssure || 0) - (formData.Remise || 0)));
    const cautionDisponible = isCautionAvailable(provision, totalAPayer);

    // Récupérer les modes de paiement depuis l'API
    useEffect(() => {
        const fetchModesPaiement = async () => {
            try {
                const response = await fetch('/api/modepaiement');
                const result = await response.json();
                // L'API retourne { success: true, data: modepaiements }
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
                                title="Montant réellement accordé par l'assurance : il sera réparti au prorata sur les lignes non refusées"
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
                            value={Math.round(Math.max(0, (totaux?.partAssure || 0) - (formData.Remise || 0)))}
                            readOnly
                        />
                    </Form.Group>
                    <Form.Group className="col-3 p-0 me-1">
                        <Form.Label>Reduction (FCFA)</Form.Label>
                        <Form.Control
                            type="number"
                            step={1}
                            value={Math.round(Number(formData.Remise) || 0)}
                            onChange={(e) => setFormData({ ...formData, Remise: Math.round(Number(e.target.value) || 0) })}
                        />
                    </Form.Group>
                    <Form.Group className="col-6 p-0 me-1 px-3">
                        <Form.Label>Motif de Reduction</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={1}
                            value={formData.MotifRemise}
                            onChange={(e) => setFormData({ ...formData, MotifRemise: e.target.value })}
                        />
                    </Form.Group>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-2">

                    <div className="col-3 p-0 me-1">
                        {/* Reste à payer */}
                        <Form.Group className="mb-1">
                            <Form.Label>Reste à payer</Form.Label>
                            <Form.Control
                                type="number"
                                step={1}
                                value={Math.round(Math.max(0, (totaux?.partAssure || 0) - (formData.Remise || 0) - montantEncaisse))}
                                readOnly
                                size="lg"
                            />
                        </Form.Group>
                    </div>
                    <div className="col-4 p-0 me-1">
                        <Form.Group className="mb-1">
                            <Form.Label>Mode de Paiement</Form.Label>
                            <Form.Select
                                className="border-info fw-bold text-info"
                                size="lg"
                                name="modePaiement"
                                value={modePaiement}
                                onChange={(e) => {
                                    const selected = e.target.value;
                                    if (isCautionMode(selected) && !cautionDisponible) {
                                        alert('Le patient n\'a pas de caution suffisante pour ce montant. Le mode Caution n\'est pas disponible.');
                                        return;
                                    }
                                    setModePaiement(selected);
                                }}
                            >
                                <option value="">-- Sélectionner --</option>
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
                    </div>
                    <div className="col-5 p-0 px-1">
                        <Form.Group>
                            <Form.Label>Montant Encaissé</Form.Label>
                            <Form.Control
                                type="number"
                                step={1}
                                name="montantEncaisse"
                                value={Math.round(montantEncaisse || 0)}
                                max={totaux?.resteAPayer || 0}
                                onChange={(e) => {
                                    const parsed = Number(e.target.value);
                                    const maxValue = totaux?.resteAPayer || 0;
                                    const validValue = Number.isNaN(parsed) ? 0 : Math.round(Math.max(0, Math.min(parsed, maxValue)));
                                    setMontantEncaisse(validValue);
                                }}
                                size="lg"
                                className="text-center fw-bold bg-info-subtle"
                            />
                        </Form.Group>
                    </div>
                </div>
            </Card.Body>
        </Card>
    );
}