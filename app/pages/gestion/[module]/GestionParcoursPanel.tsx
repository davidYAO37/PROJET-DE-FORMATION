"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Form, Modal, Spinner, Table } from "react-bootstrap";
import { PARCOURS_GESTION, LABELS_STATUTS, type ChampParcours } from "@/lib/gestionParcours";
import type { GestionModule } from "@/lib/gestionCatalogue";
import styles from "./gestion.module.css";
import GestionDocumentsPanel from "./GestionDocumentsPanel";

type Donnees = Record<string, any>;
export default function GestionParcoursPanel({ module, dossierId, onHide, onChange }: { module: GestionModule; dossierId: string; onHide: () => void; onChange: () => void }) {
  const [payload, setPayload] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<{ type: string; action: string; cle: string; op?: Donnees } | null>(null);
  const [form, setForm] = useState<Donnees>({});
  const [filtre, setFiltre] = useState("");
  const [documents, setDocuments] = useState(false);
  const endpoint = `/api/gestion/${module}/processus`;
  const charger = useCallback(async () => {
    const res = await fetch(`${endpoint}?dossierId=${dossierId}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Chargement impossible.");
    setPayload(json);
  }, [endpoint, dossierId]);
  useEffect(() => { charger().catch(e => setErreur(e.message)); }, [charger]);
  const debuter = (type: string, action = "creer", op?: Donnees) => {
    setErreur("");
    setSelection({ type, action, op, cle: crypto.randomUUID() });
    const def = PARCOURS_GESTION[type];
    const champs = action === "creer" ? def.champs : def.actions.find(a => a.code === action)?.champs || [];
    setForm(Object.fromEntries(champs.map(c => [c.cle, c.options?.[0] || (c.type === "number" ? 0 : c.type === "checkbox" ? false : c.type === "conditionnement" ? "base" : "")])));
  };
  const definition = selection ? PARCOURS_GESTION[selection.type] : null;
  const transition = definition?.actions.find(a => a.code === selection?.action);
  const champs: ChampParcours[] = selection?.action === "creer" ? definition?.champs || [] : transition?.champs || [];
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload || !selection) return;
    setBusy(true); setErreur("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dossierId, version: payload.data.version, cle: selection.cle, action: selection.action, type: selection.type, processusId: selection.op?.id, data: form }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      await charger(); onChange(); setSelection(null);
    } catch (e: any) { setErreur(e.message); } finally { setBusy(false); }
  };
  return <Modal className={styles.modal} show onHide={() => !busy && onHide()} size="xl" centered scrollable backdrop="static">
    <Modal.Header closeButton={!busy}><Modal.Title>{payload?.data.designation || "Dossier"} · Parcours & validations</Modal.Title></Modal.Header>
    <Modal.Body>
      {erreur && <Alert variant="danger">{erreur} <Button variant="link" size="sm" onClick={() => charger().catch(e => setErreur(e.message))}>Actualiser</Button></Alert>}
      {!payload ? <Spinner size="sm" /> : selection ? <Form id="parcours-form" onSubmit={soumettre}>
        <h3 className="h5 mb-3">{selection.action === "creer" ? `Nouveau : ${definition?.label}` : transition?.label}</h3>
        <Alert variant="light">{payload.data.reference} · {payload.data.designation}{selection.op ? ` · État actuel : ${LABELS_STATUTS[selection.op.statut] || selection.op.statut}` : ""}</Alert>
        <div className={styles.formGrid}>{champs.map(champ => <Form.Group key={champ.cle} controlId={`parcours-${champ.cle}`}>
          {champ.type !== "checkbox" && <Form.Label>{champ.label}{champ.facultatif ? "" : " *"}</Form.Label>}
          {champ.type === "checkbox" ? <Form.Check label={champ.label} required checked={!!form[champ.cle]} onChange={e => setForm(f => ({ ...f, [champ.cle]: e.target.checked }))} /> :
            champ.options || champ.type === "salarie" || champ.type === "conditionnement" ? <Form.Select required={!champ.facultatif} value={form[champ.cle] ?? ""} onChange={e => setForm(f => ({ ...f, [champ.cle]: e.target.value }))}>
              {champ.type === "salarie" ? <><option value="">Aucun salarié associé</option>{payload.salaries.map((s: Donnees) => <option key={s._id} value={s._id}>{s.reference} · {s.designation}</option>)}</> : champ.type === "conditionnement" ? <><option value="base">Unité de base : {payload.data.unite}</option>{(payload.data.conditionnements || []).map((c: Donnees) => <option key={c.nom} value={c.nom}>{c.nom} = {c.facteur} {payload.data.unite}</option>)}</> : <><option value="">Choisir…</option>{champ.options?.map(o => <option key={o}>{o}</option>)}</>}
            </Form.Select> : <Form.Control as={champ.type === "textarea" ? "textarea" : "input"} type={champ.type === "date" ? "date" : champ.type === "number" ? "number" : "text"} min={champ.type === "number" ? 0 : undefined} step={champ.type === "number" ? "any" : undefined} maxLength={champ.type === "textarea" ? 2000 : 200} required={!champ.facultatif} value={form[champ.cle] ?? ""} onChange={e => setForm(f => ({ ...f, [champ.cle]: champ.type === "number" ? e.target.value === "" ? "" : Number(e.target.value) : e.target.value }))} />}
        </Form.Group>)}</div>
        {!champs.length && <p>Confirmez cette transition. L’état et les effets associés seront enregistrés dans l’historique.</p>}
        {selection.type === "inventaire" && <Alert variant="warning" className="mt-3">La validation remplace le stock théorique par le comptage physique avec une écriture d’écart. Tout mouvement survenu après le relevé impose un nouveau comptage.</Alert>}
        {selection.type === "avenant" && <p className="small text-muted mt-3">Un avenant futur sera planifié, puis appliqué par le planificateur ou par l’action manuelle à sa date d’effet. La rémunération est préparée séparément dans la paie.</p>}
        {selection.type === "depart" && <p className="small text-muted mt-3">La clôture ne supprime aucun compte utilisateur : les accès doivent être désactivés dans la gestion des utilisateurs et confirmés dans la checklist.</p>}
      </Form> : <>
        <div className="d-flex flex-wrap gap-2 mb-3">{payload.permissions.gestion && Object.entries(PARCOURS_GESTION).filter(([, d]) => d.module === module).map(([type, d]) => <Button variant="outline-primary" size="sm" key={type} onClick={() => debuter(type)}>+ {d.label}</Button>)}</div>
        {module === "personnel" && <Alert variant="light">Solde de congés : <strong>{payload.data.soldeConges || 0} jour(s)</strong>. Les crédits doivent être explicitement justifiés et validés ; aucun droit légal n’est attribué arbitrairement.</Alert>}
        {module === "consommables" && <Alert variant="light">Stock : <strong>{payload.data.stock} {payload.data.unite}</strong> · Conversions : unité de base ×1{(payload.data.conditionnements || []).map((c: Donnees) => ` · ${c.nom} ×${c.facteur}`).join("")}. Les achats sont suivis par ligne d’article ; utilisez la même référence de commande pour les regrouper.</Alert>}
        <Form.Control aria-label="Filtrer les parcours" className="mb-3" placeholder="Filtrer par type ou état…" value={filtre} onChange={e => setFiltre(e.target.value)} />
        <Table responsive hover size="sm" className={styles.table}><thead><tr><th>Type / date</th><th>Détails</th><th>État</th><th>Actions</th></tr></thead><tbody>
          {[...(payload.data.processus || [])].reverse().filter((op: Donnees) => `${PARCOURS_GESTION[op.type]?.label} ${LABELS_STATUTS[op.statut]}`.toLowerCase().includes(filtre.toLowerCase())).map((op: Donnees) => <tr key={op.id}>
            <td><strong>{PARCOURS_GESTION[op.type]?.label || op.type}</strong><div className="text-muted small">{new Date(op.creeLe).toLocaleDateString("fr-CI")}</div><small>{op.id.slice(0, 8)}</small></td>
            <td style={{ maxWidth: 330 }}><details><summary>{op.donnees.motif || op.donnees.beneficiaire || op.donnees.description || op.donnees.referenceCommande || "Voir les détails"}</summary><dl className="small mt-2">{Object.entries(op.donnees).map(([key, v]) => <div key={key}><dt>{key}</dt><dd>{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd></div>)}</dl><p className="small">{op.historique.map((h: Donnees) => `${h.date.slice(0, 10)} : ${h.action} (${h.par})`).join(" · ") || "En attente de décision"}</p></details></td>
            <td><Badge bg={["refuse", "annule"].includes(op.statut) ? "secondary" : ["termine", "cloture", "restitue", "applique"].includes(op.statut) ? "success" : "info"}>{LABELS_STATUTS[op.statut] || op.statut}</Badge></td>
            <td><div className="d-flex flex-wrap gap-1">{payload.permissions.gestion && PARCOURS_GESTION[op.type]?.actions.filter(a => a.depuis.includes(op.statut) && (!a.validation || payload.permissions.validation)).map(a => <Button size="sm" variant={a.code === "refuser" || a.code === "annuler" ? "outline-danger" : "outline-primary"} key={a.code} onClick={() => debuter(op.type, a.code, op)}>{a.label}</Button>)}<a className="btn btn-sm btn-light" href={`${endpoint}?dossierId=${dossierId}&processusId=${op.id}&format=pdf`} target="_blank" rel="noreferrer">PDF / PV</a></div></td>
          </tr>)}{!payload.data.processus?.length && <tr><td colSpan={4} className="text-center text-muted py-4">Aucun parcours. Créez une demande avec les boutons ci-dessus.</td></tr>}
        </tbody></Table>
        {payload.permissions.documents && <Button variant="outline-secondary" size="sm" onClick={() => setDocuments(v => !v)}>{documents ? "Masquer les documents privés" : "Documents privés & justificatifs"}</Button>}
        {documents && payload.permissions.documents && <GestionDocumentsPanel module={module} dossierId={dossierId} />}
      </>}
    </Modal.Body>
    <Modal.Footer>{selection ? <><Button variant="light" disabled={busy} onClick={() => setSelection(null)}>Retour au dossier</Button><Button type="submit" form="parcours-form" disabled={busy}>{busy ? "Enregistrement…" : "Confirmer"}</Button></> : <Button variant="secondary" onClick={onHide}>Fermer</Button>}</Modal.Footer>
  </Modal>;
}
