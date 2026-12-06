#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

DATA_DIR="${DATA_DIR:-$HOME/bistropos-data}"
API_PORT="${API_PORT:-4001}"
WEB_PORT="${WEB_PORT:-3000}"

mkdir -p "$DATA_DIR/backups"

SECRET_FILE="$DATA_DIR/jwt.secret"
if [ ! -f "$SECRET_FILE" ]; then
  openssl rand -hex 32 > "$SECRET_FILE"
fi
JWT_SECRET="$(tr -d '[:space:]' < "$SECRET_FILE")"

export NODE_ENV=production
export PORT="$API_PORT"
export DB_PATH="$DATA_DIR/restaurant-billing.db"
export BACKUP_DIR="$DATA_DIR/backups"
export JWT_SECRET
export CORS_ORIGIN="*"

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  echo "[ProBill] Building @amazon-model/shared, api, and web..."
  npm run build:shared
  npm run build:api
  npm run build:web
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
LAN_IP="${LAN_IP:-localhost}"

echo ""
echo "============================================================"
echo " BistroPOS Local Ubuntu Server Starting (Zero Data Loss)    "
echo "============================================================"
echo " Database : $DB_PATH"
echo " Backups  : $BACKUP_DIR"
echo " API URL  : http://${LAN_IP}:${API_PORT}"
echo " Web URL  : http://${LAN_IP}:${WEB_PORT}"
echo "============================================================"
echo ""

node apps/api/dist/index.js &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT

PORT="$WEB_PORT" npx --workspace=@amazon-model/web next start -H 0.0.0.0 -p "$WEB_PORT"
