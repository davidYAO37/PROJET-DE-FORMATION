"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Card, Col, Container, Form, Row, Spinner } from "react-bootstrap";

const REFRESH_MS = 30000;

interface ServiceCatalogue { code: string; label: string }

interface Statut {
  actif: boolean;
  services: string[];
  servicesVisibles: string[];
  autorise: boolean;
  motif: "desactive" | "non_configure" | "service" | null;
  isAdmin: boolean;
  consentement: { par?: string; le?: string } | null;
  catalogueServices: ServiceCatalogue[];
}

const fmtMontant = (n: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n || 0) + " F";

const carte: React.CSSProperties = {
  border: "1px solid #dbe7f0",
  borderRadius: 12,
  boxShadow: "0 1px 4px rgba(26,82,118,0.06)",
};

export default function SuiviTempsReelPage() {
  const [statut, setStatut] = useState<Statut | null>(null);
  const [board, setBoard] = useState<any>(null);
  const [chargement, setChargement] = useState(true);
  const [selection, setSelection] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [maj, setMaj] = useState<Date | null>(null);
  const [erreur, setErreur] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const chargerStatut = useCallback(async () => {
    const res = await fetch("/api/suivi/statut");
    const json = await res.json();
    if (res.ok && json?.data) {
      setStatut(json.data);
      setSelection(json.data.services || []);
      return json.data as Statut;
    }
    setErreur(json?.error || "Impossible de charger le statut du suivi.");
    return null;
  }, []);

  const chargerBoard = useCallback(async () => {
    const res = await fetch("/api/suivi/tableau-bord");
    const json = await res.json();
    if (res.ok && json?.data) {
      setBoard(json.data);
      setMaj(new Date());
      setErreur("");
    } else {
      setErreur(json?.error || "Erreur de chargement du tableau de bord.");
    }
  }, []);

  useEffect(() => {
    (async () => {
      setChargement(true);
      const s = await chargerStatut();
      if (s?.autorise) {
        await chargerBoard();
        timer.current = setInterval(chargerBoard, REFRESH_MS);
      }
      setChargement(false);
    })();
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [chargerStatut, chargerBoard]);

  const enregistrerServices = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/suivi/parametres", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ services: selection }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Enregistrement impossible.");
      await chargerStatut();
      if (selection.length) await chargerBoard();
      alert("✅ Paramètres du suivi enregistrés.");
    } catch (e) {
      alert(`❌ ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  if (chargement) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="primary" />
      </Container>
    );
  }

  if (!statut?.actif) {
    return (
      <Container className="py-4" fluid>
        <Alert variant="secondary" className="m-3">
          <i className="bi bi-activity me-2"></i>
          Le suivi d&apos;activité en temps réel n&apos;est pas activé pour cette entreprise.
          Contactez l&apos;administrateur de la plateforme.
        </Alert>
      </Container>
    );
  }

  return (
    <Container fluid className="px-3 py-3" style={{ background: "#f4f8fb", minHeight: "100dvh" }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h4 className="mb-0" style={{ color: "#1a5276" }}>
            <i className="bi bi-activity me-2"></i>Suivi d&apos;activité en temps réel
          </h4>
          <small className="text-muted">
            Données limitées aux services acceptés par l&apos;entreprise
            {statut.consentement?.le &&
              ` — consentement de ${statut.consentement.par || "l'admin"} le ${new Date(statut.consentement.le).toLocaleString("fr-FR")}`}
          </small>
        </div>
        <div className="d-flex align-items-center gap-2">
          {maj && (
            <Badge bg="light" text="dark" className="border">
              <i className="bi bi-clock me-1"></i>Actualisé à {maj.toLocaleTimeString("fr-FR")}
            </Badge>
          )}
          <Badge bg="success">
            <i className="bi bi-arrow-repeat me-1"></i>Auto {REFRESH_MS / 1000}s
          </Badge>
          <Button size="sm" variant="outline-primary" onClick={chargerBoard}>
            <i className="bi bi-arrow-clockwise me-1"></i>Actualiser
          </Button>
        </div>
      </div>

      {erreur && <Alert variant="danger" className="py-2">{erreur}</Alert>}

      {statut.isAdmin && (
        <Card className="mb-3" style={carte}>
          <Card.Body className="py-3">
            <div className="d-flex flex-wrap align-items-center gap-3">
              <strong style={{ color: "#1a5276" }}>
                <i className="bi bi-shield-check me-1"></i>Services acceptés au suivi :
              </strong>
              {statut.catalogueServices.map((s) => (
                <Form.Check
                  key={s.code}
                  type="switch"
                  id={`suivi-svc-${s.code}`}
                  label={s.label}
                  checked={selection.includes(s.code)}
                  onChange={(e) =>
                    setSelection((prev) =>
                      e.target.checked ? [...prev, s.code] : prev.filter((c) => c !== s.code)
                    )
                  }
                />
              ))}
              <Button size="sm" variant="primary" onClick={enregistrerServices} disabled={saving}>
                {saving ? "Enregistrement…" : "Enregistrer le consentement"}
              </Button>
            </div>
            <small className="text-muted d-block mt-2">
              Seuls les services cochés remontent des indicateurs. Chaque modification est tracée
              (auteur et date) dans le consentement de l&apos;entreprise.
            </small>
          </Card.Body>
        </Card>
      )}

      {!statut.autorise && statut.motif === "non_configure" && (
        <Alert variant="warning">
          Aucun service n&apos;est encore accepté pour le suivi.{" "}
          {statut.isAdmin
            ? "Cochez les services ci-dessus puis enregistrez."
            : "Contactez l'administrateur de l'entreprise."}
        </Alert>
      )}
      {!statut.autorise && statut.motif === "service" && (
        <Alert variant="secondary">
          Votre service n&apos;est pas concerné par le suivi en temps réel.
        </Alert>
      )}

      {board && (
        <Row className="g-3">
          {board.caisse && (
            <Col lg={6} xl={4}>
              <Card style={carte} className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong style={{ color: "#1a5276" }}><i className="bi bi-cash-stack me-1"></i>Caisse</strong>
                    <Badge bg="info" text="dark">{board.caisse.nbJour} encaissement(s)</Badge>
                  </div>
                  <div className="fs-3 fw-bold" style={{ color: "#0f766e" }}>
                    {fmtMontant(board.caisse.totalJour)}
                  </div>
                  <div className="text-muted small mb-2">Encaissé aujourd&apos;hui</div>
                  {board.caisse.parMode.map((m: any) => (
                    <div key={m.mode} className="d-flex justify-content-between small border-top py-1">
                      <span>{m.mode}</span>
                      <span className="fw-semibold">{fmtMontant(m.montant)} ({m.nb})</span>
                    </div>
                  ))}
                  <div className="mt-2 small text-muted">CA 7 derniers jours :</div>
                  <div className="d-flex align-items-end gap-1" style={{ height: 48 }}>
                    {board.caisse.serie7j.map((s: any) => {
                      const max = Math.max(...board.caisse.serie7j.map((x: any) => x.total), 1);
                      return (
                        <div
                          key={s.date}
                          title={`${s.date} : ${fmtMontant(s.total)}`}
                          style={{
                            flex: 1,
                            height: `${Math.max(6, Math.round((s.total / max) * 44))}px`,
                            background: "#1a5276",
                            borderRadius: 3,
                          }}
                        />
                      );
                    })}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          )}

          {board.accueil && (
            <Col lg={6} xl={4}>
              <Card style={carte} className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong style={{ color: "#1a5276" }}><i className="bi bi-calendar-check me-1"></i>Accueil</strong>
                    <Badge bg="info" text="dark">{board.accueil.rdvJour} RDV aujourd&apos;hui</Badge>
                  </div>
                  {board.accueil.rdvParStatut.length === 0 && (
                    <div className="text-muted small">Aucun rendez-vous aujourd&apos;hui.</div>
                  )}
                  {board.accueil.rdvParStatut.map((s: any) => (
                    <div key={s.statut} className="d-flex justify-content-between small border-top py-1">
                      <span>{s.statut}</span>
                      <span className="fw-semibold">{s.nb}</span>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </Col>
          )}

          {board.laboratoire && (
            <Col lg={6} xl={4}>
              <Card style={carte} className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong style={{ color: "#1a5276" }}><i className="bi bi-eyedropper me-1"></i>Laboratoire</strong>
                  </div>
                  <div className="d-flex justify-content-between small border-top py-1">
                    <span>Examens à réceptionner</span>
                    <Badge bg="warning" text="dark">{board.laboratoire.aReceptionner}</Badge>
                  </div>
                  <div className="d-flex justify-content-between small border-top py-1">
                    <span>Résultats à saisir / techniquer</span>
                    <Badge bg="info" text="dark">{board.laboratoire.aSaisir}</Badge>
                  </div>
                  <div className="d-flex justify-content-between small border-top py-1">
                    <span>Envoyés au biologiste</span>
                    <Badge bg="success">{board.laboratoire.envoyesAuBiologiste}</Badge>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          )}

          {board.medecin && (
            <Col lg={6} xl={4}>
              <Card style={carte} className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong style={{ color: "#1a5276" }}><i className="bi bi-clipboard2-pulse me-1"></i>Consultations</strong>
                    <Badge bg="info" text="dark">{board.medecin.consultationsJour} aujourd&apos;hui</Badge>
                  </div>
                  {board.medecin.parMedecin.map((m: any) => (
                    <div key={m.medecin} className="d-flex justify-content-between small border-top py-1">
                      <span>{m.medecin}</span>
                      <span className="fw-semibold">{m.nb}</span>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </Col>
          )}

          {board.pharmacie && (
            <Col lg={6} xl={4}>
              <Card style={carte} className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong style={{ color: "#1a5276" }}><i className="bi bi-capsule me-1"></i>Pharmacie</strong>
                    <Badge bg="info" text="dark">{board.pharmacie.sortiesJour} sortie(s)</Badge>
                  </div>
                  <div className="fs-4 fw-bold" style={{ color: "#0f766e" }}>
                    {fmtMontant(board.pharmacie.montantJour)}
                  </div>
                  <div className="text-muted small">Ventes du jour — {board.pharmacie.quantiteJour} unité(s)</div>
                </Card.Body>
              </Card>
            </Col>
          )}
        </Row>
      )}
    </Container>
  );
}
