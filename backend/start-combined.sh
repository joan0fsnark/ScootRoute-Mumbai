#!/bin/bash
set -euo pipefail

valhalla_service /custom_files/valhalla.json 1 &
valhalla_pid=$!
api_pid=

cleanup() {
  kill "$valhalla_pid" ${api_pid:+"$api_pid"} 2>/dev/null || true
  wait "$valhalla_pid" ${api_pid:+"$api_pid"} 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

for ((attempt = 0; attempt < 60; attempt++)); do
  if curl --fail --silent --max-time 1 "$VALHALLA_URL/status" >/dev/null; then
    node dist/index.js &
    api_pid=$!
    wait -n "$valhalla_pid" "$api_pid"
    exit 1
  fi
  kill -0 "$valhalla_pid" 2>/dev/null || break
  sleep 1
done

echo 'Valhalla did not become ready.' >&2
exit 1
