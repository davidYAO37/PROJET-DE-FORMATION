"use client";

import { useEffect, useMemo, useState } from "react";
import { Table, Form, Badge, Alert } from "react-bootstrap";
import { matchesSearch } from "@/lib/searchText";
import { acteAppartientAuType } from "@/lib/typeActe";

type TypeActeItem = { _id: string; Designation: string; LettresCles?: string[]; ActesInclus?: string[]; ActesExclus?: string[] };

type ActeItem = {
    _id: string;
    designationacte: string;
    lettreCle?: string;
};

type Tri = "designation" | "lettreCle" | "statut";

interface Props {
    types: TypeActeItem[];
    onAssign: (typeActeId: string, actesInclus: string[]) => Promise<void> | void;
}

export default function AffectationActes({ types, onAssign }: Props) {
    const [actes, setActes] = useState<ActeItem[]>([]);
    const [chargement, setChargement] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    const [recherche, setRecherche] = useState("");
    const [tri, setTri] = useState<Tri>("statut");
    const [triAsc, setTriAsc] = useState(true);
    const [nonTriesSeuls, setNonTriesSeuls] = useState(false);
    const [affectationEnCours, setAffectationEnCours] = useState<string | null>(null);

    useEffect(() => {
        setChargement(true);
        fetch("/api/actesclinique?limit=5000")
            .then((r) => r.json())
            .then((payload) => setActes(Array.isArray(payload?.data) ? payload.data : []))
            .catch(() => setActes([]))
            .finally(() => setChargement(false));
    }, []);

    // Premier type auquel l'acte appartient (lettre clé ou ajout manuel, hors exclusions)
    const typeDeActe = (a: ActeItem) =>
        types.find((t) => acteAppartientAuType({ _id: a._id, lettreCle: a.lettreCle }, t));

    const actesAffiches = useMemo(() => {
        let liste = actes;
        if (nonTriesSeuls) liste = liste.filter((a) => !typeDeActe(a));
        if (recherche.trim()) {
            liste = liste.filter((a) => matchesSearch(recherche, a.designationacte, a.lettreCle));
        }
        const dir = triAsc ? 1 : -1;
        return [...liste].sort((x, y) => {
            if (tri === "statut") {
                const sx = typeDeActe(x) ? 1 : 0;
                const sy = typeDeActe(y) ? 1 : 0;
                if (sx !== sy) return (sx - sy) * dir;
            }
            if (tri === "lettreCle") {
                return (x.lettreCle || "").localeCompare(y.lettreCle || "") * dir;
            }
            return (x.designationacte || "").localeCompare(y.designationacte || "") * dir;
        });
    }, [actes, recherche, tri, triAsc, nonTriesSeuls, types]);

    const nbNonTries = useMemo(() => actes.filter((a) => !typeDeActe(a)).length, [actes, types]);

    const changerTri = (colonne: Tri) => {
        if (tri === colonne) setTriAsc((v) => !v);
        else {
            setTri(colonne);
            setTriAsc(true);
        }
    };

    const fleche = (colonne: Tri) => (tri === colonne ? (triAsc ? " ▲" : " ▼") : "");

    const affecter = async (acte: ActeItem, typeActeId: string) => {
        if (!typeActeId) return;
        const type = types.find((t) => t._id === typeActeId);
        if (!type) return;
        setErreur(null);
        setAffectationEnCours(acte._id);
        try {
            const inclus = [...(type.ActesInclus || [])];
            if (!inclus.includes(String(acte._id))) inclus.push(String(acte._id));
            await onAssign(typeActeId, inclus);
        } catch (e: any) {
            setErreur(e?.message || "Erreur lors de l'affectation");
        } finally {
            setAffectationEnCours(null);
        }
    };

    return (
        <div className="mt-4">
            <h5>
                Affectation des actes aux types{" "}
                {nbNonTries > 0 && (
                    <Badge bg="warning" text="dark">{nbNonTries} acte(s) sans type</Badge>
                )}
            </h5>
            <p className="text-muted mb-2" style={{ fontSize: "0.85rem" }}>
                Les actes qui n'appartiennent à aucun type (lettre clé rattachée ou ajout manuel) sont surlignés.
                Choisissez un type dans la colonne « Affecter à » : l'acte sera ajouté directement à ce type.
            </p>
            {erreur && <Alert variant="danger" className="py-2">{erreur}</Alert>}
            <div className="d-flex gap-3 align-items-center mb-2">
                <Form.Control
                    size="sm"
                    style={{ maxWidth: 320 }}
                    placeholder="Rechercher un acte ou une lettre clé..."
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                />
                <Form.Check
                    type="checkbox"
                    label="Uniquement les actes sans type"
                    checked={nonTriesSeuls}
                    onChange={(e) => setNonTriesSeuls(e.target.checked)}
                />
            </div>
            <Table bordered hover size="sm" responsive>
                <thead>
                    <tr>
                        <th style={{ cursor: "pointer" }} onClick={() => changerTri("designation")}>
                            Désignation{fleche("designation")}
                        </th>
                        <th style={{ cursor: "pointer", width: 110 }} onClick={() => changerTri("lettreCle")}>
                            Lettre clé{fleche("lettreCle")}
                        </th>
                        <th style={{ cursor: "pointer", width: 200 }} onClick={() => changerTri("statut")}>
                            Type associé{fleche("statut")}
                        </th>
                        <th style={{ width: 220 }}>Affecter à</th>
                    </tr>
                </thead>
                <tbody>
                    {actesAffiches.map((acte) => {
                        const type = typeDeActe(acte);
                        return (
                            <tr key={acte._id} className={type ? "" : "table-warning"}>
                                <td>{acte.designationacte}</td>
                                <td>{acte.lettreCle || "—"}</td>
                                <td>{type ? type.Designation : <span className="text-danger">Non trié</span>}</td>
                                <td>
                                    <Form.Select
                                        size="sm"
                                        value=""
                                        disabled={affectationEnCours === acte._id}
                                        onChange={(e) => affecter(acte, e.target.value)}
                                    >
                                        <option value="">
                                            Ajouter cet acte à...
                                        </option>
                                        {types.map((t) => (
                                            <option key={t._id} value={t._id}>
                                                {t.Designation}
                                            </option>
                                        ))}
                                    </Form.Select>
                                </td>
                            </tr>
                        );
                    })}
                    {actesAffiches.length === 0 && (
                        <tr>
                            <td colSpan={4} className="text-center text-muted">
                                {chargement ? "Chargement..." : "Aucun acte trouvé"}
                            </td>
                        </tr>
                    )}
                </tbody>
            </Table>
        </div>
    );
}
