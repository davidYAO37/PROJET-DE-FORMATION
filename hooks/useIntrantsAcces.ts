"use client";

import { useState, useEffect } from "react";

export interface IntrantsAccesInfo {
  actif: boolean;
  services: string[];
  autorise: boolean;
  niveau: "admin" | "gestion" | "lecture" | null;
  motif: "desactive" | "service" | "action" | null;
  isAdmin: boolean;
}

/**
 * Accès au module intrants pour l'utilisateur courant.
 * Source : GET /api/intrants/statut (flags tenant + service + action
 * "intrants_lecture" / "intrants_gestion"). `autorise` pilote l'affichage du lien sidebar et des pages.
 */
export const useIntrantsAcces = () => {
  const [acces, setAcces] = useState<IntrantsAccesInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/intrants/statut", { cache: "no-store" })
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

  return {
    acces,
    loading,
    actif: acces?.actif === true,
    autorise: acces?.autorise === true,
    niveau: acces?.niveau ?? null,
    isAdmin: acces?.isAdmin === true,
  };
};
