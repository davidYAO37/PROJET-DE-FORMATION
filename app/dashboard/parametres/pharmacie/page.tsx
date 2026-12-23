"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Spinner } from "react-bootstrap";

type ModePharmacie = "stock" | "simple";

export default function PageParametresPharmacie() {
    const [mode, setMode] = useState<ModePharmacie>("stock");
    const [modeInitial, setModeInitial] = useState<ModePharmacie>("stock");
    const [isAdmin, setIsAdmin] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "danger" | "info"; text: string } | null>(null);

    useEffect(() => {
        (async () => {
            try {
                const res = await fetch("/api/pharmacie/parametres", { cache: "no-store" });
                const data = await res.json();
                if (res.ok && data?.data) {
                    const m: ModePharmacie = data.data.pharmacieMode === "simple" ? "simple" : "stock";
                    setMode(m);
                    setModeInitial(m);
                    setIsAdmin(data.data.isAdmin === true);
                }
            } catch {
                setMessage({ type: "danger", text: "Impossible de charger les paramètres." });
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const handleSave = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/pharmacie/parametres", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pharmacieMode: mode }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Erreur lors de l'enregistrement");
            setModeInitial(mode);
            setMessage({ type: "success", text: "Mode de gestion enregistré." });
        } catch (e: any) {
            setMessage({ type: "danger", text: e?.message || "Erreur lors de l'enregistrement" });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="container-fluid mt-4">
                <Spinner animation="border" size="sm" /> Chargement…
            </div>
        );
    }

    return (
        <div className="container-fluid mt-4">
            <h3>Paramétrage de la pharmacie</h3>
            <Card className="shadow-sm" style={{ maxWidth: 720 }}>
                <Card.Header className="bg-light fw-semibold">Mode de gestion</Card.Header>
                <Card.Body>
                    {message && <Alert variant={message.type}>{message.text}</Alert>}

                    <Form.Check
                        type="radio"
                        id="mode-stock"
                        name="pharmacieMode"
                        className="mb-3"
                        checked={mode === "stock"}
                        onChange={() => setMode("stock")}
                        disabled={!isAdmin || saving}
                        label={
                            <>
                                <strong>Gestion avec stock</strong>
                                <div className="text-muted small">
                                    La caisse ne vend que les médicaments en stock et chaque vente
                                    payée décrémente le stock (sorties de stock automatiques).
                                </div>
                            </>
                        }
                    />
                    <Form.Check
                        type="radio"
                        id="mode-simple"
                        name="pharmacieMode"
                        checked={mode === "simple"}
                        onChange={() => setMode("simple")}
                        disabled={!isAdmin || saving}
                        label={
                            <>
                                <strong>Gestion simple</strong>
                                <div className="text-muted small">
                                    La caisse peut vendre tout médicament du catalogue ou saisi
                                    librement, sans contrôle ni mouvement de stock. Le catalogue et
                                    les écrans de stock restent disponibles mais aucune sortie n'est
                                    enregistrée à l'encaissement.
                                </div>
                            </>
                        }
                    />

                    {!isAdmin && (
                        <Alert variant="info" className="mt-3 mb-0">
                            Seul un administrateur peut modifier ce paramètre.
                        </Alert>
                    )}

                    {isAdmin && (
                        <Button
                            variant="primary"
                            className="mt-3"
                            onClick={handleSave}
                            disabled={saving || mode === modeInitial}
                        >
                            {saving ? "Enregistrement…" : "Enregistrer"}
                        </Button>
                    )}
                </Card.Body>
            </Card>
        </div>
    );
}
