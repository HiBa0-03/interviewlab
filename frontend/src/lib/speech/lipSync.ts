/**
 * Synchronisation labiale de l'avatar avec la voix du navigateur.
 *
 * La synthèse vocale du navigateur (Web Speech API) ne donne pas accès au signal audio : on ne peut donc
 * pas analyser le son. En revanche, elle signale le début et la fin de la lecture et, pour la plupart des
 * voix locales (ex. Microsoft Hortense sous Windows), le début de chaque mot (`boundary`, avec sa position
 * dans le texte). On suit donc une « tête de lecture » dans le texte :
 * - recalée à chaque mot annoncé par le navigateur ;
 * - entre deux mots (ou si le navigateur n'envoie aucun événement), avancée au débit estimé de la voix.
 * La lettre lue à l'instant t donne la forme de bouche (visème VRM : aa, ih, ou, ee, oh).
 *
 * Ce module ne fait qu'observer la lecture : il ne modifie ni le texte lu, ni la voix, ni la durée.
 */

export type Viseme = "aa" | "ih" | "ou" | "ee" | "oh";
export type VisemeWeights = Record<Viseme, number>;

const DEFAULT_CHARS_PER_SECOND = 14; // débit moyen d'une voix française à vitesse normale

interface LipSyncState {
  speaking: boolean;
  text: string;
  anchorChar: number;
  anchorTime: number;
  charsPerSecond: number;
}

const state: LipSyncState = {
  speaking: false,
  text: "",
  anchorChar: 0,
  anchorTime: 0,
  charsPerSecond: DEFAULT_CHARS_PER_SECOND,
};

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Début de la lecture d'un texte. */
export function lipSyncStart(text: string): void {
  state.speaking = true;
  state.text = text;
  state.anchorChar = 0;
  state.anchorTime = now();
  state.charsPerSecond = DEFAULT_CHARS_PER_SECOND;
}

/** Le navigateur annonce le mot qui commence à la position `charIndex` du texte. */
export function lipSyncBoundary(charIndex: number): void {
  if (!state.speaking || !Number.isFinite(charIndex)) return;
  const t = now();
  const elapsed = (t - state.anchorTime) / 1000;
  const advanced = charIndex - state.anchorChar;
  // Recalage du débit estimé (lissé, borné pour ignorer les pauses de ponctuation).
  if (elapsed > 0.05 && advanced > 0) {
    const measured = Math.min(25, Math.max(7, advanced / elapsed));
    state.charsPerSecond = state.charsPerSecond * 0.6 + measured * 0.4;
  }
  state.anchorChar = charIndex;
  state.anchorTime = t;
}

/** Fin (ou annulation) de la lecture. */
export function lipSyncEnd(): void {
  state.speaking = false;
}

export function isLipSyncSpeaking(): boolean {
  return state.speaking;
}

const VOWELS: Record<string, Viseme> = {
  a: "aa", à: "aa", â: "aa",
  e: "ih", é: "ee", è: "ee", ê: "ee", ë: "ee",
  i: "ih", î: "ih", ï: "ih", y: "ih",
  o: "oh", ô: "oh",
  u: "ou", ù: "ou", û: "ou",
};

/** Lettres qui ferment la bouche (bilabiales) : m, b, p. */
const CLOSED = new Set(["m", "b", "p"]);

/**
 * Poids des visèmes à l'instant présent (0 à 1). Renvoie des zéros quand l'avatar ne parle pas.
 * `out` est réutilisé pour éviter des allocations à chaque image.
 */
export function sampleVisemes(out: VisemeWeights): VisemeWeights {
  out.aa = out.ih = out.ou = out.ee = out.oh = 0;
  if (!state.speaking || !state.text) return out;
  const elapsed = (now() - state.anchorTime) / 1000;
  const position = state.anchorChar + elapsed * state.charsPerSecond;
  const index = Math.floor(position);
  if (index >= state.text.length) return out;

  const char = state.text[index].toLowerCase();
  const next = (state.text[index + 1] ?? " ").toLowerCase();
  const phase = position - index; // avancement dans la lettre (0 à 1)

  if (CLOSED.has(char)) return out;
  // Digrammes courants du français.
  let viseme: Viseme | undefined;
  if (char === "o" && next === "u") viseme = "ou";
  else if (char === "a" && next === "u") viseme = "oh";
  else if (char === "o" && next === "i") viseme = "aa";
  else viseme = VOWELS[char];

  if (viseme) {
    // Ouverture en cloche sur la durée de la voyelle.
    out[viseme] = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, phase)));
  } else if (/[a-zçñœæ]/.test(char)) {
    // Consonne : bouche entrouverte.
    out.ih = 0.18;
  }
  return out;
}
