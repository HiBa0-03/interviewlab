"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LogIn } from "lucide-react";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { PasswordField, TextField } from "@/components/ui/Fields";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api/errors";
import { validateLogin, type FieldErrors } from "@/lib/validation";

/** N'autorise que les chemins internes (évite une redirection vers un site externe). */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/home";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { login } = useAuth();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors<"email" | "password">>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await login(values.email.trim(), values.password);
      router.replace(safeNext(params.get("next")));
    } catch (error) {
      setFormError(getErrorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {params.get("registered") && !formError && (
        <Alert tone="success" title="Compte créé">
          Votre compte a bien été créé. Connectez-vous pour continuer.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <TextField
        label="Adresse e-mail"
        type="email"
        autoComplete="email"
        placeholder="vous@exemple.com"
        value={values.email}
        error={errors.email}
        onChange={(e) => setValues({ ...values, email: e.target.value })}
      />
      <PasswordField
        label="Mot de passe"
        autoComplete="current-password"
        placeholder="Votre mot de passe"
        value={values.password}
        error={errors.password}
        onChange={(e) => setValues({ ...values, password: e.target.value })}
      />

      <Button type="submit" size="lg" className="w-full" loading={submitting} icon={<LogIn className="size-4.5" />}>
        Se connecter
      </Button>

      <p className="text-center text-sm text-slate-400">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-medium text-violet-300 hover:text-violet-200">
          Créer un compte
        </Link>
      </p>
    </form>
  );
}
