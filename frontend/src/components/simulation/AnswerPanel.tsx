"use client";

import { useCallback, useState } from "react";
import { Keyboard, LoaderCircle, Mic, RotateCcw, Send, Square, VolumeX } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Feedback";
import { SegmentedControl } from "@/components/ui/Visuals";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { getErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { IS_MOCK } from "@/lib/env";
import { formatDuration } from "@/lib/format";
import { validateAnswerText } from "@/lib/validation";
import type { AnswerMode } from "@/types";

interface AnswerPanelProps {
  maxLength: number;
  maxSeconds: number;
  /** La question est en cours de lecture : l'enregistrement vocal est désactivé pour éviter l'écho. */
  speaking: boolean;
  submitting: boolean;
  onSkipSpeech: () => void;
  onTranscribe: (audio: Blob) => Promise<string>;
  onSubmit: (content: string, mode: AnswerMode) => void;
}

/**
 * Zone de réponse : mode vocal (micro réel + transcription) ou mode écrit.
 * Le composant est recréé à chaque nouvelle question (prop `key`), ce qui remet tout à zéro.
 */
export function AnswerPanel({ maxLength, maxSeconds, speaking, submitting, onSkipSpeech, onTranscribe, onSubmit }: AnswerPanelProps) {
  const [mode, setMode] = useState<AnswerMode>("VOICE");
  const [text, setText] = useState("");
  const [textError, setTextError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const handleRecorded = useCallback(
    (audio: Blob) => {
      setTranscribing(true);
      setTranscribeError(null);
      onTranscribe(audio)
        .then(setTranscript)
        .catch((e: unknown) => setTranscribeError(getErrorMessage(e, "La transcription a échoué. Réessayez ou répondez par écrit.")))
        .finally(() => setTranscribing(false));
    },
    [onTranscribe],
  );

  const recorder = useMediaRecorder({ maxSeconds, onComplete: handleRecorded });
  const recording = recorder.status === "recording";
  const busy = recording || recorder.status === "requesting" || transcribing || submitting;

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
  };

  return (
    <div className="glass rounded-3xl p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-white">Votre réponse</h2>
        <SegmentedControl
          ariaLabel="Mode de réponse"
          value={mode}
          onChange={setMode}
          disabled={busy}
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
          {transcribeError && <Alert tone="danger">{transcribeError}</Alert>}

          {transcript === null ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-night-900/50 px-4 py-6">
              {transcribing ? (
                <p className="flex items-center gap-2 text-sm text-slate-200">
                  <LoaderCircle className="size-5 animate-spin text-violet-300" aria-hidden /> Transcription en cours…
                </p>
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
                    onClick={recorder.start}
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
              {text.length} / {maxLength} caractères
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
    </div>
  );
}
