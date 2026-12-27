# IELTS Practice Hub API

FastAPI service managed with `uv`.

```bash
uv sync
uv run uvicorn ielts_api.main:app --reload --host 127.0.0.1 --port 8000
uv run ruff check .
uv run pytest
```

Set `DATABASE_URL` from the environment before migrations, seeding, or database tests. See the repository `.env.example`. Do not commit real connection strings.

```bash
uv run alembic upgrade head
uv run alembic downgrade base
uv run python -m ielts_api.seed
```

The seed script inserts one synthetic public reading sample and is safe to run more than once.

Health check: `GET /health`.

Schema catalog: `GET /schema/v1`.

Validate a test document: `POST /schema/v1/validate`.
