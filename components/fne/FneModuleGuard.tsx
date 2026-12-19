"use client";

import { ReactNode } from "react";
import { useFneAcces } from "@/hooks/useFneAcces";

const MESSAGES: Record<string, string> = {
  desactive: "Le module Facture normalisée (FNE) n'est pas inclus dans la licence de cette entreprise.",
  licence: "La licence de l'entreprise est bloquée. Contactez l'administrateur.",
  action: "Vous n'êtes pas autorisé à accéder au module FNE. Contactez l'administrateur.",
};

/**
 * Garde d'accès au module FNE (calqué sur IntrantModuleGuard).
 * L'API reste la barrière réelle ; ce composant évite d'afficher un écran
 * cassé quand l'accès est refusé.
 */
export default function FneModuleGuard({ children }: { children: ReactNode }) {
  const { acces, loading, autorise } = useFneAcces();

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
