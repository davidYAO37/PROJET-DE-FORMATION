"use client";

import { useEffect, useState } from "react";
import { apiFne } from "./api";
import styles from "./fne.module.css";
import { useFneAcces } from "@/hooks/useFneAcces";
import FneFile from "./FneFile";
import FneCertifiees from "./FneCertifiees";
import FneParametres from "./FneParametres";

const onglets = [
  { key: "file", label: "File de certification", icone: "bi-send-check" },
  { key: "certifiees", label: "Factures certifiées", icone: "bi-patch-check" },
  { key: "parametres", label: "Paramètres", icone: "bi-gear" },
];

/**
 * Module FNE (Facture Normalisée Électronique, DGI Côte d'Ivoire) :
 * certification différée des factures par la comptabilité/facturation.
 * Sans token API configuré, le module fonctionne en mode simulateur.
 */
export default function GestionFne() {
  const [onglet, setOnglet] = useState("file");
  const [refreshKey, setRefreshKey] = useState(0);
  const [compteurs, setCompteurs] = useState({ aCertifier: 0, certifiees: 0, erreurs: 0 });
  const { acces } = useFneAcces();
  const niveau = acces?.niveau;
  const peutGerer = niveau === "gestion" || niveau === "admin";
  const ongletsVisibles = onglets.filter((o) => o.key !== "parametres" || peutGerer);

  const rafraichir = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    const charger = async () => {
      try {
        const [attente, cert, err] = await Promise.all([
          apiFne("/api/fne/factures?statut=a_certifier&limit=1"),
          apiFne("/api/fne/factures?statut=certifiee&limit=1"),
          apiFne("/api/fne/factures?statut=erreur&limit=1"),
        ]);
        setCompteurs({
          aCertifier: attente.data?.total ?? 0,
          certifiees: cert.data?.total ?? 0,
          erreurs: err.data?.total ?? 0,
        });
      } catch {
        setCompteurs({ aCertifier: 0, certifiees: 0, erreurs: 0 });
      }
    };
    charger();
  }, [refreshKey]);

  return (
    <div className="container-fluid py-2">
      <div className={`${styles.hero} d-flex flex-wrap align-items-center mb-3 gap-2`}>
        <div className={styles.heroIcon}><i className="bi bi-qr-code"></i></div>
        <div className="ms-2">
          <h5 className="mb-0">Factures normalisées (FNE)</h5>
          <small className="opacity-75">
            Certification électronique DGI — factures, avoirs et stickers
          </small>
        </div>
        <div className="ms-auto d-flex align-items-center gap-3">
          {acces?.environnement === "sandbox" || !acces?.configure ? (
            <span className="badge bg-warning text-dark">
              <i className="bi bi-flask me-1"></i>
              {!acces?.configure ? "Mode simulateur" : "Sandbox (test)"}
            </span>
          ) : (
            <span className="badge bg-success"><i className="bi bi-cloud-check me-1"></i>Production</span>
          )}
          {typeof acces?.soldeStickers === "number" && (
            <div className="text-end">
              <div className="fs-5 fw-bold">{acces.soldeStickers}</div>
              <small className="opacity-75">stickers</small>
            </div>
          )}
        </div>
      </div>

      <div className="row g-3 mb-3">
        {[
          { label: "À certifier", valeur: compteurs.aCertifier, icone: "bi-hourglass-split", couleur: "#f59e0b" },
          { label: "Certifiées", valeur: compteurs.certifiees, icone: "bi-patch-check-fill", couleur: "#16a34a" },
          { label: "En erreur", valeur: compteurs.erreurs, icone: "bi-exclamation-triangle-fill", couleur: "#dc2626" },
        ].map((c) => (
          <div className="col-md-4" key={c.label}>
            <div className={`card ${styles.statCard} shadow-sm`}>
              <div className="card-body d-flex align-items-center gap-3 py-3">
                <div className={styles.statIcon} style={{ background: `${c.couleur}1a`, color: c.couleur }}>
                  <i className={`bi ${c.icone}`}></i>
                </div>
                <div>
                  <div className="fs-4 fw-bold">{c.valeur}</div>
                  <div className="text-muted small">{c.label}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ul className="nav nav-tabs mb-3">
        {ongletsVisibles.map((o) => (
          <li className="nav-item" key={o.key}>
            <button
              className={`nav-link ${onglet === o.key ? "active" : ""}`}
              onClick={() => setOnglet(o.key)}
            >
              <i className={`bi ${o.icone} me-1`}></i>
              {o.label}
            </button>
          </li>
        ))}
      </ul>

      {onglet === "file" && <FneFile key={`file-${refreshKey}`} peutGerer={peutGerer} onChange={rafraichir} />}
      {onglet === "certifiees" && <FneCertifiees key={`cert-${refreshKey}`} peutGerer={peutGerer} onChange={rafraichir} />}
      {onglet === "parametres" && peutGerer && <FneParametres onSaved={rafraichir} />}
    </div>
  );
}
