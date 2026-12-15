#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 || $# -gt 3 || ($# == 3 && $3 != --remote-tiles) ]]; then
  echo "Usage: bash scripts/build-koyeb.sh <Mumbai Valhalla data directory> <image-tag> [--remote-tiles]" >&2
  exit 2
fi

data=$(cd "$1" && pwd)
image=$2
remote_tiles=0
if [[ ${3:-} == --remote-tiles ]]; then
  remote_tiles=1
fi
cd "$(dirname "${BASH_SOURCE[0]}")/.."

assets=(valhalla.json admin_data/admins.sqlite timezone_data/timezones.sqlite elevation_data routing-bounds.txt)
if [[ $remote_tiles == 0 ]]; then
  assets+=(valhalla_tiles.tar)
fi
for asset in "${assets[@]}"; do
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
  --build-arg REMOTE_TILES="$remote_tiles" \
  --build-context "valhalla_data=$data" --build-context "web_dist=$PWD/dist" \
  -t "$image" backend
