#!/bin/sh
# Run on the server after pushing: fetch the new code, then restart the app (it reinstalls and rebuilds as it starts).
set -e
git pull --ff-only
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml restart app
docker compose -f docker-compose.prod.yml exec app npm run books:reimport