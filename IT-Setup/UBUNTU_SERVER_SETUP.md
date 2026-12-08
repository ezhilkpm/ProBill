# BistroPOS — Ubuntu Local Server IT Setup Guide

> **Note on Credentials:** Keep your private OS (`adminlocal`) and Samba passwords only in your local `Z:\IT-Setup\` copy — never commit real server passwords to GitHub.

---

## 1. Server & Network Overview

| Item | Value |
| --- | --- |
| **Server Hostname / LAN IP** | `classicsvr` / `192.168.1.8` |
| **Ubuntu SSH / Admin User** | `adminlocal` *(Password: `<FILL_LOCAL_SERVER_PASSWORD>`)* |
| **Samba (SMB) Share User** | `adminlocal` *(Password: `<FILL_SAMBA_PASSWORD>`)* |
| **Web Portal (POS / Admin / Reports)** | `http://192.168.1.8:3000` |
| **API Server & Health Check** | `http://192.168.1.8:4001/health` |
| **TV Ad Kiosk Display** | `http://192.168.1.8:3000/tv` |
| **Windows Network Share** | `\\192.168.1.8\bistrodrive` |
| **Mac Network Share** | `smb://192.168.1.8/bistrodrive` |

---

## 2. Software Requirements
- **OS**: Ubuntu Server 24.04 LTS
- **Runtime**: Node.js **22.x** (`node:sqlite` requires Node `>= 22.13.0`)
- **Packages**: `git`, `curl`, `openssl`, `samba`, `ufw`
- **Ports**: `22` (SSH), `445` (SMB), `3000` (Web), `4001` (API)

---

## 3. Storage & Folder Layout (`/bistrodrive` on `/dev/sda2` 248 GB)

All application files, database, backups, config, and logs live inside `/bistrodrive` (bind-mounted from `/boot/bistrodrive` on `/dev/sda2`):

| Path | Purpose |
| --- | --- |
| `/bistrodrive/app` | Git repository (`ProBill`) & compiled builds |
| `/bistrodrive/data/restaurant-billing.db` | Live SQLite database (WAL mode) |
| `/bistrodrive/backups` | Automated & manual DB/Full backups |
| `/bistrodrive/config/bistropos.env` | Persistent `.env` / INI config (`PORT`, `DB_PATH`, `JWT_SECRET`, `TZ=Asia/Kolkata`) |
| `/bistrodrive/logs` | `api.log`, `api-error.log`, `web.log`, `web-error.log` |
| `/bistrodrive/IT-Setup` | IT documentation & local credential sheet |

---

## 4. Full Installation Commands (Ubuntu Server)

### A. Mount 248 GB Partition (`/dev/sda2`) to `/bistrodrive`
```bash
sudo mkdir -p /boot/bistrodrive /bistrodrive
sudo chown -R adminlocal:adminlocal /boot/bistrodrive /bistrodrive
echo '/boot/bistrodrive /bistrodrive none bind 0 0' | sudo tee -a /etc/fstab
sudo mount -a
df -h /bistrodrive
```

### B. Install Node.js 22
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v && npm -v
```

### C. Clone Repo & Install `systemd` Auto-Start Services
```bash
git clone https://github.com/ezhilkpm/ProBill.git /bistrodrive/app
cd /bistrodrive/app
sed -i 's/\r$//' scripts/setup-ubuntu-systemd.sh
bash scripts/setup-ubuntu-systemd.sh
```

### D. Configure Samba Share for Windows & Mac
```bash
sudo apt-get update && sudo apt-get install -y samba
sudo smbpasswd -a adminlocal
sudo smbpasswd -e adminlocal
sudo chown -R adminlocal:adminlocal /bistrodrive /boot/bistrodrive

cat <<'EOF' | sudo tee -a /etc/samba/smb.conf

[bistrodrive]
   comment = BistroPOS Data Drive
   path = /bistrodrive
   valid users = adminlocal
   read only = no
   browsable = yes
   create mask = 0664
   directory mask = 0775
EOF

sudo sed -i '/^\[global\]/a \   server min protocol = SMB2\n   server signing = desired' /etc/samba/smb.conf
sudo systemctl restart smbd nmbd
sudo ufw allow samba || true
```

---

## 5. Mounting the Shared Drive

- **Windows (Command Prompt / PowerShell)**:
  ```cmd
  net use * /delete /y
  net use Z: \\192.168.1.8\bistrodrive /user:192.168.1.8\adminlocal *
  ```
- **Mac (Finder → `Cmd + K`)**:
  ```text
  smb://192.168.1.8/bistrodrive
  ```
  Sign in as Registered User `adminlocal`.

---

## 6. Upgrade & Service Management Commands (Zero Data Loss)

### Upgrade Code Without Touching DB or Settings
```bash
cd /bistrodrive/app
git pull origin main
sed -i 's/\r$//' scripts/setup-ubuntu-systemd.sh
bash scripts/setup-ubuntu-systemd.sh
```

### Check Service Status & Logs
```bash
sudo systemctl status bistropos-api bistropos-web
sudo systemctl restart bistropos-api bistropos-web
tail -n 50 /bistrodrive/logs/api.log
tail -n 50 /bistrodrive/logs/web.log
```

---

## 7. Default BistroPOS Portal Accounts *(Change in Admin → Staff)*

| Role | Username / Email | Default Password | Default PIN / Pattern |
| --- | --- | --- | --- |
| **Admin (`MANAGER`)** | `admin` | `Admin@123` | `1234` / `1-2-3-6` |
| **Waiter (`WAITER`)** | `waiter@bistro-pos.dev` | `Demo1234!` | `1234` / `1-2-3-6` |
| **Biller (`CASHIER`)** | `cashier@bistro-pos.dev` | `Demo1234!` | `1234` / `1-2-3-6` |
