#!/bin/sh
set -eu

echo "Applying database migrations..."
bun ./scripts/migrate-runtime.mjs

echo "Starting server..."
exec bun ./dist/server/entry.mjs
