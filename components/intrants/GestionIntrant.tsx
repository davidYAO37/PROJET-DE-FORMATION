"use client";

import { useEffect, useState } from "react";
import { Badge, Nav, NavDropdown } from "react-bootstrap";
import { apiIntrant } from "./api";
import styles from "./intrants.module.css";
import { useIntrantsAcces } from "@/hooks/useIntrantsAcces";
import IntrantAlertes from "./IntrantAlertes";
import IntrantCatalogue from "./IntrantCatalogue";
import IntrantStock from "./IntrantStock";
import IntrantMouvementForm from "./IntrantMouvementForm";
import IntrantMouvementsListe from "./IntrantMouvementsListe";
import IntrantStatistiques from "./IntrantStatistiques";
import IntrantComparaison from "./IntrantComparaison";
import IntrantParametres from "./IntrantParametres";

const onglets = [
  { key: "alertes", label: "Alertes", icone: "bi-bell" },
  { key: "stock", label: "Stock", icone: "bi-clipboard-data" },
  { key: "catalogue", label: "Catalogue", icone: "bi-boxes" },
  { key: "reception", label: "Réception", icone: "bi-box-arrow-in-down" },
  { key: "utilisation", label: "Utilisation", icone: "bi-clipboard2-pulse" },
  { key: "perte", label: "Pertes", icone: "bi-trash" },
  { key: "ajustement", label: "Ajustement", icone: "bi-sliders" },
  { key: "mouvements", label: "Mouvements", icone: "bi-journal-text" },
  { key: "statistiques", label: "Statistiques", icone: "bi-bar-chart" },
  { key: "consommation", label: "Consommation", icone: "bi-clipboard2-data" },
  { key: "regles", label: "Règles", icone: "bi-diagram-2" },
];

const GROUPES = [
  { key: "vue", label: "Vue d'ensemble", icone: "bi-speedometer2", cles: ["alertes", "stock"] },
  { key: "catalogue", label: "Catalogue", icone: "bi-boxes", cles: ["catalogue"] },
  { key: "mouvements", label: "Mouvements", icone: "bi-arrow-left-right", cles: ["reception", "utilisation", "perte", "ajustement", "mouvements"] },
  { key: "analyses", label: "Analyses", icone: "bi-graph-up", cles: ["statistiques", "consommation", "regles"] },
  { key: "parametres", label: "Paramètres", icone: "bi-gear", cles: ["parametres"] },
];

/**
 * Module intrants laboratoire — entièrement autonome : aucun examen ni résultat
 * ne déclenche de mouvement. La comparaison avec l'activité labo est en
 * lecture seule, dans l'onglet "Comparaison labo".
 */
export default function GestionIntrant() {
  const [onglet, setOnglet] = useState("alertes");
  const [refreshKey, setRefreshKey] = useState(0);
  const [nbAlertes, setNbAlertes] = useState(0);
  const { isAdmin, niveau } = useIntrantsAcces();
  const peutGerer = niveau === "gestion" || niveau === "admin";

  // Onglets de saisie réservés au niveau "gestion" (admin et gestionnaire).
  const ONGLETS_GESTION = ["reception", "utilisation", "perte", "ajustement"];
  const ongletsVisibles = onglets.filter(
    (o) => niveau !== "lecture" || !ONGLETS_GESTION.includes(o.key)
  );
  const ongletsFinaux = isAdmin
    ? [...ongletsVisibles, { key: "parametres", label: "Paramètres", icone: "bi-gear" }]
    : ongletsVisibles;

  const groupesVisibles = GROUPES
    .map((g) => ({ ...g, items: ongletsFinaux.filter((o) => g.cles.includes(o.key)) }))
    .filter((g) => g.items.length > 0);

  const ongletActif = ongletsFinaux.find((o) => o.key === onglet);
  const groupeActif = groupesVisibles.find((g) => g.items.some((o) => o.key === onglet));

  const rafraichir = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    apiIntrant("/api/intrants/stock")
      .then((d) => {
        const a = d.data?.alertes;
        setNbAlertes((a?.sousSeuil?.length || 0) + (a?.perimes?.length || 0) + (a?.prochesPeremption?.length || 0));
      })
      .catch(() => setNbAlertes(0));
  }, [refreshKey]);

  return (
    <div className="container-fluid py-2">
      <div className={`${styles.hero} d-flex flex-wrap align-items-center mb-3 gap-2`}>
        <div className={styles.heroIcon}><i className="bi bi-eyedropper"></i></div>
        <div className="ms-2">
          <h5 className="mb-0">Intrants du laboratoire</h5>
          <small className="opacity-75">
            Réactifs, kits et consommables — stock autonome, sorties = quantités effectivement utilisées
          </small>
        </div>
        {nbAlertes > 0 && (
          <div className="ms-auto text-end">
            <div className="fs-5 fw-bold">{nbAlertes}</div>
            <small className="opacity-75">alerte{nbAlertes > 1 ? "s" : ""} active{nbAlertes > 1 ? "s" : ""}</small>
          </div>
        )}
      </div>

      <Nav variant="pills" className="mb-3 d-flex flex-wrap gap-1">
        {groupesVisibles.map((g) =>
          g.items.length === 1 ? (
            <Nav.Item key={g.key}>
              <Nav.Link
                active={onglet === g.items[0].key}
                onClick={() => setOnglet(g.items[0].key)}
                className="text-nowrap"
              >
                <i className={`bi ${g.items[0].icone} me-1`}></i>{g.items[0].label}
                {g.items[0].key === "alertes" && nbAlertes > 0 && <Badge bg="danger" pill className={styles.tabBadge}>{nbAlertes}</Badge>}
              </Nav.Link>
            </Nav.Item>
          ) : (
            <NavDropdown
              key={g.key}
              id={`intrants-groupe-${g.key}`}
              title={
                <>
                  <i className={`bi ${g.icone} me-1`}></i>{g.label}
                  {g.items.some((o) => o.key === onglet) && g.items.length > 1 && (
                    <span className="ms-1 opacity-75">· {g.items.find((o) => o.key === onglet)?.label}</span>
                  )}
                </>
              }
              active={g.items.some((o) => o.key === onglet)}
            >
              {g.items.map((o) => (
                <NavDropdown.Item key={o.key} active={onglet === o.key} onClick={() => setOnglet(o.key)} className="d-flex align-items-center">
                  <i className={`bi ${o.icone} me-2`}></i>{o.label}
                  {onglet === o.key && <i className="bi bi-check-lg ms-auto text-primary"></i>}
                  {o.key === "alertes" && nbAlertes > 0 && <Badge bg="danger" pill className={styles.tabBadge}>{nbAlertes}</Badge>}
                </NavDropdown.Item>
              ))}
            </NavDropdown>
          )
        )}
      </Nav>

      {ongletActif && groupeActif && (
        <div className="d-flex align-items-center gap-1 small text-muted mb-3 flex-wrap">
          <i className="bi bi-house-door"></i>
          <span>Intrants</span>
          {groupeActif.items.length > 1 && (
            <>
              <i className="bi bi-chevron-right" style={{ fontSize: "0.65rem" }}></i>
              <span>{groupeActif.label}</span>
            </>
          )}
          <i className="bi bi-chevron-right" style={{ fontSize: "0.65rem" }}></i>
          <span className="fw-semibold text-dark">{ongletActif.label}</span>
        </div>
      )}

      {onglet === "alertes" && <IntrantAlertes key={refreshKey} onAction={setOnglet} peutGerer={peutGerer} />}
      {onglet === "stock" && <IntrantStock key={refreshKey} />}
      {onglet === "catalogue" && <IntrantCatalogue peutGerer={peutGerer} />}
      {peutGerer && onglet === "reception" && <IntrantMouvementForm type="entree" onEnregistre={rafraichir} />}
      {peutGerer && onglet === "utilisation" && <IntrantMouvementForm type="utilisation" onEnregistre={rafraichir} />}
      {peutGerer && onglet === "perte" && <IntrantMouvementForm type="perte" onEnregistre={rafraichir} />}
      {peutGerer && onglet === "ajustement" && <IntrantMouvementForm type="ajustement" onEnregistre={rafraichir} />}
      {onglet === "mouvements" && <IntrantMouvementsListe refreshKey={refreshKey} peutGerer={peutGerer} />}
      {onglet === "statistiques" && <IntrantStatistiques />}
      {onglet === "consommation" && <IntrantComparaison vue="consommation" peutGerer={peutGerer} />}
      {onglet === "regles" && <IntrantComparaison vue="regles" peutGerer={peutGerer} />}
      {onglet === "parametres" && <IntrantParametres />}
    </div>
  );
}
