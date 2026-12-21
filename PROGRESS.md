# InterviewLab : suivi de la finalisation

> Branche de travail : `integration-finale` (créée depuis `main`, historique conservé, aucun push effectué).

## État global
**Application fonctionnelle de bout en bout** : frontend, backend, PostgreSQL, Service IA et Docker Compose.
Toute la chaîne a été testée en conditions réelles, sauf le modèle d'IA lui-même (voir « Problèmes connus »).

## Dernière étape réalisée
Étape 9 : documentation (README, GUIDE_WINDOWS.md), vérification finale, archive ZIP.

## Prochaine étape exacte
Sur le PC Windows : `docker compose up -d --build`, attendre le téléchargement du modèle
(`docker compose logs -f ollama-pull`), puis faire un parcours complet avec un vrai CV pour juger la
**qualité** des questions et des évaluations produites par Ollama. Ajuster si besoin `OLLAMA_MODEL`
(`qwen2.5:7b` pour une meilleure qualité) ou les prompts dans `ai-service/app/prompts.py`.

---

## Backend (Spring Boot 4.2, Java 21) : terminé
- [x] Inscription (existante, conservée avec ses tests)
- [x] Connexion / déconnexion / utilisateur courant : JWT signé (HS256) dans un cookie httpOnly SameSite=Lax ; `Authorization: Bearer` accepté aussi (Swagger, Postman)
- [x] Spring Security stateless, un seul rôle (Candidat, conforme au cahier des charges), chaque candidat n'accède qu'à ses données (404 sinon)
- [x] Suppression du compte (cascade en base + suppression des fichiers PDF)
- [x] CV : import PDF (extension + signature `%PDF-` + 5 Mo max), stockage disque, analyse IA asynchrone, relance, suppression
- [x] Simulations : création (CV prêt obligatoire), génération asynchrone des questions, démarrage, réponses (texte/voix), interruption, relance, suppression, historique paginé
- [x] Évaluation de chaque réponse (4 critères) puis rapport ; notes calculées par le backend (moyennes arrondies à 0,1)
- [x] Reprise automatique des traitements IA interrompus au redémarrage du backend
- [x] Transcription vocale (relais vers le Service IA), configuration (`/api/config`)
- [x] Gestion centralisée des erreurs (format `{code, message, fieldErrors}`), CORS, Swagger (`/swagger-ui.html`)

## Base de données et Docker : terminé
- [x] `database/schema.sql` **inchangé** : les entités JPA correspondent exactement aux 7 tables (Hibernate en `validate`, il ne modifie jamais le schéma). Aucune migration nécessaire, données existantes conservées.
- [x] Service `postgres` de Docker Compose inchangé (même volume `postgres_data`, même port 5433)
- [x] Ajout des services `ollama`, `ollama-pull` (téléchargement du modèle), `ai-service`, `backend`, `frontend` + Dockerfiles
- [x] `.env` complété (`JWT_SECRET` généré aléatoirement, `OLLAMA_MODEL`) ; `.env.example` à jour

## Service IA (FastAPI + Ollama) : terminé
- [x] Analyse du CV (texte extrait par pypdf, profil structuré par le LLM)
- [x] Génération des questions selon le profil, le type d'entretien et le poste
- [x] Évaluation d'une réponse (pertinence, exactitude, complétude, clarté + commentaire)
- [x] Rapport (points forts, axes d'amélioration, synthèse)
- [x] Sorties du LLM contraintes par schéma JSON (Ollama `format`) et validées par Pydantic, avec nouvelles tentatives
- [x] Transcription vocale avec faster-whisper (modèle téléchargé au premier usage)
- [x] Messages d'erreur clairs (Ollama arrêté, modèle absent, délai dépassé, PDF scanné)

## Frontend (nouveau design Next.js) : intégré
- [x] Nouveau frontend copié dans `frontend/` (design, composants, animations, avatar 3D conservés)
- [x] Mode réel par défaut (le mode démo reste disponible avec `NEXT_PUBLIC_API_MODE=mock`)
- [x] Pages branchées sur l'API : connexion, inscription, tableau de bord, CV, nouvelle simulation, salle d'entretien, rapport, historique, compte
- [x] Lecture des questions par la synthèse vocale du navigateur ; réponse orale transcrite par Whisper, texte modifiable avant envoi
- [x] Dockerfile (sortie standalone)

## Tests effectués et résultats
| Test | Résultat |
|---|---|
| Backend `mvn test` : 21 tests (dont démarrage complet sur PostgreSQL) | ✅ tous passent |
| Service IA `pytest` : 10 tests (faux Ollama) | ✅ tous passent |
| Frontend : `eslint`, `tsc --noEmit`, `next build` | ✅ sans erreur |
| Parcours API complet (script curl, 14 étapes : inscription → CV → simulation → 8 réponses → rapport → isolation entre comptes → suppressions) sur le backend, puis via le relais Next.js | ✅ |
| Parcours dans un vrai navigateur (Playwright) : inscription, connexion, import CV, simulation, 8 réponses, rapport, historique, compte | ✅ aucune erreur JavaScript |
| Construction des 3 images Docker + `docker compose up` complet + parcours API via le frontend conteneurisé | ✅ |
| Vérification en base des suppressions en cascade et des fichiers supprimés | ✅ |

## Problèmes connus / limites
1. **Qualité de l'IA non vérifiée** : l'environnement de développement ne pouvait pas télécharger de modèle Ollama.
   Les tests ont utilisé un faux serveur Ollama (`ai-service/tests/fake_ollama.py`, utilisé uniquement par les tests) qui imite son API.
   La chaîne technique est vérifiée ; la pertinence des questions et des notes dépend du modèle réel et doit être testée sur votre PC.
2. **Transcription vocale non testée de bout en bout** : le modèle Whisper n'a pas pu être téléchargé ici (accès à huggingface.co bloqué).
   L'erreur est bien gérée (« vous pouvez répondre par écrit »). Sur votre PC, le modèle se télécharge au premier usage.
3. Sans GPU, un LLM local est lent (une à plusieurs minutes par génération) : délai maximal par appel = 300 s (`AI_READ_TIMEOUT`).
4. L'avatar 3D est l'avatar MetaPerson fourni par l'utilisateur (`frontend/public/avatars/metaperson.glb`), chargé avec le GLTFLoader de three.js : synchronisation labiale, clignements, regard, mouvements de tête, expressions (voir `docs/AMELIORATIONS_V2.md`, section 9).
5. Le cahier des charges (docs/) ne prévoit qu'un acteur, le Candidat : aucune fonctionnalité « entreprise » n'a été inventée.
6. `/api/auth/me` répond 401 sur les pages publiques quand on n'est pas connecté : comportement normal (le frontend l'interprète comme « non connecté »).

## Historique des commits (branche `integration-finale`)
- Étape 5 : backend complet (JWT, CV, simulations, évaluation, rapports)
- Étape 6 : service IA FastAPI (Ollama) et tests backend
- Étape 7 : intégration du nouveau frontend Next.js branché sur le backend
- Étape 8 : Docker Compose complet, documentation et guide Windows
