#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
if [[ ! -f dist/index.html || ! -f dist/planner.css ]]; then
  echo "Build the web planner with npm run build:web first." >&2
  exit 1
fi

output="${1:-$PWD/dist-mac}"
mkdir -p "$output"
output="$(cd "$output" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
app="$work/ScootRoute.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp macos/Info.plist "$app/Contents/"
cp -R dist "$app/Contents/Resources/web"

sdk="$(xcrun --sdk macosx --show-sdk-path)"
for arch in arm64 x86_64; do
  xcrun swiftc -sdk "$sdk" -target "$arch-apple-macos12.0" \
    -module-cache-path "$work/module-cache-$arch" macos/main.swift -o "$work/ScootRoute-$arch"
done
xcrun lipo -create "$work/ScootRoute-arm64" "$work/ScootRoute-x86_64" -output "$app/Contents/MacOS/ScootRoute"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$work/ScootRoute-mac.zip"
unzip -tq "$work/ScootRoute-mac.zip"
mv "$work/ScootRoute-mac.zip" "$output/ScootRoute-mac.zip"
echo "$output/ScootRoute-mac.zip"
