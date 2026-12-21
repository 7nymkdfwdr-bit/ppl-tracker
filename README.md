# PPL Tracker

Installable phone app (PWA) for a 6-day push/pull/legs program: logs sets, rest timer, double-progression suggestions, history charts, bodyweight and protein. All data stays on the phone (IndexedDB); export/import JSON for backup.

## Install on iPhone
1. Open the site URL in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it from the home screen once while online; after that it works in airplane mode.

## Install on Android
Open the URL in Chrome → menu (⋮) → **Install app** / **Add to Home screen**.

## Develop
```
npm install
npm run dev      # local dev server
npm test         # progression/plan logic tests
npm run build    # production build in dist/
```
Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
The program is in `src/program.json`; rules live in `src/logic.ts`.
