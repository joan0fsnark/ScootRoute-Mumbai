#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Usage: bash scripts/prepare-mumbai-metro.sh <Western Zone OSM PBF> <graph directory>" >&2
  exit 2
fi

source_file="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
mkdir -p "$2"
data="$(cd "$2" && pwd)"
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ ! -f "$source_file" || "$source_file" == "$data/"* ]]; then
  echo "Place the Western Zone OSM PBF outside the graph directory." >&2
  exit 2
fi
shopt -s nullglob
for extract in "$data/"*.osm.pbf; do
  if [[ "$extract" != "$data/mumbai-metro.osm.pbf" ]]; then
    echo "Use a graph directory dedicated to the Mumbai metro extract." >&2
    exit 2
  fi
done

bounds=$(node -p 'require("./components/web/mumbai-routing-bounds.json").join(",")')
valhalla_image=ghcr.io/gis-ops/docker-valhalla/valhalla@sha256:060da5b92e6024a67f65135c236d918b021d63e73d1808a0d55b7e7cbd17240c
rm -f "$data/routing-bounds.txt"
docker run --rm --platform linux/amd64 --user 0:0 --entrypoint /bin/bash \
  -v "$source_file:/western-zone.osm.pbf:ro" -v "$data:/custom_files" "$valhalla_image" \
  -c 'set -e; apt-get -qq update; apt-get -qq -y install osmium-tool;
      osmium extract --strategy complete_ways --bbox "$1" --overwrite \
        /western-zone.osm.pbf -o /custom_files/mumbai-metro.osm.pbf' _ "$bounds"
docker run --rm --platform linux/amd64 -v "$data:/custom_files" \
  -e build_elevation=True -e build_admins=True -e build_time_zones=True \
  -e serve_tiles=False -e tile_urls= "$valhalla_image"
test -s "$data/valhalla_tiles.tar"
printf '%s\n' "$bounds" > "$data/routing-bounds.txt"
