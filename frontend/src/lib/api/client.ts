import { ApiError, type ApiErrorBody } from "./errors";

type FetchOptions = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit | null };

async function request(path: string, options: FetchOptions = {}): Promise<Response> {
  const { json, headers: rawHeaders, body: rawBody, ...rest } = options;
  const headers = new Headers(rawHeaders);
  let body: BodyInit | null | undefined = rawBody;
  if (json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }

  let response: Response;
  try {
    // credentials: "include" -> le cookie JWT httpOnly est envoyé automatiquement.
    response = await fetch(path, { ...rest, headers, body, credentials: "include" });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Impossible de joindre le serveur. Vérifiez votre connexion.");
  }

  if (!response.ok) {
    let payload: Partial<ApiErrorBody> = {};
    try {
      payload = (await response.json()) as Partial<ApiErrorBody>;
    } catch {
      // corps vide ou non JSON : on garde les valeurs par défaut
    }
    // Pas de corps JSON : le relais ou le serveur n'a pas pu répondre (arrêt, délai dépassé...).
    const fallback =
      response.status >= 500
        ? "Le serveur n'a pas pu traiter la demande (service momentanément indisponible ou délai dépassé). Réessayez dans un instant."
        : `Erreur ${response.status}`;
    throw new ApiError(
      response.status,
      payload.code ?? "UNKNOWN_ERROR",
      payload.message ?? fallback,
      payload.fieldErrors ?? {},
    );
  }
  return response;
}

/** Appel JSON typé. */
export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const response = await request(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Appel dont la réponse est un fichier (ex. audio de synthèse vocale). */
export async function apiBlob(path: string, options: FetchOptions = {}): Promise<Blob> {
  const response = await request(path, options);
  return response.blob();
}
