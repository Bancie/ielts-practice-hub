#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"$ROOT/scripts/generate-types.sh"

if ! git -C "$ROOT" diff --exit-code -- apps/web/src/generated; then
  echo "Generated TypeScript types are stale. Run ./scripts/generate-types.sh and commit the result." >&2
  exit 1
fi

echo "Generated TypeScript types are up to date."
