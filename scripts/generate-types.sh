#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OPENAPI_JSON="$(mktemp)"
trap 'rm -f "$OPENAPI_JSON"' EXIT

if ! command -v uv >/dev/null 2>&1; then
  echo "uv is required to generate OpenAPI types. Install it from https://docs.astral.sh/uv/" >&2
  exit 1
fi

if [[ ! -x "$ROOT/apps/web/node_modules/.bin/openapi-typesafe" ]]; then
  echo "openapi-typesafe is missing. Run npm --prefix apps/web ci" >&2
  exit 1
fi

(
  cd "$ROOT/apps/api"
  uv run python -c "import json; from ielts_api.main import app; print(json.dumps(app.openapi(), indent=2, sort_keys=True))"
) > "$OPENAPI_JSON"

mkdir -p "$ROOT/apps/web/src/generated"
"$ROOT/apps/web/node_modules/.bin/openapi-typesafe" "$OPENAPI_JSON" \
  -o "$ROOT/apps/web/src/generated/openapi.d.ts"

echo "Wrote apps/web/src/generated/openapi.d.ts"
