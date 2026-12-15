#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 || $# -gt 3 || ($# == 3 && $3 != --warm) ]]; then
  echo "Usage: bash scripts/test-r2-pilot.sh <recovered graph directory> <versioned HTTPS tile URL> [--warm]" >&2
  exit 2
fi

graph="$(cd "$1" && pwd)"
tile_url="${2%/}"
mode="${3:-}"
image=scootroute-koyeb:mumbai-metro
cd "$(dirname "${BASH_SOURCE[0]}")/.."

docker image inspect "$image" >/dev/null
npm --prefix backend run build
config="$(mktemp "$graph/.r2-pilot.XXXXXX")"
container=
warm_cache=
cleanup() {
  local status=$?
  if [[ -n "$container" ]]; then
    if (( status != 0 )); then docker logs --tail 80 "$container" >&2 || true; fi
    docker rm -f "$container" >/dev/null 2>&1 || true
  fi
  rm -f "$config"
  if [[ -n "$warm_cache" ]]; then rm -r "$warm_cache"; fi
}
trap cleanup EXIT

SCOOTROUTE_TILE_BASE_URL="$tile_url" node backend/configure-remote-tiles.cjs "$graph/valhalla.json" > "$config"
chmod 644 "$config"
tile=0/002/493.gph
curl -fsSL --max-time 30 "$tile_url/$tile" | cmp - "$graph/r2-tiles/$tile"
echo "R2 returned a byte-for-byte match for $tile."

container="$(docker run -d --memory 512000000 --memory-swap 512000000 --cpus 0.1 \
  -p 127.0.0.1::3000 --tmpfs /tmp/scootroute-tiles:size=96m,mode=1777 \
  -e SCOOTROUTE_REMOTE_TILES=1 \
  -v "$PWD/backend/dist/routes/route.js:/app/dist/routes/route.js:ro" \
  -v "$config:/custom_files/valhalla.json:ro" "$image")"
site="http://$(docker port "$container" 3000/tcp)"

for ((attempt = 0; attempt < 45; attempt++)); do
  if curl -fsS --max-time 2 "$site/health" >/dev/null 2>&1; then break; fi
  if [[ "$(docker inspect --format '{{.State.Running}}' "$container")" != true ]]; then
    echo "The pilot container exited before becoming ready." >&2
    exit 1
  fi
  sleep 1
done

if [[ "$mode" == --warm ]]; then
  warm_cache="$(mktemp -d)"
  while IFS= read -r tile; do
    key="${tile#"$graph/r2-tiles/"}"
    mkdir -p "$warm_cache/$(dirname "$key")"
    curl -fsSL --retry 2 --max-time 30 "$tile_url/$key" -o "$warm_cache/$key"
    cmp "$warm_cache/$key" "$tile"
  done < <(find "$graph/r2-tiles" -type f -name '*.gph')
  # Archive the tile directories without including the cache mount itself.
  (cd "$warm_cache" && tar -cf - [0-9]*) |
    docker exec -i "$container" tar --no-same-permissions -m -C /tmp/scootroute-tiles -xf -
  echo "Prefetched the Mumbai graph from R2. Starting warm-cache route checks."
fi

node scripts/check-live-route.mjs "$site" --metro
tile_count="$(docker exec "$container" /bin/bash -c 'find /tmp/scootroute-tiles -type f -name "*.gph*" | wc -l')"
if (( tile_count == 0 )); then
  echo "The routes passed, but no downloaded tiles were found in the cache." >&2
  exit 1
fi
echo "R2 pilot passed with $((tile_count)) downloaded tiles in the cache."
