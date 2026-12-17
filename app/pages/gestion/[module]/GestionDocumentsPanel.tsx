"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import type { GestionModule } from "@/lib/gestionCatalogue";
import styles from "./gestion.module.css";

type Objet = Record<string, any>;
export default function GestionDocumentsPanel({ module, dossierId }: { module: GestionModule; dossierId: string }) {
  const [board, setBoard] = useState<Objet | null>(null);
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [archives, setArchives] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const endpoint = `/api/gestion/${module}/documents`;
  const charger = useCallback(async () => {
    const res = await fetch(`${endpoint}?dossierId=${dossierId}&page=${page}&archives=${archives ? 1 : 0}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Documents indisponibles.");
    setBoard(json);
  }, [endpoint, dossierId, page, archives]);
  useEffect(() => { charger().catch(e => setErreur(e.message)); }, [charger]);
  const envoyer = async (body: FormData | Objet) => {
    setBusy(true); setErreur("");
    try {
      const multipart = body instanceof FormData;
      const res = await fetch(endpoint, { method: "POST", ...(multipart ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      await charger(); if (multipart) formRef.current?.reset();
    } catch (e: any) { setErreur(e.message); } finally { setBusy(false); }
  };
  return <section className={styles.documents} aria-label="Documents privés">
    <h3 className="h5">Documents privés & justificatifs</h3><p className="small text-muted">CV, contrats, PV signés, factures et preuves de paiement. PDF, PNG ou JPEG, 2 Mo maximum. Les fichiers sont téléchargés uniquement après contrôle des droits, jamais exposés par un lien public.</p>
    {erreur && <Alert variant="danger">{erreur}</Alert>}
    {board?.peutDeposer && <Form ref={formRef} className="mb-3" onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); data.set("dossierId", dossierId); envoyer(data); }}>
      <div className={styles.uploadGrid}><Form.Group controlId={`document-libelle-${dossierId}`}><Form.Label>Libellé du document</Form.Label><Form.Control aria-label="Libellé du document" name="libelle" required maxLength={200} placeholder="Ex. Contrat signé, facture, justificatif…" /></Form.Group><Form.Group controlId={`document-fichier-${dossierId}`}><Form.Label>Pièce jointe · 2 Mo maximum</Form.Label><Form.Control aria-label="Fichier privé" name="fichier" type="file" accept="application/pdf,image/png,image/jpeg" required /></Form.Group>{module === "personnel" && <Form.Group controlId={`document-confidentialite-${dossierId}`}><Form.Label>Confidentialité du document</Form.Label><Form.Select aria-label="Confidentialité du document" name="confidentialite" defaultValue={board.peutPaie ? "paie" : "module"}><option value="module">Dossier RH privé</option>{board.peutPaie && <option value="paie">Confidentiel paie</option>}</Form.Select></Form.Group>}<Button type="submit" className="align-self-end" disabled={busy}>Déposer le document</Button></div>
    </Form>}
    <Form.Check id={`documents-archives-${dossierId}`} label="Inclure les documents archivés" checked={archives} onChange={e => { setArchives(e.target.checked); setPage(1); }} />
    <Table responsive size="sm" className={`${styles.table} mt-3`}><thead><tr><th>Document</th><th>Date / taille</th><th>Actions</th></tr></thead><tbody>{board?.data.map((d: Objet) => <tr key={d._id}><td>{d.libelle}<div className="small text-muted">{d.confidentialite === "paie" ? "Confidentiel paie" : "Privé"}{d.archive ? " · Archivé" : ""}</div></td><td>{new Date(d.createdAt).toLocaleDateString("fr-CI")} · {Math.ceil(d.taille / 1024)} Ko</td><td><div className="d-flex gap-2 flex-wrap"><a className="btn btn-sm btn-outline-primary" href={`${endpoint}?dossierId=${dossierId}&id=${d._id}`}>Télécharger</a>{board.peutDeposer && <Button size="sm" variant="light" disabled={busy} onClick={() => envoyer({ action: d.archive ? "restaurer" : "archiver", id: d._id })}>{d.archive ? "Restaurer" : "Archiver sans supprimer"}</Button>}</div></td></tr>)}</tbody></Table>
    {board && !board.total && <p className="small text-muted">Aucun document accessible.</p>}
    <div className="d-flex justify-content-end gap-2"><Button size="sm" variant="light" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Précédent</Button><span>Page {page}</span><Button size="sm" variant="light" disabled={!board || page * 20 >= board.total} onClick={() => setPage(p => p + 1)}>Suivant</Button></div>
  </section>;
}
