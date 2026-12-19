"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { PasswordField, TextField } from "@/components/ui/Fields";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, getErrorMessage } from "@/lib/api/errors";
import { validateRegister, type FieldErrors } from "@/lib/validation";
import type { RegisterInput } from "@/types";

export function RegisterForm() {
  const router = useRouter();
  const { register } = useAuth();
  const [values, setValues] = useState<RegisterInput>({ lastName: "", firstName: "", email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors<keyof RegisterInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof RegisterInput) => (e: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: e.target.value }));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const found = validateRegister(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await register({ ...values, email: values.email.trim() });
      router.push("/login?registered=1");
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_ALREADY_USED") {
        setErrors({ email: error.message });
      } else if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setErrors(error.fieldErrors as FieldErrors<keyof RegisterInput>);
      } else {
        setFormError(getErrorMessage(error));
      }
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {formError && <Alert tone="danger">{formError}</Alert>}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Nom" autoComplete="family-name" value={values.lastName} error={errors.lastName} onChange={update("lastName")} />
        <TextField label="Prénom" autoComplete="given-name" value={values.firstName} error={errors.firstName} onChange={update("firstName")} />
      </div>
      <TextField
        label="Adresse e-mail"
        type="email"
        autoComplete="email"
        placeholder="vous@exemple.com"
        value={values.email}
        error={errors.email}
        onChange={update("email")}
      />
      <PasswordField
        label="Mot de passe"
        autoComplete="new-password"
        hint="Entre 8 et 72 caractères."
        value={values.password}
        error={errors.password}
        onChange={update("password")}
      />

      <Button type="submit" size="lg" className="w-full" loading={submitting} icon={<UserPlus className="size-4.5" />}>
        Créer mon compte
      </Button>

      <p className="text-center text-sm text-slate-400">
        Déjà inscrit(e) ?{" "}
        <Link href="/login" className="font-medium text-violet-300 hover:text-violet-200">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
