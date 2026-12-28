#!/bin/sh
set -eu

upload="${UPLOAD_DIR:-/data/uploads}"
mkdir -p "$upload"
chown -R node:node "$upload"

attempt=0
until gosu node node scripts/migrate.mjs; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "database migration did not succeed" >&2
    exit 1
  fi
  sleep 2
done

exec gosu node node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-3000}"
