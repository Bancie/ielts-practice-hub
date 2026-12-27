# IELTS Practice Hub API

FastAPI service managed with `uv`.

```bash
uv sync
uv run uvicorn ielts_api.main:app --reload --host 127.0.0.1 --port 8000
uv run ruff check .
uv run pytest
```

Set `DATABASE_URL` from the environment before migrations, seeding, or database tests. Set `AUTH_SECRET` and `CORS_ORIGINS` before starting the API. `AUTH_PASSWORD_HASH` is optional: leave it empty to disable password login. Set `GOOGLE_CLIENT_ID` and `ALLOWED_EMAILS` together to enable Google Sign-In. Set `BOT_API_TOKEN` if the English Coach bot should call attempts and reviews routes with a static Bearer token. Set `TOGGL_API_TOKEN` to log study time in Toggl Focus; the token stays on the server. Set `LINEAR_API_KEY` and `LINEAR_PROJECT_ID` to create or reuse Linear action issues for recurring weaknesses; missing Linear config is ignored. See the repository `.env.example`. Do not commit real secrets or connection strings.

```bash
uv run python -m ielts_api.hash_password
```

Store the hash in `AUTH_PASSWORD_HASH`. If you keep it in a `.env` file, wrap it in single quotes because bcrypt hashes contain `$`.

```bash
uv run alembic upgrade head
uv run alembic downgrade base
uv run python -m ielts_api.seed
```

The seed script inserts synthetic public Listening, Reading, Writing, and Speaking samples and is safe to run more than once.

On Railway, the API pre-deploy command runs `uv run alembic upgrade head` and `uv run python -m ielts_api.seed`. The start command is `uv run uvicorn ielts_api.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

Health check: `GET /health` (public).

Auth config: `GET /auth/config` (public). Returns `google_enabled`, `google_client_id`, and `password_enabled`.

Password login: `POST /auth/login` with `{"password":"..."}`. Returns a JWT Bearer token when `AUTH_PASSWORD_HASH` is set. Returns `403` when password login is disabled.

Google login: `POST /auth/google` with `{"credential":"<google_id_token>"}`. The API verifies the Google ID token, requires a verified email, and checks `ALLOWED_EMAILS` on the server. Allowed accounts receive the same JWT shape as password login. Unknown Google accounts receive `403`.

All other routes, including `/schema/v1`, require `Authorization: Bearer <token>`. A valid user JWT or the optional `BOT_API_TOKEN` is accepted.

## Tests and attempts

- `POST /tests` creates a test from a schema v1 document. Default status is `draft`.
- `POST /tests/import` accepts a raw schema v1 document or `{ "document": ... }`, always stores a `draft`, and returns field-level errors when validation fails.
- `POST /tests/{id}/publish` moves a draft to `published` after re-validating the stored payload.
- `GET /tests` lists published tests. Pass `status=all` to include drafts.
- `GET /tests/{id}` hides answer keys on published tests unless `include_keys=true`.
- `POST /tests/{id}/attempts` starts a Listening, Reading, Writing, or Speaking attempt. When `TOGGL_API_TOKEN` is set, the API starts a Toggl Focus entry on project IELTS (`6241356`) with description prefix `L`, `R`, `W`, or `S` plus the test title, and stores `toggl_entry_id` in `sync_refs`.
- `PATCH /attempts/{id}` replaces the draft answers JSON. Reload with `GET /attempts/{id}`. Speaking answers store compressed recording `storage_key` values for Parts 1 to 3.
- `POST /attempts/{id}/pause` stops the running study timer. `POST /attempts/{id}/resume` starts a new Toggl entry. Paused time is not logged.
- `POST /attempts/{id}/submit` auto-grades Listening and Reading out of 40 and leaves Writing and Speaking `submitted` for bot review. Speaking submit requires a recording for every prompt. Submit also stops the study timer.
- `POST /attempts/{id}/review` creates a bot review and weakness links, then marks the attempt `reviewed`. `PUT` upserts the same review. Reads: `GET /attempts/{id}/review`, `GET /reviews`, `GET /reviews/{id}`, `GET /weakness-links`.
- `GET /progress` returns stored skill and question-type trends. `GET /weaknesses/recurring` lists weaknesses that appear in at least 2 reviewed attempts. `POST /progress/sync-linear` creates or links one Linear issue per recurring weakness and stores `linear_issue_id` in `sync_refs`.

## Media storage

Set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, and `NEON_STORAGE_BUCKET` from the environment. The browser never receives those credentials.

- `GET /media/limits` returns allowed MIME types and maximum sizes for Listening audio, Speaking recordings, and images.
- `POST /media/uploads` validates purpose, MIME type, and declared size, then returns a storage key and a short-lived presigned PUT URL.
- `POST /media/downloads` returns a short-lived presigned GET URL for an existing object.
- Saving a test or attempt rejects unsafe media URLs and storage keys that are missing, oversized, or stored with a disallowed MIME type.
