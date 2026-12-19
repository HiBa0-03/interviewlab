"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecorderStatus = "idle" | "requesting" | "recording";

interface Options {
  maxSeconds: number;
  /** Appelée à la fin de l'enregistrement (arrêt manuel ou durée maximale atteinte). */
  onComplete: (audio: Blob) => void;
}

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

  const start = useCallback(async () => {
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Votre navigateur ne permet pas l'enregistrement audio. Répondez par écrit.");
      return;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        releaseResources();
        setStatus("idle");
        onCompleteRef.current(blob);
      };

      recorder.start();
      setSeconds(0);
      setStatus("recording");
      timerRef.current = window.setInterval(() => {
        setSeconds((current) => {
          const next = current + 1;
          if (next >= maxSeconds) stop();
          return next;
        });
      }, 1000);
    } catch (e) {
      releaseResources();
      setStatus("idle");
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setError(
        denied
          ? "L'accès au micro est refusé. Autorisez-le dans votre navigateur, ou répondez par écrit."
          : "Aucun micro n'a pu être utilisé. Vérifiez votre matériel, ou répondez par écrit.",
      );
    }
  }, [maxSeconds, releaseResources, stop]);

  // Nettoyage si l'utilisateur quitte la page pendant l'enregistrement.
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      releaseResources();
    };
  }, [releaseResources]);

  return { status, seconds, error, start, stop };
}
