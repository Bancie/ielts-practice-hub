# IELTS Practice Hub web

React + Vite + TypeScript + Tailwind.

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

Generated API types live in `src/generated`. Refresh them from the repository root with `./scripts/generate-types.sh`.

Unauthenticated visits redirect to `/login`. After a successful login, the JWT is stored in `sessionStorage` for the browser session. Set `VITE_API_BASE_URL` if the API is not at `http://127.0.0.1:8000`.
