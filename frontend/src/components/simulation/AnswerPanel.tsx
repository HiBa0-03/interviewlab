"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, LoaderCircle, Mic, RefreshCw, RotateCcw, Send, SkipForward, Square, VolumeX, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Feedback";
import { SegmentedControl } from "@/components/ui/Visuals";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { ApiError, getErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { IS_MOCK } from "@/lib/env";
import { formatDuration } from "@/lib/format";
import { validateAnswerText } from "@/lib/validation";
import type { AnswerMode } from "@/types";

interface AnswerPanelProps {
  questionId: string;
  maxLength: number;
  maxSeconds: number;
  /** La question est en cours de lecture : l'enregistrement vocal est désactivé pour éviter l'écho. */
  speaking: boolean;
  submitting: boolean;
  onSkipSpeech: () => void;
  onTranscribe: (audio: Blob, options?: { signal?: AbortSignal }) => Promise<string>;
  onSubmit: (content: string, mode: AnswerMode) => void;
  onSkipQuestion: () => void;
}

const DRAFT_PREFIX = "interviewlab:draft:";

function readDraft(questionId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(DRAFT_PREFIX + questionId) ?? "";
  } catch {
    return "";
  }
}

function writeDraft(questionId: string, value: string) {
  try {
    if (value) window.sessionStorage.setItem(DRAFT_PREFIX + questionId, value);
    else window.sessionStorage.removeItem(DRAFT_PREFIX + questionId);
  } catch {
    // stockage indisponible (navigation privée stricte) : le brouillon n'est simplement pas conservé
  }
}

/** Efface le brouillon d'une question une fois la réponse enregistrée. */
export function clearAnswerDraft(questionId: string) {
  writeDraft(questionId, "");
}

/**
 * Zone de réponse : mode vocal (micro réel + transcription) ou mode écrit, au choix pour chaque question.
 * Le composant est recréé à chaque nouvelle question (prop `key`), ce qui remet tout à zéro.
 * Un échec de transcription ne bloque jamais l'entretien : on peut relancer la transcription du même
 * enregistrement, réenregistrer, passer à l'écrit (le texte déjà transcrit est conservé) ou passer la question.
 */
export function AnswerPanel({
  questionId,
  maxLength,
  maxSeconds,
  speaking,
  submitting,
  onSkipSpeech,
  onTranscribe,
  onSubmit,
  onSkipQuestion,
}: AnswerPanelProps) {
  const [mode, setMode] = useState<AnswerMode>("VOICE");
  const [text, setText] = useState(() => readDraft(questionId));
  const [textError, setTextError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [slowTranscription, setSlowTranscription] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Brouillon écrit conservé si la page est rechargée.
  useEffect(() => {
    writeDraft(questionId, text);
  }, [questionId, text]);

  // Annule une transcription en cours si la question change ou si la page est quittée.
  useEffect(() => () => abortRef.current?.abort(), []);

  const runTranscription = useCallback(
    (audio: Blob) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setTranscribing(true);
      setSlowTranscription(false);
      setTranscribeError(null);
      const slowTimer = window.setTimeout(() => setSlowTranscription(true), 12_000);
      onTranscribe(audio, { signal: controller.signal })
        .then((value) => {
          if (controller.signal.aborted) return;
          setTranscript(value);
          setLastAudio(null);
        })
        .catch((e: unknown) => {
          if (e instanceof ApiError && e.code === "ABORTED") return;
          setTranscribeError(getErrorMessage(e, "La transcription a échoué. Relancez-la, réenregistrez ou répondez par écrit."));
        })
        .finally(() => {
          window.clearTimeout(slowTimer);
          if (abortRef.current === controller) {
            abortRef.current = null;
            setTranscribing(false);
            setSlowTranscription(false);
          }
        });
    },
    [onTranscribe],
  );

  const handleRecorded = useCallback(
    (audio: Blob) => {
      setLastAudio(audio);
      runTranscription(audio);
    },
    [runTranscription],
  );

  const recorder = useMediaRecorder({ maxSeconds, onComplete: handleRecorded });
  const recording = recorder.status === "recording";

  const cancelTranscription = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setTranscribing(false);
    setSlowTranscription(false);
  };

  const switchMode = (next: AnswerMode) => {
    if (next === mode) return;
    if (recording || recorder.status === "requesting") recorder.cancel();
    if (transcribing) cancelTranscription();
    // En passant à l'écrit, le texte déjà transcrit sert de point de départ.
    if (next === "TEXT" && transcript && !text.trim()) setText(transcript);
    setTextError(null);
    setMode(next);
  };

  const submitText = () => {
    const problem = validateAnswerText(text, maxLength);
    setTextError(problem);
    if (!problem) onSubmit(text.trim(), "TEXT");
  };

  const submitTranscript = () => {
    if (transcript === null) return;
    const problem = validateAnswerText(transcript, maxLength);
    setTextError(problem);
    if (!problem) onSubmit(transcript.trim(), "VOICE");
  };

  const resetVoice = () => {
    setTextError(null);
    setTranscript(null);
    setTranscribeError(null);
    recorder.clearError();
    setLastAudio(null);
  };

  const retryRecording = () => {
    resetVoice();
    void recorder.start();
  };

  return (
    <div className="glass rounded-3xl p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-white">Votre réponse</h2>
        <SegmentedControl
          ariaLabel="Mode de réponse"
          value={mode}
          onChange={switchMode}
          disabled={submitting}
          className="w-full sm:w-72"
          options={[
            { value: "VOICE", label: "Vocal", icon: <Mic className="size-4" aria-hidden /> },
            { value: "TEXT", label: "Écrit", icon: <Keyboard className="size-4" aria-hidden /> },
          ]}
        />
      </div>

      {speaking && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/20 bg-violet-500/10 px-3.5 py-2 text-sm text-violet-100">
          <span>Écoutez la question…</span>
          <button type="button" onClick={onSkipSpeech} className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-200 underline-offset-2 hover:underline">
            <VolumeX className="size-3.5" aria-hidden /> Passer la lecture
          </button>
        </div>
      )}

      {mode === "VOICE" ? (
        <div className="space-y-3">
          {recorder.error && <Alert tone="warning">{recorder.error}</Alert>}
          {transcribeError && (
            <Alert tone="danger" title="Transcription impossible">
              <p>{transcribeError}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {lastAudio && (
                  <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => runTranscription(lastAudio)}>
                    Relancer la transcription
                  </Button>
                )}
                <Button size="sm" variant="secondary" icon={<RotateCcw className="size-4" />} onClick={retryRecording} disabled={speaking}>
                  Réessayer l&apos;enregistrement
                </Button>
                <Button size="sm" variant="ghost" icon={<Keyboard className="size-4" />} onClick={() => switchMode("TEXT")}>
                  Répondre par écrit
                </Button>
              </div>
            </Alert>
          )}

          {transcript === null ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-night-900/50 px-4 py-6" aria-live="polite">
              {transcribing ? (
                <>
                  <p className="flex items-center gap-2 text-sm text-slate-200">
                    <LoaderCircle className="size-5 animate-spin text-violet-300" aria-hidden /> Transcription en cours…
                  </p>
                  {slowTranscription && (
                    <p className="max-w-sm text-center text-xs text-slate-400">
                      La transcription se fait sur le serveur, sans GPU : cela peut prendre jusqu&apos;à une minute pour une longue réponse.
                    </p>
                  )}
                  <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={cancelTranscription}>
                    Annuler
                  </Button>
                </>
              ) : recording ? (
                <>
                  <div className="relative grid size-16 place-items-center">
                    <span className="absolute size-16 animate-pulse-ring rounded-full bg-rose-500/40" aria-hidden />
                    <button
                      type="button"
                      onClick={recorder.stop}
                      aria-label="Arrêter l'enregistrement"
                      className="relative grid size-14 place-items-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-500/30 transition hover:bg-rose-400"
                    >
                      <Square className="size-5 fill-current" aria-hidden />
                    </button>
                  </div>
                  <p className="font-mono text-sm tabular-nums text-slate-200" role="timer">
                    {formatDuration(recorder.seconds)} / {formatDuration(maxSeconds)}
                  </p>
                  <p className="text-xs text-slate-400">Parlez, puis appuyez sur le bouton pour arrêter.</p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTranscribeError(null);
                      void recorder.start();
                    }}
                    disabled={speaking || recorder.status === "requesting" || submitting}
                    aria-label="Démarrer l'enregistrement"
                    className={cn(
                      "grid size-14 place-items-center rounded-full bg-gradient-to-br from-night-500 to-violet-600 text-white shadow-[0_0_30px_-6px_rgba(124,58,237,0.8)] transition",
                      "hover:brightness-110 disabled:opacity-40 disabled:shadow-none",
                    )}
                  >
                    {recorder.status === "requesting" ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : <Mic className="size-6" aria-hidden />}
                  </button>
                  <p className="text-sm text-slate-300">{recorder.status === "requesting" ? "Autorisation du micro…" : "Appuyez pour commencer à répondre"}</p>
                  <p className="text-xs text-slate-500">Durée maximale : {formatDuration(maxSeconds)}</p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl border border-white/10 bg-night-900/50 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label htmlFor="answer-transcript" className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Texte transcrit (modifiable)
                  </label>
                  {IS_MOCK && <Badge tone="warning">Transcription simulée (démo)</Badge>}
                </div>
                <textarea
                  id="answer-transcript"
                  value={transcript}
                  onChange={(e) => {
                    setTranscript(e.target.value);
                    setTextError(null);
                  }}
                  disabled={submitting}
                  rows={4}
                  aria-invalid={Boolean(textError)}
                  className="w-full resize-none rounded-xl border border-white/10 bg-night-950/40 p-3 text-sm text-slate-200 focus:border-violet-400/60 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {textError && (
                  <p role="alert" className="mt-1 text-xs text-rose-300">
                    {textError}
                  </p>
                )}
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={resetVoice} disabled={submitting}>
                  Réenregistrer
                </Button>
                <Button icon={<Send className="size-4" />} loading={submitting} onClick={submitTranscript}>
                  Valider la réponse
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <label htmlFor="answer-text" className="sr-only">
            Votre réponse écrite
          </label>
          <textarea
            id="answer-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTextError(null);
            }}
            disabled={submitting}
            rows={5}
            placeholder="Saisissez votre réponse ici…"
            aria-invalid={Boolean(textError)}
            className={cn(
              "w-full resize-none rounded-2xl border bg-night-900/60 p-3.5 text-sm text-slate-100 placeholder:text-slate-500",
              "focus:border-violet-400/60 focus:outline-none focus:ring-2 focus:ring-violet-500/30",
              textError ? "border-rose-400/60" : "border-white/10",
            )}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={cn("text-xs", text.length > maxLength ? "text-rose-300" : "text-slate-500")}>
              {text.length} / {maxLength} caractères · brouillon conservé automatiquement
            </p>
            <Button icon={<Send className="size-4" />} loading={submitting} onClick={submitText}>
              Valider la réponse
            </Button>
          </div>
          {textError && (
            <p role="alert" className="text-xs text-rose-300">
              {textError}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-white/5 pt-3">
        {confirmSkip ? (
          <>
            <span className="text-xs text-slate-400">Passer cette question ? Elle sera notée 0 dans le rapport.</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirmSkip(false)} disabled={submitting}>
              Annuler
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<SkipForward className="size-4" />}
              loading={submitting}
              onClick={() => {
                if (recording) recorder.cancel();
                cancelTranscription();
                onSkipQuestion();
              }}
            >
              Confirmer
            </Button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmSkip(true)}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline disabled:opacity-40"
          >
            <SkipForward className="size-3.5" aria-hidden /> Passer cette question
          </button>
        )}
      </div>
    </div>
  );
}
