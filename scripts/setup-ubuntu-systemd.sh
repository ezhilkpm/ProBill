#!/usr/bin/env bash
set -euo pipefail

# One-command installer & upgrader for Ubuntu Server (adminlocal@192.168.1.8)
# Stores app, database, backups, config/INI (.env), and logs in BASE_DIR (e.g. /bistrodrive).

APP_USER="${APP_USER:-$(whoami)}"
SCRIPT_APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -z "${BASE_DIR:-}" ]; then
  if [ -d /bistrodrive ]; then
    BASE_DIR="/bistrodrive"
  else
    BASE_DIR="$(dirname "$SCRIPT_APP_DIR")"
  fi
fi

APP_DIR="${APP_DIR:-$SCRIPT_APP_DIR}"
DATA_DIR="$BASE_DIR/data"
BACKUP_DIR="$BASE_DIR/backups"
CONFIG_DIR="$BASE_DIR/config"
LOG_DIR="$BASE_DIR/logs"
ENV_FILE="$CONFIG_DIR/bistropos.env"

API_PORT="${API_PORT:-4001}"
WEB_PORT="${WEB_PORT:-3000}"

echo "[BistroPOS] Base Dir : $BASE_DIR"
echo "[BistroPOS] App Dir  : $APP_DIR"
echo "[BistroPOS] Data Dir : $DATA_DIR"
echo "[BistroPOS] Config   : $ENV_FILE"

mkdir -p "$DATA_DIR" "$BACKUP_DIR" "$CONFIG_DIR" "$LOG_DIR"

if [ ! -f "$ENV_FILE" ]; then
  JWT_SECRET="$(openssl rand -hex 32)"
  cat <<EOF > "$ENV_FILE"
NODE_ENV=production
PORT=$API_PORT
WEB_PORT=$WEB_PORT
DB_PATH=$DATA_DIR/restaurant-billing.db
BACKUP_DIR=$BACKUP_DIR
JWT_SECRET=$JWT_SECRET
CORS_ORIGIN=*
TZ=Asia/Kolkata
EOF
  chmod 600 "$ENV_FILE"
  echo "[BistroPOS] Created persistent config at $ENV_FILE"
else
  echo "[BistroPOS] Preserving existing config at $ENV_FILE"
fi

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
EnvironmentFile=$ENV_FILE
ExecStart=$NODE_BIN $APP_DIR/apps/api/dist/index.js
StandardOutput=append:$LOG_DIR/api.log
StandardError=append:$LOG_DIR/api-error.log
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
StandardOutput=append:$LOG_DIR/web.log
StandardError=append:$LOG_DIR/web-error.log
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable bistropos-api bistropos-web
sudo systemctl restart bistropos-api bistropos-web

# Allow web UI Live Developer Sync to restart services without TTY password
cat <<EOF | sudo tee /etc/sudoers.d/bistropos >/dev/null
$APP_USER ALL=(ALL) NOPASSWD: /bin/systemctl restart bistropos-api bistropos-web, /usr/bin/systemctl restart bistropos-api bistropos-web, /bin/systemctl restart bistropos-web, /usr/bin/systemctl restart bistropos-web, /bin/systemctl restart bistropos-api, /usr/bin/systemctl restart bistropos-api, /usr/bin/bash $APP_DIR/scripts/update-ubuntu.sh, /bin/bash $APP_DIR/scripts/update-ubuntu.sh
EOF
sudo chmod 0440 /etc/sudoers.d/bistropos || true

if command -v ufw >/dev/null 2>&1; then
  sudo ufw allow "$API_PORT"/tcp || true
  sudo ufw allow "$WEB_PORT"/tcp || true
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo ""
echo "============================================================"
echo " BistroPOS Ubuntu Server LIVE (All Files on $BASE_DIR)      "
echo "============================================================"
echo " Code     : $APP_DIR"
echo " Database : $DATA_DIR/restaurant-billing.db"
echo " Backups  : $BACKUP_DIR"
echo " Config   : $ENV_FILE"
echo " Logs     : $LOG_DIR"
echo " Web URL  : http://${LAN_IP:-192.168.1.8}:${WEB_PORT}"
echo " API URL  : http://${LAN_IP:-192.168.1.8}:${API_PORT}"
echo " TV Kiosk : http://${LAN_IP:-192.168.1.8}:${WEB_PORT}/tv"
echo "============================================================"
