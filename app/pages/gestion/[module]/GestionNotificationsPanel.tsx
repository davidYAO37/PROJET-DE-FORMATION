"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Form, Spinner } from "react-bootstrap";
import type { GestionModule } from "@/lib/gestionCatalogue";
import styles from "./gestion.module.css";

type Objet = Record<string, any>;
const libelles: Record<string, string> = { active: "À traiter", resolue: "Résolue", desactive: "Désactivé", attente: "En attente", encours: "En cours", envoye: "Envoyé", echec: "Échec d’envoi" };
export default function GestionNotificationsPanel({ module }: { module: GestionModule }) {
  const [board, setBoard] = useState<Objet | null>(null);
  const [regles, setRegles] = useState<Objet | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");
  const endpoint = `/api/gestion/${module}/notifications`;
  const charger = useCallback(async () => {
    const res = await fetch(`${endpoint}?page=${page}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Notifications indisponibles.");
    setBoard(json);
  }, [endpoint, page]);
  useEffect(() => { charger().catch(e => setErreur(e.message)); }, [charger]);
  const envoyer = async (body: Objet) => {
    setBusy(true); setErreur("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Opération impossible.");
      await charger(); return true;
    } catch (e: any) { setErreur(e.message); return false; } finally { setBusy(false); }
  };
  return <div className={styles.content}>
    <div className={styles.sectionIntro}><div><h2>Centre de notifications</h2><p>Les échéances de votre établissement, réunies dans un espace de suivi.</p></div><span className={styles.tag}>{board ? `${board.total} notification(s)` : "Chargement du suivi"}</span></div>
    {erreur && <Alert variant="danger">{erreur}</Alert>}
    {!board && !erreur && <Spinner size="sm" />}
    <div className="d-flex flex-wrap gap-2 mb-3"><Button variant="outline-secondary" disabled={busy} onClick={() => charger().catch(e => setErreur(e.message))}>Actualiser la liste</Button>{board?.peutGerer && <><Button disabled={busy} onClick={() => envoyer({ action: "synchroniser" })}>Calculer les rappels maintenant</Button><Button variant="outline-primary" onClick={() => setRegles({ ...board.regles, feriesTexte: board.regles.joursFeries.join("\n"), rappelsTexte: board.regles.rappelsJours.join(", "), emailsTexte: board.regles.destinataires.join("\n"), confirmationEmail: false })}>Configurer calendrier & emails</Button></>}</div>
    <details className="mb-4" open={!!board?.regles.erreurRappels}><summary>Planification et état du calcul des rappels</summary><Alert variant={board?.regles.dernierPassageRappels ? "light" : "warning"}>
      Dernier calcul : {board?.regles.dernierPassageRappels ? new Date(board.regles.dernierPassageRappels).toLocaleString("fr-CI", { timeZone: "Africa/Abidjan" }) : "aucun passage enregistré"}. Les rappels automatiques nécessitent le processus serveur <code>node scripts/gestion-rappels.cjs --watch</code> ou une tâche planifiée exécutant le script régulièrement. Le calcul manuel n’envoie pas d’email.
      {board?.regles.erreurRappels && <p className="mb-0 mt-2 text-danger">{board.regles.erreurRappels}</p>}
    </Alert></details>
    {regles && <Form className={styles.editorCard} onSubmit={async e => { e.preventDefault(); if (await envoyer({ action: "reglages", joursOuvres: regles.joursOuvres, joursFeries: regles.feriesTexte.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean), rappelsJours: regles.rappelsTexte.split(",").map((s: string) => Number(s.trim())), delaiValidationJours: Number(regles.delaiValidationJours), emailActif: regles.emailActif, destinataires: regles.emailsTexte.split(/[\n,;]+/).map((s: string) => s.trim()).filter(Boolean), confirmationEmail: regles.confirmationEmail })) setRegles(null); }}>
      <h3 className="h5">Calendrier et rappels de l’entreprise</h3><div className="d-flex flex-wrap gap-3 mb-3">{["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"].map((jour, i) => <Form.Check id={`jour-${i}`} key={jour} label={jour} checked={regles.joursOuvres.includes(i)} onChange={e => setRegles(r => r && ({ ...r, joursOuvres: e.target.checked ? [...r.joursOuvres, i] : r.joursOuvres.filter((j: number) => j !== i) }))} />)}</div>
      <div className={styles.formGrid}><Form.Group controlId="rappel-feries"><Form.Label>Jours fériés (AAAA-MM-JJ, un par ligne)</Form.Label><Form.Control as="textarea" rows={4} value={regles.feriesTexte} onChange={e => setRegles(r => ({ ...r, feriesTexte: e.target.value }))} /></Form.Group><div><Form.Group controlId="rappel-delais" className="mb-3"><Form.Label>Rappels avant échéance, en jours</Form.Label><Form.Control required value={regles.rappelsTexte} onChange={e => setRegles(r => ({ ...r, rappelsTexte: e.target.value }))} /></Form.Group><Form.Group controlId="rappel-validation"><Form.Label>Relance des validations après (jours)</Form.Label><Form.Control required type="number" min={1} max={365} value={regles.delaiValidationJours} onChange={e => setRegles(r => ({ ...r, delaiValidationJours: e.target.value }))} /></Form.Group></div></div>
      <p className="small text-muted mt-2">Les contrats gardent une première alerte un mois calendaire avant la fin, puis les seuils configurés. Aucun congé déjà demandé n’est recalculé rétroactivement.</p>
      <Form.Check id="rappel-email-actif" className="my-3" label="Activer les emails automatiques de rappel" checked={regles.emailActif} onChange={e => setRegles(r => ({ ...r, emailActif: e.target.checked }))} />
      <Form.Group controlId="rappel-destinataires"><Form.Label>Destinataires habilités (une adresse par ligne, 10 maximum)</Form.Label><Form.Control as="textarea" rows={3} value={regles.emailsTexte} onChange={e => setRegles(r => ({ ...r, emailsTexte: e.target.value }))} /></Form.Group>
      {regles.emailActif && <><Form.Check id="rappel-confirmer-email" className="my-3" required label="Je confirme que ces destinataires sont autorisés à recevoir les informations de ce module." checked={regles.confirmationEmail} onChange={e => setRegles(r => ({ ...r, confirmationEmail: e.target.checked }))} /><Alert variant="info">Le serveur doit disposer de SMTP_HOST, SMTP_PORT et SMTP_FROM (ou SMTP_USER), et des identifiants SMTP si nécessaires. Les échecs sont conservés puis réessayés avec temporisation, jusqu’à cinq tentatives.</Alert></>}
      <div className="d-flex gap-2 mt-3"><Button type="submit" disabled={busy}>Enregistrer les réglages</Button><Button variant="light" onClick={() => setRegles(null)}>Annuler</Button></div>
    </Form>}
    {board?.data.map((n: Objet) => <article key={n._id} className={styles.noticeCard} data-read={n.lusPar.includes(board.utilisateurId)}><div className="d-flex flex-wrap justify-content-between gap-2"><strong>{n.titre}</strong><span><Badge bg={n.etat === "resolue" ? "secondary" : "warning"} text="dark">{libelles[n.etat] || n.etat}</Badge> <Badge bg="light" text="dark">Email : {libelles[n.mailStatut] || n.mailStatut}</Badge></span></div><p className="my-2">{n.message}</p><small className="text-muted">{new Date(n.createdAt).toLocaleString("fr-CI")}{n.echeance ? ` · Échéance : ${new Date(n.echeance).toLocaleDateString("fr-CI")}` : ""}</small><div className="d-flex gap-2 mt-2">{!n.lusPar.includes(board.utilisateurId) ? <Button size="sm" variant="outline-primary" disabled={busy} onClick={() => envoyer({ action: "lire", id: n._id })}>Marquer comme lu</Button> : <span className="small text-success">Lu</span>}{board.peutGerer && n.mailStatut === "echec" && n.etat === "active" && <Button size="sm" variant="outline-secondary" disabled={busy} onClick={() => envoyer({ action: "reessayer", id: n._id })}>Relancer l’email au prochain passage</Button>}</div>{n.mailErreur && <p className="small text-danger mt-2 mb-0">{n.mailErreur}</p>}</article>)}
    {board && !board.data.length && <div className="text-center text-muted py-4">Aucune notification persistante. Lancez le calcul des rappels ou attendez le prochain passage planifié.</div>}
    <div className="d-flex align-items-center justify-content-end gap-3 mt-3"><Button size="sm" variant="light" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Précédent</Button><span>Page {page} · {board?.total || 0} notification(s)</span><Button size="sm" variant="light" disabled={!board || page * 25 >= board.total} onClick={() => setPage(p => p + 1)}>Suivant</Button></div>
  </div>;
}
