import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/layout/Logo";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="text-center">
        <Logo className="mb-8" />
        <p className="font-display text-7xl font-bold text-gradient">404</p>
        <h1 className="mt-3 font-display text-xl font-semibold text-white">Cette page est introuvable</h1>
        <p className="mt-1 text-sm text-slate-400">Le lien est peut-être erroné ou la page a été déplacée.</p>
        <Button href="/" className="mt-6">
          Retour à l&apos;accueil
        </Button>
      </div>
    </main>
  );
}
