# InterviewLab : passage de la V1 à la V2

Ce document résume les corrections et améliorations apportées au projet existant (même architecture,
mêmes technologies, aucune donnée supprimée). Les mesures ont été faites sur le PC de développement
(Docker, 12 cœurs, CPU seul, Ollama `qwen2.5:3b`).

## 1. Enregistrement vocal (erreur HTTP 500 / blocage)

**Causes trouvées dans les journaux**
- `faster-whisper 1.2.1` appelait `av.open(..., metadata_errors=...)`, option supprimée dans PyAV 19 :
  chaque transcription échouait (`TypeError`).
- Le proxy de Next.js coupe les requêtes après 30 s par défaut : le premier appel (chargement du modèle
  Whisper) dépassait ce délai → « socket hang up » → HTTP 500.
- Côté navigateur, un enregistrement en erreur laissait le micro et l'état du composant bloqués.

**Corrections**
- `ai-service/requirements-speech.txt` : `av==15.1.0` (compatible) ; modèle Whisper préchargé au démarrage.
- `app/speech.py` : décodage robuste, erreurs distinguées (audio illisible → 422, service indisponible → 503).
- `frontend/next.config.ts` : `proxyTimeout` porté à 330 s.
- Backend (`SpeechController`) : messages clairs, plus d'erreur 500 générique.
- `useMediaRecorder` + `AnswerPanel` : formats compatibles, durée minimale, annulation, nouvelle tentative
  (sur le même audio ou un nouvel enregistrement), passage à l'écrit à tout moment, brouillon conservé.

**Mesures** : transcription d'une réponse de 7 s en ~1 s (WAV et WebM/Opus), appels successifs sans blocage.

## 2. Import et extraction du CV

- Lecture du texte (pypdf) + **analyseur par règles** (`app/cv_parser.py`) : rubriques, compétences par
  catégorie, expériences (poste, entreprise, période, réalisations, technologies), formations, projets,
  **langues**, **centres d'intérêt**, certifications.
- **OCR** (Tesseract fra+eng) seulement si le PDF ne contient pas de texte (PDF scanné).
- L'IA n'est appelée que pour les rubriques que les règles n'ont pas pu lire.
- Un CV identique (même empreinte SHA-256) déjà analysé n'est **pas retraité** (méthode `CACHE`).
- Progression visible : `QUEUED → EXTRACTING_TEXT → STRUCTURING → SAVING` ; bouton « Réanalyser ».

**Mesures** : CV texte réel analysé en 0,4 s (2 à 4 min en V1) ; PDF scanné fictif en 2,5 à 5 s.

## 3. Génération des questions

- Plan d'entretien déterministe (`app/interview_plan.py`) : chaque question a un emplacement (RH ou
  technique), un thème et un ancrage réel du CV (expérience, projet, compétence pertinente pour le poste).
- RH : parcours, motivation, rôle, difficulté (STAR), équipe, qualités, projet professionnel, apprentissage…
- Technique : architecture, compétences en contexte, concept, résolution de problème, qualité, scénario.
- Mixte : alternance RH / technique. Les compétences « (notions) » ne sont pas mises en avant.
- Contrôles : question liée à l'ancrage, pas de doublon, points attendus RH sans technologie absente du CV,
  correction des tournures fautives ; question de secours si le modèle échoue.

**Mesures** : 55 s à 2 min pour 8 questions.

## 4. Évaluation des réponses

- Barème explicite par critère (pertinence, exactitude, complétude, clarté), différent pour les questions RH
  (pas de pénalité sans technique) et techniques.
- « Je ne sais pas », réponses vides et questions passées : 0 sans appel au modèle, avec un exemple de réponse.
- Complétude plafonnée par la pertinence ; réponse courte mais juste non considérée comme fausse ;
  fautes de transcription non pénalisées.
- Chaque note est justifiée ; points couverts / manquants ; exemple de réponse améliorée ; conseil.
- **Évaluation au fil de l'eau** : chaque réponse est évaluée pendant que le candidat passe à la suivante.
  Rapport prêt ~80 s après la dernière réponse (au lieu de ~5 min si tout est évalué à la fin).

## 5. Rapport

- Score global = moyenne des notes des questions (chaque note = moyenne des 4 critères) : toujours cohérent.
- Niveau indicatif, notes technique / comportementale / communication, bilans par dimension,
  recommandations distinctes des axes d'amélioration, détail par question (justifications, éléments
  présents et manquants, exemple de réponse, conseil), comparaison avec les simulations précédentes.
- Contrôles de cohérence de la synthèse (superlatifs contraires à la note, technologies jamais citées,
  première personne) ; nouvelle rédaction stricte puis synthèse factuelle si nécessaire.
- Mention explicite : évaluation indicative, pas une mesure absolue.

## 6. Base de données

Migration additive et idempotente `backend/src/main/resources/db/upgrade-v2.sql` (aussi ajoutée à
`database/schema.sql` pour les nouvelles installations), exécutée au démarrage du backend :
colonnes `cvs.content_hash / analysis_step / extraction_method`, `questions.category / focus`,
`answers.skipped`, `evaluations.details`, `reports.details`. Aucune donnée existante n'est modifiée.
Les CV, simulations et rapports de la V1 restent lisibles (champs V2 absents).

## 7. Tests réalisés

- Service IA : `pytest` → 43 tests réussis (analyseur de CV, OCR bruité, plan d'entretien, évaluation,
  cohérence du rapport, API avec un faux Ollama, transcription).
- Backend : 23 tests unitaires réussis ; `contextLoads` nécessite la base Docker (hôte `postgres`) et
  échoue hors Docker comme avant ; le backend démarre correctement dans Docker avec la migration.
- Frontend : `tsc`, `eslint` et `next build` sans erreur.
- Bout en bout (Docker, Ollama réel, comptes et CV fictifs) : transcription WAV et WebM/Opus, CV texte,
  CV scanné (OCR), CV identique (cache), entretiens RH, technique et mixte, question passée,
  « je ne sais pas », rapport, historique et comparaison, salle d'entretien dans le navigateur.

## 8. Limites connues

- Le modèle `qwen2.5:3b` reste petit : formulations parfois maladroites (accord masculin/féminin),
  deux questions techniques peuvent porter sur la même technologie, synthèse parfois générique.
  Les garde-fous écartent les incohérences les plus graves sans les supprimer toutes.
- Sur CPU, une évaluation prend 20 à 40 s par réponse ; si toutes les réponses sont envoyées très vite,
  le rapport peut demander 5 à 6 minutes.
- La qualité de l'OCR dépend de la qualité du scan.
- L'enregistrement par le micro réel n'a pas été testé automatiquement (audio de synthèse vocale utilisé).

## 9. Avatar humain 3D (MetaPerson, GLB)

- Le robot est remplacé par l'avatar **MetaPerson** fourni par l'utilisateur (`frontend/public/avatars/metaperson.glb`,
  glTF 2.0, 17 Mo), chargé avec le `GLTFLoader` de three.js (aucune nouvelle dépendance). Le modèle est chargé une
  seule fois par page et réutilisé entre l'écran de préparation et la salle d'entretien, avec un indicateur de
  progression ; si WebGL ou le modèle est indisponible, un message s'affiche et l'entretien continue.
- Le modèle contient un squelette (Hips → Head, LeftEye/RightEye) et 51 blendshapes ARKit (visage, cils, dents).
  - **Lèvres** : `lib/speech/lipSync.ts` suit la lecture vocale (début, mot en cours, fin) ; ses visèmes
    (`aa`, `ih`, `ee`, `oh`, `ou`) sont traduits en `jawOpen`, `mouthLowerDown`, `mouthStretch`, `mouthFunnel`,
    `mouthPucker`… La voix, le texte lu et la durée ne changent pas.
  - **Yeux** : clignements irréguliers (`eyeBlinkLeft/Right`), regard vers le candidat (os des yeux) avec saccades,
    les yeux compensant les mouvements de la tête.
  - **Tête et corps** : mouvements légers, hochements en parole, inclinaison attentive en écoute, respiration ;
    bras abaissés (le modèle est exporté en pose en T).
  - **Expressions** : léger sourire (plus marqué en écoute), sourcils expressifs en parole.
- **Rendu** : éclairage d'ambiance (RoomEnvironment) + lumières chaude/froide/violette ; cheveux rendus en deux passes
  (mèches opaques double face + pointes transparentes) pour éviter les trous et traînées claires.
- **Cadrage** adapté au format : le visage reste visible au-dessus de la carte de la question.

Limites : pas de langue dans le modèle (visèmes « l », « th » non représentables) ; synchronisation basée sur les
événements de mots de la voix du navigateur, pas sur le signal audio (débit estimé si la voix n'envoie pas ces
événements) ; 17 Mo au premier chargement. L'ancien modèle VRM est sauvegardé hors du projet
(`../sauvegarde-avatar-vrm/`).

## 10. Transcription fiable (hallucinations de Whisper)

Audit : avec le modèle `base`, une voix noyée dans le bruit produisait des phrases entières jamais prononcées
(repli de température jusqu'à 1,0, texte aléatoire différent à chaque essai), renvoyées sans contrôle.

- **Modèle `small`** (`docker-compose.yml`, `ai-service/app/config.py`) : vocabulaire technique juste
  (« API REST », « Spring Boot », « endpoints », « JWT »), environ 4 s pour 12 s de parole sur CPU.
- **Paramètres stables** (`app/speech.py`) : beam 5, températures limitées à 0 / 0,2 / 0,4, pas de
  conditionnement sur le texte précédent, détection de parole avec pauses de 500 ms.
- **Filtre de fiabilité** par segment : confiance, probabilité d'absence de parole, compression, boucles de
  répétition, phrases parasites (« Sous-titres réalisés par… »). Plus d'un tiers de parole douteuse → HTTP 422
  `AUDIO_UNREADABLE` avec un conseil (se rapprocher du micro, réduire le bruit, ou répondre par écrit).
- Journaux : indicateurs de qualité uniquement, jamais le texte (confidentialité).
- Tests : `ai-service/tests/test_speech_filter.py` (valeurs mesurées réellement).

Limite : une voix faible dans un bruit fort peut encore donner des mots mal reconnus (pas des phrases inventées) ;
la zone « Texte transcrit (modifiable) » reste la dernière vérification.

## Redémarrer les services après modification

```powershell
docker compose build ai-service backend frontend
docker compose up -d
```

Ne jamais utiliser `docker compose down -v` (supprime les volumes : base, modèles, CV).
