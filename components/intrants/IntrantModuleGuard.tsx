"use client";

import { ReactNode } from "react";
import { useIntrantsAcces } from "@/hooks/useIntrantsAcces";

const MESSAGES: Record<string, string> = {
  desactive: "La gestion des intrants n'est pas activée pour cette entreprise.",
  service: "Votre service n'est pas autorisé à accéder à la gestion des intrants.",
  action: "Vous n'êtes pas autorisé à accéder à la gestion des intrants. Contactez l'administrateur.",
};

/**
 * Garde d'accès au module intrants (calqué sur LicenceModuleGuard).
 * L'API reste la barrière réelle ; ce composant évite d'afficher un écran
 * cassé quand l'accès est refusé.
 */
export default function IntrantModuleGuard({ children }: { children: ReactNode }) {
  const { acces, loading, autorise } = useIntrantsAcces();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: "40vh" }}>
        <div className="spinner-border text-primary" role="status" />
      </div>
    );
  }

  if (!autorise) {
    return (
      <div className="container py-5">
        <div className="alert alert-warning d-flex align-items-center gap-2" role="alert">
          <i className="bi bi-shield-lock fs-4"></i>
          <div>
            <strong>Accès restreint</strong>
            <div className="small">{MESSAGES[acces?.motif || "action"]}</div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
