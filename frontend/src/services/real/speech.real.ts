import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { speakWithBrowser } from "@/lib/speech/browserSpeech";
import type { SpeechService } from "../contracts";

/** Au-delà, on rend la main au candidat plutôt que de laisser l'interface en attente indéfiniment. */
const TRANSCRIPTION_TIMEOUT_MS = 240_000;

function audioExtension(type: string): string {
  const t = type.toLowerCase();
  if (t.includes("webm")) return "webm";
  if (t.includes("ogg")) return "ogg";
  if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "mp4";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("wav")) return "wav";
  return "webm";
}

// Lecture des questions : synthèse vocale du navigateur (aucun aller-retour serveur, voix naturelles sous Windows).
// Réponse orale : l'audio est envoyé au backend, qui le fait transcrire par le Service IA (Whisper).
export const realSpeechService: SpeechService = {
  speakQuestion: speakWithBrowser,

  async transcribe(audioBlob, options = {}) {
    if (audioBlob.size === 0) throw new Error("L'enregistrement est vide.");
    const form = new FormData();
    form.append("audio", audioBlob, `answer.${audioExtension(audioBlob.type)}`);

    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TRANSCRIPTION_TIMEOUT_MS);
    const forwardAbort = () => controller.abort();
    options.signal?.addEventListener("abort", forwardAbort);

    try {
      const result = await apiFetch<{ text: string }>("/api/speech/transcriptions", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const text = (result.text ?? "").trim();
      if (!text) throw new Error("Aucune parole n'a été reconnue. Réessayez en parlant plus près du micro, ou répondez par écrit.");
      return text;
    } catch (e) {
      if (controller.signal.aborted) {
        if (timedOut) {
          throw new ApiError(504, "TRANSCRIPTION_TIMEOUT", "La transcription prend trop de temps. Relancez-la ou répondez par écrit.");
        }
        throw new ApiError(0, "ABORTED", "Transcription annulée.");
      }
      throw e;
    } finally {
      window.clearTimeout(timer);
      options.signal?.removeEventListener("abort", forwardAbort);
    }
  },
};
