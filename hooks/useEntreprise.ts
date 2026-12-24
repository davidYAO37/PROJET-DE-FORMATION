import { useState, useEffect } from 'react';

interface EntrepriseInfo {
  _id?: string;
  LogoE?: string;
  EnteteSociete?: string;
  PiedPageSociete?: string;
  NomSociete?: string;
  NCC?: string;
  travailleAvecApporteur?: boolean;
  appliquerTaxeHonoraireMedecin?: boolean;
  appliquerTaxeHonoraireApporteur?: boolean;
}

// Cache session : les modales de facturation (consultation, prestation, pharmacie)
// utilisent toutes ce hook. Sans cache, chaque montage refait /api/me puis
// /api/entreprise/[id] séquentiellement — c'était une source de lenteur à
// l'ouverture des modales. Les infos entreprise changent rarement en session ;
// en cas d'échec le cache est vidé pour permettre un nouvel essai.
let entreprisePromise: Promise<EntrepriseInfo | null> | null = null;

const chargerEntreprise = (): Promise<EntrepriseInfo | null> => {
  if (!entreprisePromise) {
    entreprisePromise = (async () => {
      try {
        const meRes = await fetch('/api/me', { cache: 'no-store' });
        if (!meRes.ok) return null;
        const meData = await meRes.json();
        const myEntrepriseId = meData?.user?.entrepriseId;
        if (!myEntrepriseId) return null;

        const res = await fetch(`/api/entreprise/${myEntrepriseId}`);
        if (!res.ok) return null;
        const data = await res.json();
        if (data) localStorage.setItem('IdEntreprise', myEntrepriseId);
        return data || null;
      } catch (error) {
        console.error('Erreur chargement entreprise:', error);
        entreprisePromise = null; // échec : nouvel essai possible
        return null;
      }
    })();
  }
  return entreprisePromise;
};

export const useEntreprise = () => {
  const [entreprise, setEntreprise] = useState<EntrepriseInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    chargerEntreprise().then((data) => {
      if (!cancelled) {
        setEntreprise(data);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { entreprise, loading };
};
