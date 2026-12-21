"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FileText, History, LayoutDashboard, LogOut, PlayCircle, UserRound, type LucideIcon } from "lucide-react";
import { Logo } from "./Logo";
import { DemoBanner } from "./DemoBanner";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/cn";

interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard },
  { href: "/cv", label: "Mes CV", short: "CV", icon: FileText },
  { href: "/simulations/new", label: "Nouvelle simulation", short: "Simuler", icon: PlayCircle },
  { href: "/history", label: "Historique", short: "Historique", icon: History },
  { href: "/account", label: "Mon compte", short: "Compte", icon: UserRound },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      router.replace("/");
    }
  };

  const initials = user ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() : "";

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Barre latérale (ordinateur) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/10 bg-night-950/70 p-5 backdrop-blur-xl lg:flex">
        <Logo href="/dashboard" />
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Navigation principale">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-gradient-to-r from-night-600/60 to-violet-600/30 text-white ring-1 ring-inset ring-violet-400/25"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="size-4.5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        {user && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-night-500 to-violet-600 text-sm font-semibold text-white">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {user.firstName} {user.lastName}
                </p>
                <p className="truncate text-xs text-slate-400">{user.email}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="mt-3 w-full" icon={<LogOut className="size-4" />} onClick={handleLogout} loading={loggingOut}>
              Se déconnecter
            </Button>
          </div>
        )}
      </aside>

      {/* Barre du haut (mobile et tablette) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-night-950/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Logo href="/dashboard" />
        <Button variant="ghost" size="sm" icon={<LogOut className="size-4" />} onClick={handleLogout} loading={loggingOut} aria-label="Se déconnecter">
          <span className="hidden sm:inline">Se déconnecter</span>
        </Button>
      </header>

      <DemoBanner />

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-12">{children}</main>

      {/* Navigation du bas (mobile et tablette) */}
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-night-950/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {NAV_ITEMS.map(({ href, short, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-violet-300" : "text-slate-400")}
            >
              <Icon className="size-5" aria-hidden />
              {short}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
