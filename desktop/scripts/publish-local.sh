#!/usr/bin/env bash
# Build the Windows installer on this (Linux) machine and publish it to the Flexis server.
#
#   FLEXIS_SERVER_URL=https://flexis.example.com npm run publish:local
#
# Needs: rustup target x86_64-pc-windows-gnu, mingw-w64, nsis (makensis), and these files (never printed):
#   ~/.tauri/flexis-updater.key, ~/.tauri/flexis-updater.password   updater signing key
#   ~/.tauri/flexis-publish.token                                   server publish token
# The version and notes come from tauri.conf.json and its CHANGELOG.md section; run `npm run release` first.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${FLEXIS_SERVER_URL:?set FLEXIS_SERVER_URL to the Flexis server address (https://...)}"
KEY_DIR="${FLEXIS_KEY_DIR:-$HOME/.tauri}"
for f in flexis-updater.key flexis-updater.password flexis-publish.token; do
  [ -s "$KEY_DIR/$f" ] || { echo "publish: missing $KEY_DIR/$f" >&2; exit 1; }
done

VERSION="$(node -p 'require("./src-tauri/tauri.conf.json").version')"
SECTION="$(awk -v v="$VERSION" '
  $0 ~ "^## \\[" v "\\]" { on = 1; print; next }
  on && /^## \[/ { exit }
  on { print }' CHANGELOG.md)"
[ -n "$SECTION" ] || { echo "publish: CHANGELOG.md has no section for $VERSION (run npm run release first)" >&2; exit 1; }
CRITICAL=false
head -n1 <<<"$SECTION" | grep -q '\[CRITICAL\]' && CRITICAL=true
NOTES="$(tail -n +2 <<<"$SECTION" | sed -e '/./,$!d')"

echo "Building Flexis Desktop $VERSION (critical: $CRITICAL)..."
export PATH="$HOME/.cargo/bin:$PATH"
TAURI_SIGNING_PRIVATE_KEY="$(cat "$KEY_DIR/flexis-updater.key")" \
TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$KEY_DIR/flexis-updater.password")" \
  npx tauri build --target x86_64-pc-windows-gnu --bundles nsis

DIR=src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis
EXE="$DIR/Flexis_${VERSION}_x64-setup.exe"
[ -f "$EXE" ] && [ -f "$EXE.sig" ] || { echo "publish: installer or signature not found in $DIR" >&2; exit 1; }

echo "Uploading to ${FLEXIS_SERVER_URL%/}..."
STATUS="$(curl -sS -o /dev/stderr -w '%{http_code}' -X POST "${FLEXIS_SERVER_URL%/}/api/desktop/releases" \
  -H "Authorization: Publish $(cat "$KEY_DIR/flexis-publish.token")" \
  --form-string "version=$VERSION" \
  --form-string "notes=$NOTES" \
  --form-string "critical=$CRITICAL" \
  --form-string "signature=$(cat "$EXE.sig")" \
  -F "installer=@$EXE;type=application/octet-stream")"
[ "$STATUS" = 204 ] || { echo; echo "publish: server answered $STATUS" >&2; exit 1; }
echo "Published Flexis Desktop $VERSION. Installed apps pick it up within 6 hours (or via About > Check for updates)."
