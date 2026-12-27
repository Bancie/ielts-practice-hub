# IELTS Practice Hub API

FastAPI service managed with `uv`.

```bash
uv sync
uv run uvicorn ielts_api.main:app --reload --host 127.0.0.1 --port 8000
uv run ruff check .
uv run pytest
```

Set `DATABASE_URL` from the environment before migrations, seeding, or database tests. Set `AUTH_SECRET`, `AUTH_PASSWORD_HASH`, and `CORS_ORIGINS` before starting the API. See the repository `.env.example`. Do not commit real secrets or connection strings.

```bash
uv run python -m ielts_api.hash_password
```

Store the hash in `AUTH_PASSWORD_HASH`. If you keep it in a `.env` file, wrap it in single quotes because bcrypt hashes contain `$`.

```bash
uv run alembic upgrade head
uv run alembic downgrade base
uv run python -m ielts_api.seed
```

The seed script inserts synthetic public Reading and Writing samples and is safe to run more than once.

On Railway, the API pre-deploy command runs `uv run alembic upgrade head` and `uv run python -m ielts_api.seed`. The start command is `uv run uvicorn ielts_api.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

Health check: `GET /health` (public).

Login: `POST /auth/login` with `{"password":"..."}`. Returns a JWT Bearer token.

All other routes, including `/schema/v1`, require `Authorization: Bearer <token>`.

## Tests and attempts

- `POST /tests` creates a test from a schema v1 document. Default status is `draft`.
- `GET /tests` lists published tests. Pass `status=all` to include drafts.
- `GET /tests/{id}` hides answer keys on published tests unless `include_keys=true`.
- `POST /tests/{id}/attempts` starts a Reading or Writing attempt.
- `PATCH /attempts/{id}` replaces the draft answers JSON. Reload with `GET /attempts/{id}`.
- `POST /attempts/{id}/submit` auto-grades Reading and leaves Writing `submitted` for bot review.
- `POST /attempts/{id}/review` creates a bot review and weakness links, then marks the attempt `reviewed`. `PUT` upserts the same review. Reads: `GET /attempts/{id}/review`, `GET /reviews`, `GET /reviews/{id}`, `GET /weakness-links`.
