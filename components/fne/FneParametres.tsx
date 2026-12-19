"use client";

import { useEffect, useState } from "react";
import { apiFne } from "./api";
import styles from "./fne.module.css";

interface Params {
  environnement: "sandbox" | "production";
  urlProduction: string;
  pointOfSale: string;
  establishment: string;
  codeTaxeDefaut: "TVA" | "TVAB" | "TVAC" | "TVAD";
  tokenRenseigne: boolean;
  tokenMasque: string;
  dernierSoldeStickers: number | null;
}

const CODES_TAXE: { code: string; label: string }[] = [
  { code: "TVA", label: "TVA — 18 %" },
  { code: "TVAB", label: "TVAB — 9 % (réduite)" },
  { code: "TVAC", label: "TVAC — 0 % (exonération conventionnelle)" },
  { code: "TVAD", label: "TVAD — 0 % (exonération légale)" },
];

/**
 * Paramètres FNE du tenant : environnement, identifiants DGI et code taxe par
 * défaut. Le token n'est jamais réaffiché ; saisir une nouvelle valeur le
 * remplace.
 */
export default function FneParametres({ onSaved }: { onSaved: () => void }) {
  const [params, setParams] = useState<Params | null>(null);
  const [apiToken, setApiToken] = useState("");
  const [chargement, setChargement] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "danger"; texte: string } | null>(null);

  const charger = async () => {
    setChargement(true);
    try {
      const data = await apiFne("/api/fne/parametres");
      setParams(data.data);
    } catch (e: any) {
      setMessage({ type: "danger", texte: e?.message || "Erreur de chargement" });
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => {
    charger();
  }, []);

  const maj = (champ: keyof Params, valeur: string) =>
    setParams((p) => (p ? { ...p, [champ]: valeur } : p));

  const enregistrer = async () => {
    if (!params || enCours) return;
    setEnCours(true);
    setMessage(null);
    try {
      const data = await apiFne("/api/fne/parametres", {
        method: "PUT",
        body: JSON.stringify({
          environnement: params.environnement,
          urlProduction: params.urlProduction,
          pointOfSale: params.pointOfSale,
          establishment: params.establishment,
          codeTaxeDefaut: params.codeTaxeDefaut,
          apiToken: apiToken || undefined,
        }),
      });
      setParams(data.data);
      setApiToken("");
      setMessage({ type: "success", texte: "Paramètres enregistrés." });
      onSaved();
    } catch (e: any) {
      setMessage({ type: "danger", texte: e?.message || "Erreur d'enregistrement" });
    } finally {
      setEnCours(false);
    }
  };

  if (chargement || !params) {
    return (
      <div className={`card ${styles.panel}`}>
        <div className="card-body text-center py-4 text-muted">
          <span className="spinner-border spinner-border-sm me-2"></span>Chargement…
        </div>
      </div>
    );
  }

  return (
    <div className={`card ${styles.panel}`}>
      <div className={`card-header ${styles.panelHeader}`}>
        <strong><i className="bi bi-gear me-2 text-primary"></i>Paramètres de connexion DGI</strong>
      </div>
      <div className="card-body">
        {!params.tokenRenseigne && (
          <div className="alert alert-info d-flex align-items-start gap-2">
            <i className="bi bi-info-circle mt-1"></i>
            <div className="small">
              <strong>Mode simulateur actif.</strong> Sans token API, les certifications sont simulées
              localement. Renseignez la clé API de votre espace FNE (onglet « Paramétrage » sur
              fne.dgi.gouv.ci) pour certifier réellement.
            </div>
          </div>
        )}

        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label fw-semibold">Environnement</label>
            <select
              className="form-select"
              value={params.environnement}
              onChange={(e) => maj("environnement", e.target.value)}
            >
              <option value="sandbox">Sandbox (tests DGI)</option>
              <option value="production">Production</option>
            </select>
            <div className="form-text">La production exige l'URL remise par la DGI.</div>
          </div>
          <div className="col-md-8">
            <label className="form-label fw-semibold">URL de production</label>
            <input
              className="form-control"
              value={params.urlProduction}
              onChange={(e) => maj("urlProduction", e.target.value)}
              placeholder="Transmise par la DGI après validation des spécimens"
              disabled={params.environnement !== "production"}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label fw-semibold">Token API</label>
            <input
              className="form-control"
              type="password"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              placeholder={params.tokenRenseigne ? `Actuel : ${params.tokenMasque}` : "Clé API de l'espace FNE"}
              autoComplete="off"
            />
            <div className="form-text">
              {params.tokenRenseigne ? `Renseigné (${params.tokenMasque}). Saisir une valeur le remplace.` : "Non renseigné."}
            </div>
          </div>
          <div className="col-md-3">
            <label className="form-label fw-semibold">Point de vente</label>
            <input
              className="form-control"
              value={params.pointOfSale}
              onChange={(e) => maj("pointOfSale", e.target.value)}
              placeholder="Code déclaré"
            />
          </div>
          <div className="col-md-3">
            <label className="form-label fw-semibold">Établissement</label>
            <input
              className="form-control"
              value={params.establishment}
              onChange={(e) => maj("establishment", e.target.value)}
              placeholder="Code déclaré"
            />
          </div>
          <div className="col-md-6">
            <label className="form-label fw-semibold">Code taxe par défaut</label>
            <select
              className="form-select"
              value={params.codeTaxeDefaut}
              onChange={(e) => maj("codeTaxeDefaut", e.target.value)}
            >
              {CODES_TAXE.map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </select>
            <div className="form-text">Appliqué à chaque ligne de facture certifiée.</div>
          </div>
          <div className="col-md-6 d-flex align-items-end justify-content-between">
            {typeof params.dernierSoldeStickers === "number" && (
              <div>
                <div className="fs-4 fw-bold text-primary">{params.dernierSoldeStickers}</div>
                <div className="text-muted small">stickers restants (dernier solde connu)</div>
              </div>
            )}
            <button className="btn btn-primary ms-auto" disabled={enCours} onClick={enregistrer}>
              {enCours ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-save me-1"></i>}
              Enregistrer
            </button>
          </div>
        </div>

        {message && (
          <div className={`alert alert-${message.type} d-flex align-items-center gap-2 mt-3 mb-0`}>
            <i className={`bi ${message.type === "success" ? "bi-check-circle" : "bi-exclamation-triangle"}`}></i>
            {message.texte}
          </div>
        )}

        <hr />
        <div className="small text-muted">
          <i className="bi bi-shield-check me-1"></i>
          Chaque certification consomme un sticker électronique (~20 F TTC) débité du crédit prépayé
          de l'entreprise sur la plateforme FNE. Les avoirs sont émis depuis l'onglet « Factures
          certifiées ».
        </div>
      </div>
    </div>
  );
}
