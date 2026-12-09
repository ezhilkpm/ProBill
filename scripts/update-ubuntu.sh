#!/usr/bin/env bash
set -euo pipefail

# Safe manual updater for BistroPOS Ubuntu Server (192.168.1.8)
# Pulls latest code from Git ONLY, backs up local DB first, preserves config & DB, rebuilds & restarts.

APP_DIR="${APP_DIR:-/bistrodrive/app}"
DATA_DIR="${DATA_DIR:-/bistrodrive/data}"
BACKUP_DIR="${BACKUP_DIR:-/bistrodrive/backups}"

echo "[BistroPOS Update] 1. Taking pre-update safety copy of database..."
mkdir -p "$BACKUP_DIR"
if [ -f "$DATA_DIR/restaurant-billing.db" ]; then
  STAMP="$(date +%Y%m%d_%H%M%S)"
  cp "$DATA_DIR/restaurant-billing.db" "$BACKUP_DIR/pre-update_${STAMP}.db"
  echo "[BistroPOS Update] Saved safety copy: $BACKUP_DIR/pre-update_${STAMP}.db"
fi

echo "[BistroPOS Update] 2. Checking Git for accidental DB files & pulling latest code (origin/main)..."
cd "$APP_DIR"
git checkout -- package-lock.json 2>/dev/null || true
git fetch origin main
if git diff --name-only HEAD..origin/main | grep -qiE '\.(db|sqlite|sqlite3|db-wal|db-shm)$'; then
  echo "[BistroPOS Update] ERROR: Blocked update because incoming Git commit contains a database file!"
  exit 1
fi
git pull origin main
sed -i 's/\r$//' scripts/setup-ubuntu-systemd.sh scripts/update-ubuntu.sh

echo "[BistroPOS Update] 3. Rebuilding & restarting services (DB & config untouched)..."
bash scripts/setup-ubuntu-systemd.sh

echo "[BistroPOS Update] 4. Verifying live health..."
sleep 2
curl -fsS http://127.0.0.1:4001/health && echo ""
echo "[BistroPOS Update] Done! Local DB and config preserved safely."
