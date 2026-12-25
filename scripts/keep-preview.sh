#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-43148}"
HOST="${HOST:-0.0.0.0}"

if [[ ! -d .next ]]; then
  echo "[luna] building…"
  npm run build
fi

echo "[luna] serving on http://${HOST}:${PORT}"
while true; do
  npx next start --port "$PORT" --hostname "$HOST" || true
  echo "[luna] exited — restarting in 1s"
  sleep 1
done
