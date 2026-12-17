"use client";

import { useState, useEffect } from "react";
import { Button, Form, Modal } from "react-bootstrap";

interface Props {
    show: boolean;
    onHide: () => void;
    data: { _id: string; Designation: string; Hospitalisation: boolean; LettresCles?: string[] } | null;
    onSave: (data: any) => void;
}

export default function ModifieTypeActe({ show, onHide, data, onSave }: Props) {
    const [designation, setDesignation] = useState("");
    const [hospitalisation, setHospitalisation] = useState(false);
    const [lettresCles, setLettresCles] = useState("");

    useEffect(() => {
        setDesignation(data?.Designation || ""); 
        setHospitalisation(data?.Hospitalisation || false);
        setLettresCles((data?.LettresCles || []).join(", "));
    }, [data]);

    if (!data) return null;

    const handleSubmit = () => {
        onSave({ ...data, Designation: designation, Hospitalisation: hospitalisation, LettresCles: lettresCles });
        onHide();
    };

    return (
        <Modal show={show} onHide={onHide} backdrop="static" keyboard={false}>
            <Modal.Header closeButton>
                <Modal.Title>Modifier Type d’acte</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <Form>
                    <Form.Group>
                        <Form.Label>Désignation</Form.Label>
                        <Form.Control
                            value={designation}
                            onChange={(e) => setDesignation(e.target.value)}
                        />
                    </Form.Group>
                    <Form.Group>
                        <Form.Check
                            type="checkbox"
                            label="Acte d'hospitalisation"
                            checked={hospitalisation}
                            onChange={(e) => setHospitalisation(e.target.checked)}
                        />
                    </Form.Group>
                    <Form.Group className="mt-2">
                        <Form.Label>Lettres clés associées</Form.Label>
                        <Form.Control
                            value={lettresCles}
                            onChange={(e) => setLettresCles(e.target.value)}
                            placeholder="Ex : B, PLV, VS"
                        />
                        <Form.Text className="text-muted">
                            Séparées par des virgules. Seuls les actes portant ces lettres clés seront proposés pour cette nature.
                        </Form.Text>
                    </Form.Group>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onHide}>Annuler</Button>
                <Button variant="success" onClick={handleSubmit}>Enregistrer</Button>
            </Modal.Footer>
        </Modal>
    );
}
