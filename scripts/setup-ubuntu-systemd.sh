#!/usr/bin/env bash
set -euo pipefail

# One-command installer & upgrader for Ubuntu Server (e.g. adminlocal@192.168.1.8)
# Keeps database & backups safely in ~/bistropos-data across all git pulls/upgrades.

APP_USER="${APP_USER:-$(whoami)}"
APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
DATA_DIR="${DATA_DIR:-$HOME/bistropos-data}"
API_PORT="${API_PORT:-4001}"
WEB_PORT="${WEB_PORT:-3000}"

echo "[BistroPOS] App Dir : $APP_DIR"
echo "[BistroPOS] Data Dir: $DATA_DIR"

mkdir -p "$DATA_DIR/backups"

SECRET_FILE="$DATA_DIR/jwt.secret"
if [ ! -f "$SECRET_FILE" ]; then
  openssl rand -hex 32 > "$SECRET_FILE"
  chmod 600 "$SECRET_FILE"
fi
JWT_SECRET="$(tr -d '[:space:]' < "$SECRET_FILE")"

cd "$APP_DIR"
echo "[BistroPOS] Installing dependencies & building shared, api, and web..."
npm install --include=dev
npm run build:shared
npm run build:api
npm run build:web

NODE_BIN="$(command -v node)"
NPX_BIN="$(command -v npx)"

cat <<EOF | sudo tee /etc/systemd/system/bistropos-api.service >/dev/null
[Unit]
Description=BistroPOS Billing API Server
After=network.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$API_PORT
Environment=DB_PATH=$DATA_DIR/restaurant-billing.db
Environment=BACKUP_DIR=$DATA_DIR/backups
Environment=JWT_SECRET=$JWT_SECRET
Environment=CORS_ORIGIN=*
Environment=TZ=Asia/Kolkata
ExecStart=$NODE_BIN $APP_DIR/apps/api/dist/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat <<EOF | sudo tee /etc/systemd/system/bistropos-web.service >/dev/null
[Unit]
Description=BistroPOS Web Portal
After=network.target bistropos-api.service

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$WEB_PORT
ExecStart=$NPX_BIN --workspace=@amazon-model/web next start -H 0.0.0.0 -p $WEB_PORT
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable bistropos-api bistropos-web
sudo systemctl restart bistropos-api bistropos-web

if command -v ufw >/dev/null 2>&1; then
  sudo ufw allow "$API_PORT"/tcp || true
  sudo ufw allow "$WEB_PORT"/tcp || true
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo ""
echo "============================================================"
echo " BistroPOS Ubuntu Server LIVE (Persistent DB & Auto-Start)  "
echo "============================================================"
echo " Database : $DATA_DIR/restaurant-billing.db"
echo " Backups  : $DATA_DIR/backups"
echo " Web URL  : http://${LAN_IP:-192.168.1.8}:${WEB_PORT}"
echo " API URL  : http://${LAN_IP:-192.168.1.8}:${API_PORT}"
echo " TV Kiosk : http://${LAN_IP:-192.168.1.8}:${WEB_PORT}/tv"
echo "============================================================"
