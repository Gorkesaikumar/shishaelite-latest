#!/usr/bin/env bash
set -euo pipefail

echo "=== Container Status ==="
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps

echo "=== Backend Health ==="
curl -fsS http://127.0.0.1/health/ || exit 1
echo ""

echo "=== Resource Usage ==="
docker stats --no-stream
