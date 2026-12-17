"use client";

import { useEffect, useState } from "react";
import { Alert, Spinner } from "react-bootstrap";

/**
 * Garde du module `salle_attente` : inclusion explicite obligatoire dans
 * `Entreprise.modules` (aucun repli « modules vides = tout », admin inclus),
 * identique aux modules de gestion administrative.
 */
export default function SalleAttenteGuard({ children }: { children: React.ReactNode }) {
  const [etat, setEtat] = useState<"chargement" | "ok" | "refuse">("chargement");

  useEffect(() => {
    fetch("/api/licence/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const autorise = !!data && !data.isBlocked && Array.isArray(data.modules) && data.modules.includes("salle_attente");
        setEtat(autorise ? "ok" : "refuse");
      })
      .catch(() => setEtat("refuse"));
  }, []);

  if (etat === "chargement") {
    return (
      <div className="text-center p-5">
        <Spinner animation="border" />
      </div>
    );
  }
  if (etat === "refuse") {
    return (
      <Alert variant="warning" className="m-3">
        <strong>Module non inclus</strong> — Le système d&apos;appel en salle d&apos;attente
        n&apos;est pas inclus dans votre licence actuelle.
      </Alert>
    );
  }
  return <>{children}</>;
}
