import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3452c4" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <path d="M32 6l22 12.7v25.6L32 58 10 44.3V18.7z" fill="url(#logo-grad)" />
      <circle cx="32" cy="28" r="6.5" fill="#fff" opacity=".95" />
      <path d="M20 43c2.3-6.6 6.5-9.8 12-9.8S41.700 36.400 44 43" fill="none" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" opacity=".95" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="InterviewLab – accueil">
      <LogoMark />
      <span className="font-display text-lg font-bold tracking-tight text-white">
        Interview<span className="text-gradient">Lab</span>
      </span>
    </Link>
  );
}
