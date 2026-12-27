"use client";
import { useEffect, useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { FaPills, FaProcedures, FaUserMd, FaPlus } from "react-icons/fa";

export type PassageEnCoursInfo = {
    CodePrestation: string;
    consultationId?: string;
    designation?: string;
    medecin?: string;
    heure?: string;
    date?: string;
    source: "hospitalisation" | "jour";
    facturee?: boolean;
};

const MOTIF_MIN = 5;
const MOTIF_MAX = 200;

type PassageEnCoursModalProps = {
    passage: PassageEnCoursInfo | null;
    onHide: () => void;
    onExamen: (code: string) => void;
    onOrdonnance: (code: string) => void;
    onServicePatient: () => void;
    onNouveauNumero: (motif: string) => void;
};

export default function PassageEnCoursModal({
    passage,
    onHide,
    onExamen,
    onOrdonnance,
    onServicePatient,
    onNouveauNumero,
}: PassageEnCoursModalProps) {
    const [motif, setMotif] = useState("");
    const [afficherMotif, setAfficherMotif] = useState(false);

    useEffect(() => {
        if (!passage) { setMotif(""); setAfficherMotif(false); }
    }, [passage]);

    const fermer = () => {
        setMotif("");
        setAfficherMotif(false);
        onHide();
    };

    const motifValide = motif.trim().length >= MOTIF_MIN && motif.trim().length <= MOTIF_MAX;

    return (
        <Modal show={!!passage} onHide={fermer} centered backdrop="static" keyboard={false}>
            <Modal.Header closeButton className="bg-warning">
                <Modal.Title>Passage en cours</Modal.Title>
            </Modal.Header>
            <Modal.Body className="text-center py-4">
                <p className="mb-2">
                    {passage?.source === "hospitalisation"
                        ? "Ce patient est hospitalisé."
                        : "Ce patient a déjà un passage en cours aujourd'hui."}
                </p>
                <div className="small text-muted">N° Prestation</div>
                <div className="display-6 fw-bold text-primary">{passage?.CodePrestation}</div>
                <div className="mt-2 small">
                    {passage?.designation && <div>{passage.designation}</div>}
                    {passage?.heure && <div>Heure : {passage.heure}</div>}
                    {passage?.medecin && <div>Prescripteur : {passage.medecin}</div>}
                </div>

                <div className="d-flex gap-2 justify-content-center mt-4 flex-wrap">
                    <Button
                        variant="info"
                        className="text-white d-inline-flex align-items-center gap-2"
                        onClick={() => passage && onExamen(passage.CodePrestation)}
                    >
                        <FaProcedures /> Examen / Hospitalisation sur N° {passage?.CodePrestation}
                    </Button>
                    <Button
                        variant="success"
                        className="d-inline-flex align-items-center gap-2"
                        onClick={() => passage && onOrdonnance(passage.CodePrestation)}
                    >
                        <FaPills /> Ordonnance sur N° {passage?.CodePrestation}
                    </Button>
                    <Button
                        variant="primary"
                        className="d-inline-flex align-items-center gap-2"
                        onClick={onServicePatient}
                    >
                        <FaUserMd /> Service Patient
                    </Button>
                </div>

                <hr />
                {!afficherMotif ? (
                    <Button variant="outline-danger" size="sm" onClick={() => setAfficherMotif(true)}>
                        <FaPlus className="me-1" /> Nouveau N°
                    </Button>
                ) : (
                    <div className="text-start">
                        <Form.Label className="fw-semibold">
                            Motif du nouveau N° (obligatoire, {MOTIF_MIN} caractères min)
                        </Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={2}
                            maxLength={MOTIF_MAX}
                            value={motif}
                            onChange={(e) => setMotif(e.target.value)}
                            placeholder="Ex. : nouveau motif de visite indépendant du passage en cours"
                        />
                        <div className="d-flex gap-2 mt-2">
                            <Button
                                variant="danger"
                                size="sm"
                                disabled={!motifValide}
                                onClick={() => onNouveauNumero(motif.trim())}
                            >
                                Créer un nouveau N°
                            </Button>
                            <Button
                                variant="outline-secondary"
                                size="sm"
                                onClick={() => { setAfficherMotif(false); setMotif(""); }}
                            >
                                Annuler
                            </Button>
                        </div>
                    </div>
                )}
            </Modal.Body>
        </Modal>
    );
}
