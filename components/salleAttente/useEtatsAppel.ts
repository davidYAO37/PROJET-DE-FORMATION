"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ServiceFile, StatutTicket } from "@/lib/salleAttente";
import { useSalleAttenteAcces } from "@/hooks/useSalleAttenteAcces";

export interface EtatAppel {
  numero: number;
  codePrestation?: string | null;
  statut: StatutTicket;
  serviceCourant: string;
  dernierAppel?: { date: string; poste: string; nb: number } | null;
}

interface TicketApi {
  _id: string;
  numero: number;
  codePrestation?: string | null;
  statut: StatutTicket;
  serviceCourant: string;
  reference?: string;
  dernierAppel?: { date: string; poste: string; nb: number } | null;
}

/**
 * États d'appel des lignes métier affichées (références "<type>:<id>").
 * Aucun appel réseau tant que le module n'est pas inclus dans la licence.
 */
export function useEtatsAppel(service: ServiceFile, references: string[], intervalleMs = 8000) {
  const moduleActif = useSalleAttenteAcces();
  const [etats, setEtats] = useState<Record<string, EtatAppel>>({});
  const cle = references.filter(Boolean).slice(0, 200).join(",");
  const cleRef = useRef(cle);
  cleRef.current = cle;

  const charger = useCallback(async () => {
    const refs = cleRef.current;
    if (!refs) return;
    try {
      const res = await fetch(`/api/salle-attente/tickets?service=${service}&references=${encodeURIComponent(refs)}`);
      if (!res.ok) return;
      const data = await res.json();
      const map: Record<string, EtatAppel> = {};
      for (const t of (data.data || []) as TicketApi[]) {
        if (t.reference) {
          map[t.reference] = {
            numero: t.numero,
            codePrestation: t.codePrestation,
            statut: t.statut,
            serviceCourant: t.serviceCourant,
            dernierAppel: t.dernierAppel,
          };
        }
      }
      setEtats(map);
    } catch {
      /* polling silencieux */
    }
  }, [service]);

  useEffect(() => {
    if (!moduleActif) return;
    charger();
    const interval = setInterval(charger, intervalleMs);
    return () => clearInterval(interval);
  }, [moduleActif, charger, cle, intervalleMs]);

  return { moduleActif, etats, rafraichir: charger };
}

export interface PosteService {
  _id: string;
  libelle: string;
  service: string;
}

/** Postes d'appel configurés (réglages du module). Vide si non licencié. */
export function usePostesAppel(moduleActif: boolean) {
  const [postes, setPostes] = useState<PosteService[]>([]);
  useEffect(() => {
    if (!moduleActif) return;
    let actif = true;
    fetch("/api/salle-attente/reglages")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => actif && setPostes(data?.data?.postes || []))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [moduleActif]);
  return postes;
}
