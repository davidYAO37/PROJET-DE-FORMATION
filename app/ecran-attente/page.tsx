"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SERVICE_FILE_LABELS, VOIX_DEFAUT, type ParametresVoix, type ServiceFile } from "@/lib/salleAttente";
import { jouerCarillon, parler, phraseAppel } from "@/lib/annonceVocale";

interface Appel {
  id: string;
  numero: number;
  codePrestation?: string | null;
  nomComplet: string;
  service: string;
  serviceLibelle: string;
  poste?: string;
  nb: number;
  date: string;
  statut: string;
}

interface EcranData {
  ecran: { nom: string; services: string[] };
  annonce: { voix: boolean; repetitions: number; carillon: boolean } & ParametresVoix;
  appels: Appel[];
  enAttente: Record<string, number>;
  heureServeur: string;
}

const fmtNumero = (n: number) => String(n).padStart(3, "0");
// Numéro montré/annoncé : le code prestation (ex. « JK012 ») quand il existe.
const numeroTicket = (a: { numero: number; codePrestation?: string | null }) => a.codePrestation || fmtNumero(a.numero);

export default function EcranAttentePage() {
  const [donnees, setDonnees] = useState<EcranData | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [sonActif, setSonActif] = useState(false);
  const [heure, setHeure] = useState(new Date());
  const [derniereAnnonce, setDerniereAnnonce] = useState<string | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const connusRef = useRef<Set<string> | null>(null); // null = premier chargement
  const fileAnnoncesRef = useRef<Appel[]>([]);
  const annonceEnCoursRef = useRef(false);
  const annonceRef = useRef({ voix: true, repetitions: 2, carillon: true, ...VOIX_DEFAUT });
  const jetonRef = useRef("");

  useEffect(() => {
    const interval = setInterval(() => setHeure(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const parlerAppel = useCallback(async (appel: Appel) => {
    const a = annonceRef.current;
    if (a.voix) await parler(phraseAppel({ ...appel, numero: numeroTicket(appel) }, a), a.repetitions, a);
  }, []);

  const viderFile = useCallback(async () => {
    if (annonceEnCoursRef.current) return;
    annonceEnCoursRef.current = true;
    while (fileAnnoncesRef.current.length) {
      const appel = fileAnnoncesRef.current.shift()!;
      setDerniereAnnonce(`${appel.id}:${appel.nb}`);
      try {
        if (annonceRef.current.carillon && audioRef.current) await jouerCarillon(audioRef.current);
        await parlerAppel(appel);
      } catch {
        /* annonce silencieuse */
      }
    }
    annonceEnCoursRef.current = false;
    setTimeout(() => setDerniereAnnonce(null), 8000);
  }, [parlerAppel]);

  const charger = useCallback(async () => {
    try {
      const res = await fetch("/api/salle-attente/ecran", {
        headers: { Authorization: `Bearer ${jetonRef.current}` },
        cache: "no-store",
      });
      if (!res.ok) {
        setErreur(res.status === 401 ? "Jeton d'écran invalide ou révoqué. Régénérez le lien dans le paramétrage." : "Erreur de chargement.");
        return;
      }
      const data: EcranData = await res.json();
      annonceRef.current = data.annonce;
      setDonnees(data);
      setErreur(null);

      const cles = data.appels.map((a) => `${a.id}:${a.nb}`);
      if (connusRef.current === null) {
        // Premier chargement : ne pas annoncer les appels déjà présents.
        connusRef.current = new Set(cles);
      } else {
        const nouveaux = data.appels.filter((a) => !connusRef.current!.has(`${a.id}:${a.nb}`));
        for (const c of cles) connusRef.current.add(c);
        if (nouveaux.length && sonActif) {
          fileAnnoncesRef.current.push(...[...nouveaux].reverse());
          viderFile();
        } else if (nouveaux.length) {
          setDerniereAnnonce(`${nouveaux[0].id}:${nouveaux[0].nb}`);
          setTimeout(() => setDerniereAnnonce(null), 8000);
        }
      }
    } catch {
      // Reconnexion silencieuse en cas d'erreur réseau : le cycle suivant réessaie.
    }
  }, [sonActif, viderFile]);

  useEffect(() => {
    const hash = window.location.hash;
    jetonRef.current = new URLSearchParams(hash.slice(1)).get("t") || (hash.startsWith("#t=") ? hash.slice(3) : "");
    if (!jetonRef.current) {
      setErreur("Aucun jeton fourni. Utilisez le lien complet généré dans le paramétrage.");
      return;
    }
    charger();
    const interval = setInterval(charger, 3000);
    return () => clearInterval(interval);
  }, [charger]);

  const activerSon = async () => {
    try {
      audioRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      await audioRef.current.resume();
      if (window.speechSynthesis) window.speechSynthesis.getVoices();
      setSonActif(true);
    } catch {
      setSonActif(true); // annonce visuelle uniquement
    }
  };

  const appelCourant = donnees?.appels?.[0] || null;
  const precedents = donnees?.appels?.slice(1, 8) || [];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#0b1220",
        color: "#fff",
        padding: "2vh 3vw",
        display: "flex",
        flexDirection: "column",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div className="d-flex justify-content-between align-items-center" style={{ borderBottom: "2px solid #1e293b", paddingBottom: "1vh" }}>
        <div style={{ fontSize: "3.5vh", fontWeight: 700 }}>
          {donnees?.ecran?.nom || "Salle d'attente"}
        </div>
        <div style={{ fontSize: "4.5vh", fontVariantNumeric: "tabular-nums" }}>
          {heure.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>
      </div>

      {erreur ? (
        <div style={{ margin: "auto", fontSize: "3.5vh", color: "#f87171", textAlign: "center" }}>{erreur}</div>
      ) : !donnees ? (
        <div style={{ margin: "auto", fontSize: "3vh", color: "#94a3b8" }}>Connexion…</div>
      ) : (
        <div className="d-flex flex-grow-1" style={{ gap: "3vw", paddingTop: "2vh", minHeight: 0 }}>
          <div style={{ flex: 2, display: "flex", flexDirection: "column", justifyContent: "center" }}>
            {appelCourant ? (
              <div
                key={`${appelCourant.id}:${appelCourant.nb}`}
                style={{
                  textAlign: "center",
                  animation: derniereAnnonce === `${appelCourant.id}:${appelCourant.nb}` ? "sa-clignote 1s ease-in-out 6" : undefined,
                }}
              >
                <div style={{ fontSize: "3vh", color: "#38bdf8", letterSpacing: 2 }}>NUMÉRO APPELÉ</div>
                <div style={{ fontSize: "20vh", fontWeight: 800, lineHeight: 1.1 }}>{numeroTicket(appelCourant)}</div>
                <div style={{ fontSize: "6vh", fontWeight: 600 }}>{appelCourant.nomComplet}</div>
                <div style={{ fontSize: "4vh", color: "#fbbf24", marginTop: "1vh" }}>
                  {appelCourant.poste || appelCourant.serviceLibelle}
                  {appelCourant.nb > 1 ? ` · rappel ${appelCourant.nb}` : ""}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", fontSize: "4vh", color: "#64748b" }}>Aucun appel en cours</div>
            )}
          </div>
          <div style={{ flex: 1, borderLeft: "2px solid #1e293b", paddingLeft: "2vw", overflow: "hidden" }}>
            <div style={{ fontSize: "2.5vh", color: "#94a3b8", marginBottom: "1vh" }}>DERNIERS APPELS</div>
            {precedents.map((a) => (
              <div key={`${a.id}:${a.nb}`} style={{ display: "flex", gap: "1.5vw", alignItems: "baseline", padding: "0.8vh 0", borderBottom: "1px solid #1e293b" }}>
                <span style={{ fontSize: "4.5vh", fontWeight: 700 }}>{numeroTicket(a)}</span>
                <span style={{ fontSize: "2.8vh", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.nomComplet}</span>
                <span style={{ fontSize: "2.2vh", color: "#fbbf24", whiteSpace: "nowrap" }}>{a.poste || a.serviceLibelle}</span>
              </div>
            ))}
            <div style={{ marginTop: "2vh", fontSize: "2.2vh", color: "#94a3b8" }}>
              {Object.entries(donnees.enAttente).map(([s, n]) => (
                <div key={s}>
                  {SERVICE_FILE_LABELS[s as ServiceFile] || s} : <strong style={{ color: "#fff" }}>{n}</strong> en attente
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {!sonActif && !erreur && (!donnees || donnees.annonce.voix || donnees.annonce.carillon) && (
        <button
          onClick={activerSon}
          style={{
            position: "absolute",
            bottom: "3vh",
            right: "3vw",
            fontSize: "2.5vh",
            padding: "1vh 2vw",
            borderRadius: 12,
            border: "none",
            background: "#2563eb",
            color: "#fff",
            cursor: "pointer",
          }}
        >
          🔊 Activer le son
        </button>
      )}

      <style jsx global>{`
        @keyframes sa-clignote {
          0%, 100% { background: transparent; }
          50% { background: rgba(59, 130, 246, 0.35); }
        }
        body { overflow: hidden; }
      `}</style>
    </div>
  );
}
