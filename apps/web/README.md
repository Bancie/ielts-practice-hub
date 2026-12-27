# IELTS Practice Hub web

React + Vite + TypeScript + Tailwind.

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run test
npm run build
```

Generated API types live in `src/generated`. Refresh them from the repository root with `./scripts/generate-types.sh`.

Unauthenticated visits redirect to `/login`. The login page loads `GET /auth/config`, renders Google Sign-In when enabled, and shows the password form only when password login is enabled. After a successful login, the JWT is stored in `sessionStorage` for the browser session. Set `VITE_API_BASE_URL` if the API is not at `http://127.0.0.1:8000`.

Open Listening, Reading, Writing, or Speaking from the hub to start a published test. The Listening player plays each part once from object storage or the synthetic sample audio, shows the four-part navigator, auto-saves answers to `localStorage` and the API, and restores the draft after a refresh. Reading keeps the passage on the left and questions on the right. Speaking shows Part 1 prompts, a Part 2 cue card with 60-second preparation and 120-second speaking timers, and Part 3 discussion. Recordings use compressed WebM/Opus, stay under the speaking size cap, upload through `/media/uploads`, and submit for review.

On Railway, set `VITE_API_BASE_URL` to the public API origin before the web build. `GET /health` is a static file used by the Railway healthcheck.
