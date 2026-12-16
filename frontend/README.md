# InterviewLab – Frontend (Next.js)

Étape 1 : **F1 – Inscription et authentification (BF-01, BF-02)** et **F2 – Importation du CV (BF-03)**.
Le frontend communique uniquement avec le backend Spring Boot : il n'y a plus de données simulées.

## Lancer
```
cp .env.example .env.local      # adapter BACKEND_URL si besoin
npm install
npm run dev                     # http://localhost:3000
```
Le backend doit tourner sur `BACKEND_URL` (http://localhost:8080 par défaut).

## Pages
`/register` · `/login` · `/home` (protégée) · `/cv` (protégée) · `/` redirige vers `/login` ou `/home`

## Routes du backend appelées (via /api, relayées par next.config.ts)
| Action | Appel |
|---|---|
| Inscription | `POST /api/auth/register` (JSON : lastName, firstName, email, password) |
| Connexion | `POST /api/auth/login` (JSON : email, password) |
| Session | `GET /api/auth/me` |
| Déconnexion | `POST /api/auth/logout` |
| Importation du CV | `POST /api/cvs` (multipart, champ `file`) → `{ id, originalFilename?, uploadedAt? }` |

Format d'erreur attendu : `{ code, message, fieldErrors? }`. L'authentification utilise un cookie JWT httpOnly.

## Contrôles du CV
PDF uniquement (extension et signature `%PDF-`), non vide, taille ≤ `NEXT_PUBLIC_MAX_PDF_SIZE_MB` (5 Mo par défaut).
Cette limite doit être identique à celle du backend (BNF-03). Next.js relaie au plus ~10 Mo de corps de requête.

## Commandes (CI/CD)
`npm ci` · `npm run lint` · `npx tsc --noEmit` · `npm run build`
