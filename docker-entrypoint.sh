#!/bin/sh
set -e

# Populate a fresh data volume with the baked-in demo dataset on first run.
if [ ! -f /app/data/db.json ] && [ -d /app/seed-data ]; then
  echo "Seeding data volume from image..."
  mkdir -p /app/data
  cp -a /app/seed-data/. /app/data/
fi

exec "$@"
