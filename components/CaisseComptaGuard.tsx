"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { accesCaisseComptabilite } from "@/lib/permissions";

/**
 * Protège les pages de la section Trésorerie de la comptabilité (caisse,
 * états, budget, bilan). La section reste ouverte aux comptables non
 * personnalisés (comportement historique : la comptabilité fait la caisse) ;
 * pour un compte dont l'admin a personnalisé les services, le module
 * "caisse" doit être explicitement accordé.
 */
export default function CaisseComptaGuard({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"loading" | "allowed" | "denied">("loading");
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    fetch("/api/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const user = data?.user;
        if (user && accesCaisseComptabilite(user)) {
          setStatus("allowed");
        } else {
          setStatus("denied");
          setTimeout(() => {
            if (!cancelled) router.replace("/pages/servicecomptabilite/tcompta");
          }, 1200);
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("denied");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === "loading") {
    return <div className="text-center p-5">Chargement...</div>;
  }

  if (status === "denied") {
    return (
      <div className="d-flex align-items-center justify-content-center" style={{ minHeight: "60vh" }}>
        <div className="alert alert-danger text-center">
          <strong>Accès non autorisé</strong>
          <div>Le module caisse n&apos;est pas activé pour votre compte. Redirection...</div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
