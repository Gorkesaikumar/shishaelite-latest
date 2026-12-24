#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/shikshaelite/backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

set -a
source /opt/shikshaelite/.env
set +a

OUT_FILE="$BACKUP_DIR/shikshaelite_${TIMESTAMP}.sql.gz"
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$OUT_FILE"

# Keep last 14 days of backups
find "$BACKUP_DIR" -name "shikshaelite_*.sql.gz" -mtime +14 -delete
echo "Backup saved to $OUT_FILE"
