import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  glow?: "violet" | "blue";
}

export function Card({ className, glow, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "glass rounded-2xl",
        glow === "violet" && "glow-violet",
        glow === "blue" && "glow-blue",
        className,
      )}
      {...props}
    />
  );
}

interface SectionCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Carte avec un en-tête (titre, description, action) : utilisée partout dans l'application. */
export function SectionCard({ title, description, action, icon, className, children }: SectionCardProps) {
  return (
    <Card className={cn("p-5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {icon && (
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-300">
              {icon}
            </span>
          )}
          <div>
            <h2 className="font-display text-lg font-semibold text-white">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-400">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}
