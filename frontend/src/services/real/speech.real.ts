import { apiFetch } from "@/lib/api/client";
import { speakWithBrowser } from "@/lib/speech/browserSpeech";
import type { SpeechService } from "../contracts";

// Lecture des questions : synthèse vocale du navigateur (aucun aller-retour serveur, voix naturelles sous Windows).
// Réponse orale : l'audio est envoyé au backend, qui le fait transcrire par le Service IA (Whisper).
export const realSpeechService: SpeechService = {
  speakQuestion: speakWithBrowser,

  async transcribe(audioBlob) {
    if (audioBlob.size === 0) throw new Error("L'enregistrement est vide.");
    const extension = audioBlob.type.includes("mp4") ? "mp4" : audioBlob.type.includes("ogg") ? "ogg" : "webm";
    const form = new FormData();
    form.append("audio", audioBlob, `answer.${extension}`);
    const result = await apiFetch<{ text: string }>("/api/speech/transcriptions", { method: "POST", body: form });
    const text = result.text.trim();
    if (!text) throw new Error("Aucune parole n'a été reconnue. Réessayez en parlant plus près du micro, ou répondez par écrit.");
    return text;
  },
};
