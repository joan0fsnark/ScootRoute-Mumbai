#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Usage: bash scripts/build-koyeb.sh <Mumbai Valhalla data directory> <image-tag>" >&2
  exit 2
fi

data=$(cd "$1" && pwd)
image=$2
cd "$(dirname "${BASH_SOURCE[0]}")/.."

for asset in valhalla.json valhalla_tiles.tar admin_data/admins.sqlite timezone_data/timezones.sqlite elevation_data routing-bounds.txt; do
  if [[ ! -e "$data/$asset" ]]; then
    echo "Missing Valhalla asset: $data/$asset" >&2
    exit 1
  fi
done
bounds=$(node -p 'require("./components/web/mumbai-routing-bounds.json").join(",")')
if [[ $(cat "$data/routing-bounds.txt") != "$bounds" ]]; then
  echo "Graph bounds differ from the planner. Rebuild the graph with scripts/prepare-mumbai-metro.sh." >&2
  exit 1
fi

EXPO_PUBLIC_SCOOTROUTE_DEMO=mumbai EXPO_PUBLIC_ROUTING_API_ORIGIN=same-origin npm run verify:web
docker build --platform linux/amd64 --target koyeb \
  --build-context "valhalla_data=$data" --build-context "web_dist=$PWD/dist" \
  -t "$image" backend
