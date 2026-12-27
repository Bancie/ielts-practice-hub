# Railway

`.railway/railway.ts` is the Infrastructure as Code source for the Phase 1 Railway project.

- `api` builds from `apps/api`, runs Alembic migrations and the public sample seed before each deploy, and healthchecks `GET /health`.
- `web` builds from `apps/web` as a Vite SPA and healthchecks `GET /health`.

Secrets stay in Railway variables. Do not put `DATABASE_URL`, `AUTH_SECRET`, `AUTH_PASSWORD_HASH`, `GOOGLE_CLIENT_ID`, `ALLOWED_EMAILS`, `BOT_API_TOKEN`, `TOGGL_API_TOKEN`, `LINEAR_API_KEY`, Neon Object Storage credentials, or live domains in this file. `AUTH_PASSWORD_HASH` may be empty when Google Sign-In is the only login method.

```bash
railway login
railway link
railway config plan
```

Apply only after reviewing the plan. See the repository README for the first-time variable checklist.
