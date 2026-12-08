# BistroPOS — Manual Git Update Commands (Local Ubuntu Server `192.168.1.8`)

Use these commands whenever you push new code to GitHub and want to update your live restaurant server **without losing any database bills, settings, or config**.

---

## 1. One-Command Copy & Paste Update (Recommended)

SSH into `adminlocal@192.168.1.8` and paste this single block:

```bash
cd /bistrodrive/app && git pull origin main && sed -i 's/\r$//' scripts/update-ubuntu.sh && bash scripts/update-ubuntu.sh
```

### What This Does Safely:
1. Saves a safety copy of `/bistrodrive/data/restaurant-billing.db` into `/bistrodrive/backups/pre-update_<timestamp>.db`.
2. Pulls latest code from `git pull origin main` into `/bistrodrive/app`.
3. Keeps `/bistrodrive/data/restaurant-billing.db` and `/bistrodrive/config/bistropos.env` **100% untouched**.
4. Rebuilds `@amazon-model/shared`, `api`, and `web`, restarts `bistropos-api` & `bistropos-web`, and checks `http://127.0.0.1:4001/health`.

---

## 2. Quick Health & Status Check Commands

```bash
sudo systemctl status bistropos-api bistropos-web
curl -s http://192.168.1.8:4001/health
ls -lh /bistrodrive/data/ /bistrodrive/backups/
```

---

## 3. Sync `IT-Setup` Folder on Shared Drive (If Needed)

```bash
mkdir -p /bistrodrive/IT-Setup && cp /bistrodrive/app/IT-Setup/*.md /bistrodrive/IT-Setup/
```
