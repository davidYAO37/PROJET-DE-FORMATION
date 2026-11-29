"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from "react-bootstrap";
import { apiIntrant, formatQte, Intrant } from "./api";
import ComboRecherche, { ComboOption } from "./ComboRecherche";
import styles from "./intrants.module.css";

const UNITES = ["test", "mL", "µL", "L", "g", "mg", "kg", "pièce", "unité", "cm", "mm", "UI", "%", "mmol/L", "g/L", "UI/mL"];

const moisDebut = () => { const d = new Date(); d.setDate(1); return d.toISOString().slice(0, 10); };
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export default function IntrantComparaison({ peutGerer = true, vue = "regles" }: { peutGerer?: boolean; vue?: "consommation" | "regles" }) {
  const [data, setData] = useState<any>(null);
  const [regles, setRegles] = useState<any[]>([]);
  const [intrants, setIntrants] = useState<Intrant[]>([]);
  const [debut, setDebut] = useState(moisDebut());
  const [fin, setFin] = useState(aujourdhui());
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState("");
  const [showRegle, setShowRegle] = useState(false);
  const [infoVisible, setInfoVisible] = useState(true);
  const [form, setForm] = useState({ intrantId: "", prestation: "", idActe: "", familleActe: "", consommationTheorique: "", uniteConsommation: "" });
  const [edition, setEdition] = useState<any>(null);
  const [analyses, setAnalyses] = useState<{ idActe?: string; libelle: string }[]>([]);
  const [familles, setFamilles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const charger = async () => {
    setChargement(true);
    setErreur("");
    try {
      const [comp, reg, cat, src] = await Promise.all([
        apiIntrant(`/api/intrants/comparaison?dateDebut=${debut}&dateFin=${fin}`),
        apiIntrant("/api/intrants/regles"),
        apiIntrant("/api/intrants?actif=true"),
        apiIntrant("/api/intrants/analyses"),
      ]);
      setData(comp.data);
      setRegles(reg.data || []);
      setIntrants(cat.data || []);
      setAnalyses(src.data?.analyses || []);
      setFamilles(src.data?.familles || []);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur de chargement");
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => { charger(); }, []);

  useEffect(() => {
    if (!infoVisible) return;
    const t = setTimeout(() => setInfoVisible(false), 30000);
    return () => clearTimeout(t);
  }, [infoVisible]);

  const formVide = { intrantId: "", prestation: "", idActe: "", familleActe: "", consommationTheorique: "", uniteConsommation: "" };

  const uniteIntrant = () => intrants.find((i) => String(i._id) === form.intrantId)?.uniteStock || "";

  const unitesProposees = () => {
    const u = uniteIntrant();
    return u && !UNITES.includes(u) ? [u, ...UNITES] : UNITES;
  };

  const ouvrirCreation = () => {
    setEdition(null);
    setForm(formVide);
    setShowRegle(true);
  };

  const ouvrirEdition = (r: any) => {
    setEdition(r);
    setForm({
      intrantId: r.intrantId ? String(r.intrantId) : "",
      prestation: r.prestation || "",
      idActe: r.idActe ? String(r.idActe) : "",
      familleActe: r.familleActe || "",
      consommationTheorique: r.consommationTheorique ?? "",
      uniteConsommation: r.uniteConsommation || "",
    });
    setShowRegle(true);
  };

  const choisirPrestation = (o: ComboOption | null) => {
    const a = o ? analyses.find((x) => x.libelle === o.label) : null;
    setForm({ ...form, prestation: o?.label || "", idActe: a?.idActe || "", familleActe: "" });
  };

  const choisirFamille = (o: ComboOption | null) => {
    setForm({ ...form, familleActe: o?.label || "", prestation: "", idActe: "" });
  };

  const enregistrerRegle = async () => {
    setSaving(true);
    try {
      const payload = {
        intrantId: form.intrantId,
        prestation: form.prestation,
        familleActe: form.familleActe,
        idActe: form.idActe,
        consommationTheorique: Number(form.consommationTheorique),
        uniteConsommation: form.uniteConsommation || uniteIntrant() || undefined,
      };
      if (edition) {
        await apiIntrant(`/api/intrants/regles/${edition._id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiIntrant("/api/intrants/regles", { method: "POST", body: JSON.stringify(payload) });
      }
      setShowRegle(false);
      setEdition(null);
      setForm(formVide);
      charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const supprimerRegle = async (id: string) => {
    try { await apiIntrant(`/api/intrants/regles/${id}`, { method: "DELETE" }); charger(); }
    catch (e) { setErreur(e instanceof Error ? e.message : "Erreur"); }
  };

  const badgeEcart = (l: any) => {
    if (l.theorique <= 0 && l.utilise <= 0) return <Badge bg="secondary">—</Badge>;
    if (l.ecartPct === null) return <Badge bg="warning">théorique nul</Badge>;
    const abs = Math.abs(l.ecartPct);
    const bg = abs <= 10 ? "success" : abs <= 25 ? "warning" : "danger";
    return <Badge bg={bg}>{l.ecart > 0 ? "+" : ""}{l.ecartPct}%</Badge>;
  };

  return (
    <>
      {vue === "consommation" && (
        <Card className={`${styles.panel} mb-3`}>
          <Card.Body className="d-flex flex-wrap gap-2 align-items-end">
            <div><Form.Label className="mb-0 small">Du</Form.Label><Form.Control type="date" value={debut} onChange={(e) => setDebut(e.target.value)} /></div>
            <div><Form.Label className="mb-0 small">Au</Form.Label><Form.Control type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></div>
            <Button variant="primary" onClick={charger} disabled={chargement}><i className="bi bi-arrow-clockwise me-1"></i>Actualiser</Button>
          </Card.Body>
        </Card>
      )}

      {erreur && <Alert variant="danger">{erreur}</Alert>}

      {vue === "consommation" && (chargement && !data ? (
        <div className="text-center p-4"><Spinner animation="border" /></div>
      ) : data && (
        <>
          {infoVisible && (
            <Alert variant="info" className="py-2 small" dismissible onClose={() => setInfoVisible(false)}>
              <i className="bi bi-info-circle me-1"></i>
              Lecture seule : l'activité provient des lignes de prestation biologiques ({data.base}), la consommation des bons d'utilisation validés.
              L'écart inclut contrôles, calibrations, reprises et quantités déclarées à tort comme utilisations.
            </Alert>
          )}

          <Card className={`${styles.panel} mb-3`}>
            <Card.Header className={styles.panelHeader}><h6 className="mb-0"><i className="bi bi-bar-chart me-2 text-primary"></i>Consommation réelle vs théorique</h6></Card.Header>
            <div className="table-responsive">
              <Table hover size="sm" className="mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Intrant</th><th>Analyse ciblée</th><th className="text-end">Analyses</th>
                    <th className="text-end">Conso / analyse</th><th className="text-end">Théorique</th>
                    <th className="text-end">Utilisé</th><th className="text-end">Écart</th><th className="text-end">Écart %</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lignes.map((l: any) => (
                    <tr key={l.regleId}>
                      <td>{l.designation} <span className="text-muted small">({l.unite})</span></td>
                      <td>{l.cible}</td>
                      <td className="text-end">{formatQte(l.nbAnalyses)}</td>
                      <td className="text-end">{formatQte(l.consommationTheorique)}</td>
                      <td className="text-end">{formatQte(l.theorique)}</td>
                      <td className="text-end fw-semibold">{formatQte(l.utilise)}</td>
                      <td className={`text-end fw-semibold ${l.ecart > 0 ? "text-danger" : "text-success"}`}>{l.ecart > 0 ? "+" : ""}{formatQte(l.ecart)}</td>
                      <td className="text-end">{badgeEcart(l)}</td>
                    </tr>
                  ))}
                  {!data.lignes.length && <tr><td colSpan={8} className="text-center text-muted py-4">Aucune règle de correspondance active. Créez-en une pour comparer.</td></tr>}
                </tbody>
              </Table>
            </div>
          </Card>

          {data.intrantsSansRegle?.length > 0 && (
            <Card className={`${styles.panel} mb-3`}>
              <Card.Header className={styles.panelHeader}><h6 className="mb-0 text-muted">Intrants utilisés sans correspondance</h6></Card.Header>
              <div className="table-responsive">
                <Table size="sm" className="mb-0">
                  <tbody>
                    {data.intrantsSansRegle.map((i: any) => (
                      <tr key={i.intrantId}><td>{i.designation}</td><td className="text-end">{formatQte(i.utilise)} {i.unite}</td></tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </Card>
          )}
        </>
      ))}

      {vue === "regles" && (
        <Card className={styles.panel}>
          <Card.Header className={`${styles.panelHeader} d-flex flex-wrap align-items-center gap-2`}>
            <h6 className="mb-0 me-auto"><i className="bi bi-diagram-2 me-2 text-primary"></i>Règles de correspondance</h6>
            {chargement && <Spinner size="sm" animation="border" />}
            {peutGerer && (
              <>
                <Button size="sm" variant="outline-success" onClick={async () => {
                  try {
                    const r = await apiIntrant("/api/intrants/init-regles", { method: "POST", body: "{}" });
                    alert(r.message);
                    charger();
                  } catch (e) { setErreur(e instanceof Error ? e.message : "Erreur"); }
                }}><i className="bi bi-magic me-1"></i>Règles par défaut</Button>
                <Button size="sm" variant="primary" onClick={ouvrirCreation}>
                  <i className="bi bi-plus-lg me-1"></i>Règle de correspondance
                </Button>
              </>
            )}
          </Card.Header>
          <div className="table-responsive">
            <Table hover size="sm" className="mb-0 align-middle">
              <thead className="table-light"><tr><th>Intrant</th><th>Analyse</th><th className="text-end">Conso théorique</th><th>Statut</th><th></th></tr></thead>
              <tbody>
                {regles.map((r) => (
                  <tr key={r._id} className={r.actif ? "" : "text-muted"}>
                    <td>{r.intrant?.designation || "-"}</td>
                    <td>{r.prestation || r.familleActe || "Acte ciblé"}</td>
                    <td className="text-end">{formatQte(r.consommationTheorique)} {r.uniteConsommation || r.intrant?.uniteStock || ""}</td>
                    <td>{r.actif ? <Badge bg="success">Active</Badge> : <Badge bg="secondary">Inactive</Badge>}</td>
                    <td className="text-end">
                      {peutGerer && (
                        <>
                          <Button size="sm" variant="outline-primary" className="me-1" title="Modifier" onClick={() => ouvrirEdition(r)}><i className="bi bi-pencil"></i></Button>
                          <Button size="sm" variant="outline-secondary" className="me-1" onClick={async () => {
                            try { await apiIntrant(`/api/intrants/regles/${r._id}`, { method: "PUT", body: JSON.stringify({ actif: !r.actif }) }); charger(); } catch {}
                          }}><i className={`bi ${r.actif ? "bi-pause" : "bi-play"}`}></i></Button>
                          <Button size="sm" variant="outline-danger" onClick={() => supprimerRegle(r._id)}><i className="bi bi-trash"></i></Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {!regles.length && <tr><td colSpan={5} className="text-center text-muted py-3">{chargement ? "Chargement…" : "Aucune règle définie."}</td></tr>}
              </tbody>
            </Table>
          </div>
        </Card>
      )}

      <Modal show={showRegle} onHide={() => { setShowRegle(false); setEdition(null); setForm(formVide); }} centered size="lg">
        <Modal.Header closeButton className="border-0 pb-0">
          <Modal.Title className="d-flex align-items-center gap-2">
            <span className="rounded-3 bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center" style={{ width: 36, height: 36 }}>
              <i className={`bi ${edition ? "bi-pencil-square" : "bi-diagram-3"}`}></i>
            </span>
            <span>
              {edition ? "Modifier la règle" : "Nouvelle règle de correspondance"}
              <div className="small text-muted fw-normal">{edition ? "Ajustez l'intrant, la cible ou la consommation." : "Associez un intrant à une analyse — n'affecte jamais le stock."}</div>
            </span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="pt-3">
          <div className="small fw-semibold text-uppercase text-muted mb-1">
            <i className="bi bi-box-seam me-1"></i>Intrant concerné *
          </div>
          <Form.Select value={form.intrantId} onChange={(e) => setForm({ ...form, intrantId: e.target.value })}>
            <option value="">— Choisir un intrant —</option>
            {intrants.map((i) => <option key={i._id} value={i._id}>{i.designation} · {i.reference} ({i.uniteStock})</option>)}
          </Form.Select>

          <div className="small fw-semibold text-uppercase text-muted mb-2 mt-4">
            <i className="bi bi-bullseye me-1"></i>Cible de comparaison
            <span className="text-muted fw-normal text-lowercase"> — un seul des deux</span>
          </div>
          <Row className="g-2">
            <Col md={6}>
              <Form.Label className="small mb-1">Analyse précise</Form.Label>
              <ComboRecherche
                options={analyses.map((a) => ({ value: a.libelle, label: a.libelle }))}
                selected={form.prestation ? { value: form.prestation, label: form.prestation } : null}
                onSelect={choisirPrestation}
                placeholder="Rechercher une analyse..."
              />
            </Col>
            <Col md={6}>
              <Form.Label className="small mb-1">ou famille d'actes</Form.Label>
              <ComboRecherche
                options={familles.map((f) => ({ value: f, label: f }))}
                selected={form.familleActe ? { value: form.familleActe, label: form.familleActe } : null}
                onSelect={choisirFamille}
                placeholder="Rechercher une famille..."
              />
            </Col>
          </Row>

          <div className="small fw-semibold text-uppercase text-muted mb-1 mt-4">
            <i className="bi bi-calculator me-1"></i>Consommation théorique *
          </div>
          <InputGroup style={{ maxWidth: 340 }}>
            <Form.Control
              type="number" min={0} step="any"
              placeholder="Ex. 1"
              value={form.consommationTheorique}
              onChange={(e) => setForm({ ...form, consommationTheorique: e.target.value })}
            />
            <Form.Control
              list="intrant-unites"
              style={{ maxWidth: 130 }}
              placeholder="Unité"
              value={form.uniteConsommation || uniteIntrant()}
              onChange={(e) => setForm({ ...form, uniteConsommation: e.target.value })}
              title="Unité de la consommation"
            />
            <datalist id="intrant-unites">
              {unitesProposees().map((u) => <option key={u} value={u} />)}
            </datalist>
          </InputGroup>
          <Form.Text className="text-muted">
            Quantité d'intrant consommée par analyse, exprimée dans l'unité choisie (par défaut : unité de stock de l'intrant).
          </Form.Text>
        </Modal.Body>
        <Modal.Footer className="border-0 pt-0">
          <Button variant="light" onClick={() => { setShowRegle(false); setEdition(null); setForm(formVide); }}>Annuler</Button>
          <Button variant="primary" disabled={saving || !form.intrantId || !form.consommationTheorique || (!form.prestation && !form.familleActe && !form.idActe)} onClick={enregistrerRegle}>
            {saving ? <Spinner size="sm" animation="border" className="me-1" /> : <i className="bi bi-check-lg me-1"></i>}
            {edition ? "Enregistrer les modifications" : "Créer la règle"}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
