# IELTS Practice Hub

Personal computer-based IELTS practice hub for Listening, Reading, Writing, and Speaking.

## Apps

- `apps/web` — React + Vite + TypeScript + Tailwind
- `apps/api` — FastAPI + Pydantic v2, managed with `uv`

## Run locally

```bash
./scripts/dev.sh
```

- Web: http://127.0.0.1:5173
- API health: http://127.0.0.1:8000/health

## Database and auth

Copy `.env.example` and set `DATABASE_URL`, `AUTH_SECRET`, and `CORS_ORIGINS` in the environment. Password login needs `AUTH_PASSWORD_HASH`. Google Sign-In needs `GOOGLE_CLIENT_ID` and `ALLOWED_EMAILS`. Then, from `apps/api`:

```bash
uv run alembic upgrade head
uv run python -m ielts_api.seed
uv run python -m ielts_api.hash_password
```

Put the bcrypt hash in `.env` inside single quotes so `$` characters are preserved.

Sign in at `/login`. The page reads `GET /auth/config`, shows Google Sign-In when it is enabled, and shows the password form only when password login is enabled. The web app stores the JWT in `sessionStorage` and sends it as a Bearer token. Open **Import tests** to paste normalized schema v1 JSON, preview the draft in the exam UI, and publish it. Open **Listening**, **Reading**, **Writing**, or **Speaking** to take a published test. Listening uses exam-style audio, four parts, and the six official question types. Speaking records Parts 1 to 3 in the browser as compressed WebM/Opus, uploads each clip to object storage, and submits the attempt for bot review. After submit, open **View results** to see the score, mistakes, Writing or Speaking band, and recommended book + Unit review.

## Schema types

The API exposes the 4-skill JSON schema v1 at `GET /schema/v1` and `POST /schema/v1/validate`. Those routes require a valid token.

Listening, Reading, Writing, and Speaking practice uses authenticated test and attempt routes:

- `GET/POST /tests`, `GET/PUT/PATCH/DELETE /tests/{id}` for draft and published tests. `GET /tests` returns published tests only unless `status=draft` or `status=all`.
- `POST /tests/import` validates normalized schema v1 JSON and stores a `draft`. Invalid JSON returns field-level errors. `POST /tests/{id}/publish` moves a draft to `published`.
- `POST /tests/{id}/attempts` starts an attempt on a published Listening, Reading, Writing, or Speaking test and, when Toggl Focus is configured, starts a study timer on project IELTS with an `L`/`R`/`W`/`S` description prefix.
- `PATCH /attempts/{id}` auto-saves draft answers. `GET /attempts/{id}` reloads the saved draft.
- `POST /attempts/{id}/pause` stops the Toggl timer so rest time is not logged. `POST /attempts/{id}/resume` starts a new study entry.
- `POST /attempts/{id}/submit` grades Listening and Reading out of 40 with the official band tables and marks Writing and Speaking as `submitted` for later bot review. Submit also stops the study timer.
- `POST/PUT /attempts/{id}/review` lets the bot save a review, mark the attempt `reviewed`, and store book + Unit weakness links. `GET /attempts/{id}/review`, `GET /reviews`, and `GET /weakness-links` return that feedback.
- `GET /progress` returns skill and question-type trends plus recurring weaknesses. A weakness is recurring when the same skill and question type appear in at least 2 reviewed attempts. `POST /progress/sync-linear` creates or reuses one Linear issue per recurring weakness in the IELTS project.
- `GET /media/limits`, `POST /media/uploads`, and `POST /media/downloads` mint presigned URLs for Listening audio, Speaking recordings, and images. Store the returned `storage_key` on the test or attempt; do not persist the presigned URL.

```bash
./scripts/generate-types.sh
```

This writes TypeScript types to `apps/web/src/generated`.

## Deploy on Railway

Phase 1 runs as two Railway services from this monorepo. Configuration lives in [`.railway/railway.ts`](.railway/railway.ts).

| Service | Root directory | Healthcheck | Pre-deploy |
| -- | -- | -- | -- |
| `api` | `apps/api` | `GET /health` | `alembic upgrade head` and public sample seed |
| `web` | `apps/web` | `GET /health` | none |

Set these variables in Railway only. Never commit real values.

**API (`api`)**

- `DATABASE_URL` — Neon Postgres URL. Prefer the direct (non-pooler) URL so Alembic can run.
- `AUTH_SECRET` — long random secret.
- `AUTH_PASSWORD_HASH` — optional bcrypt hash from `uv run python -m ielts_api.hash_password`. Leave empty to disable password login.
- `GOOGLE_CLIENT_ID` — Google OAuth 2.0 Web client ID. Add the Railway web origin to the authorized JavaScript origins.
- `ALLOWED_EMAILS` — comma-separated Google emails allowed to sign in. The API enforces this allowlist.
- `BOT_API_TOKEN` — optional static Bearer token for the English Coach bot.
- `CORS_ORIGINS` — `https://<web-service>.up.railway.app` (comma-separated if you add more origins).
- `AUTH_TOKEN_EXPIRE_MINUTES` — optional, default `720`.
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` — Neon Object Storage credentials for the production branch.
- `NEON_STORAGE_BUCKET` — private bucket name, default `ielts-media`.
- `TOGGL_API_TOKEN` — Toggl Focus API token. Keep this on the API service only.
- `TOGGL_ORGANIZATION_ID`, `TOGGL_WORKSPACE_ID`, `TOGGL_PROJECT_ID` — Toggl Focus IDs. Project IELTS defaults to `6241356`.
- `LINEAR_API_KEY` — Linear API key. Keep this on the API service only.
- `LINEAR_PROJECT_ID` — Linear IELTS project UUID. `LINEAR_TEAM_ID` is optional.
- `WEB_APP_URL` — public web origin used in Linear issue descriptions that link back to a review.

**Web (`web`)**

- `VITE_API_BASE_URL` — `https://<api-service>.up.railway.app`. Vite bakes this in at build time, so rebuild the web service after changing it.

The API start command binds `0.0.0.0` and `$PORT`. After the first deploy, confirm `GET /health` on both public domains, then sign in and complete a Reading attempt, a Writing attempt, auto-save, submit, and the results view.

See [AGENTS.md](AGENTS.md) for stack, gates, UI guidelines, and contribution rules.
