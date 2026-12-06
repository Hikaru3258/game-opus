#!/bin/sh
# Headless UI smoke test over file:// (needs Google Chrome). Prints PASS/FAIL line.
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PROFILE="$(mktemp -d)"
"$CHROME" --headless=new --disable-gpu --no-first-run --user-data-dir="$PROFILE" --virtual-time-budget=60000 \
  --dump-dom "file://$PWD/sim/ui-smoke.html" 2>/dev/null | grep -o '<pre id="result"[^>]*>[^<]*' | sed 's/<pre[^>]*>//'
rm -rf "$PROFILE"
