# InterviewLab

Plateforme intelligente de simulation et d'évaluation d'entretiens professionnels avec un avatar 3D.

Projet de fin d'année (PFA), EMSI.

## Architecture

```
Navigateur ──► Frontend Next.js (3000) ──/api──► Backend Spring Boot (8080) ──► PostgreSQL (5433)
                 avatar 3D, voix navigateur            JWT, CV, simulations           │
                                                        rapports           ──HTTP──► Service IA FastAPI (8000) ──► Ollama (11434)
                                                                                      CV, questions, évaluation,     LLM local
                                                                                      rapport, transcription Whisper
```

| Dossier | Contenu |
|---|---|
| `frontend/` | Next.js 16, React 19, TypeScript, Tailwind CSS 4, avatar 3D (Three.js / React Three Fiber) |
| `backend/` | Spring Boot 4.2 (Java 21) : API REST, Spring Security + JWT, JPA, Swagger |
| `ai-service/` | FastAPI + Ollama (LLM local) + faster-whisper (transcription) |
| `database/` | `schema.sql` : schéma PostgreSQL (7 tables), chargé par Docker au premier démarrage |
| `docs/` | Architecture, cas d'utilisation, diagrammes de classes, de séquence et d'activité |

## Lancer le projet

Voir **[GUIDE_WINDOWS.md](GUIDE_WINDOWS.md)**. En résumé :

```
docker compose up -d --build
```
puis ouvrir http://localhost:3000.

| Adresse | Rôle |
|---|---|
| http://localhost:3000 | Application |
| http://localhost:8080/swagger-ui.html | Documentation de l'API (Swagger) |
| http://localhost:8000/docs | Documentation du Service IA |

## Fonctionnalités (cahier des charges)

- Inscription, connexion, déconnexion (JWT dans un cookie httpOnly) ; suppression du compte et de toutes les données.
- Import d'un CV PDF (contrôle du type et de la taille), extraction du profil par l'IA (compétences, expériences, formations, projets).
- Création d'une simulation : type d'entretien (technique, RH, mixte) et poste visé ; questions générées par l'IA à partir du profil.
- Entretien avec l'avatar 3D : questions lues à voix haute (synthèse vocale du navigateur), réponses écrites ou orales (transcription Whisper, texte modifiable).
- Évaluation de chaque réponse sur 4 critères (pertinence, exactitude, complétude, clarté) et rapport : score global, points forts, axes d'amélioration, synthèse, détail par question.
- Historique paginé des simulations, consultation des rapports, suppression d'un CV ou d'une simulation.
- Relance automatique ou manuelle (« Réessayer ») si le Service IA échoue.

## API REST (backend)

| Méthode | Chemin | Rôle |
|---|---|---|
| POST | `/api/auth/register` | Inscription |
| POST | `/api/auth/login` · `/api/auth/logout` | Connexion (cookie JWT) · déconnexion |
| GET | `/api/auth/me` | Utilisateur connecté |
| DELETE | `/api/users/me` | Suppression du compte |
| GET / POST | `/api/cvs` | Mes CV · import d'un PDF |
| GET / DELETE | `/api/cvs/{id}` | Détail (profil) · suppression |
| POST | `/api/cvs/{id}/retry` | Relancer l'analyse |
| GET / POST | `/api/simulations` | Historique paginé · création |
| GET / DELETE | `/api/simulations/{id}` | Détail · suppression |
| POST | `/api/simulations/{id}/start` · `/interrupt` · `/retry` | Démarrer · interrompre · relancer |
| POST | `/api/simulations/{id}/questions/{qid}/answer` | Répondre à une question |
| GET | `/api/simulations/{id}/report` | Rapport |
| POST | `/api/speech/transcriptions` | Transcription d'une réponse orale |
| GET | `/api/config` | Paramètres (nombre de questions, limites) |

Les erreurs ont toutes le format `{ "code", "message", "fieldErrors" }`.

## Tests

```
cd backend && mvnw test             (base PostgreSQL démarrée : docker compose up -d postgres)
cd ai-service && python -m pytest
cd frontend && npm run lint && npx tsc --noEmit && npm run build
```

## État d'avancement

Voir [PROGRESS.md](PROGRESS.md).
