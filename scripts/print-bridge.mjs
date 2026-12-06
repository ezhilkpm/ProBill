import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const API_URL = (process.env.API_URL || 'https://bistropos-api-vky7.onrender.com').replace(/\/$/, '');
const BRIDGE_EMAIL = process.env.BRIDGE_EMAIL || 'admin';
const BRIDGE_PASSWORD = process.env.BRIDGE_PASSWORD || 'Admin@123';
const POLL_MS = Math.max(1000, Number(process.env.POLL_MS || 2500));

let authToken = '';

function buildEscPosBuffer(text) {
  return Buffer.concat([
    Buffer.from([0x1b, 0x40]), // ESC @ initialize
    Buffer.from(`${text}\n\n\n\n`, 'utf8'),
    Buffer.from([0x1d, 0x56, 0x42, 0x00]), // GS V 66 0 partial cut
  ]);
}

function sendTcp9100(host, port, payload) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(5000);
    socket.on('connect', () => {
      socket.write(payload, () => {
        socket.end();
        resolve();
      });
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error(`TCP ${host}:${port} connection timed out`));
    });
    socket.on('error', (err) => {
      reject(err);
    });
  });
}

function sendOsPrint(printerName, text) {
  const tmpFile = path.join(os.tmpdir(), `bistropos-bridge-${Date.now()}.txt`);
  fs.writeFileSync(tmpFile, text, 'utf8');
  try {
    if (process.platform === 'win32') {
      const escapedFile = tmpFile.replace(/'/g, "''");
      const escapedPrinter = printerName.replace(/'/g, "''");
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Get-Content -Raw -Path '${escapedFile}' | Out-Printer -Name '${escapedPrinter}'`,
        ],
        { timeout: 10000 }
      );
    } else {
      execFileSync('lp', ['-d', printerName, tmpFile], { timeout: 10000 });
    }
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
  }
}

async function login() {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: BRIDGE_EMAIL, password: BRIDGE_PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  authToken = data.token;
  console.log(`[PrintBridge] Authenticated as ${data.user.name} (${data.user.role}) -> ${API_URL}`);
}

async function ackJob(id, ok, error = '') {
  await fetch(`${API_URL}/admin/system/print-jobs/${encodeURIComponent(id)}/ack`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ ok, error }),
  });
}

async function pollOnce() {
  if (!authToken) {
    await login();
  }

  let res = await fetch(`${API_URL}/admin/system/print-jobs/pending`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });

  if (res.status === 401) {
    await login();
    res = await fetch(`${API_URL}/admin/system/print-jobs/pending`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
  }

  if (!res.ok) {
    throw new Error(`Poll failed (${res.status})`);
  }

  const { jobs = [] } = await res.json();
  for (const job of jobs) {
    const ip = (job.printer_ip || '').trim();
    const port = Number(job.printer_port || 9100);
    const printerName = (job.printer_name || '').trim();
    const text = job.payload_text || '';

    try {
      if (ip) {
        await sendTcp9100(ip, port, buildEscPosBuffer(text));
        console.log(`[PrintBridge] Printed job ${job.id} via TCP ${ip}:${port}`);
      } else if (printerName) {
        sendOsPrint(printerName, text);
        console.log(`[PrintBridge] Printed job ${job.id} via OS printer "${printerName}"`);
      } else {
        throw new Error('No printer_ip or printer_name configured on job');
      }
      await ackJob(job.id, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[PrintBridge] Failed job ${job.id}: ${msg}`);
      await ackJob(job.id, false, msg);
    }
  }
}

async function main() {
  console.log(`[PrintBridge] Starting (API=${API_URL}, poll=${POLL_MS}ms)...`);
  await login();
  setInterval(() => {
    pollOnce().catch((err) => {
      console.error('[PrintBridge] Poll error:', err instanceof Error ? err.message : err);
    });
  }, POLL_MS);
}

main().catch((err) => {
  console.error('[PrintBridge] Fatal error:', err);
  process.exit(1);
});
