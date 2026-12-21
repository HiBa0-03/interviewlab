"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecorderStatus = "idle" | "requesting" | "recording";

interface Options {
  maxSeconds: number;
  /** Appelée à la fin de l'enregistrement (arrêt manuel ou durée maximale atteinte). */
  onComplete: (audio: Blob) => void;
}

/** Formats essayés dans l'ordre : Opus/WebM (Chrome, Edge, Firefox), Ogg (Firefox), MP4/AAC (Safari). */
const PREFERRED_MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4", "audio/mp4;codecs=mp4a.40.2"];

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return PREFERRED_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/** En dessous, l'enregistrement ne contient pas de parole exploitable (clic involontaire). */
const MIN_RECORDING_SECONDS = 1;

/**
 * Enregistrement du micro avec l'API MediaRecorder du navigateur.
 * Le micro est réellement utilisé ; l'audio est ensuite transcrit par le backend (Service IA / Whisper).
 */
export function useMediaRecorder({ maxSeconds, onComplete }: Options) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  const releaseResources = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const stop = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }, []);

  // Durée maximale atteinte : arrêt (hors du "setState" pour éviter tout effet de bord en double).
  useEffect(() => {
    if (status === "recording" && seconds >= maxSeconds) stop();
  }, [status, seconds, maxSeconds, stop]);

  const start = useCallback(async () => {
    setError(null);
    if (recorderRef.current && recorderRef.current.state !== "inactive") return; // déjà en cours
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Votre navigateur ne permet pas l'enregistrement audio. Répondez par écrit.");
      return;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        releaseResources();
        recorder.onstop = null;
        recorderRef.current = null;
        setStatus("idle");
        setError("L'enregistrement a été interrompu par le navigateur. Réessayez, ou répondez par écrit.");
      };
      recorder.onstop = () => {
        const duration = (Date.now() - startedAtRef.current) / 1000;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" });
        chunksRef.current = [];
        recorderRef.current = null;
        releaseResources();
        setStatus("idle");
        if (blob.size === 0 || duration < MIN_RECORDING_SECONDS) {
          setError("L'enregistrement est trop court. Appuyez sur le micro, parlez, puis arrêtez l'enregistrement.");
          return;
        }
        onCompleteRef.current(blob);
      };

      // Un fragment par seconde : rien n'est perdu si l'arrêt intervient brusquement.
      recorder.start(1000);
      startedAtRef.current = Date.now();
      setSeconds(0);
      setStatus("recording");
      timerRef.current = window.setInterval(() => setSeconds((current) => current + 1), 1000);
    } catch (e) {
      releaseResources();
      recorderRef.current = null;
      setStatus("idle");
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      const busy = e instanceof DOMException && e.name === "NotReadableError";
      setError(
        denied
          ? "L'accès au micro est refusé. Autorisez-le dans votre navigateur, ou répondez par écrit."
          : busy
            ? "Le micro est déjà utilisé par une autre application. Fermez-la puis réessayez, ou répondez par écrit."
            : "Aucun micro n'a pu être utilisé. Vérifiez votre matériel, ou répondez par écrit.",
      );
    }
  }, [releaseResources]);

  /** Annule l'enregistrement en cours sans envoyer l'audio (changement de mode, départ de la page). */
  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    recorderRef.current = null;
    chunksRef.current = [];
    releaseResources();
    setStatus("idle");
  }, [releaseResources]);

  const clearError = useCallback(() => setError(null), []);

  // Nettoyage si l'utilisateur quitte la page pendant l'enregistrement.
  useEffect(() => cancel, [cancel]);

  return { status, seconds, error, start, stop, cancel, clearError };
}
