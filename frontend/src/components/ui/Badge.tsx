import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/format";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-500/15 text-slate-300 ring-slate-400/20",
  info: "bg-night-400/15 text-night-200 ring-night-300/25",
  success: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/25",
  warning: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  danger: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  violet: "bg-violet-500/15 text-violet-200 ring-violet-400/30",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
