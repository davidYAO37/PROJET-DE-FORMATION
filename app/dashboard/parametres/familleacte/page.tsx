"use client";

import { useEffect, useState } from "react";
import { Row, Col, Button, Modal, Alert, Form, Table, Collapse } from "react-bootstrap";
import AjouteFamilleActe from "./AjouterFamilleActe";
import ListeFamilleActe from "./ListeFamilleActe";
import ModifierFamilleActe from "./ModifierFamilleActe";
import TablePrestation from "./TablePrestation";

export default function PageTypeActe() {
    const [data, setData] = useState<any[]>([]);
    const [selected, setSelected] = useState<any | null>(null);
    const [selectedFamilleId, setSelectedFamilleId] = useState<string | null>(null);
    const [showEdit, setShowEdit] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "danger"; texte: string } | null>(null);
    const [defautEnCours, setDefautEnCours] = useState(false);
    const [apercu, setApercu] = useState<any | null>(null);
    const [reclasser, setReclasser] = useState(true);
    const [voirDeplacements, setVoirDeplacements] = useState(false);
    const [clePrestations, setClePrestations] = useState(0);

    const fetchData = async () => {
        const res = await fetch("/api/familleacte");
        const result = await res.json();
        setData(result);
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleAdd = async (formData: any) => {
        await fetch("/api/familleacte", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });
        fetchData();
    };

    const handleEdit = async (formData: any) => {
        await fetch(`/api/familleacte/${formData._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });
        fetchData();
    };

    const handleDelete = async (id: string) => {
        // Vérifier si la famille a des actes associés
        try {
            const actesRes = await fetch("/api/actes");
            const actes = await actesRes.json();
            const actesAssocies = actes.filter((a: any) => a.IDFAMILLE_ACTE_BIOLOGIE === id);
            
            if (actesAssocies.length > 0) {
                alert(`Impossible de supprimer cette famille car elle contient ${actesAssocies.length} acte(s) associé(s). Veuillez d'abord retirer les actes de cette famille.`);
                return;
            }

            if (!window.confirm("Voulez-vous vraiment supprimer cette famille d'actes ?")) {
                return;
            }

            await fetch(`/api/familleacte/${id}`, { method: "DELETE" });
            fetchData();
            alert("Famille d'actes supprimée avec succès");
        } catch (err) {
            console.error("Erreur lors de la suppression", err);
            alert("Erreur lors de la suppression de la famille d'actes");
        }
    };

    const chargerApercu = async (avecReclassement: boolean) => {
        setDefautEnCours(true);
        setMessage(null);
        try {
            const res = await fetch("/api/familleacte/defaut", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ apercu: true, reclasser: avecReclassement }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result?.error || "Erreur serveur");
            setApercu(result);
            setVoirDeplacements(false);
        } catch (e: any) {
            setMessage({ type: "danger", texte: e?.message || "Erreur lors du calcul de l'aperçu" });
        } finally {
            setDefautEnCours(false);
        }
    };

    const appliquerDefaut = async () => {
        setDefautEnCours(true);
        setMessage(null);
        try {
            const res = await fetch("/api/familleacte/defaut", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reclasser }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result?.error || "Erreur serveur");
            setApercu(null);
            setMessage({
                type: "success",
                texte: `Paramétrage appliqué : ${result.famillesCreees || 0} famille(s) créée(s), ${result.famillesRenommees || 0} renommée(s), ${result.actesModifies || 0} acte(s) rattaché(s).`,
            });
            await fetchData();
            setClePrestations((c) => c + 1);
        } catch (e: any) {
            setMessage({ type: "danger", texte: e?.message || "Erreur lors du paramétrage par défaut" });
        } finally {
            setDefautEnCours(false);
        }
    };

    const deplacements = (apercu?.affectations || []).filter((a: any) => a.type === "deplacement");

    return (
        <div className="container-fluid mt-4">
            <h3>Gestion des Famille d'actes</h3>
            {message && <Alert variant={message.type} className="py-2">{message.texte}</Alert>}
            <Row>
                <Col md={4}>
                    <div className="d-flex gap-2">
                        <AjouteFamilleActe onSave={handleAdd} />
                        <Button variant="outline-primary" onClick={() => chargerApercu(reclasser)} disabled={defautEnCours}>
                            {defautEnCours ? "Paramétrage..." : "Paramétrage par défaut"}
                        </Button>
                    </div>
                    <ListeFamilleActe
                        data={data}
                        onEdit={(item) => { setSelected(item); setShowEdit(true); }}
                        onDelete={handleDelete}
                        onSelect={(item) => setSelectedFamilleId(item._id)}
                        selectedId={selectedFamilleId}
                    />
                </Col>
                <Col md={8}>
                    <TablePrestation key={clePrestations} familleId={selectedFamilleId} />
                </Col>
            </Row>
            <Modal show={!!apercu} onHide={() => setApercu(null)} size="lg" backdrop="static" keyboard={false}>
                <Modal.Header closeButton>
                    <Modal.Title>Paramétrage par défaut des familles</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {apercu && (
                        <>
                            <p className="mb-2">
                                {apercu.actesB} acte(s) biologique(s) analysé(s), {apercu.affectations.length} à rattacher.
                            </p>
                            {apercu.aCreer.length > 0 && (
                                <>
                                    <h6>Familles à créer ({apercu.aCreer.length})</h6>
                                    <ul>{apercu.aCreer.map((d: string) => <li key={d}>{d}</li>)}</ul>
                                </>
                            )}
                            {apercu.aRenommer.length > 0 && (
                                <>
                                    <h6>Familles à renommer ({apercu.aRenommer.length})</h6>
                                    <ul>{apercu.aRenommer.map((r: any) => <li key={r._id}>{r.avant} → {r.apres}</li>)}</ul>
                                </>
                            )}
                            <h6>Répartition par famille</h6>
                            <Table striped bordered size="sm">
                                <thead>
                                    <tr><th>Famille</th><th>Ajoutés</th><th>Déplacés</th><th>Total</th></tr>
                                </thead>
                                <tbody>
                                    {apercu.parFamille.map((f: any) => (
                                        <tr key={f.famille}>
                                            <td>{f.famille}</td>
                                            <td>{f.ajoutes}</td>
                                            <td>{f.deplaces}</td>
                                            <td>{f.total}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                            {deplacements.length > 0 && (
                                <>
                                    <Button variant="link" className="p-0" onClick={() => setVoirDeplacements((v) => !v)}>
                                        {voirDeplacements ? "Masquer" : "Voir"} les déplacements ({deplacements.length})
                                    </Button>
                                    <Collapse in={voirDeplacements}>
                                        <ul className="mt-2">
                                            {deplacements.map((a: any) => (
                                                <li key={a.acteId}>{a.designation} : {a.familleActuelle} → {a.familleCible}</li>
                                            ))}
                                        </ul>
                                    </Collapse>
                                </>
                            )}
                            {apercu.nonClasses.length > 0 && (
                                <>
                                    <h6>Actes sans famille reconnue ({apercu.nonClasses.length})</h6>
                                    <ul>{apercu.nonClasses.map((d: string) => <li key={d}>{d}</li>)}</ul>
                                </>
                            )}
                            <Form.Check
                                className="mt-3"
                                label="Reclasser aussi les actes rattachés à une autre famille standard"
                                checked={reclasser}
                                onChange={(e) => {
                                    setReclasser(e.target.checked);
                                    chargerApercu(e.target.checked);
                                }}
                            />
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setApercu(null)}>Annuler</Button>
                    <Button variant="success" onClick={appliquerDefaut} disabled={defautEnCours}>
                        {defautEnCours ? "Application..." : "Appliquer"}
                    </Button>
                </Modal.Footer>
            </Modal>
            <ModifierFamilleActe
                show={showEdit}
                onHide={() => setShowEdit(false)}
                data={selected}
                onSave={handleEdit}
            />
        </div>
    );
}
