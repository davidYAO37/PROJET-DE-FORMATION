"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal, Button, Table, Form, Badge, Alert } from "react-bootstrap";
import { matchesSearch } from "@/lib/searchText";
import { acteAppartientAuType } from "@/lib/typeActe";

type TypeActeItem = {
    _id: string;
    Designation: string;
    LettresCles?: string[];
    ActesInclus?: string[];
    ActesExclus?: string[];
};

type ActeItem = {
    _id: string;
    designationacte: string;
    lettreCle?: string;
};

interface Props {
    show: boolean;
    type: TypeActeItem | null;
    onHide: () => void;
    onSave: (typeActeId: string, actesInclus: string[], actesExclus: string[]) => Promise<void> | void;
}

export default function GestionActesType({ show, type, onHide, onSave }: Props) {
    const [actes, setActes] = useState<ActeItem[]>([]);
    const [chargement, setChargement] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    const [recherche, setRecherche] = useState("");
    const [showAjout, setShowAjout] = useState(false);
    const [actesInclus, setActesInclus] = useState<string[]>([]);
    const [actesExclus, setActesExclus] = useState<string[]>([]);
    const [sauvegarde, setSauvegarde] = useState(false);

    useEffect(() => {
        if (!show) return;
        setErreur(null);
        setRecherche("");
        setShowAjout(false);
        setActesInclus(type?.ActesInclus || []);
        setActesExclus(type?.ActesExclus || []);
        if (actes.length === 0) {
            setChargement(true);
            fetch("/api/actesclinique?limit=5000")
                .then((r) => r.json())
                .then((payload) => setActes(Array.isArray(payload?.data) ? payload.data : []))
                .catch(() => setActes([]))
                .finally(() => setChargement(false));
        }
    }, [show, type]);

    const filtre = useMemo(() => ({
        LettresCles: type?.LettresCles || [],
        ActesInclus: actesInclus,
        ActesExclus: actesExclus,
    }), [type, actesInclus, actesExclus]);

    const estMembre = (a: ActeItem) =>
        acteAppartientAuType({ _id: a._id, lettreCle: a.lettreCle }, filtre);

    const actesDuType = useMemo(
        () => actes.filter(estMembre).sort((x, y) => (x.designationacte || "").localeCompare(y.designationacte || "")),
        [actes, filtre]
    );

    const candidats = useMemo(() => {
        return actes
            .filter((a) => !estMembre(a) && (!recherche.trim() || matchesSearch(recherche, a.designationacte, a.lettreCle)))
            .slice(0, 30);
    }, [actes, recherche, filtre]);

    const retirer = (acte: ActeItem) => {
        const id = String(acte._id);
        if (actesInclus.includes(id)) {
            setActesInclus((prev) => prev.filter((x) => x !== id));
        } else {
            setActesExclus((prev) => (prev.includes(id) ? prev : [...prev, id]));
        }
    };

    const ajouter = (acte: ActeItem) => {
        const id = String(acte._id);
        setActesExclus((prev) => prev.filter((x) => x !== id));
        setActesInclus((prev) => (prev.includes(id) ? prev : [...prev, id]));
    };

    const enregistrer = async () => {
        if (!type) return;
        setSauvegarde(true);
        setErreur(null);
        try {
            await onSave(type._id, actesInclus, actesExclus);
            onHide();
        } catch (e: any) {
            setErreur(e?.message || "Erreur lors de l'enregistrement");
        } finally {
            setSauvegarde(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} size="lg" centered>
            <Modal.Header closeButton>
                <Modal.Title>
                    Actes du type : {type?.Designation}{" "}
                    <Badge bg="secondary">{actesDuType.length}</Badge>
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {erreur && <Alert variant="danger" className="py-2">{erreur}</Alert>}
                <p className="text-muted mb-2" style={{ fontSize: "0.85rem" }}>
                    Seuls les actes de ce type sont listés (lettre clé rattachée ou ajout manuel).
                    Retirer un acte ne l'enlève pas des autres types.
                </p>
                <Button variant="success" className="mb-3" onClick={() => setShowAjout((value) => !value)}>
                    {showAjout ? "Masquer les actes disponibles" : "Ajouter d’autres actes"}
                </Button>
                {showAjout && <>
                <Form.Label>Actes disponibles à ajouter</Form.Label>
                <Form.Control
                    size="sm"
                    className="mb-2"
                    placeholder="Rechercher un acte à ajouter au type..."
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                />
                {candidats.length > 0 && (
                    <Table bordered size="sm" className="mb-3">
                        <tbody>
                            {candidats.map((a) => (
                                <tr key={a._id}>
                                    <td>{a.designationacte}</td>
                                    <td style={{ width: 90 }}>{a.lettreCle || "—"}</td>
                                    <td style={{ width: 110 }} className="text-center">
                                        <Button variant="success" size="sm" onClick={() => ajouter(a)}>
                                            Ajouter
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                )}
                {candidats.length === 0 && (
                    <p className="text-muted">{chargement ? "Chargement..." : "Aucun autre acte disponible pour cette recherche."}</p>
                )}
                <p className="text-muted small">30 résultats maximum. Affinez la recherche si nécessaire, puis cliquez sur Enregistrer pour valider les ajouts.</p>
                </>}
                <div style={{ maxHeight: 380, overflowY: "auto" }}>
                    <Table bordered hover size="sm">
                        <thead>
                            <tr>
                                <th>Désignation</th>
                                <th style={{ width: 90 }}>Lettre clé</th>
                                <th style={{ width: 110 }}></th>
                            </tr>
                        </thead>
                        <tbody>
                            {actesDuType.map((a) => (
                                <tr key={a._id}>
                                    <td>
                                        {a.designationacte}
                                        {actesInclus.includes(String(a._id)) && (
                                            <Badge bg="info" className="ms-2">manuel</Badge>
                                        )}
                                    </td>
                                    <td>{a.lettreCle || "—"}</td>
                                    <td className="text-center">
                                        <Button variant="outline-danger" size="sm" onClick={() => retirer(a)}>
                                            Retirer
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                            {actesDuType.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="text-center text-muted">
                                        {chargement ? "Chargement..." : "Aucun acte associé à ce type"}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </Table>
                </div>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onHide}>Annuler</Button>
                <Button variant="primary" onClick={enregistrer} disabled={sauvegarde}>
                    {sauvegarde ? "Enregistrement..." : "Enregistrer"}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
