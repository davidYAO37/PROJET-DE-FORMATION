// Helpers partagés du module FNE (côté client).

export const nomUtilisateur = () => {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("nom_utilisateur") || localStorage.getItem("userName") || "";
};

export async function apiFne(url: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-user-name": nomUtilisateur(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || data?.message || `Erreur ${res.status}`);
  }
  return data;
}

export type FneStatut = "a_certifier" | "en_cours" | "certifiee" | "erreur" | "avoir_emis";

export interface LigneFne {
  factureId: string;
  numfacture: string;
  patient: string;
  societe: string;
  montant: number;
  soldee: boolean;
  resteAPayer: number;
  montantEncaisse?: number;
  statutPaiement: string;
  date: string;
  modePaiement: string;
  statut: FneStatut;
  fneDocumentId: string | null;
  referenceFne: string | null;
  tokenQr: string | null;
  certifieLe: string | null;
  certifiePar: string | null;
  erreur: string | null;
  tentatives: number;
  nbAvoirs: number;
}

export interface ResultatCertification {
  factureId: string;
  numfacture?: string;
  success: boolean;
  referenceFne?: string;
  simulateur?: boolean;
  error?: string;
}

export const STATUT_META: Record<FneStatut, { label: string; badge: string }> = {
  a_certifier: { label: "À certifier", badge: "bg-secondary" },
  en_cours: { label: "En cours", badge: "bg-info text-dark" },
  certifiee: { label: "Certifiée", badge: "bg-success" },
  erreur: { label: "En erreur", badge: "bg-danger" },
  avoir_emis: { label: "Avoir émis", badge: "bg-dark" },
};

export const formatDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";

export const formatMontant = (n?: number | null) =>
  `${Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} F`;
