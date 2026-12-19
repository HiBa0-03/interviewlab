# InterviewLab – Frontend (Next.js)

État : **interface visuelle complète, branchée sur des données simulées** (mode `mock`).
Backend, avatar 3D final, voix réelle et évaluation IA : à intégrer plus tard.

## Lancer
```
npm install
npm run dev          # http://localhost:3000
```
Compte de démonstration : `demo@interviewlab.test` / `Demo12345`

## Commandes (utiles pour la CI/CD)
```
npm ci               # installation reproductible
npm run lint
npx tsc --noEmit     # vérification des types
npm run build        # production (sortie "standalone")
```

## Modes
`NEXT_PUBLIC_API_MODE=mock` (défaut) : tout est simulé dans le navigateur (localStorage).
`NEXT_PUBLIC_API_MODE=real` : appels vers `/api/...`, relayés vers `BACKEND_URL` (voir `next.config.ts`).

## Organisation (`src/`)
- `app/` pages et layouts (groupes `(auth)`, `(app)`, `(immersive)`)
- `components/` composants par domaine (`ui`, `layout`, `landing`, `auth`, `cv`, `simulation`, `report`, `history`)
- `hooks/` état partagé (session, chargement, polling, micro)
- `services/` contrats + implémentations `mock/` et `real/` (le reste de l'application ne les voit pas)
- `lib/` validation, formats, client HTTP · `types/` types du domaine
