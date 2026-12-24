"use client";
import { Button, Modal } from "react-bootstrap";
import { FaPills, FaProcedures } from "react-icons/fa";

type CodePrestationModalProps = {
    code: string | null;
    onHide: () => void;
    titre?: string;
    // Actions rapides avec le code généré (accueil : examen/hospit, ordonnance).
    // Affichées uniquement si fournies — les autres services restent inchangés.
    onExamen?: () => void;
    onOrdonnance?: () => void;
};

export default function CodePrestationModal({ code, onHide, titre = "Fiche enregistrée", onExamen, onOrdonnance }: CodePrestationModalProps) {
    return (
        <Modal show={!!code} onHide={onHide} centered backdrop="static" keyboard={false}>
            <Modal.Header closeButton className="bg-success text-white">
                <Modal.Title>{titre}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="text-center py-4">
                <p className="mb-2">La fiche a été enregistrée avec succès.</p>
                <div className="small text-muted">N° Prestation</div>
                <div className="display-6 fw-bold text-primary">{code}</div>

                {(onExamen || onOrdonnance) && (
                    <div className="d-flex gap-2 justify-content-center mt-4">
                        {onExamen && (
                            <Button variant="info" className="text-white d-inline-flex align-items-center gap-2" onClick={onExamen}>
                                <FaProcedures /> Examen / Hospitalisation
                            </Button>
                        )}
                        {onOrdonnance && (
                            <Button variant="success" className="d-inline-flex align-items-center gap-2" onClick={onOrdonnance}>
                                <FaPills /> Ordonnance
                            </Button>
                        )}
                    </div>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="primary" onClick={onHide}>
                    OK
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
