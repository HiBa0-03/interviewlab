# InterviewLab – Frontend (Next.js)

Interface de la plateforme : landing, inscription/connexion, tableau de bord, CV, simulation avec avatar 3D,
rapport, historique, compte. Elle est branchée sur le backend Spring Boot (mode `real`, par défaut).

## Lancer
```
npm install
npm run dev          # http://localhost:3000 (le backend doit tourner sur http://localhost:8080)
```

## Commandes (utiles pour la CI/CD)
```
npm ci               # installation reproductible
npm run lint
npx tsc --noEmit     # vérification des types
npm run build        # production (sortie "standalone", utilisée par le Dockerfile)
```

## Modes
`NEXT_PUBLIC_API_MODE=real` (défaut) : appels vers `/api/...`, relayés par Next.js vers `BACKEND_URL` (voir `next.config.ts`).
Le navigateur reste sur la même origine : pas de CORS, et le cookie JWT httpOnly est envoyé automatiquement.

`NEXT_PUBLIC_API_MODE=mock` : démonstration de l'interface sans backend (données simulées dans le navigateur,
compte `demo@interviewlab.test` / `Demo12345`). À n'utiliser que pour une démo hors ligne.

## Voix
- Lecture des questions : synthèse vocale du navigateur (Web Speech API).
- Réponse orale : enregistrement du micro (MediaRecorder), transcription par le backend (Service IA / Whisper), texte modifiable avant envoi.

## Organisation (`src/`)
- `app/` pages et layouts (groupes `(auth)`, `(app)`, `(immersive)`)
- `components/` composants par domaine (`ui`, `layout`, `landing`, `auth`, `cv`, `simulation`, `report`, `history`)
- `hooks/` état partagé (session, chargement, polling, micro)
- `services/` contrats + implémentations `real/` (API) et `mock/` (démo)
- `lib/` validation, formats, client HTTP, voix · `types/` types du domaine
