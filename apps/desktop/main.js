const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_VERSION = '1.0.3';
const VERSION_CODE = 4;

function getPlatformCode() {
  if (process.platform === 'win32') return 'WINDOWS';
  if (process.platform === 'darwin') return 'MACOS';
  return 'UBUNTU';
}

function loadServerConfig() {
  const userCfg = path.join(app.getPath('userData'), 'server-config.json');
  const bundledCfg = path.join(__dirname, 'server-config.json');
  for (const p of [userCfg, bundledCfg]) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (parsed && parsed.webUrl) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return {
    restaurantName: 'BistroPOS Desktop',
    webUrl: process.env.BISTRO_WEB_URL || 'http://192.168.1.8:3000',
    apiUrl: process.env.BISTRO_API_URL || 'http://192.168.1.8:4001/api',
  };
}

function sendHeartbeat(cfg) {
  if (!cfg.apiUrl) return;
  const host = os.hostname();
  const platform = getPlatformCode();
  fetch(`${cfg.apiUrl.replace(/\/+$/, '')}/admin/client-heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: `${platform.toLowerCase()}_${host}`,
      deviceName: `${host} (${platform})`,
      platform,
      appVersion: APP_VERSION,
      versionCode: VERSION_CODE,
    }),
  }).catch(() => {});
}

function createWindow() {
  const cfg = loadServerConfig();
  sendHeartbeat(cfg);

  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: cfg.restaurantName || 'BistroPOS',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.loadURL(cfg.webUrl).catch((err) => {
    dialog.showErrorBox(
      'Main Server Unreachable',
      `Could not connect to ${cfg.webUrl}.\n\nEnsure the BistroPOS server is running and check server-config.json.\n\nError: ${err.message}`
    );
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
