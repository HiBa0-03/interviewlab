"use client";

import { useEffect, useRef } from "react";
import { Bot, LogOut, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/layout/Logo";
import { cn } from "@/lib/cn";
import { INTERVIEW_TYPE_LABELS, formatDuration } from "@/lib/format";
import type { AnswerMode, InterviewType, QuestionItem } from "@/types";

/** Une pastille par question : terminée, en cours ou à venir. */
export function ProgressSegments({ total, answered }: { total: number; answered: number }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={answered}
      aria-label="Progression de l'entretien"
      className="flex w-full max-w-md items-center gap-1.5"
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors duration-500",
            index < answered ? "bg-gradient-to-r from-night-400 to-violet-500" : index === answered ? "animate-pulse bg-violet-400/60" : "bg-white/10",
          )}
        />
      ))}
    </div>
  );
}

export function RoomHeader({
  position,
  type,
  current,
  total,
  answered,
  elapsedSeconds,
  onQuit,
}: {
  position: string;
  type: InterviewType;
  current: number;
  total: number;
  answered: number;
  elapsedSeconds: number;
  onQuit: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-white/10 bg-night-950/60 px-4 py-3 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <LogoMark className="size-8 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-semibold text-white">{position}</p>
          <p className="text-xs text-slate-400">Entretien {INTERVIEW_TYPE_LABELS[type].toLowerCase()}</p>
        </div>
      </div>
      <div className="order-last flex w-full flex-col items-center gap-1.5 sm:order-none sm:w-auto sm:flex-1">
        <p className="text-xs font-medium text-slate-300">
          Question {Math.min(current, total)} sur {total}
        </p>
        <ProgressSegments total={total} answered={answered} />
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden font-mono text-sm tabular-nums text-slate-300 sm:inline" aria-label="Durée écoulée">
          {formatDuration(elapsedSeconds)}
        </span>
        <Button variant="secondary" size="sm" icon={<LogOut className="size-4" />} onClick={onQuit}>
          Quitter
        </Button>
      </div>
    </header>
  );
}

export interface ConversationEntry {
  id: string;
  role: "recruiter" | "candidate";
  text: string;
  mode?: AnswerMode;
}

/** Historique de la conversation : questions du recruteur et réponses du candidat. */
export function ConversationPanel({ entries, className }: { entries: ConversationEntry[]; className?: string }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries.length]);

  return (
    <section aria-label="Conversation" className={cn("glass flex min-h-0 flex-col rounded-3xl", className)}>
      <h2 className="border-b border-white/10 px-5 py-4 font-display text-base font-semibold text-white">Conversation</h2>
      <ol className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {entries.map((entry) => {
          const recruiter = entry.role === "recruiter";
          return (
            <li key={entry.id} className={cn("flex gap-2.5", !recruiter && "flex-row-reverse")}>
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full",
                  recruiter ? "bg-violet-500/20 text-violet-200" : "bg-night-500/30 text-night-100",
                )}
                aria-hidden
              >
                {recruiter ? <Bot className="size-4" /> : <UserRound className="size-4" />}
              </span>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                  recruiter ? "rounded-tl-sm bg-white/[0.06] text-slate-200" : "rounded-tr-sm bg-gradient-to-br from-night-600/60 to-violet-700/40 text-slate-100",
                )}
              >
                <p className="mb-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {recruiter ? "Recruteur" : `Vous · ${entry.mode === "VOICE" ? "vocal" : "écrit"}`}
                </p>
                {entry.text}
              </div>
            </li>
          );
        })}
        <div ref={endRef} />
      </ol>
    </section>
  );
}

export function buildConversation(questions: QuestionItem[], currentOrder: number, log: Record<string, { content: string; mode: AnswerMode }>): ConversationEntry[] {
  const entries: ConversationEntry[] = [];
  for (const question of questions) {
    if (question.orderNumber > currentOrder) break;
    entries.push({ id: `q-${question.id}`, role: "recruiter", text: question.questionText });
    const answer = log[question.id];
    if (answer) entries.push({ id: `a-${question.id}`, role: "candidate", text: answer.content, mode: answer.mode });
  }
  return entries;
}
