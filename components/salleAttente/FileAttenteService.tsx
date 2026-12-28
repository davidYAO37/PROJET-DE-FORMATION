"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Badge, Button, Form, Modal, Nav, Spinner, Table } from "react-bootstrap";
import {
  SERVICE_FILE_LABELS,
  SERVICES_FILE,
  ServiceFile,
  StatutTicket,
  numeroTicketAffiche,
} from "@/lib/salleAttente";
import { annoncerTicketLocalement } from "@/lib/annonceVocale";

interface Ticket {
  _id: string;
  numero: number;
  nomComplet: string;
  codeDossier?: string;
  codePrestation?: string;
  serviceCourant: ServiceFile;
  medecinId?: string;
  medecinNom?: string;
  statut: StatutTicket;
  dernierAppel?: { date: string; poste: string; nb: number } | null;
  version: number;
}

interface Poste {
  _id: string;
  libelle: string;
  service: ServiceFile;
}

interface Medecin {
  _id: string;
  nom?: string;
  prenoms?: string;
}

const VARIANTES_STATUT: Record<StatutTicket, string> = {
  en_attente: "secondary",
  appele: "warning",
  en_service: "info",
  termine: "success",
  absent: "dark",
  annule: "danger",
};

const LIBELLES_STATUT: Record<StatutTicket, string> = {
  en_attente: "En attente",
  appele: "Appelé",
  en_service: "En service",
  termine: "Terminé",
  absent: "Absent",
  annule: "Annulé",
};

function nomMedecin(m: Medecin): string {
  return [m.nom, m.prenoms].filter(Boolean).join(" ") || "Médecin";
}

export default function FileAttenteService({
  services,
  peutCreer = false,
  titre = "Appel patients — salle d'attente",
}: {
  services: ServiceFile[];
  peutCreer?: boolean;
  titre?: string;
}) {
  const cleServices = services.join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const servicesValides = useMemo(() => services.filter((s) => SERVICES_FILE.includes(s)), [cleServices]);
  const [service, setService] = useState<ServiceFile>(servicesValides[0]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [postes, setPostes] = useState<Poste[]>([]);
  const [medecins, setMedecins] = useState<Medecin[]>([]);
  const [posteChoisi, setPosteChoisi] = useState("");
  const [medecinFiltre, setMedecinFiltre] = useState("");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [actionEnCours, setActionEnCours] = useState(false);
  const [orienterTicket, setOrienterTicket] = useState<Ticket | null>(null);
  const [orienterService, setOrienterService] = useState<ServiceFile>("accueil");
  const [orienterMedecin, setOrienterMedecin] = useState("");
  const [formOuvert, setFormOuvert] = useState(false);
  const [nouveau, setNouveau] = useState({ nomComplet: "", codeDossier: "", codePrestation: "", service: (servicesValides.includes("medecin") ? "medecin" : servicesValides[0]) as ServiceFile, medecinId: "" });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Poste mémorisé par service (localStorage).
  useEffect(() => {
    const stocke = localStorage.getItem(`salleAttente.poste.${service}`) || "";
    setPosteChoisi(stocke);
  }, [service]);

  // Liste des médecins (orientation / création) et médecin connecté par défaut
  // pour le filtre du service médecin.
  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const res = await fetch("/api/medecins");
        const liste: Medecin[] = res.ok ? await res.json() : [];
        if (!actif) return;
        setMedecins(Array.isArray(liste) ? liste : []);
        const profilStr = localStorage.getItem("profil");
        if (profilStr && servicesValides.includes("medecin")) {
          const profil = JSON.parse(profilStr);
          const connecte = liste.find(
            (m: any) => String(m._id) === String(profil._id) || (m.nom === profil.nom && m.prenoms === profil.prenom)
          );
          if (connecte) setMedecinFiltre((courant) => courant || String(connecte._id));
        }
      } catch {
        /* médecins indisponibles : filtre « Tous » */
      }
    })();
    return () => {
      actif = false;
    };
  }, [servicesValides]);

  // Réglages (postes par service) chargés une fois.
  useEffect(() => {
    fetch("/api/salle-attente/reglages")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setPostes(data?.data?.postes || []))
      .catch(() => setPostes([]));
  }, []);

  const charger = useCallback(
    async (silencieux = false) => {
      try {
        if (!silencieux) setChargement(true);
        const params = new URLSearchParams({ service });
        if (service === "medecin" && medecinFiltre) params.set("medecinId", medecinFiltre);
        const res = await fetch(`/api/salle-attente/tickets?${params.toString()}`);
        if (!res.ok) throw new Error("Chargement impossible");
        const data = await res.json();
        if (mountedRef.current) {
          setTickets(data.data || []);
          setErreur(null);
        }
      } catch {
        if (mountedRef.current) setErreur("Erreur de chargement de la file d'attente.");
      } finally {
        if (mountedRef.current) setChargement(false);
      }
    },
    [service, medecinFiltre]
  );

  useEffect(() => {
    charger();
    const interval = setInterval(() => charger(true), 5000);
    return () => clearInterval(interval);
  }, [charger]);

  const postesDuService = postes.filter((p) => p.service === service);
  const posteEffectif = posteChoisi || postesDuService[0]?.libelle || "";

  const choisirPoste = (libelle: string) => {
    setPosteChoisi(libelle);
    localStorage.setItem(`salleAttente.poste.${service}`, libelle);
  };

  const agir = async (ticket: Ticket, action: string, extra: Record<string, any> = {}) => {
    setActionEnCours(true);
    try {
      const res = await fetch(`/api/salle-attente/tickets/${ticket._id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, version: ticket.version, poste: posteEffectif || undefined, ...extra }),
      });
      if (res.status === 409 || res.status === 429) {
        const corps = await res.json().catch(() => ({}));
        setErreur(corps.error || "Conflit : le ticket a été modifié. Liste rechargée.");
        await charger(true);
        return false;
      }
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Action impossible.");
        return false;
      }
      annoncerTicketLocalement(corps.data, corps.annonceLocale);
      setErreur(null);
      await charger(true);
      return true;
    } catch {
      setErreur("Erreur réseau.");
      return false;
    } finally {
      setActionEnCours(false);
    }
  };

  const confirmerOrientation = async () => {
    if (!orienterTicket) return;
    const medecin = orienterService === "medecin" ? medecins.find((m) => String(m._id) === orienterMedecin) : null;
    const ok = await agir(orienterTicket, "orienter", {
      service: orienterService,
      medecinId: medecin ? String(medecin._id) : undefined,
      medecinNom: medecin ? nomMedecin(medecin) : undefined,
    });
    if (ok) setOrienterTicket(null);
  };

  const creer = async () => {
    const medecin = nouveau.service === "medecin" ? medecins.find((m) => String(m._id) === nouveau.medecinId) : null;
    setActionEnCours(true);
    try {
      const res = await fetch("/api/salle-attente/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomComplet: nouveau.nomComplet,
          codeDossier: nouveau.codeDossier || undefined,
          codePrestation: nouveau.codePrestation || undefined,
          service: nouveau.service,
          medecinId: medecin ? String(medecin._id) : undefined,
          medecinNom: medecin ? nomMedecin(medecin) : undefined,
        }),
      });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Création impossible.");
        return;
      }
      setNouveau({ nomComplet: "", codeDossier: "", codePrestation: "", service: nouveau.service, medecinId: "" });
      setFormOuvert(false);
      setErreur(null);
      await charger(true);
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setActionEnCours(false);
    }
  };

  const boutonsTicket = (t: Ticket) => (
    <div className="d-flex flex-wrap gap-1">
      {(t.statut === "en_attente" || t.statut === "absent") && (
        <Button size="sm" variant="primary" disabled={actionEnCours} onClick={() => agir(t, "appeler")}>
          Appeler
        </Button>
      )}
      {t.statut === "appele" && (
        <>
          <Button size="sm" variant="outline-primary" disabled={actionEnCours} onClick={() => agir(t, "rappeler")}>
            Rappeler
          </Button>
          <Button size="sm" variant="success" disabled={actionEnCours} onClick={() => agir(t, "present")}>
            Présent
          </Button>
        </>
      )}
      {(t.statut === "appele" || t.statut === "en_attente") && (
        <Button size="sm" variant="outline-dark" disabled={actionEnCours} onClick={() => agir(t, "absent")}>
          Absent
        </Button>
      )}
      {t.statut === "absent" && (
        <Button size="sm" variant="outline-secondary" disabled={actionEnCours} onClick={() => agir(t, "remettre")}>
          Remettre
        </Button>
      )}
      {["en_attente", "appele", "en_service", "absent"].includes(t.statut) && (
        <Button
          size="sm"
          variant="outline-info"
          disabled={actionEnCours}
          onClick={() => {
            setOrienterTicket(t);
            setOrienterService(service === "medecin" ? "accueil" : "medecin");
            setOrienterMedecin("");
          }}
        >
          Orienter
        </Button>
      )}
      {(t.statut === "appele" || t.statut === "en_service") && (
        <Button size="sm" variant="outline-success" disabled={actionEnCours} onClick={() => agir(t, "terminer")}>
          Terminer
        </Button>
      )}
      {(t.statut === "en_attente" || t.statut === "absent") && (
        <Button size="sm" variant="outline-danger" disabled={actionEnCours} onClick={() => agir(t, "annuler")}>
          Annuler
        </Button>
      )}
    </div>
  );

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h4 className="mb-0">
          <i className="bi bi-megaphone-fill me-2 text-primary"></i>
          {titre}
        </h4>
        {peutCreer && (
          <Button variant="success" size="sm" onClick={() => setFormOuvert(true)}>
            <i className="bi bi-ticket-perforated me-1"></i>Nouveau ticket
          </Button>
        )}
      </div>

      {servicesValides.length > 1 && (
        <Nav variant="tabs" className="mb-3" activeKey={service} onSelect={(k) => k && setService(k as ServiceFile)}>
          {servicesValides.map((s) => (
            <Nav.Item key={s}>
              <Nav.Link eventKey={s}>{SERVICE_FILE_LABELS[s]}</Nav.Link>
            </Nav.Item>
          ))}
        </Nav>
      )}

      <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
        {postesDuService.length > 0 && (
          <Form.Group>
            <Form.Label className="small text-muted mb-1">Poste d&apos;appel</Form.Label>
            <Form.Select size="sm" value={posteEffectif} onChange={(e) => choisirPoste(e.target.value)}>
              {postesDuService.map((p, i) => (
                <option key={p._id || `${p.service}-${p.libelle}-${i}`} value={p.libelle}>
                  {p.libelle}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
        )}
        {service === "medecin" && (
          <Form.Group>
            <Form.Label className="small text-muted mb-1">Médecin</Form.Label>
            <Form.Select size="sm" value={medecinFiltre} onChange={(e) => setMedecinFiltre(e.target.value)}>
              <option value="">Tous</option>
              {medecins.map((m) => (
                <option key={m._id || nomMedecin(m)} value={String(m._id)}>
                  {nomMedecin(m)}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
        )}
      </div>

      {erreur && (
        <Alert variant="danger" dismissible onClose={() => setErreur(null)}>
          {erreur}
        </Alert>
      )}
      {chargement && (
        <div className="text-center p-3">
          <Spinner animation="border" size="sm" />
        </div>
      )}
      {!chargement && tickets.length === 0 && (
        <p className="text-muted text-center">Aucun ticket pour {SERVICE_FILE_LABELS[service]} aujourd&apos;hui.</p>
      )}
      {tickets.length > 0 && (
        <Table striped bordered hover responsive size="sm">
          <thead>
            <tr>
              <th>N°</th>
              <th>Patient</th>
              <th>Statut</th>
              <th>Dernier appel</th>
              {service === "medecin" && !medecinFiltre && <th>Médecin</th>}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t._id}>
                <td className="fw-bold fs-5">{numeroTicketAffiche(t)}</td>
                <td>
                  {t.nomComplet}
                  {(t.codeDossier || t.codePrestation) && (
                    <div className="small text-muted">{[t.codeDossier, t.codePrestation].filter(Boolean).join(" · ")}</div>
                  )}
                </td>
                <td>
                  <Badge bg={VARIANTES_STATUT[t.statut]}>{LIBELLES_STATUT[t.statut]}</Badge>
                </td>
                <td className="small">
                  {t.dernierAppel
                    ? `${new Date(t.dernierAppel.date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ${t.dernierAppel.poste} · ${t.dernierAppel.nb}×`
                    : "—"}
                </td>
                {service === "medecin" && !medecinFiltre && <td className="small">{t.medecinNom || "—"}</td>}
                <td>{boutonsTicket(t)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal show={!!orienterTicket} onHide={() => setOrienterTicket(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Orienter le ticket {orienterTicket ? numeroTicketAffiche(orienterTicket) : ""}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Service de destination</Form.Label>
            <Form.Select value={orienterService} onChange={(e) => setOrienterService(e.target.value as ServiceFile)}>
              {SERVICES_FILE.map((s) => (
                <option key={s} value={s}>
                  {SERVICE_FILE_LABELS[s]}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          {orienterService === "medecin" && (
            <Form.Group>
              <Form.Label>Médecin</Form.Label>
              <Form.Select value={orienterMedecin} onChange={(e) => setOrienterMedecin(e.target.value)}>
                <option value="">— Non précisé —</option>
                {medecins.map((m) => (
                  <option key={m._id || nomMedecin(m)} value={String(m._id)}>
                    {nomMedecin(m)}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setOrienterTicket(null)}>
            Fermer
          </Button>
          <Button variant="primary" disabled={actionEnCours} onClick={confirmerOrientation}>
            Orienter
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={formOuvert} onHide={() => setFormOuvert(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Nouveau ticket</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Nom complet du patient *</Form.Label>
            <Form.Control
              value={nouveau.nomComplet}
              maxLength={120}
              onChange={(e) => setNouveau({ ...nouveau, nomComplet: e.target.value })}
            />
          </Form.Group>
          <div className="d-flex gap-2 mb-3">
            <Form.Group className="flex-grow-1">
              <Form.Label>Code dossier</Form.Label>
              <Form.Control
                value={nouveau.codeDossier}
                maxLength={60}
                onChange={(e) => setNouveau({ ...nouveau, codeDossier: e.target.value })}
              />
            </Form.Group>
            <Form.Group className="flex-grow-1">
              <Form.Label>Code prestation</Form.Label>
              <Form.Control
                value={nouveau.codePrestation}
                maxLength={60}
                onChange={(e) => setNouveau({ ...nouveau, codePrestation: e.target.value })}
              />
            </Form.Group>
          </div>
          <Form.Group className="mb-3">
            <Form.Label>Service de destination *</Form.Label>
            <Form.Select value={nouveau.service} onChange={(e) => setNouveau({ ...nouveau, service: e.target.value as ServiceFile })}>
              {SERVICES_FILE.map((s) => (
                <option key={s} value={s}>
                  {SERVICE_FILE_LABELS[s]}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          {nouveau.service === "medecin" && (
            <Form.Group>
              <Form.Label>Médecin</Form.Label>
              <Form.Select value={nouveau.medecinId} onChange={(e) => setNouveau({ ...nouveau, medecinId: e.target.value })}>
                <option value="">— Non précisé —</option>
                {medecins.map((m) => (
                  <option key={m._id || nomMedecin(m)} value={String(m._id)}>
                    {nomMedecin(m)}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setFormOuvert(false)}>
            Fermer
          </Button>
          <Button variant="success" disabled={actionEnCours || !nouveau.nomComplet.trim()} onClick={creer}>
            Créer le ticket
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
