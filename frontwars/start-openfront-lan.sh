#!/usr/bin/env bash
# Starts the current OpenFrontIO upstream in LAN mode for Offline Chat.
# OpenFrontIO is AGPL-3.0-or-later; see OpenFrontIO/LICENSE.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/OpenFrontIO" && pwd)"
NODE_BIN="${OPENFRONT_NODE_BIN:-node}"
NPM_BIN="${OPENFRONT_NPM_BIN:-npm}"

# npm's usual shebang is /usr/bin/env node. Keep it paired with the checked
# Node binary even when several Node installations exist on the host.
NODE_PATH="$(dirname "$(command -v "$NODE_BIN")")"
export PATH="$NODE_PATH:$PATH"

if ! "$NODE_BIN" -e 'const [major,minor]=process.versions.node.split(".").map(Number); process.exit(major===24 && minor>=15 ? 0 : 1)'; then
  echo "OpenFrontIO benötigt Node.js >=24.15 und <25. Gefunden: $($NODE_BIN --version 2>/dev/null || echo unbekannt)" >&2
  exit 1
fi
NPM_VERSION="$($NPM_BIN --version 2>/dev/null || true)"
if ! "$NODE_BIN" -e 'const [major,minor]=String(process.argv[1]).split(".").map(Number); process.exit(major===12 && minor>=1 ? 0 : 1)' "$NPM_VERSION"; then
  echo "OpenFrontIO benötigt npm >=12.1 und <13. Gefunden: ${NPM_VERSION:-unbekannt}" >&2
  exit 1
fi

cd "$ROOT"
if [ ! -d node_modules ]; then
  echo "Abhängigkeiten fehlen. Bitte zuerst ausführen: $NPM_BIN ci --ignore-scripts" >&2
  exit 1
fi

echo "FrontWars ist im LAN unter http://<Server-IP>:9000 erreichbar."
echo "Beenden mit Ctrl+C. Der Offline-Chat-Button öffnet dieselbe Adresse."
SKIP_BROWSER_OPEN=true VITE_HOST=lan OPENFRONT_MASTER_PORT=3100 OPENFRONT_WORKER_PORT_BASE=3101 "$NPM_BIN" run dev
