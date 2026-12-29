#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Install Node.js 22.13 or newer with npm, then try again."
  exit 1
fi
if [ ! -f node_modules/jszip/dist/jszip.min.js ]; then
  npm ci
fi
exec npm start -- --open
