"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFne, LigneFne, ResultatCertification, STATUT_META, formatDate, formatMontant } from "./api";
import FneFiltres, { ValeursFiltresFne, FILTRES_INIT } from "./FneFiltres";
import FnePagination from "./FnePagination";
import styles from "./fne.module.css";

interface Props {
  peutGerer: boolean;
  onChange: () => void;
}

interface ResultatsLot {
  certifiees: number;
  total: number;
  resultats: ResultatCertification[];
}

/**
 * File de certification : factures à certifier + celles en erreur.
 * Sélection multiple ou certification unitaire ; aperçu du payload DGI
 * avant envoi ; les erreurs DGI restent visibles en ligne et rejouables.
 */
export default function FneFile({ peutGerer, onChange }: Props) {
  const [lignes, setLignes] = useState<LigneFne[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<"en_attente" | "erreur" | "toutes">("en_attente");
  const [filtres, setFiltres] = useState<ValeursFiltresFne>(FILTRES_INIT);
  const [chargement, setChargement] = useState(true);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [enCours, setEnCours] = useState(false);
  const [resultats, setResultats] = useState<ResultatsLot | null>(null);
  const [apercu, setApercu] = useState<{ ligne: LigneFne; payload: any } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const charger = async () => {
    setChargement(true);
    try {
      const params = new URLSearchParams({
        limit: String(pageSize),
        skip: String((page - 1) * pageSize),
      });
      if (recherche) params.set("q", recherche);
      if (filtres.du) params.set("du", filtres.du);
      if (filtres.au) params.set("au", filtres.au);
      if (filtres.assurance) params.set("assurance", filtres.assurance);
      if (filtres.medecin) params.set("medecin", filtres.medecin);
      if (filtre === "erreur") params.set("statut", "erreur");
      if (filtre === "en_attente") params.set("statut", "a_certifier,en_cours");
      const data = await apiFne(`/api/fne/factures?${params}`);
      setLignes(data.data?.lignes || []);
      setTotal(data.data?.total ?? 0);
      setSelection(new Set());
    } catch (e: any) {
      setToast(e?.message || "Erreur de chargement");
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(charger, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche, filtre, filtres, page, pageSize]);

  const selectionnables = useMemo(
    () =>
      lignes.filter(
        (l) => (l.statut === "a_certifier" || l.statut === "erreur") && l.soldee
      ),
    [lignes]
  );
  const toutCoche = selectionnables.length > 0 && selectionnables.every((l) => selection.has(l.factureId));

  const basculerTout = () => {
    setSelection(toutCoche ? new Set() : new Set(selectionnables.map((l) => l.factureId)));
  };

  const basculer = (id: string) => {
    const s = new Set(selection);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSelection(s);
  };

  const certifier = async (factureIds: string[]) => {
    if (!factureIds.length || enCours) return;
    setEnCours(true);
    try {
      const data = await apiFne("/api/fne/certifier", {
        method: "POST",
        body: JSON.stringify({ factureIds }),
      });
      setResultats(data.data);
      await charger();
      onChange();
    } catch (e: any) {
      setToast(e?.message || "Erreur de certification");
    } finally {
      setEnCours(false);
    }
  };

  const voirApercu = async (ligne: LigneFne) => {
    try {
      const data = await apiFne(`/api/fne/facture/${ligne.factureId}?apercu=1`);
      setApercu({ ligne, payload: data.data?.apercu });
    } catch (e: any) {
      setToast(e?.message || "Aperçu impossible");
    }
  };

  return (
    <div className={`card ${styles.panel}`}>
      <div className={`card-header ${styles.panelHeader} d-flex flex-wrap align-items-center gap-2`}>
        <strong><i className="bi bi-send-check me-2 text-primary"></i>File de certification</strong>
        <div className="btn-group btn-group-sm ms-2">
          {([
            ["en_attente", "À certifier"],
            ["erreur", "Erreurs"],
            ["toutes", "Toutes"],
          ] as const).map(([cle, label]) => (
            <button
              key={cle}
              className={`btn ${filtre === cle ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => { setFiltre(cle); setPage(1); }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ms-auto d-flex align-items-center gap-2">
          <input
            className="form-control form-control-sm"
            style={{ width: 220 }}
            placeholder="N° facture, patient, société…"
            value={recherche}
            onChange={(e) => { setRecherche(e.target.value); setPage(1); }}
          />
          {peutGerer && (
            <button
              className="btn btn-sm btn-success"
              disabled={!selection.size || enCours}
              onClick={() => certifier([...selection])}
            >
              {enCours ? (
                <><span className="spinner-border spinner-border-sm me-1"></span>Certification…</>
              ) : (
                <><i className="bi bi-lightning-charge-fill me-1"></i>Certifier la sélection ({selection.size})</>
              )}
            </button>
          )}
        </div>
      </div>

      <FneFiltres valeur={filtres} onChange={(v) => { setFiltres(v); setPage(1); }} />

      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead className="table-light">
            <tr>
              {peutGerer && (
                <th style={{ width: 36 }}>
                  <input type="checkbox" className="form-check-input" checked={toutCoche} onChange={basculerTout} />
                </th>
              )}
              <th>N° facture</th>
              <th>Patient / Société</th>
              <th>Date</th>
              <th className="text-end">Montant</th>
              <th>Paiement</th>
              <th>Statut</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {chargement && (
              <tr><td colSpan={8} className="text-center py-4 text-muted">
                <span className="spinner-border spinner-border-sm me-2"></span>Chargement…
              </td></tr>
            )}
            {!chargement && lignes.length === 0 && (
              <tr><td colSpan={8} className="text-center py-4 text-muted">
                <i className="bi bi-check2-circle fs-4 d-block mb-1 text-success"></i>
                Aucune facture dans cette vue.
              </td></tr>
            )}
            {!chargement && lignes.map((l) => {
              const meta = STATUT_META[l.statut];
              const cochable = (l.statut === "a_certifier" || l.statut === "erreur") && l.soldee;
              const bloqueeNonSoldee = (l.statut === "a_certifier" || l.statut === "erreur") && !l.soldee;
              return (
                <tr key={l.factureId}>
                  {peutGerer && (
                    <td>
                      {cochable && (
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={selection.has(l.factureId)}
                          onChange={() => basculer(l.factureId)}
                        />
                      )}
                    </td>
                  )}
                  <td className="fw-semibold">{l.numfacture || "—"}</td>
                  <td>
                    <div>{l.patient || "—"}</div>
                    {l.societe && <small className="text-muted">{l.societe}</small>}
                  </td>
                  <td>{formatDate(l.date)}</td>
                  <td className="text-end fw-semibold">
                    {formatMontant(l.montant)}
                    {!l.soldee && (
                      <div className="small text-warning fw-normal">
                        <i className="bi bi-exclamation-circle me-1"></i>Non soldée
                        {l.resteAPayer > 0 ? ` (${formatMontant(l.resteAPayer)})` : ""}
                      </div>
                    )}
                  </td>
                  <td><small className="text-muted">{l.modePaiement || "—"}</small></td>
                  <td>
                    <span className={`badge ${meta.badge}`}>{meta.label}</span>
                    {l.statut === "erreur" && l.erreur && (
                      <div className="small text-danger mt-1" style={{ maxWidth: 260 }}>{l.erreur}</div>
                    )}
                    {l.statut === "en_cours" && (
                      <div className="small text-muted mt-1">Requête en cours…</div>
                    )}
                  </td>
                  <td className="text-end">
                    <button
                      className="btn btn-sm btn-outline-secondary me-1"
                      title="Aperçu du contenu envoyé à la DGI"
                      onClick={() => voirApercu(l)}
                    >
                      <i className="bi bi-eye"></i>
                    </button>
                    {peutGerer && cochable && (
                      <button
                        className="btn btn-sm btn-outline-success"
                        disabled={enCours}
                        onClick={() => certifier([l.factureId])}
                      >
                        <i className="bi bi-lightning-charge"></i>
                      </button>
                    )}
                    {peutGerer && bloqueeNonSoldee && (
                      <button
                        className="btn btn-sm btn-outline-secondary"
                        disabled
                        title="Facture non soldée : elle doit être soldée avant certification"
                      >
                        <i className="bi bi-lock"></i>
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

      {/* Résultats du dernier lot */}
      {resultats && (
        <div className="modal show d-block" tabIndex={-1} style={{ background: "rgba(0,0,0,.4)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title"><i className="bi bi-list-check me-2"></i>Résultat de la certification</h6>
                <button className="btn-close" onClick={() => setResultats(null)}></button>
              </div>
              <div className="modal-body">
                <p className="mb-2">
                  <strong>{resultats.certifiees}</strong> / {resultats.total} facture(s) certifiée(s).
                </p>
                <ul className="list-group list-group-flush" style={{ maxHeight: 300, overflowY: "auto" }}>
                  {resultats.resultats.map((r) => (
                    <li key={r.factureId} className="list-group-item d-flex align-items-start gap-2 px-0">
                      <i className={`bi ${r.success ? "bi-check-circle-fill text-success" : "bi-x-circle-fill text-danger"}`}></i>
                      <div className="small">
                        <strong>{r.numfacture || r.factureId}</strong>
                        {r.referenceFne && <div className="text-muted">Réf. {r.referenceFne}{r.simulateur ? " (simulée)" : ""}</div>}
                        {r.error && <div className="text-danger">{r.error}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="modal-footer">
                <button className="btn btn-primary btn-sm" onClick={() => setResultats(null)}>Fermer</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Aperçu du payload DGI */}
      {apercu && (
        <div className="modal show d-block" tabIndex={-1} style={{ background: "rgba(0,0,0,.4)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title">
                  <i className="bi bi-eye me-2"></i>Aperçu — {apercu.ligne.numfacture}
                </h6>
                <button className="btn-close" onClick={() => setApercu(null)}></button>
              </div>
              <div className="modal-body">
                {apercu.payload?.erreur ? (
                  <div className="alert alert-danger mb-0"><i className="bi bi-exclamation-triangle me-2"></i>{apercu.payload.erreur}</div>
                ) : (
                  <pre className="bg-light border rounded p-3 small mb-0" style={{ maxHeight: 420, overflow: "auto" }}>
                    {JSON.stringify(apercu.payload?.payload ?? apercu.payload, null, 2)}
                  </pre>
                )}
              </div>
              <div className="modal-footer">
                {apercu.ligne.soldee === false && (
                  <span className="small text-warning me-auto">
                    <i className="bi bi-lock me-1"></i>Facture non soldée — certification impossible.
                  </span>
                )}
                {peutGerer && !apercu.payload?.erreur && apercu.ligne.soldee && (
                  <button
                    className="btn btn-success btn-sm"
                    onClick={() => { const id = apercu.ligne.factureId; setApercu(null); certifier([id]); }}
                  >
                    <i className="bi bi-lightning-charge me-1"></i>Certifier cette facture
                  </button>
                )}
                <button className="btn btn-outline-secondary btn-sm" onClick={() => setApercu(null)}>Fermer</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1080 }}>
          <div className="alert alert-danger shadow d-flex align-items-center gap-2 mb-0">
            <i className="bi bi-exclamation-triangle"></i>
            <span>{toast}</span>
            <button className="btn-close ms-2" onClick={() => setToast(null)}></button>
          </div>
        </div>
      )}
    </div>
  );
}
