"use client";

import { useEffect, useState } from "react";
import { Button, Alert } from "react-bootstrap";
import ModifieTypeActe from "./ModifieTypeActe";
import ListeTypeActe from "./ListeTypeActe";
import AjoutTypeActe from "./AjouteTypeActe";
import AffectationActes from "./AffectationActes";
import GestionActesType from "./GestionActesType";
export default function PageTypeActe() {
    const [data, setData] = useState<any[]>([]);
    const [selected, setSelected] = useState<any | null>(null);
    const [showEdit, setShowEdit] = useState(false);
    const [defautEnCours, setDefautEnCours] = useState(false);
    const [typeEnGestion, setTypeEnGestion] = useState<any | null>(null);
    const [showGestion, setShowGestion] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "danger"; texte: string } | null>(null);

    const fetchData = async () => {
        const res = await fetch("/api/typeacte");
        const result = await res.json();
        setData(result);
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleAdd = async (formData: any) => {
        await fetch("/api/typeacte", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });
        fetchData();
    };

    const handleEdit = async (formData: any) => {
        await fetch(`/api/typeacte/${formData._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });
        fetchData();
    };

    const handleDelete = async (id: string) => {
        await fetch(`/api/typeacte/${id}`, { method: "DELETE" });
        fetchData();
    };

    const handleParametrageDefaut = async () => {
        setDefautEnCours(true);
        setMessage(null);
        try {
            const res = await fetch("/api/typeacte/defaut", { method: "POST" });
            const result = await res.json();
            if (!res.ok) throw new Error(result?.error || "Erreur serveur");
            const nbCrees = result.typesCrees?.length || 0;
            const nbModifies = result.typesModifies || 0;
            setMessage({
                type: "success",
                texte: (nbCrees + nbModifies) > 0
                    ? `Paramétrage appliqué : ${nbCrees} type(s) créé(s), ${nbModifies} type(s) mis à jour, ${result.actesModifies || 0} acte(s) rattaché(s).`
                    : "Aucun type mis à jour : le paramétrage par défaut est déjà en place.",
            });
            await fetchData();
        } catch (e: any) {
            setMessage({ type: "danger", texte: e?.message || "Erreur lors du paramétrage par défaut" });
        } finally {
            setDefautEnCours(false);
        }
    };

    const handleAssign = async (typeActeId: string, actesInclus: string[]) => {
        const res = await fetch(`/api/typeacte/${typeActeId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ActesInclus: actesInclus }),
        });
        if (!res.ok) {
            const result = await res.json().catch(() => null);
            throw new Error(result?.error || "Erreur lors de l'affectation");
        }
        await fetchData();
    };

    const handleSaveGestion = async (typeActeId: string, actesInclus: string[], actesExclus: string[]) => {
        const res = await fetch(`/api/typeacte/${typeActeId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ActesInclus: actesInclus, ActesExclus: actesExclus }),
        });
        if (!res.ok) {
            const result = await res.json().catch(() => null);
            throw new Error(result?.error || "Erreur lors de l'enregistrement");
        }
        await fetchData();
    };

    return (
        <div className="container mt-4">
            <h3>Gestion des Types d’actes</h3>
            {message && <Alert variant={message.type} className="py-2">{message.texte}</Alert>}
            <div className="d-flex gap-2">
                <AjoutTypeActe onSave={handleAdd} />
                <Button variant="outline-primary" onClick={handleParametrageDefaut} disabled={defautEnCours}>
                    {defautEnCours ? "Paramétrage..." : "Paramétrage par défaut"}
                </Button>
            </div>
            <ListeTypeActe
                data={data}
                onEdit={(item) => { setSelected(item); setShowEdit(true); }}
                onDelete={handleDelete}
                onGererActes={(item) => { setTypeEnGestion(item); setShowGestion(true); }}
            />
            <GestionActesType
                show={showGestion}
                type={typeEnGestion}
                onHide={() => setShowGestion(false)}
                onSave={handleSaveGestion}
            />
            <ModifieTypeActe
                show={showEdit}
                onHide={() => setShowEdit(false)}
                data={selected}
                onSave={handleEdit}
            />
            <AffectationActes types={data} onAssign={handleAssign} />
        </div>
    );
}
