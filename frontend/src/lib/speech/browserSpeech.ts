import type { SpeakableQuestion, SpeechHandle, SpeechHandlers } from "@/services/contracts";

/**
 * Lecture d'une question à voix haute avec la synthèse vocale du navigateur (Web Speech API).
 * Fonctionne sans serveur ; sous Windows, Edge et Chrome proposent des voix françaises naturelles.
 * Si aucune voix n'est disponible, un minuteur simule la durée de lecture pour ne pas bloquer l'entretien
 * (la question reste toujours affichée à l'écran).
 */
export function speakWithBrowser(question: SpeakableQuestion, handlers: SpeechHandlers): SpeechHandle {
  let cancelled = false;
  let started = false;
  const timers: number[] = [];

  const startFallback = () => {
    if (cancelled || started) return;
    started = true;
    handlers.onStart?.();
    const duration = Math.min(9000, Math.max(2500, question.text.length * 55));
    timers.push(window.setTimeout(() => !cancelled && handlers.onEnd?.(), duration));
  };

  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    startFallback();
    return { cancel: () => { cancelled = true; timers.forEach(window.clearTimeout); } };
  }

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(question.text);
  utterance.lang = "fr-FR";
  utterance.rate = 1;
  const frenchVoice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("fr"));
  if (frenchVoice) utterance.voice = frenchVoice;

  utterance.onstart = () => {
    if (cancelled || started) return;
    started = true;
    handlers.onStart?.();
  };
  utterance.onend = () => {
    if (cancelled) return;
    if (!started) handlers.onStart?.();
    started = true;
    handlers.onEnd?.();
  };
  utterance.onerror = () => {
    if (cancelled) return;
    // Erreur de la voix du navigateur : on retombe sur le minuteur pour ne pas bloquer l'entretien.
    started = false;
    startFallback();
  };

  synth.speak(utterance);
  // Si le navigateur n'émet aucun événement (voix absente), on bascule sur le minuteur.
  timers.push(window.setTimeout(startFallback, 1800));

  return {
    cancel: () => {
      cancelled = true;
      timers.forEach(window.clearTimeout);
      synth.cancel();
    },
  };
}
