"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, Form, Spinner, Table } from "react-bootstrap";
import { useAuthUser } from "@/hooks/useAuthUser";

type TypeItem = "Consultation" | "Facturation" | "ExamenHospitalisation";

interface ItemASolder {
    id: string;
    type: TypeItem;
    date: string | null;
    code: string;
    patient: string;
    designation: string;
    montantRestant: number;
    statut: string;
}

interface TraceNettoyage {
    _id: string;
    DateNettoyage?: string;
    NettoyePar?: string;
    Motif?: string;
    typeFacture?: TypeItem;
    CodePrestation?: string;
    Patient?: string;
    Designation?: string;
    RestapayerAvant?: number;
    restaure?: boolean;
    RestaureLe?: string;
    RestaurePar?: string;
}

const LIBELLE_TYPE: Record<TypeItem, string> = {
    Consultation: "Consultation",
    Facturation: "Facturation",
    ExamenHospitalisation: "Hospit./Examen",
};

const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "-");

export default function NettoyageFacturesPage() {
    const { user, loading: authLoading } = useAuthUser();
    const [items, setItems] = useState<ItemASolder[]>([]);
    const [historique, setHistorique] = useState<TraceNettoyage[]>([]);
    const [selection, setSelection] = useState<Set<string>>(new Set());
    const [motif, setMotif] = useState("");
    const [loading, setLoading] = useState(true);
    const [enCours, setEnCours] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "danger" | "info"; text: string } | null>(null);
    const [recherche, setRecherche] = useState("");

    const charger = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/nettoyage/factures", { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Erreur de chargement");
            setItems(data.items || []);
            setHistorique(data.historique || []);
            setSelection(new Set());
        } catch (e: any) {
            setMessage({ type: "danger", text: e?.message || "Erreur de chargement" });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { if (user?.type === "admin") charger(); }, [user, charger]);

    const itemsFiltres = useMemo(() => {
        const q = recherche.trim().toLowerCase();
        if (!q) return items;
        return items.filter((i) =>
            `${i.code} ${i.patient} ${i.designation} ${i.statut}`.toLowerCase().includes(q)
        );
    }, [items, recherche]);

    const cle = (i: ItemASolder) => `${i.type}:${i.id}`;
    const toutCoche = itemsFiltres.length > 0 && itemsFiltres.every((i) => selection.has(cle(i)));

    const toggleTout = () => {
        const s = new Set(selection);
        if (toutCoche) itemsFiltres.forEach((i) => s.delete(cle(i)));
        else itemsFiltres.forEach((i) => s.add(cle(i)));
        setSelection(s);
    };

    const nettoyer = async () => {
        if (!selection.size) return;
        const liste = items.filter((i) => selection.has(cle(i))).map((i) => ({ type: i.type, id: i.id }));
        if (!window.confirm(
            `Retirer ${liste.length} facture(s) de la liste à solder ?\n\n` +
            `Restapayer sera mis à 0 SANS toucher à la caisse (aucun encaissement modifié).\n` +
            `L'opération est tracée dans l'historique et reste réversible.`
        )) return;
        setEnCours(true);
        setMessage(null);
        try {
            const res = await fetch("/api/nettoyage/factures", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ items: liste, motif: motif.trim() }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Erreur");
            setMessage({ type: "success", text: `${data.nettoyes} facture(s) retirée(s) de la liste à solder.` });
            setMotif("");
            await charger();
        } catch (e: any) {
            setMessage({ type: "danger", text: e?.message || "Erreur" });
        } finally {
            setEnCours(false);
        }
    };

    const restaurer = async (t: TraceNettoyage) => {
        if (!window.confirm(`Restaurer le reste à payer de « ${t.Patient} » (${(t.RestapayerAvant || 0).toLocaleString()} FCFA) ?`)) return;
        setEnCours(true);
        try {
            const res = await fetch("/api/nettoyage/factures", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: t._id }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Erreur");
            setMessage({ type: "success", text: "Reste à payer restauré — la facture réapparaît dans la liste à solder." });
            await charger();
        } catch (e: any) {
            setMessage({ type: "danger", text: e?.message || "Erreur" });
        } finally {
            setEnCours(false);
        }
    };

    if (authLoading) {
        return <div className="container-fluid mt-4"><Spinner animation="border" size="sm" /> Chargement…</div>;
    }
    if (user?.type !== "admin") {
        return (
            <div className="container-fluid mt-4">
                <Alert variant="warning">Accès réservé à l'administrateur.</Alert>
            </div>
        );
    }

    return (
        <div className="container-fluid mt-3" style={{ maxWidth: 1200 }}>
            <h4 className="mb-1"><i className="bi bi-eraser-fill me-2 text-danger"></i>Nettoyage des factures à solder</h4>
            <p className="text-muted small mb-3">
                Retire de la liste « à solder » les factures déjà réglées par un autre canal.
                <strong> Aucun encaissement n'est modifié</strong> : seul le reste à payer affiché est mis à 0.
                Chaque retrait est tracé et réversible depuis l'historique.
                Pour une vraie annulation comptable (remboursement), utiliser « Liste à annuler » dans le service caisse.
            </p>

            {message && <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>{message.text}</Alert>}

            <Card className="mb-4 shadow-sm">
                <Card.Header className="d-flex flex-wrap align-items-center gap-2">
                    <strong className="me-auto">Factures à solder ({items.length})</strong>
                    <Form.Control
                        size="sm"
                        style={{ width: 240 }}
                        placeholder="Rechercher (code, patient, acte…)"
                        value={recherche}
                        onChange={(e) => setRecherche(e.target.value)}
                    />
                    <Form.Control
                        size="sm"
                        style={{ width: 260 }}
                        placeholder="Motif du nettoyage (optionnel)"
                        value={motif}
                        onChange={(e) => setMotif(e.target.value)}
                    />
                    <Button
                        size="sm"
                        variant="danger"
                        disabled={!selection.size || enCours}
                        onClick={nettoyer}
                    >
                        {enCours ? <Spinner animation="border" size="sm" /> : <i className="bi bi-eraser me-1"></i>}
                        Nettoyer la sélection ({selection.size})
                    </Button>
                    <Button size="sm" variant="outline-secondary" onClick={charger} disabled={loading}>
                        <i className="bi bi-arrow-clockwise"></i>
                    </Button>
                </Card.Header>
                <div className="table-responsive" style={{ maxHeight: "55vh", overflowY: "auto" }}>
                    <Table striped bordered hover size="sm" className="mb-0 align-middle">
                        <thead className="table-light sticky-top">
                            <tr>
                                <th style={{ width: 36 }}>
                                    <Form.Check checked={toutCoche} onChange={toggleTout} aria-label="Tout cocher" />
                                </th>
                                <th>Type</th><th>Date</th><th>Code</th><th>Patient</th>
                                <th>Désignation</th><th className="text-end">Reste à payer</th><th>Statut</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={8} className="text-center py-4"><Spinner animation="border" size="sm" /> Chargement…</td></tr>
                            ) : itemsFiltres.length === 0 ? (
                                <tr><td colSpan={8} className="text-center py-4 text-muted">Aucune facture à solder.</td></tr>
                            ) : itemsFiltres.map((i) => (
                                <tr key={cle(i)}>
                                    <td>
                                        <Form.Check
                                            checked={selection.has(cle(i))}
                                            onChange={() => {
                                                const s = new Set(selection);
                                                if (s.has(cle(i))) s.delete(cle(i)); else s.add(cle(i));
                                                setSelection(s);
                                            }}
                                            aria-label={`Sélectionner ${i.patient}`}
                                        />
                                    </td>
                                    <td><Badge bg="secondary">{LIBELLE_TYPE[i.type]}</Badge></td>
                                    <td>{fmtDate(i.date)}</td>
                                    <td className="text-danger fw-semibold">{i.code}</td>
                                    <td>{i.patient}</td>
                                    <td>{i.designation}</td>
                                    <td className="text-end fw-semibold">{i.montantRestant.toLocaleString()} FCFA</td>
                                    <td>{i.statut}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                </div>
            </Card>

            <Card className="shadow-sm">
                <Card.Header><strong>Historique des nettoyages ({historique.length})</strong></Card.Header>
                <div className="table-responsive" style={{ maxHeight: "40vh", overflowY: "auto" }}>
                    <Table striped bordered hover size="sm" className="mb-0 align-middle">
                        <thead className="table-light sticky-top">
                            <tr>
                                <th>Date</th><th>Par</th><th>Type</th><th>Code</th><th>Patient</th>
                                <th>Désignation</th><th className="text-end">Reste effacé</th><th>Motif</th><th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {historique.length === 0 ? (
                                <tr><td colSpan={9} className="text-center py-4 text-muted">Aucun nettoyage enregistré.</td></tr>
                            ) : historique.map((t) => (
                                <tr key={t._id} className={t.restaure ? "text-muted" : ""}>
                                    <td>{fmtDate(t.DateNettoyage)}</td>
                                    <td>{t.NettoyePar}</td>
                                    <td><Badge bg="secondary">{t.typeFacture ? LIBELLE_TYPE[t.typeFacture] : "-"}</Badge></td>
                                    <td>{t.CodePrestation}</td>
                                    <td>{t.Patient}</td>
                                    <td>{t.Designation}</td>
                                    <td className="text-end">{(t.RestapayerAvant || 0).toLocaleString()} FCFA</td>
                                    <td>{t.Motif || "-"}</td>
                                    <td>
                                        {t.restaure ? (
                                            <span className="small">Restauré le {fmtDate(t.RestaureLe)} par {t.RestaurePar}</span>
                                        ) : (
                                            <Button size="sm" variant="outline-warning" disabled={enCours} onClick={() => restaurer(t)}>
                                                <i className="bi bi-arrow-counterclockwise me-1"></i>Restaurer
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                </div>
            </Card>
        </div>
    );
}
