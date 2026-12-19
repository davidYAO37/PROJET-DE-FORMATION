"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Spinner, Table } from "react-bootstrap";
import SalleConstante from "@/app/pages/serviceaccueil/components/SalleConstante";
import BoutonAppel, { SelecteurPoste, posteCourant } from "@/components/salleAttente/BoutonAppel";
import { useEtatsAppel, usePostesAppel } from "@/components/salleAttente/useEtatsAppel";
import { useSalleAttenteAcces } from "@/hooks/useSalleAttenteAcces";
import { ServiceFile, numeroTicketAffiche } from "@/lib/salleAttente";

interface Consultation {
  IDCONSULTATION: string;
  Date_consulation?: string;
  Heure_Consultation?: string;
  MedecinNom?: string;
  IDMEDECIN?: string | null;
  PatientNom?: string;
  CodePrestation?: string;
  designationC?: string;
}

/**
 * File « Appel patients » de l'accueil : mêmes données et mêmes actions que
 * le modal « Salle d'attente du jour » — Ajouter Constante, Appeler, Ticket —
 * mais en pleine page au-dessus de la liste des tickets.
 */
export default function FileAttenteAccueil({ serviceAppel = "accueil" }: { serviceAppel?: ServiceFile }) {
  const moduleActif = useSalleAttenteAcces();
  const postesAppel = usePostesAppel(moduleActif);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const references = useMemo(() => consultations.map((c) => `consultation:${c.IDCONSULTATION}`), [consultations]);
  const { etats, rafraichir } = useEtatsAppel(serviceAppel, references);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [consultationConstante, setConsultationConstante] = useState<Consultation | null>(null);
  const [user, setUser] = useState("");
  const [tickets, setTickets] = useState<Record<string, string>>({});
  const [ticketLoading, setTicketLoading] = useState<string | null>(null);

  useEffect(() => {
    const profilStr = localStorage.getItem("profil");
    if (profilStr) {
      try {
        setUser(JSON.parse(profilStr).nom_utilisateur || "");
      } catch {
        /* profil illisible */
      }
    }
  }, []);

  const charger = useCallback(async (silencieux = false) => {
    try {
      if (!silencieux) setChargement(true);
      const res = await fetch("/api/consultation/date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setConsultations(Array.isArray(data) ? data : []);
      setErreur(null);
    } catch {
      setErreur("Erreur de chargement des consultations du jour.");
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    charger();
    const interval = setInterval(() => charger(true), 30000);
    return () => clearInterval(interval);
  }, [charger]);

  // Crée (ou récupère, idempotent) le ticket d'appel de la consultation.
  const handleTicket = async (consultation: Consultation) => {
    setTicketLoading(consultation.IDCONSULTATION);
    setErreur(null);
    try {
      const res = await fetch("/api/salle-attente/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomComplet: consultation.PatientNom,
          codePrestation: consultation.CodePrestation,
          consultationId: consultation.IDCONSULTATION,
          reference: `consultation:${consultation.IDCONSULTATION}`,
          service: "medecin",
          medecinId: consultation.IDMEDECIN || undefined,
          medecinNom: consultation.MedecinNom || undefined,
        }),
      });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Impossible de créer le ticket.");
        return;
      }
      setTickets((prev) => ({
        ...prev,
        [consultation.IDCONSULTATION]: numeroTicketAffiche(corps.data || { numero: 0 }),
      }));
    } catch {
      setErreur("Erreur réseau lors de la création du ticket.");
    } finally {
      setTicketLoading(null);
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h4 className="mb-0">
          <i className="bi bi-people-fill me-2 text-primary"></i>Salle d&apos;attente du jour
        </h4>
        <SelecteurPoste service={serviceAppel} postes={postesAppel} />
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
      {!chargement && consultations.length === 0 && (
        <p className="text-muted text-center">Aucune consultation prévue aujourd&apos;hui.</p>
      )}
      {consultations.length > 0 && (
        <Table striped bordered hover responsive size="sm">
          <thead className="table-primary">
            <tr>
              <th>Heure</th>
              <th>Patient</th>
              <th>Médecin</th>
              <th>Code prestation</th>
              <th>Désignation</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {consultations.map((c) => {
              const reference = `consultation:${c.IDCONSULTATION}`;
              const dejaTicket = tickets[c.IDCONSULTATION];
              const etatTicket = etats[reference];
              return (
                <tr key={c.IDCONSULTATION}>
                  <td>{c.Heure_Consultation || "--:--"}</td>
                  <td className="fw-semibold">{c.PatientNom}</td>
                  <td className="small">{c.MedecinNom}</td>
                  <td>{c.CodePrestation}</td>
                  <td className="small">{c.designationC}</td>
                  <td>
                    <div className="d-flex flex-wrap align-items-center gap-1">
                      <Button variant="primary" size="sm" onClick={() => setConsultationConstante(c)}>
                        Ajouter Constante
                      </Button>
                      <BoutonAppel
                        service={serviceAppel}
                        reference={reference}
                        nomComplet={c.PatientNom || ""}
                        codePrestation={c.CodePrestation}
                        medecinId={c.IDMEDECIN || undefined}
                        medecinNom={c.MedecinNom || undefined}
                        poste={posteCourant(serviceAppel, postesAppel)}
                        etat={etatTicket}
                        onAppele={rafraichir}
                      />
                      {/* La création de ticket est réservée à l'accueil/caisse
                          (vérification API) : masquée pour les autres services. */}
                      {serviceAppel === "accueil" && !etatTicket &&
                        (dejaTicket ? (
                          <Badge bg="warning" text="dark" className="fs-6">
                            Ticket {dejaTicket}
                          </Badge>
                        ) : (
                          <Button
                            variant="outline-secondary"
                            size="sm"
                            disabled={ticketLoading === c.IDCONSULTATION}
                            onClick={() => handleTicket(c)}
                          >
                            {ticketLoading === c.IDCONSULTATION ? "…" : "🎫 Ticket"}
                          </Button>
                        ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      <SalleConstante
        show={!!consultationConstante}
        onHide={() => setConsultationConstante(null)}
        consultation={consultationConstante}
        user={user}
      />
    </div>
  );
}
