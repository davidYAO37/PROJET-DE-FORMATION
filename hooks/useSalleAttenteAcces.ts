"use client";

import { useEffect, useState } from "react";

/**
 * Vrai si le module `salle_attente` est inclus explicitement dans la licence
 * de l'entreprise (inclusion obligatoire : aucun repli sur une liste vide,
 * licence non bloquée). Utilisé pour masquer les entrées de menu pendant le
 * chargement ou quand le module n'est pas licencié.
 */
export function useSalleAttenteAcces() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let actif = true;
    fetch("/api/licence/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (actif) {
          setVisible(!!data && !data.isBlocked && Array.isArray(data.modules) && data.modules.includes("salle_attente"));
        }
      })
      .catch(() => actif && setVisible(false));
    return () => {
      actif = false;
    };
  }, []);

  return visible;
}
