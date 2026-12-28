#!/usr/bin/env bash
# Vercel runs this on every deploy: builds the NorthRoute and Drecoszns apps for web browsers.
# Each goes into <project>/app (not committed), which is the address it's served at.
set -euo pipefail
for app in 01-sudbury-bus-pass 02-drecoszns-solar; do
  echo "== Building $app for the web"
  (cd "$app" && npm ci --no-audit --no-fund && npx expo export --platform web --output-dir app)
done
