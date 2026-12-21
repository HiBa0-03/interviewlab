"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Headphones, LoaderCircle, Mic, Play, RotateCcw, TriangleAlert, Volume2 } from "lucide-react";
import { AnswerPanel, clearAnswerDraft } from "./AnswerPanel";
import { AvatarStage } from "./AvatarStage";
import { ConversationPanel, RoomHeader, buildConversation } from "./RoomBits";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Alert, Skeleton } from "@/components/ui/Feedback";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { usePolling } from "@/hooks/usePolling";
import { ApiError, getErrorMessage } from "@/lib/api/errors";
import { interviewTypePhrase } from "@/lib/format";
import { simulationService, speechService } from "@/services";
import type { SpeechHandle } from "@/services/contracts";
import type { AnswerMode, AvatarState } from "@/types";

function StatusScreen({ icon, title, children, actions }: { icon: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <Card glow="violet" className="w-full max-w-md animate-fade-up p-8 text-center">
        <span className="mx-auto mb-5 grid size-16 place-items-center rounded-2xl bg-violet-500/15 text-violet-200">{icon}</span>
        <h1 className="font-display text-xl font-semibold text-white">{title}</h1>
        {children && <div className="mt-2 text-sm text-slate-400">{children}</div>}
        {actions && <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">{actions}</div>}
      </Card>
    </div>
  );
}

export function SimulationRoom({ simulationId }: { simulationId: string }) {
  const router = useRouter();
  const config = useAppConfig();
  const load = useCallback(() => simulationService.get(simulationId), [simulationId]);
  const { data: sim, error, loading, refresh, setData } = useAsyncData(load);

  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [answersLog, setAnswersLog] = useState<Record<string, { content: string; mode: AnswerMode }>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const speechRef = useRef<SpeechHandle | null>(null);

  const status = sim?.status;
  const total = sim?.questions.length ?? 0;
  const answeredCount = sim?.questions.filter((q) => q.answered).length ?? 0;
  const currentQuestion = status === "IN_PROGRESS" ? sim?.questions.find((q) => !q.answered) : undefined;

  usePolling(refresh, config.pollingIntervalSeconds * 1000, status === "GENERATING_QUESTIONS" || status === "EVALUATING");

  // Rapport prêt : on y va automatiquement.
  useEffect(() => {
    if (status === "COMPLETED") router.replace(`/simulations/${simulationId}/report`);
  }, [status, router, simulationId]);

  // Durée écoulée (indicative) pendant l'entretien.
  const running = started && status === "IN_PROGRESS";
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // À chaque nouvelle question : l'avatar la lit à voix haute (la question reste affichée à l'écran).
  const questionId = currentQuestion?.id;
  const questionText = currentQuestion?.questionText;
  useEffect(() => {
    if (!started || !questionId || !questionText) return;
    const handle = speechService.speakQuestion(
      { id: questionId, text: questionText },
      { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false), onError: () => setSpeaking(false) },
    );
    speechRef.current = handle;
    return () => {
      handle.cancel();
      speechRef.current = null;
      setSpeaking(false);
    };
  }, [started, questionId, questionText]);

  const avatarState: AvatarState = speaking ? "SPEAKING" : currentQuestion && !submitting ? "LISTENING" : "IDLE";

  const handleStart = async () => {
    setActionError(null);
    setStarting(true);
    try {
      if (status === "READY") {
        const detail = await simulationService.start(simulationId);
        setData(() => detail);
      }
      setStarted(true);
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  // Petit message de confirmation entre deux questions.
  useEffect(() => {
    if (!savedNotice) return;
    const id = window.setTimeout(() => setSavedNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [savedNotice]);

  const handleSubmit = async (content: string, mode: AnswerMode, skipped = false) => {
    if (!currentQuestion) return;
    const question = currentQuestion;
    setActionError(null);
    setSubmitting(true);
    try {
      let result: Awaited<ReturnType<typeof simulationService.submitAnswer>> | null = null;
      try {
        result = await simulationService.submitAnswer(simulationId, question.id, { mode, content, skipped });
      } catch (e) {
        // Déjà enregistrée (double clic, réseau lent) : ce n'est pas une erreur pour le candidat.
        if (!(e instanceof ApiError && e.code === "ALREADY_ANSWERED")) throw e;
      }
      clearAnswerDraft(question.id);
      setAnswersLog((log) => ({ ...log, [question.id]: { content: skipped ? "(question passée)" : content, mode } }));
      // Mise à jour locale immédiate : l'entretien avance même si le rechargement ci-dessous échoue.
      setData((current) =>
        current
          ? {
              ...current,
              status: result?.status ?? current.status,
              questions: current.questions.map((q) =>
                q.id === question.id ? { ...q, answered: true, answerContent: content, answerMode: mode, skipped } : q,
              ),
            }
          : current,
      );
      setSavedNotice(skipped ? `Question ${question.orderNumber} passée.` : `Réponse ${question.orderNumber} enregistrée.`);
      try {
        const updated = await simulationService.get(simulationId);
        setData(() => updated);
      } catch {
        // l'état local suffit ; le polling ou un rechargement resynchronisera
      }
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuit = async () => {
    setQuitting(true);
    try {
      speechRef.current?.cancel();
      await simulationService.interrupt(simulationId);
      router.push("/dashboard");
    } catch (e) {
      setActionError(getErrorMessage(e));
      setQuitting(false);
      setQuitOpen(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    setActionError(null);
    try {
      await simulationService.retry(simulationId);
      refresh();
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setRetrying(false);
    }
  };

  // ---------- États d'attente ou d'erreur ----------
  if (loading && !sim) {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }

  if (error && !sim) {
    return (
      <StatusScreen icon={<TriangleAlert className="size-8" />} title="Simulation introuvable" actions={<Button href="/dashboard">Retour au tableau de bord</Button>}>
        {getErrorMessage(error)}
      </StatusScreen>
    );
  }
  if (!sim) return null;

  if (status === "GENERATING_QUESTIONS") {
    return (
      <StatusScreen icon={<LoaderCircle className="size-8 animate-spin" />} title="Préparation de votre entretien">
        Les questions sont générées à partir de votre CV et du poste visé. Cela ne prend que quelques instants…
      </StatusScreen>
    );
  }
  if (status === "EVALUATING") {
    return (
      <StatusScreen icon={<LoaderCircle className="size-8 animate-spin" />} title="Évaluation de vos réponses">
        {(() => {
          const total = sim?.questions.length ?? 0;
          const done = Math.min(sim?.evaluatedCount ?? 0, total);
          if (total === 0 || sim?.evaluatedCount == null) {
            return "Votre rapport est en cours de préparation. Vous serez redirigé(e) automatiquement.";
          }
          return (
            <>
              <span className="block">
                {done < total ? `Réponses évaluées : ${done} sur ${total}.` : "Toutes les réponses sont évaluées : rédaction du rapport de synthèse…"}
              </span>
              <span className="mx-auto mt-3 block h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={total + 1} aria-valuenow={done}>
                <span className="block h-full rounded-full bg-gradient-to-r from-night-400 to-violet-500 transition-all" style={{ width: `${(done / (total + 1)) * 100}%` }} />
              </span>
              <span className="mt-3 block text-xs text-slate-500">L&apos;IA fonctionne en local : comptez environ une à deux minutes. Vous serez redirigé(e) automatiquement.</span>
            </>
          );
        })()}
      </StatusScreen>
    );
  }
  if (status === "COMPLETED") {
    return <StatusScreen icon={<LoaderCircle className="size-8 animate-spin" />} title="Ouverture de votre rapport…" />;
  }
  if (status === "FAILED") {
    return (
      <StatusScreen
        icon={<TriangleAlert className="size-8 text-rose-300" />}
        title="Cette simulation a rencontré un problème"
        actions={
          <>
            <Button variant="secondary" href="/history">
              Historique
            </Button>
            <Button icon={<RotateCcw className="size-4" />} loading={retrying} onClick={handleRetry}>
              Réessayer
            </Button>
          </>
        }
      >
        <p>{sim.errorMessage ?? "Une erreur est survenue."}</p>
        {actionError && <p className="mt-2 text-rose-300">{actionError}</p>}
      </StatusScreen>
    );
  }
  if (status === "INTERRUPTED") {
    return (
      <StatusScreen
        icon={<Headphones className="size-8" />}
        title="Entretien interrompu"
        actions={
          <>
            <Button variant="secondary" href="/history">
              Historique
            </Button>
            <Button href="/simulations/new">Nouvelle simulation</Button>
          </>
        }
      >
        Cet entretien a été interrompu : il ne peut pas être repris et aucun rapport n&apos;a été généré. Vous pouvez en lancer un nouveau à tout moment.
      </StatusScreen>
    );
  }

  // ---------- Salle d'attente ----------
  if (!started) {
    return (
      <div className="min-h-dvh">
        <DemoBanner />
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-10 lg:min-h-[85dvh] lg:grid-cols-2">
          <AvatarStage state="IDLE" className="h-72 sm:h-96" />
          <div className="animate-fade-up">
            <Link href="/dashboard" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
              <ArrowLeft className="size-4" aria-hidden /> Tableau de bord
            </Link>
            <h1 className="font-display text-3xl font-bold text-white">{status === "IN_PROGRESS" ? "Reprendre l'entretien" : "Prêt(e) à commencer ?"}</h1>
            <p className="mt-2 text-slate-400">
              {sim.targetPosition} · {interviewTypePhrase(sim.interviewType)} · {total} questions
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <Volume2 className="mt-0.5 size-4.5 shrink-0 text-violet-300" aria-hidden /> Le recruteur lit chaque question à voix haute : vérifiez votre son.
              </li>
              <li className="flex items-start gap-3">
                <Mic className="mt-0.5 size-4.5 shrink-0 text-violet-300" aria-hidden /> Pour répondre à l&apos;oral, autorisez le micro quand le navigateur le demande. Vous pouvez aussi répondre par écrit.
              </li>
              <li className="flex items-start gap-3">
                <Headphones className="mt-0.5 size-4.5 shrink-0 text-violet-300" aria-hidden /> Installez-vous dans un endroit calme. Un entretien interrompu ne peut pas être repris.
              </li>
            </ul>
            {status === "IN_PROGRESS" && (
              <p className="mt-4 text-sm text-violet-200">
                Vous en êtes à la question {Math.min(answeredCount + 1, total)} sur {total}.
              </p>
            )}
            {actionError && (
              <Alert tone="danger" className="mt-4">
                {actionError}
              </Alert>
            )}
            <Button size="lg" className="mt-8 w-full sm:w-auto" icon={<Play className="size-4.5" />} loading={starting} onClick={handleStart}>
              {status === "IN_PROGRESS" ? "Reprendre" : "Démarrer l'entretien"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Salle d'entretien ----------
  // Réponses déjà enregistrées côté serveur (reprise après rechargement) + réponses de cette session.
  const knownAnswers = { ...answersLog };
  for (const q of sim.questions) {
    if (q.answered && !knownAnswers[q.id] && q.answerContent !== undefined) {
      knownAnswers[q.id] = { content: q.skipped ? "(question passée)" : q.answerContent, mode: q.answerMode ?? "TEXT" };
    }
  }
  const conversation = currentQuestion ? buildConversation(sim.questions, currentQuestion.orderNumber, knownAnswers) : [];

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <DemoBanner />
      <RoomHeader
        position={sim.targetPosition}
        type={sim.interviewType}
        current={(currentQuestion?.orderNumber ?? total)}
        total={total}
        answered={answeredCount}
        elapsedSeconds={elapsed}
        onQuit={() => setQuitOpen(true)}
      />

      <div className="grid min-h-0 flex-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-h-0 flex-col gap-4">
          <AvatarStage state={avatarState} className="h-72 shrink-0 sm:h-96 lg:h-auto lg:min-h-0 lg:flex-1">
            {currentQuestion && (
              <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-white/10 bg-night-950/75 p-4 backdrop-blur-md sm:inset-x-5 sm:bottom-5 sm:p-5">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-violet-300">Question {currentQuestion.orderNumber}</p>
                <p className="text-sm font-medium leading-relaxed text-white sm:text-base lg:text-lg" aria-live="polite">
                  {currentQuestion.questionText}
                </p>
              </div>
            )}
          </AvatarStage>

          {actionError && <Alert tone="danger">{actionError}</Alert>}
          {savedNotice && !actionError && (
            <Alert tone="success" className="animate-fade-up">
              {savedNotice}
            </Alert>
          )}

          {currentQuestion && (
            <AnswerPanel
              key={currentQuestion.id}
              questionId={currentQuestion.id}
              maxLength={config.maxAnswerLength}
              maxSeconds={config.maxAudioSeconds}
              speaking={speaking}
              submitting={submitting}
              onSkipSpeech={() => {
                speechRef.current?.cancel();
                setSpeaking(false);
              }}
              onTranscribe={speechService.transcribe}
              onSubmit={(content, mode) => handleSubmit(content, mode)}
              onSkipQuestion={() => handleSubmit("", "TEXT", true)}
            />
          )}
        </div>

        <ConversationPanel entries={conversation} className="max-h-96 lg:max-h-none" />
      </div>

      <ConfirmDialog
        open={quitOpen}
        danger
        title="Quitter l'entretien ?"
        description="L'entretien sera interrompu et ne pourra pas être repris. Aucun rapport ne sera généré."
        confirmLabel="Quitter l'entretien"
        cancelLabel="Continuer"
        loading={quitting}
        onConfirm={handleQuit}
        onCancel={() => setQuitOpen(false)}
      />
    </div>
  );
}
