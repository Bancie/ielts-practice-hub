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

## Database

Copy `.env.example` and set `DATABASE_URL` in the environment. Then, from `apps/api`:

```bash
uv run alembic upgrade head
uv run python -m ielts_api.seed
```

## Schema types

The API exposes the 4-skill JSON schema v1 at `GET /schema/v1` and `POST /schema/v1/validate`.

```bash
./scripts/generate-types.sh
```

This writes TypeScript types to `apps/web/src/generated`.

See [AGENTS.md](AGENTS.md) for stack, gates, UI guidelines, and contribution rules.
