import { speakWithBrowser } from "@/lib/speech/browserSpeech";
import type { SpeechService } from "../contracts";
import { delay } from "./store";

/**
 * MODE DÉMO : la lecture des questions utilise la voix du navigateur (comme en mode réel).
 * La "transcription" renvoie un texte fixe : aucune reconnaissance vocale réelle n'est effectuée.
 */
export const mockSpeechService: SpeechService = {
  speakQuestion: speakWithBrowser,

  async transcribe(audio) {
    await delay(1200);
    if (audio.size === 0) throw new Error("L'enregistrement est vide.");
    return "[Transcription simulée] Ceci est un texte de démonstration : la reconnaissance vocale réelle n'est disponible qu'en mode réel.";
  },
};
