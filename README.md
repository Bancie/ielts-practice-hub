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

Copy `.env.example` and set `DATABASE_URL`, `AUTH_SECRET`, `AUTH_PASSWORD_HASH`, and `CORS_ORIGINS` in the environment. Then, from `apps/api`:

```bash
uv run alembic upgrade head
uv run python -m ielts_api.seed
uv run python -m ielts_api.hash_password
```

Put the bcrypt hash in `.env` inside single quotes so `$` characters are preserved.

Sign in at `/login`. The web app stores the JWT in `sessionStorage` and sends it as a Bearer token. Open **Reading** or **Writing** to take a published test in the split-screen player.

## Schema types

The API exposes the 4-skill JSON schema v1 at `GET /schema/v1` and `POST /schema/v1/validate`. Those routes require a valid token.

Reading and Writing practice uses authenticated test and attempt routes:

- `GET/POST /tests`, `GET/PUT/PATCH/DELETE /tests/{id}` for draft and published tests. `GET /tests` returns published tests only unless `status=draft` or `status=all`.
- `POST /tests/{id}/attempts` starts an attempt on a published Reading or Writing test.
- `PATCH /attempts/{id}` auto-saves draft answers. `GET /attempts/{id}` reloads the saved draft.
- `POST /attempts/{id}/submit` grades Reading with the Academic band table and marks Writing as `submitted` for later bot review.

```bash
./scripts/generate-types.sh
```

This writes TypeScript types to `apps/web/src/generated`.

See [AGENTS.md](AGENTS.md) for stack, gates, UI guidelines, and contribution rules.
