// Annonce sonore des appels (navigateur uniquement) : carillon WebAudio +
// synthèse vocale française. Partagé par l'écran TV et le PC de l'agent.
import { numeroTicketAffiche, VOIX_DEFAUT, type AnnonceLocale, type GenreVoix, type ParametresVoix } from "@/lib/salleAttente";

export interface AppelAnnonce {
  /** Numéro affiché : code prestation (ex. « JK012 ») ou numéro journalier (« 012 »). */
  numero: string;
  nomComplet: string;
  poste?: string | null;
  serviceLibelle?: string;
}

const CHIFFRES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];

/** Nom des lettres écrit phonétiquement : lues seules, les voix les prononcent mal (« A » → « a », « K » avalé…). */
const LETTRES: Record<string, string> = {
  A: "ah", B: "bé", C: "cé", D: "dé", E: "euh", F: "èffe", G: "jé", H: "ache", I: "i",
  J: "ji", K: "ka", L: "èle", M: "èmme", N: "ènne", O: "oh", P: "pé", Q: "ku", R: "èrre",
  S: "èsse", T: "té", U: "u", V: "vé", W: "double vé", X: "iks", Y: "i grec", Z: "zèd",
};

/**
 * Lecture intégrale du code (code prestation du reçu) : les lettres sont
 * épelées une à une, chaque groupe de chiffres est lu comme un nombre, les
 * zéros de tête étant prononcés pour ne rien perdre du code :
 * « A 4789 » → « ah, 4789 » (quatre mille sept cent quatre-vingt-neuf) ;
 * « JK012 » → « ji, ka, zéro 12 ».
 */
export function numeroParle(numero: string): string {
  const morceaux = numero.toUpperCase().match(/[A-ZÀ-Þ]|\d+/g) || [];
  return morceaux
    .map((m) => {
      if (!/^\d+$/.test(m)) return LETTRES[m.normalize("NFD").replace(/[\u0300-\u036f]/g, "")] || m;
      const zeros = m.match(/^0+(?=\d)/)?.[0].length || 0;
      return [...Array(zeros).fill(CHIFFRES[0]), String(parseInt(m, 10))].join(" ");
    })
    .reduce((phrase, m, i, tous) => {
      if (i === 0) return m;
      // Pause entre les lettres et le nombre, et entre deux lettres (sinon elles se fondent en un mot).
      const sep = /\d/.test(m) && /\d/.test(tous[i - 1]) ? " " : ", ";
      return phrase + sep + m;
    }, "");
}

/**
 * « KOUASSI JEAN-MARC » → « Kouassi Jean-Marc » ; « N'GUESSAN » → « N'Guessan » :
 * certaines voix épellent les noms tout en majuscules au lieu de les prononcer.
 */
export function nomParle(nom: string): string {
  return nom.replace(/[A-ZÀ-Þ]{2,}/g, (mot) => mot[0] + mot.slice(1).toLowerCase());
}

// Genre du premier mot des libellés de postes/services usuels (pour « au » / « à la »).
const MOTS_MASCULINS = /^(bureau|cabinet|laboratoire|labo|guichet|box|poste|service|secretariat|comptoir|point|centre|pavillon|bloc|local|retrait|triage|standard|salon|scanner|dispensaire|biologiste|medecin)$/;
const MOTS_FEMININS = /^(caisse|salle|pharmacie|consultation|radiologie|radio|maternite|porte|chambre|unite|banque|zone|reception|infirmerie|imagerie|echographie|vaccination|sage-femme)$/;

/**
 * Complément de lieu correct pour la voix : « Caisse 1 » → « à la caisse 1 »,
 * « Bureau 2 » → « au bureau 2 », « Accueil 1 » → « à l'accueil 1 »,
 * « Urgences » → « aux urgences ». Un libellé qui commence déjà par une
 * préposition (« a L'Accueil », « au Bureau 1 ») est gardé tel quel (« a » → « à »).
 */
export function posteParle(libelle: string): string {
  const texte = libelle.trim().replace(/\s+/g, " ");
  if (!texte) return "";
  const deja = texte.match(/^(à|a|au|aux)\s+(.*)$/i);
  if (deja) {
    const prep = deja[1].toLowerCase();
    return `${prep === "a" ? "à" : prep} ${deja[2]}`;
  }
  const [premier] = texte.split(/[\s/]/);
  const mot = premier.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/^(dr|docteur)\.?$/.test(mot)) return `chez le docteur ${texte.slice(premier.length).trim()}`.trim();
  const reste = texte.charAt(0).toLowerCase() + texte.slice(1);
  if (/s$/.test(mot) && !MOTS_MASCULINS.test(mot) && mot !== "box") return `aux ${reste}`;
  if (/^[aeiouyh]/.test(mot)) return `à l'${reste}`;
  if (MOTS_FEMININS.test(mot)) return `à la ${reste}`;
  if (MOTS_MASCULINS.test(mot)) return `au ${reste}`;
  return `à ${texte}`;
}

/**
 * Phrase prononcée, dans l'ordre code → nom → poste, en ne lisant que les
 * éléments choisis dans les réglages et réellement disponibles. Par défaut :
 * « Ticket ah, 4789, veuillez vous présenter à la caisse 1. »
 */
export function phraseAppel(appel: AppelAnnonce, p: Pick<ParametresVoix, "elements" | "intro"> = VOIX_DEFAUT): string {
  const parties: string[] = [];
  if (p.elements.includes("code") && appel.numero) parties.push(numeroParle(appel.numero));
  if (p.elements.includes("nom") && appel.nomComplet) parties.push(nomParle(appel.nomComplet));
  if (p.elements.includes("poste") && (appel.poste || appel.serviceLibelle)) {
    parties.push(`veuillez vous présenter ${posteParle(appel.poste || appel.serviceLibelle || "")}`);
  }
  const intro = (p.intro || "").trim();
  if (!parties.length) return intro;
  return `${intro ? `${intro} ` : ""}${parties.join(", ")}.`;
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

// Noms usuels des voix françaises, par genre (comparaison insensible à la
// casse et aux accents). « Google français » est une voix féminine.
const MOTIF_VOIX_HOMME = /paul|henri|thomas|claude|antoine|gerard|jerome|yves|guillaume|alain|nicolas|daniel|fabrice|remy|maxime|jean|male|homme|\bman\b/i;
const MOTIF_VOIX_FEMME = /hortense|julie|denise|eloise|elise|amelie|audrey|aurelie|marie|celine|virginie|lea|sylvie|caroline|brigitte|coralie|josephine|vivienne|female|femme|woman|google fran/i;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Une voix correspond-elle au genre demandé ? (« auto » accepte tout.) */
export function voixCorrespondAuGenre(voix: SpeechSynthesisVoice | null | undefined, genre: GenreVoix): boolean {
  if (!voix || genre === "auto") return true;
  const nom = sansAccents(voix.name);
  if (genre === "homme") return MOTIF_VOIX_HOMME.test(nom) && !MOTIF_VOIX_FEMME.test(nom);
  return MOTIF_VOIX_FEMME.test(nom);
}

function voixFrancaiseAuto(): SpeechSynthesisVoice | null {
  const voix = window.speechSynthesis?.getVoices() || [];
  const francaises = voix.filter((v) => v.lang.toLowerCase().startsWith("fr"));
  return francaises.find((v) => v.default) || francaises[0] || null;
}

/**
 * Voix française du genre demandé ; « auto » ou en l'absence de voix du
 * genre → voix française par défaut de l'appareil.
 */
export function choisirVoix(genre: GenreVoix): SpeechSynthesisVoice | null {
  const voix = window.speechSynthesis?.getVoices() || [];
  const francaises = voix.filter((v) => v.lang.toLowerCase().startsWith("fr"));
  if (genre !== "auto") {
    const trouvee = francaises.find((v) => voixCorrespondAuGenre(v, genre));
    if (trouvee) return trouvee;
  }
  return voixFrancaiseAuto();
}

/** Lit la phrase `repetitions` fois (1 à 3) ; se résout à la fin ou en cas d'erreur. */
export function parler(
  phrase: string,
  repetitions: number,
  options?: Partial<Pick<ParametresVoix, "genre" | "vitesse" | "volume">>
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return resolve();
    let restantes = Math.max(1, Math.min(3, repetitions));
    const dire = () => {
      const u = new SpeechSynthesisUtterance(phrase);
      u.lang = "fr-FR";
      const v = choisirVoix(options?.genre ?? "auto");
      if (v) u.voice = v;
      u.rate = options?.vitesse ?? 0.8;
      u.volume = options?.volume ?? 1;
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
      if (options.voix) await parler(phraseAppel(appel, options), options.repetitions, options);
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
