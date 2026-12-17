"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { useEntreprise } from "@/hooks/useEntreprise";
import { useRouter } from "next/navigation";
import { matchesSearch } from "@/lib/searchText";

type Apporteur = { _id: string; nom: string; telephone?: string; adresse?: string; typeApporteur?: string; notes?: string; taux: number; actif: boolean };
const initialForm = { nom: "", telephone: "", adresse: "", typeApporteur: "", notes: "", taux: 0, actif: true };

export default function ApporteursPage() {
    const { entreprise, loading: loadingEntreprise } = useEntreprise();
    const apporteurActif = !!entreprise?.travailleAvecApporteur;
    const router = useRouter();
    const [apporteurs, setApporteurs] = useState<Apporteur[]>([]);
    const [form, setForm] = useState(initialForm);
    const [editId, setEditId] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [recherche, setRecherche] = useState("");
    const [filtreStatut, setFiltreStatut] = useState<"tous" | "actifs" | "inactifs">("tous");
    const charger = async () => {
        if (!apporteurActif) return;
        setApporteurs(await fetch("/api/apporteurs").then(r => r.json()));
    };
    useEffect(() => { charger(); }, [apporteurActif]);

    const apporteursFiltres = useMemo(() => apporteurs.filter(a =>
        (filtreStatut === "tous" || (filtreStatut === "actifs") === a.actif) &&
        matchesSearch(recherche, a.nom, a.telephone, a.adresse, a.typeApporteur)
    ), [apporteurs, recherche, filtreStatut]);

    const enregistrer = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);
        const res = await fetch("/api/apporteurs", {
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

    if (loadingEntreprise) return <div className="container py-4"><p>Chargement...</p></div>;
    if (!apporteurActif) return <div className="container py-4">
        <h2 className="mb-4">Gestion des apporteurs</h2>
        <Alert variant="warning">
            Cette entreprise ne travaille pas avec des apporteurs. Activez l'option dans les paramètres de l'entreprise.
        </Alert>
        <Button variant="link" onClick={() => router.push('/dashboard/parametres/entreprise')}>Modifier les paramètres de l'entreprise</Button>
    </div>;

    return <div className="container py-4">
        <h2 className="mb-4">Gestion des apporteurs</h2>
        <Form onSubmit={enregistrer} className="card card-body mb-4">
            <div className="row g-3 align-items-end">
                <Form.Group className="col-md-4"><Form.Label>Nom</Form.Label><Form.Control required value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-3"><Form.Label>Téléphone</Form.Label><Form.Control value={form.telephone} onChange={e => setForm({ ...form, telephone: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-3"><Form.Label>Type</Form.Label><Form.Select value={form.typeApporteur} onChange={e => setForm({ ...form, typeApporteur: e.target.value })}><option value="">—</option><option value="Médecin">Médecin</option><option value="Structure">Structure / clinique</option><option value="Personnel">Personnel</option><option value="Autre">Autre</option></Form.Select></Form.Group>
                <Form.Group className="col-md-2"><Form.Label>Taux (%)</Form.Label><Form.Control required type="number" min={0} max={100} step="0.01" value={form.taux} onChange={e => setForm({ ...form, taux: Number(e.target.value) })} /></Form.Group>
                <Form.Group className="col-md-5"><Form.Label>Adresse</Form.Label><Form.Control value={form.adresse} onChange={e => setForm({ ...form, adresse: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-5"><Form.Label>Notes</Form.Label><Form.Control value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-1"><Form.Check label="Actif" checked={form.actif} onChange={e => setForm({ ...form, actif: e.target.checked })} /></Form.Group>
                <div className="col-md-1"><Button type="submit" disabled={loading}>{editId ? "Modifier" : "Ajouter"}</Button></div>
                {editId && <div className="col-md-1"><Button variant="outline-secondary" onClick={() => { setEditId(null); setForm(initialForm); }}>Annuler</Button></div>}
            </div>
        </Form>
        <div className="row g-2 mb-2">
            <div className="col-md-6"><Form.Control placeholder="Rechercher (nom, téléphone, adresse, type)..." value={recherche} onChange={e => setRecherche(e.target.value)} /></div>
            <div className="col-md-3"><Form.Select value={filtreStatut} onChange={e => setFiltreStatut(e.target.value as typeof filtreStatut)}><option value="tous">Tous les statuts</option><option value="actifs">Actifs</option><option value="inactifs">Inactifs</option></Form.Select></div>
        </div>
        <Table bordered hover responsive><thead><tr><th>Nom</th><th>Type</th><th>Téléphone</th><th>Adresse</th><th>Taux</th><th>Statut</th><th>Action</th></tr></thead><tbody>
            {apporteursFiltres.map(a => <tr key={a._id}><td>{a.nom}</td><td>{a.typeApporteur}</td><td>{a.telephone}</td><td>{a.adresse}</td><td>{a.taux}%</td><td>{a.actif ? "Actif" : "Inactif"}</td><td><Button size="sm" variant="outline-primary" onClick={() => { setEditId(a._id); setForm({ nom: a.nom, telephone: a.telephone || "", adresse: a.adresse || "", typeApporteur: a.typeApporteur || "", notes: a.notes || "", taux: a.taux, actif: a.actif }); }}>Modifier</Button></td></tr>)}
            {apporteursFiltres.length === 0 && <tr><td colSpan={7} className="text-center text-muted">Aucun apporteur</td></tr>}
        </tbody></Table>
    </div>;
}
