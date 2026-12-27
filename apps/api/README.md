# IELTS Practice Hub API

FastAPI service managed with `uv`.

```bash
uv sync
uv run uvicorn ielts_api.main:app --reload --host 127.0.0.1 --port 8000
uv run ruff check .
uv run pytest
```

Health check: `GET /health`.
