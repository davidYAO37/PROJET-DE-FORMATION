"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button, Form, Table } from "react-bootstrap";
import { matchesSearch } from "@/lib/searchText";
import { dedoublonnerParId } from "@/lib/dedoublonner";

type Prescripteur = { _id: string; nom: string; prenoms?: string; specialite?: string; telephone?: string; actif: boolean };
const initialForm = { nom: "", prenoms: "", specialite: "", telephone: "", actif: true };

export default function PrescripteursPage() {
    const [prescripteurs, setPrescripteurs] = useState<Prescripteur[]>([]);
    const [form, setForm] = useState(initialForm);
    const [editId, setEditId] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [recherche, setRecherche] = useState("");
    const [filtreStatut, setFiltreStatut] = useState<"tous" | "actifs" | "inactifs">("tous");
    const charger = async () => {
        const data = await fetch("/api/prescripteurs").then(r => r.json());
        setPrescripteurs(Array.isArray(data) ? dedoublonnerParId(data) : []);
    };
    useEffect(() => { charger(); }, []);

    const prescripteursFiltres = useMemo(() => prescripteurs.filter(p =>
        (filtreStatut === "tous" || (filtreStatut === "actifs") === p.actif) &&
        matchesSearch(recherche, p.nom, p.prenoms, p.specialite, p.telephone)
    ), [prescripteurs, recherche, filtreStatut]);

    const enregistrer = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);
        const res = await fetch("/api/prescripteurs", {
            method: editId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...form, id: editId }),
        });
        if (res.ok) {
            setForm(initialForm);
            setEditId(null);
            await charger();
        } else alert((await res.json()).error || "Erreur lors de l'enregistrement");
        setLoading(false);
    };

    return <div className="container py-4">
        <h2 className="mb-1">Prescripteurs externes</h2>
        <p className="text-muted">Médecins d'autres structures qui envoient des examens ou des radios à exécuter. Ils sont identifiés sur les documents et ne sont pas payés.</p>
        <Form onSubmit={enregistrer} className="card card-body mb-4">
            <div className="row g-3 align-items-end">
                <Form.Group className="col-md-3"><Form.Label>Nom</Form.Label><Form.Control required value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-3"><Form.Label>Prénoms</Form.Label><Form.Control value={form.prenoms} onChange={e => setForm({ ...form, prenoms: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-2"><Form.Label>Spécialité</Form.Label><Form.Control value={form.specialite} onChange={e => setForm({ ...form, specialite: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-2"><Form.Label>Téléphone</Form.Label><Form.Control value={form.telephone} onChange={e => setForm({ ...form, telephone: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-1"><Form.Check label="Actif" checked={form.actif} onChange={e => setForm({ ...form, actif: e.target.checked })} /></Form.Group>
                <div className="col-md-1"><Button type="submit" disabled={loading}>{editId ? "Modifier" : "Ajouter"}</Button></div>
                {editId && <div className="col-md-1"><Button variant="outline-secondary" onClick={() => { setEditId(null); setForm(initialForm); }}>Annuler</Button></div>}
            </div>
        </Form>
        <div className="row g-2 mb-2">
            <div className="col-md-6"><Form.Control placeholder="Rechercher (nom, prénoms, spécialité, téléphone)..." value={recherche} onChange={e => setRecherche(e.target.value)} /></div>
            <div className="col-md-3"><Form.Select value={filtreStatut} onChange={e => setFiltreStatut(e.target.value as typeof filtreStatut)}><option value="tous">Tous les statuts</option><option value="actifs">Actifs</option><option value="inactifs">Inactifs</option></Form.Select></div>
        </div>
        <Table bordered hover responsive><thead><tr><th>Nom</th><th>Prénoms</th><th>Spécialité</th><th>Téléphone</th><th>Statut</th><th>Action</th></tr></thead><tbody>
            {prescripteursFiltres.map(p => <tr key={p._id}><td>{p.nom}</td><td>{p.prenoms}</td><td>{p.specialite}</td><td>{p.telephone}</td><td>{p.actif ? "Actif" : "Inactif"}</td><td><Button size="sm" variant="outline-primary" onClick={() => { setEditId(p._id); setForm({ nom: p.nom, prenoms: p.prenoms || "", specialite: p.specialite || "", telephone: p.telephone || "", actif: p.actif }); }}>Modifier</Button></td></tr>)}
            {prescripteursFiltres.length === 0 && <tr><td colSpan={6} className="text-center text-muted">Aucun prescripteur externe</td></tr>}
        </tbody></Table>
    </div>;
}
