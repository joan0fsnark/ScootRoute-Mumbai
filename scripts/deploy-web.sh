#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
  echo "Usage: bash scripts/deploy-web.sh <public-hostname>" >&2
  exit 2
fi

host=$1
if [[ ! "$host" =~ ^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$ ]]; then
  echo "Enter a DNS hostname such as scoot.pixelandwhisk.com." >&2
  exit 2
fi

cd "$(dirname "${BASH_SOURCE[0]}")/.."
export SCOOTROUTE_HOST="$host"
compose=(docker compose -f backend/compose.oracle.yml)

node -e 'const [major, minor] = process.versions.node.split(".").map(Number); if (major < 22 || (major === 22 && minor < 18)) { console.error("Node.js 22.18 or later is required."); process.exit(1); }'
"${compose[@]}" config --quiet
docker info --format '{{.ServerVersion}}' >/dev/null

npm ci
EXPO_PUBLIC_ROUTING_API_ORIGIN=same-origin npm run verify:web
"${compose[@]}" up -d --build

echo "Checking https://$host while Caddy and Valhalla start."
node scripts/check-live-route.mjs "https://$host" --wait
