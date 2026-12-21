"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";

const LINKS = [
  { href: "#fonctionnement", label: "Fonctionnement" },
  { href: "#fonctionnalites", label: "Fonctionnalités" },
  { href: "#confidentialite", label: "Confidentialité" },
  { href: "#faq", label: "FAQ" },
];

export function MarketingNavbar() {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-night-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav aria-label="Navigation du site" className="hidden items-center gap-8 md:flex">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-sm text-slate-300 transition hover:text-white">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {status === "authenticated" ? (
            <Button href="/dashboard" size="sm">
              Tableau de bord
            </Button>
          ) : (
            <>
              <Button href="/login" variant="ghost" size="sm">
                Connexion
              </Button>
              <Button href="/register" size="sm">
                Créer un compte
              </Button>
            </>
          )}
        </div>
        <button
          type="button"
          className="grid size-10 place-items-center rounded-xl text-slate-300 hover:bg-white/5 md:hidden"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-white/5 bg-night-950/95 px-4 py-4 md:hidden">
          <nav aria-label="Menu mobile" className="flex flex-col gap-1">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm text-slate-200 hover:bg-white/5"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex gap-2">
            {status === "authenticated" ? (
              <Button href="/dashboard" className="flex-1">
                Tableau de bord
              </Button>
            ) : (
              <>
                <Button href="/login" variant="secondary" className="flex-1">
                  Connexion
                </Button>
                <Button href="/register" className="flex-1">
                  Créer un compte
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-white/5">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-400 sm:flex-row sm:px-6">
        <Logo />
        <p className="text-center">Projet de fin d&apos;année · EMSI · Équipe InterviewLab</p>
        <div className="flex gap-5">
          <Link href="/login" className="hover:text-white">
            Connexion
          </Link>
          <Link href="/register" className="hover:text-white">
            Inscription
          </Link>
        </div>
      </div>
    </footer>
  );
}
