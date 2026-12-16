"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { href: "/home", label: "Accueil" },
  { href: "/cv", label: "Mon CV" },
];

/** Cadre des pages réservées aux utilisateurs connectés : navigation, nom de l'utilisateur et déconnexion. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-night-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Logo href="/home" />
          <nav aria-label="Navigation principale" className="order-3 flex w-full gap-1 sm:order-none sm:w-auto sm:flex-1">
            {NAV_ITEMS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition",
                  pathname === href ? "bg-violet-500/15 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {user && (
              <span className="hidden text-sm text-slate-300 md:inline">
                {user.firstName} {user.lastName}
              </span>
            )}
            <Button variant="ghost" size="sm" icon={<LogOut className="size-4" />} onClick={handleLogout} loading={loggingOut}>
              Se déconnecter
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
    </div>
  );
}
