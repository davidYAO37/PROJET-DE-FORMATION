"use client";

import { useEffect, useState } from "react";
import { apiFne, LigneFne, STATUT_META, formatDate, formatMontant } from "./api";
import FneFiltres, { ValeursFiltresFne, FILTRES_INIT } from "./FneFiltres";
import FnePagination from "./FnePagination";
import { imprimerFactureFne } from "./impressionFne";
import { useEntreprise } from "@/hooks/useEntreprise";
import styles from "./fne.module.css";
import FneQr from "./FneQr";

interface Props {
  peutGerer: boolean;
  onChange: () => void;
}

interface AvoirCible {
  ligne: LigneFne;
}

/**
 * Factures certifiées : référence officielle, QR de vérification et émission
 * d'avoirs. Les documents restent consultables en lecture seule.
 */
export default function FneCertifiees({ peutGerer, onChange }: Props) {
  const [lignes, setLignes] = useState<LigneFne[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [recherche, setRecherche] = useState("");
  const [filtres, setFiltres] = useState<ValeursFiltresFne>(FILTRES_INIT);
  const [chargement, setChargement] = useState(true);
  const [avoirCible, setAvoirCible] = useState<AvoirCible | null>(null);
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "danger"; texte: string } | null>(null);
  const [qrOuvert, setQrOuvert] = useState<LigneFne | null>(null);
  const [impressionId, setImpressionId] = useState<string | null>(null);
  const { entreprise } = useEntreprise();

  const charger = async () => {
    setChargement(true);
    try {
      const params = new URLSearchParams({
        statut: "certifiee,avoir_emis",
        limit: String(pageSize),
        skip: String((page - 1) * pageSize),
      });
      if (recherche) params.set("q", recherche);
      if (filtres.du) params.set("du", filtres.du);
      if (filtres.au) params.set("au", filtres.au);
      if (filtres.assurance) params.set("assurance", filtres.assurance);
      if (filtres.medecin) params.set("medecin", filtres.medecin);
      const data = await apiFne(`/api/fne/factures?${params}`);
      const recues: LigneFne[] = data.data?.lignes || [];
      setLignes(recues);
      setTotal(data.data?.total ?? recues.length);
    } catch (e: any) {
      setToast({ type: "danger", texte: e?.message || "Erreur de chargement" });
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(charger, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche, filtres, page, pageSize]);

  const emettreAvoir = async () => {
    if (!avoirCible || !motif.trim() || enCours) return;
    setEnCours(true);
    try {
      const data = await apiFne("/api/fne/avoir", {
        method: "POST",
        body: JSON.stringify({ fneDocumentId: avoirCible.ligne.fneDocumentId, motif: motif.trim() }),
      });
      setToast({ type: "success", texte: `Avoir émis : ${data.data?.referenceFne || ""}` });
      setAvoirCible(null);
      setMotif("");
      await charger();
      onChange();
    } catch (e: any) {
      setToast({ type: "danger", texte: e?.message || "Erreur lors de l'émission de l'avoir" });
    } finally {
      setEnCours(false);
    }
  };

  const imprimer = async (ligne: LigneFne) => {
    if (impressionId) return;
    setImpressionId(ligne.factureId);
    const res = await imprimerFactureFne(ligne.factureId, entreprise);
    if (!res.ok) setToast({ type: "danger", texte: res.error || "Impression impossible" });
    setImpressionId(null);
  };

  return (
    <div className={`card ${styles.panel}`}>
      <div className={`card-header ${styles.panelHeader} d-flex flex-wrap align-items-center gap-2`}>
        <strong><i className="bi bi-patch-check me-2 text-success"></i>Factures certifiées</strong>
        <div className="ms-auto">
          <input
            className="form-control form-control-sm"
            style={{ width: 220 }}
            placeholder="N° facture, patient, société…"
            value={recherche}
            onChange={(e) => { setRecherche(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      <FneFiltres valeur={filtres} onChange={(v) => { setFiltres(v); setPage(1); }} />

      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead className="table-light">
            <tr>
              <th>N° facture</th>
              <th>Patient / Société</th>
              <th>Référence FNE</th>
              <th>Certifiée le</th>
              <th className="text-end">Montant</th>
              <th>Statut</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {chargement && (
              <tr><td colSpan={7} className="text-center py-4 text-muted">
                <span className="spinner-border spinner-border-sm me-2"></span>Chargement…
              </td></tr>
            )}
            {!chargement && lignes.length === 0 && (
              <tr><td colSpan={7} className="text-center py-4 text-muted">
                Aucune facture certifiée.
              </td></tr>
            )}
            {!chargement && lignes.map((l) => {
              const meta = STATUT_META[l.statut];
              return (
                <tr key={l.factureId}>
                  <td className="fw-semibold">{l.numfacture || "—"}</td>
                  <td>
                    <div>{l.patient || "—"}</div>
                    {l.societe && <small className="text-muted">{l.societe}</small>}
                  </td>
                  <td>
                    <code className="small">{l.referenceFne || "—"}</code>
                    {l.certifiePar && <div className="small text-muted">par {l.certifiePar}</div>}
                  </td>
                  <td>{formatDate(l.certifieLe)}</td>
                  <td className="text-end fw-semibold">{formatMontant(l.montant)}</td>
                  <td>
                    <span className={`badge ${meta.badge}`}>{meta.label}</span>
                    {l.nbAvoirs > 0 && <div className="small text-muted mt-1">{l.nbAvoirs} avoir(s)</div>}
                  </td>
                  <td className="text-end">
                    <button
                      className="btn btn-sm btn-outline-primary me-1"
                      title="Imprimer la facture avec le sticker FNE"
                      disabled={impressionId === l.factureId}
                      onClick={() => imprimer(l)}
                    >
                      {impressionId === l.factureId ? (
                        <span className="spinner-border spinner-border-sm"></span>
                      ) : (
                        <i className="bi bi-printer"></i>
                      )}
                    </button>
                    {l.tokenQr && (
                      <button
                        className="btn btn-sm btn-outline-secondary me-1"
                        title="QR de vérification"
                        onClick={() => setQrOuvert(l)}
                      >
                        <i className="bi bi-qr-code"></i>
                      </button>
                    )}
                    {peutGerer && l.statut === "certifiee" && (
                      <button
                        className="btn btn-sm btn-outline-danger"
                        title="Émettre un avoir"
                        onClick={() => { setAvoirCible({ ligne: l }); setMotif(""); }}
                      >
                        <i className="bi bi-arrow-counterclockwise"></i>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <FnePagination
        total={total}
        page={page}
        pageSize={pageSize}
        onChange={(p, s) => { setPage(p); setPageSize(s); }}
      />

      {/* QR de vérification */}
      {qrOuvert && (
        <div className="modal show d-block" tabIndex={-1} style={{ background: "rgba(0,0,0,.4)" }}>
          <div className="modal-dialog modal-sm modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title">Vérification — {qrOuvert.numfacture}</h6>
                <button className="btn-close" onClick={() => setQrOuvert(null)}></button>
              </div>
              <div className="modal-body text-center">
                <FneQr valeur={qrOuvert.tokenQr} taille={160} />
                <div className="small text-muted mt-2">
                  Réf. <code>{qrOuvert.referenceFne}</code>
                </div>
                <div className="small text-muted text-break" style={{ fontSize: "0.7rem" }}>{qrOuvert.tokenQr}</div>
              </div>
              <div className="modal-footer justify-content-center">
                <button
                  className="btn btn-primary btn-sm"
                  disabled={impressionId === qrOuvert.factureId}
                  onClick={() => imprimer(qrOuvert)}
                >
                  <i className="bi bi-printer me-1"></i>Imprimer la facture
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Émission d'avoir */}
      {avoirCible && (
        <div className="modal show d-block" tabIndex={-1} style={{ background: "rgba(0,0,0,.4)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title"><i className="bi bi-arrow-counterclockwise me-2 text-danger"></i>Avoir — {avoirCible.ligne.numfacture}</h6>
                <button className="btn-close" onClick={() => setAvoirCible(null)}></button>
              </div>
              <div className="modal-body">
                <p className="small text-muted">
                  Un avoir certifié sera émis auprès de la DGI pour la totalité de la facture
                  ({formatMontant(avoirCible.ligne.montant)}). Cette opération consomme un sticker.
                </p>
                <label className="form-label fw-semibold">Motif de l'avoir</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  placeholder="Ex. : facture annulée, erreur de montant…"
                />
              </div>
              <div className="modal-footer">
                <button className="btn btn-outline-secondary btn-sm" onClick={() => setAvoirCible(null)}>Annuler</button>
                <button className="btn btn-danger btn-sm" disabled={!motif.trim() || enCours} onClick={emettreAvoir}>
                  {enCours ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-arrow-counterclockwise me-1"></i>}
                  Émettre l'avoir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1080 }}>
          <div className={`alert alert-${toast.type} shadow d-flex align-items-center gap-2 mb-0`}>
            <i className={`bi ${toast.type === "success" ? "bi-check-circle" : "bi-exclamation-triangle"}`}></i>
            <span>{toast.texte}</span>
            <button className="btn-close ms-2" onClick={() => setToast(null)}></button>
          </div>
        </div>
      )}
    </div>
  );
}
