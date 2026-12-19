"use client";

import { useState, useEffect } from "react";

export interface FneAccesInfo {
  actif: boolean;
  autorise: boolean;
  niveau: "admin" | "gestion" | "lecture" | null;
  motif: "desactive" | "licence" | "action" | null;
  configure: boolean;
  environnement: "sandbox" | "production" | null;
  soldeStickers: number | null;
  isAdmin: boolean;
}

/**
 * Accès au module FNE pour l'utilisateur courant.
 * Source : GET /api/fne/statut (module licence "fne" + action
 * "fne_lecture" / "fne_gestion"). `autorise` pilote l'affichage du lien
 * sidebar et des pages ; `configure` indique si le token API est renseigné
 * (sinon le module fonctionne en mode simulateur).
 */
export const useFneAcces = () => {
  const [acces, setAcces] = useState<FneAccesInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/fne/statut", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setAcces(data?.data || null);
      })
      .catch(() => {
        if (!cancelled) setAcces(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { acces, loading, autorise: acces?.autorise === true };
};
