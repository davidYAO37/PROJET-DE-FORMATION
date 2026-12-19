// Annonce sonore des appels (navigateur uniquement) : carillon WebAudio +
// synthèse vocale française. Partagé par l'écran TV et le PC de l'agent.
import { numeroTicketAffiche, type AnnonceLocale } from "@/lib/salleAttente";

export interface AppelAnnonce {
  /** Numéro affiché : code prestation (ex. « JK012 ») ou numéro journalier (« 012 »). */
  numero: string;
  nomComplet: string;
  poste?: string | null;
  serviceLibelle?: string;
}

const CHIFFRES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];

/**
 * Tous les chiffres du numéro (code prestation du reçu) sont lus sous forme
 * de nombre lu naturellement par la voix :
 * « JK136 » → « 136 » (cent trente-six) ; « 012 » → « 12 » (douze).
 * Sans aucun chiffre, le code est épelé caractère par caractère.
 */
export function numeroParle(numero: string): string {
  const chiffres = numero.replace(/\D/g, "");
  if (chiffres) return String(parseInt(chiffres, 10));
  return numero
    .split("")
    .map((c) => (/\d/.test(c) ? CHIFFRES[Number(c)] : c))
    .join(" ");
}

/**
 * « KOUASSI JEAN-MARC » → « Kouassi Jean-Marc » ; « N'GUESSAN » → « N'Guessan » :
 * certaines voix épellent les noms tout en majuscules au lieu de les prononcer.
 */
export function nomParle(nom: string): string {
  return nom.replace(/[A-ZÀ-Þ]{2,}/g, (mot) => mot[0] + mot.slice(1).toLowerCase());
}

export function phraseAppel(appel: AppelAnnonce): string {
  return `Ticket ${numeroParle(appel.numero)}, ${nomParle(appel.nomComplet)}, veuillez vous présenter : ${appel.poste || appel.serviceLibelle || ""}.`;
}

/** Carillon généré en WebAudio (aucun fichier nécessaire). */
export async function jouerCarillon(contexte: AudioContext) {
  let depart = contexte.currentTime;
  for (const frequence of [880, 660]) {
    const osc = contexte.createOscillator();
    const gain = contexte.createGain();
    osc.type = "sine";
    osc.frequency.value = frequence;
    gain.gain.setValueAtTime(0.0001, depart);
    gain.gain.exponentialRampToValueAtTime(0.4, depart + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, depart + 0.45);
    osc.connect(gain).connect(contexte.destination);
    osc.start(depart);
    osc.stop(depart + 0.5);
    depart += 0.4;
  }
  await new Promise((r) => setTimeout(r, 950));
}

function voixFrancaise(): SpeechSynthesisVoice | null {
  const voix = window.speechSynthesis?.getVoices() || [];
  return voix.find((v) => v.lang.toLowerCase().startsWith("fr")) || null;
}

/** Lit la phrase `repetitions` fois (1 à 3) ; se résout à la fin ou en cas d'erreur. */
export function parler(phrase: string, repetitions: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return resolve();
    let restantes = Math.max(1, Math.min(3, repetitions));
    const dire = () => {
      const u = new SpeechSynthesisUtterance(phrase);
      u.lang = "fr-FR";
      const v = voixFrancaise();
      if (v) u.voice = v;
      u.rate = 0.8;
      u.onend = () => {
        restantes -= 1;
        if (restantes > 0) dire();
        else resolve();
      };
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    };
    dire();
  });
}

let contexteLocal: AudioContext | null = null;
let fileLocale: Promise<void> = Promise.resolve();

/**
 * Annonce un appel sur les haut-parleurs du PC de l'agent (mode « local » ou
 * « les deux »). À appeler suite au clic de l'agent : le navigateur autorise
 * alors le son sans action supplémentaire. Les annonces sont jouées l'une
 * après l'autre.
 */
export function annoncerLocalement(appel: AppelAnnonce, options: AnnonceLocale) {
  if (typeof window === "undefined") return;
  try {
    if (options.carillon && !contexteLocal) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      contexteLocal = Ctx ? new Ctx() : null;
    }
    void contexteLocal?.resume();
  } catch {
    contexteLocal = null;
  }
  fileLocale = fileLocale.then(async () => {
    try {
      if (options.carillon && contexteLocal) await jouerCarillon(contexteLocal);
      if (options.voix) await parler(phraseAppel(appel), options.repetitions);
    } catch {
      /* annonce silencieuse */
    }
  });
}

/** Annonce locale à partir d'un ticket renvoyé par l'API (si l'API l'a demandée). */
export function annoncerTicketLocalement(
  ticket: { numero: number; codePrestation?: string | null; nomComplet: string; dernierAppel?: { poste?: string } | null } | undefined,
  annonce: AnnonceLocale | null | undefined
) {
  if (!ticket || !annonce) return;
  annoncerLocalement(
    { numero: numeroTicketAffiche(ticket), nomComplet: ticket.nomComplet, poste: ticket.dernierAppel?.poste },
    annonce
  );
}
