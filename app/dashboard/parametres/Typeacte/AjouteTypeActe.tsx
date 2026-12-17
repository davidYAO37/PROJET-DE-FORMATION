"use client";

import { useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";

interface Props {
    onSave: (data: { Designation: string; Hospitalisation: boolean; LettresCles: string }) => void;
}

export default function AjoutTypeActe({ onSave }: Props) {
    const [show, setShow] = useState(false);
    const [designation, setDesignation] = useState("");
    const [hospitalisation, setHospitalisation] = useState(false);
    const [lettresCles, setLettresCles] = useState("");

    const handleSubmit = () => {
        if (!designation.trim()) return;
        onSave({ Designation: designation, Hospitalisation: hospitalisation, LettresCles: lettresCles });
        setShow(false);
        setDesignation("");
        setHospitalisation(false);
        setLettresCles("");
    };

    return (
        <>
            <Button variant="primary" onClick={() => setShow(true)}>+ Ajouter</Button>

            <Modal show={show} onHide={() => setShow(false)} backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Nouveau Type d’acte</Modal.Title>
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
                    <Button variant="secondary" onClick={() => setShow(false)}>Annuler</Button>
                    <Button variant="success" onClick={handleSubmit}>Enregistrer</Button>
                </Modal.Footer>
            </Modal>
        </>
    );
}
