"use client";
import React, { useEffect, useState } from "react";
import { Button, Alert } from "react-bootstrap";
import ListeAssurance from "./ListeAssurance";
import AjouterAssurance from "./AjouterAssurance";
import ModifierAssurance from "./ModifierAssurance";
import { Assurance } from "@/types/assurance";
import { logFetchIssue } from "@/lib/clientFetchLog";

export default function AssurancePage() {
    const [assurances, setAssurances] = useState<Assurance[]>([]);
    const [showAdd, setShowAdd] = useState(false);
    const [showEdit, setShowEdit] = useState(false);
    const [selected, setSelected] = useState<Assurance | null>(null);
    const [defautLoading, setDefautLoading] = useState(false);
    const [defautMessage, setDefautMessage] = useState<string | null>(null);

    const charger = () =>
        fetch("/api/assurances")
            .then(async (res) => {
                if (!res.ok) {
                    logFetchIssue(res.status, "Erreur lors du chargement des assurances");
                    return [];
                }
                return res.json();
            })
            .then((data) => setAssurances(Array.isArray(data) ? data : []))
            .catch(() => setAssurances([]));

    useEffect(() => {
        charger();
    }, []);

    const handleDefaut = async () => {
        if (!confirm("Créer les assurances standard manquantes et compléter leurs tarifs à partir du catalogue des actes ?")) return;
        setDefautLoading(true);
        setDefautMessage(null);
        try {
            const res = await fetch("/api/assurances/defaut", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur serveur");
            const nbCreees = data.assurancesCreees?.length || 0;
            setDefautMessage(
                nbCreees + (data.tarifsCrees || 0) > 0
                    ? `Paramétrage appliqué : ${nbCreees} assurance(s) créée(s), ${data.tarifsCrees || 0} tarif(s) initialisé(s).`
                    : "Aucune modification : le paramétrage par défaut est déjà en place."
            );
            await charger();
        } catch (e: any) {
            setDefautMessage(e.message || "Erreur lors du paramétrage par défaut");
        } finally {
            setDefautLoading(false);
        }
    };

    const handleAdd = (a: Assurance) => {
        setAssurances((prev) => [...prev, a]);
        setShowAdd(false);
    };
    const handleEdit = (a: Assurance) => {
        setAssurances((prev) => prev.map((x) => (x._id === a._id ? a : x)));
        setShowEdit(false);
    };
    const handleEditClick = (a: Assurance) => {
        setSelected(a);
        setShowEdit(true);
    };

    return (

        <div className="container py-4">
            <h2>Liste des Assurances</h2>
            <div className="d-flex gap-2 mb-3">
                <Button variant="success" onClick={() => setShowAdd(true)}>
                    Ajouter une assurance
                </Button>
                <Button variant="info" onClick={handleDefaut} disabled={defautLoading}>
                    {defautLoading ? "Application..." : "Paramétrage par défaut"}
                </Button>
            </div>
            {defautMessage && <Alert variant="info">{defautMessage}</Alert>}
            <ListeAssurance assurances={assurances} onEdit={handleEditClick} />
            <AjouterAssurance show={showAdd} onHide={() => setShowAdd(false)} onAdd={handleAdd} />
            <ModifierAssurance show={showEdit} onHide={() => setShowEdit(false)} assurance={selected} onSave={handleEdit} />
        </div>
    );
}
