# InterviewLab : suivi de la finalisation

> Mis à jour après chaque grande étape. Branche de travail : `integration-finale`.

## État global
Étape en cours : **6. Service IA FastAPI** (backend codé, auth testée).

## Analyse initiale (faite)
- Dépôt Git : 5 commits sur `main` (étapes 1 à 4). Modifs non commitées trouvées : dépendances Security + JJWT dans `pom.xml` (conservées), fins de ligne de `schema.sql` / `docker-compose.yml`.
- Backend (Spring Boot 4.2, Java 21) : seule l'inscription `POST /api/auth/register` existait, avec ses tests.
- Base : `database/schema.sql` (7 tables) chargée par Docker Compose (PostgreSQL 16, port 5433). Conservée telle quelle.
- `frontend/` et `ai-service/` : dossiers vides.
- Nouveau frontend (Next.js 16) : couche `services/real` déjà alignée sur le schéma SQL. Mode `mock` par défaut.
- Cahier des charges (docs/) : un seul acteur, le **Candidat**. Pas de rôle « entreprise » prévu : rien inventé à ce sujet.

## Reste à faire
- [x] Backend : JWT (cookie httpOnly), login/logout/me, suppression du compte (testé avec curl)
- [x] Backend : CV (upload PDF, analyse IA asynchrone, retry, suppression) (codé, test e2e à faire)
- [x] Backend : simulations, questions, réponses, évaluation, rapport (codé, test e2e à faire)
- [x] Backend : config, transcription vocale, Swagger (/swagger-ui.html), CORS
- [ ] Service IA FastAPI + Ollama
- [ ] Frontend intégré dans `frontend/`, mode `real`
- [ ] Docker Compose complet
- [ ] Tests de bout en bout
- [ ] Guide Windows, ZIP final
