#!/usr/bin/env bash
# Build a web-only Mumbai update on a known working bundled-graph image.
set -euo pipefail
if [[ $# != 3 ]]; then
  echo 'Usage: bash scripts/build-mumbai-ui-refresh.sh <base-image@sha256:digest> <base-source-commit> <new-image-tag>' >&2
  exit 2
fi
base_image=$1
base_commit=$2
new_image=$3
if [[ ! "$base_image" =~ @sha256:[a-f0-9]{64}$ || "$new_image" == *'@'* || "$new_image" != *:* || "$new_image" == *:latest ]]; then
  echo 'Supply an immutable base image digest and a distinct, versioned output image tag (not latest).' >&2
  exit 2
fi
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v docker >/dev/null || { echo 'Docker Desktop or Docker Engine is required.' >&2; exit 1; }
if [[ -n $(git status --porcelain) ]]; then
  echo 'Commit or stash tracked and untracked work before building a release.' >&2
  exit 1
fi
base_commit=$(git rev-parse --verify "$base_commit^{commit}")
if ! git merge-base --is-ancestor "$base_commit" HEAD; then
  echo 'Base image source commit must be an ancestor of the current checkout.' >&2
  exit 1
fi
# This release preserves the base backend, graph, and coverage; reject a change
# that needs a full build, including changes to the graph bounds JSON.
if ! git diff --quiet "$base_commit" HEAD -- backend/ scripts/prepare-mumbai-metro.sh components/web/mumbai-routing-bounds.json; then
  echo 'Backend or graph requirements changed. Use build-koyeb.sh with matching Mumbai graph data instead.' >&2
  exit 1
fi
revision=$(git rev-parse HEAD)
npm ci
EXPO_PUBLIC_SCOOTROUTE_DEMO=mumbai EXPO_PUBLIC_ROUTING_API_ORIGIN=same-origin npm run verify:web
# Use only the already verified static export as build context (no credentials or source).
# The digest must be confirmed as the bundled-graph deployment built from base_commit.
docker buildx build --platform linux/amd64 --load --build-arg "BASE_IMAGE=$base_image" \
  --label "org.opencontainers.image.revision=$revision" --label "org.opencontainers.image.base.name=$base_image" \
  -t "$new_image" -f - dist <<'DOCKERFILE'
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
USER root
RUN test -x /usr/local/bin/node && test -f /app/start-combined.sh \
    && test -s /custom_files/valhalla_tiles.tar \
    && test "${SCOOTROUTE_WEB_ROOT}" = /web \
    && test "${SCOOTROUTE_REMOTE_TILES:-0}" = 0 \
    && rm -rf /web && mkdir -p /web
COPY . /web/
RUN test -f /web/index.html && test -f /web/planner.css
USER valhalla
DOCKERFILE
printf '\nBuilt %s from %s. No push or deploy has been performed.\n' "$new_image" "$revision"
printf 'Smoke test locally: docker run --rm -p 127.0.0.1:3001:3000 --memory 512000000 --memory-swap 512000000 --cpus 0.1 %q\n' "$new_image"
printf 'Then run: node scripts/check-live-route.mjs http://localhost:3001 --wait --metro\n'
