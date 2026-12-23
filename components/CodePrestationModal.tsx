"use client";
import { Button, Modal } from "react-bootstrap";

type CodePrestationModalProps = {
    code: string | null;
    onHide: () => void;
    titre?: string;
};

export default function CodePrestationModal({ code, onHide, titre = "Fiche enregistrée" }: CodePrestationModalProps) {
    return (
        <Modal show={!!code} onHide={onHide} centered backdrop="static" keyboard={false}>
            <Modal.Header closeButton className="bg-success text-white">
                <Modal.Title>{titre}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="text-center py-4">
                <p className="mb-2">La fiche a été enregistrée avec succès.</p>
                <div className="small text-muted">N° Prestation</div>
                <div className="display-6 fw-bold text-primary">{code}</div>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="primary" onClick={onHide}>
                    OK
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
