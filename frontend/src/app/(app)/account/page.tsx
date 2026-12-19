"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, SectionCard } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Alert } from "@/components/ui/Feedback";
import { TextField } from "@/components/ui/Fields";
import { PageHeader } from "@/components/ui/Visuals";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";

const CONFIRM_WORD = "SUPPRIMER";

export default function AccountPage() {
  const router = useRouter();
  const { user, logout, deleteAccount } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteAccount();
      router.replace("/");
    } catch (e) {
      setError(getErrorMessage(e));
      setDeleting(false);
      setDialogOpen(false);
    }
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setTyped("");
  };

  const rows = [
    { label: "Nom", value: user.lastName },
    { label: "Prénom", value: user.firstName },
    { label: "Adresse e-mail", value: user.email },
    { label: "Membre depuis le", value: formatDate(user.createdAt) },
  ];

  return (
    <>
      <PageHeader title="Mon compte" description="Vos informations personnelles et la gestion de vos données." />

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <SectionCard title="Informations personnelles" icon={<UserRound className="size-4.5" />}>
            <dl className="divide-y divide-white/5">
              {rows.map((row) => (
                <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-slate-400">{row.label}</dt>
                  <dd className="font-medium text-white">{row.value}</dd>
                </div>
              ))}
            </dl>
            <Button
              variant="secondary"
              className="mt-4"
              icon={<LogOut className="size-4" />}
              onClick={async () => {
                await logout();
                router.replace("/");
              }}
            >
              Se déconnecter
            </Button>
          </SectionCard>

          {error && <Alert tone="danger">{error}</Alert>}

          <Card className="border-rose-500/20 p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-rose-200">Zone sensible</h2>
            <p className="mt-1 text-sm text-slate-400">
              La suppression de votre compte efface définitivement vos CV, vos simulations, vos réponses et vos rapports. Cette action est irréversible.
            </p>
            <Button variant="danger" className="mt-4" icon={<Trash2 className="size-4" />} onClick={() => setDialogOpen(true)}>
              Supprimer mon compte
            </Button>
          </Card>
        </div>

        <SectionCard title="Vos données" icon={<ShieldCheck className="size-4.5" />}>
          <ul className="space-y-3 text-sm text-slate-300">
            <li>Votre CV n&apos;est accessible qu&apos;à vous et ne sert qu&apos;à vos propres simulations.</li>
            <li>Seul le texte de vos réponses est conservé : l&apos;audio n&apos;est pas enregistré.</li>
            <li>Vous pouvez supprimer un CV ou une simulation à tout moment depuis les pages « Mes CV » et « Historique ».</li>
          </ul>
        </SectionCard>
      </div>

      <ConfirmDialog
        open={dialogOpen}
        danger
        title="Supprimer définitivement votre compte ?"
        description="Toutes vos données seront effacées et vous serez déconnecté(e)."
        confirmLabel="Supprimer mon compte"
        loading={deleting}
        confirmDisabled={typed !== CONFIRM_WORD}
        onConfirm={handleDelete}
        onCancel={closeDialog}
      >
        <TextField label={`Tapez ${CONFIRM_WORD} pour confirmer`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </ConfirmDialog>
    </>
  );
}
