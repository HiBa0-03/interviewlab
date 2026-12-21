import { FlaskConical } from "lucide-react";
import { IS_MOCK } from "@/lib/env";

/** Bandeau affiché tant que l'application utilise des données simulées. */
export function DemoBanner() {
  if (!IS_MOCK) return null;
  return (
    <div className="flex items-center justify-center gap-2 border-b border-violet-400/20 bg-violet-500/10 px-4 py-1.5 text-center text-xs text-violet-200">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>Mode démonstration : données simulées, enregistrées uniquement dans votre navigateur.</span>
    </div>
  );
}
