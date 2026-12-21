import type { CreateSimulationInput, RegisterInput } from "@/types";

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Les règles reprennent celles du backend (RegisterRequest) pour donner le même retour immédiatement. */
export function validateRegister(input: RegisterInput): FieldErrors<keyof RegisterInput> {
  const errors: FieldErrors<keyof RegisterInput> = {};
  if (!input.lastName.trim()) errors.lastName = "Le nom est obligatoire.";
  else if (input.lastName.trim().length > 100) errors.lastName = "Le nom ne doit pas dépasser 100 caractères.";

  if (!input.firstName.trim()) errors.firstName = "Le prénom est obligatoire.";
  else if (input.firstName.trim().length > 100) errors.firstName = "Le prénom ne doit pas dépasser 100 caractères.";

  const email = input.email.trim();
  if (!email) errors.email = "L'adresse e-mail est obligatoire.";
  else if (!EMAIL_REGEX.test(email)) errors.email = "L'adresse e-mail n'est pas valide.";
  else if (email.length > 255) errors.email = "L'adresse e-mail ne doit pas dépasser 255 caractères.";

  if (!input.password) errors.password = "Le mot de passe est obligatoire.";
  else if (input.password.length < 8 || input.password.length > 72)
    errors.password = "Le mot de passe doit contenir entre 8 et 72 caractères.";
  else if (new TextEncoder().encode(input.password).length > 72)
    errors.password = "Le mot de passe est trop long (72 octets maximum).";
  return errors;
}

export function validateLogin(input: { email: string; password: string }): FieldErrors<"email" | "password"> {
  const errors: FieldErrors<"email" | "password"> = {};
  const email = input.email.trim();
  if (!email) errors.email = "L'adresse e-mail est obligatoire.";
  else if (!EMAIL_REGEX.test(email)) errors.email = "L'adresse e-mail n'est pas valide.";
  if (!input.password) errors.password = "Le mot de passe est obligatoire.";
  return errors;
}

export function validateSimulationConfig(
  input: Partial<CreateSimulationInput>,
): FieldErrors<keyof CreateSimulationInput> {
  const errors: FieldErrors<keyof CreateSimulationInput> = {};
  if (!input.cvId) errors.cvId = "Choisissez un CV prêt à l'emploi.";
  if (!input.interviewType) errors.interviewType = "Choisissez un type d'entretien.";
  const position = (input.targetPosition ?? "").trim();
  if (!position) errors.targetPosition = "Le poste visé est obligatoire.";
  else if (position.length > 150) errors.targetPosition = "Le poste visé ne doit pas dépasser 150 caractères.";
  return errors;
}

export function validateAnswerText(text: string, maxLength: number): string | null {
  if (!text.trim()) return "Votre réponse est vide.";
  if (text.length > maxLength) return `La réponse ne doit pas dépasser ${maxLength} caractères.`;
  return null;
}

/** Contrôle d'un fichier de CV avant envoi (le backend refait ces contrôles). */
export function validateCvFile(file: File, maxSizeMb: number): string | null {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "Seuls les fichiers PDF sont acceptés.";
  if (file.size === 0) return "Ce fichier est vide.";
  if (file.size > maxSizeMb * 1024 * 1024) return `Le fichier dépasse la taille maximale de ${maxSizeMb} Mo.`;
  return null;
}

export async function hasPdfSignature(file: File): Promise<boolean> {
  const header = await file.slice(0, 5).text();
  return header === "%PDF-";
}
