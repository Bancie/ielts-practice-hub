#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

load_env_file() {
  local file="$1"
  local line key value
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    key="${line%%=*}"
    value="${line#*=}"
    if [[ "$value" =~ ^\".*\"$ ]]; then
      value="${value:1:-1}"
    elif [[ "$value" =~ ^\'.*\'$ ]]; then
      value="${value:1:-1}"
    fi
    export "$key=$value"
  done < "$file"
}

if [[ -f "$ROOT/.env" ]]; then
  load_env_file "$ROOT/.env"
fi

API_HOST="${API_HOST:-127.0.0.1}"
API_PORT="${API_PORT:-8000}"
WEB_HOST="${WEB_HOST:-127.0.0.1}"
WEB_PORT="${WEB_PORT:-5173}"
export VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://${API_HOST}:${API_PORT}}"

if ! command -v uv >/dev/null 2>&1; then
  echo "uv is required to run the API. Install it from https://docs.astral.sh/uv/" >&2
  exit 1
fi

if [[ ! -d "$ROOT/apps/web/node_modules" ]]; then
  echo "Installing web dependencies..."
  npm --prefix "$ROOT/apps/web" install
fi

cleanup() {
  local pid
  for pid in "${API_PID:-}" "${WEB_PID:-}"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait || true
}

trap cleanup EXIT INT TERM

echo "Starting API on http://${API_HOST}:${API_PORT}"
(
  cd "$ROOT/apps/api"
  uv run uvicorn ielts_api.main:app --reload --host "$API_HOST" --port "$API_PORT"
) &
API_PID=$!

echo "Starting web on http://${WEB_HOST}:${WEB_PORT}"
(
  cd "$ROOT/apps/web"
  npm run dev -- --host "$WEB_HOST" --port "$WEB_PORT"
) &
WEB_PID=$!

echo "Both apps are running. Press Ctrl+C to stop."
wait
