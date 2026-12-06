/**
 * BistroPOS Local Shop Print Bridge (for Cloud Render -> Shop LAN/Wi-Fi Printer)
 * Usage:
 *   API_URL=https://bistropos-api-vky7.onrender.com ADMIN_TOKEN=<jwt> node scripts/print-bridge.mjs
 */
import net from 'node:net';

const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const TOKEN = process.env.ADMIN_TOKEN || '';

function sendRawTcp(ip, port, text, autoCut = true) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: ip, port: port || 9100 });
    const chunks = [Buffer.from([0x1b, 0x40]), Buffer.from(text + '\n\n\n\n', 'utf8')];
    if (autoCut) chunks.push(Buffer.from([0x1d, 0x56, 0x42, 0x00]));
    socket.setTimeout(4000);
    socket.on('connect', () => {
      socket.write(Buffer.concat(chunks), () => {
        socket.end();
        resolve();
      });
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error(`Timeout connecting to ${ip}:${port}`));
    });
    socket.on('error', reject);
  });
}

async function poll() {
  try {
    const res = await fetch(`${API_URL}/admin/system/print-jobs/pending`, {
      headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {},
    });
    if (!res.ok) return;
    const { jobs } = await res.json();
    for (const job of jobs || []) {
      try {
        if (job.printer_ip) {
          await sendRawTcp(job.printer_ip, job.printer_port || 9100, job.payload_text, true);
        }
        await fetch(`${API_URL}/admin/system/print-jobs/${job.id}/ack`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
          },
          body: JSON.stringify({ ok: true }),
        });
        console.log(`[PrintBridge] Printed job ${job.id} (${job.target_type})`);
      } catch (err) {
        await fetch(`${API_URL}/admin/system/print-jobs/${job.id}/ack`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
          },
          body: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Print failed' }),
        });
      }
    }
  } catch {
    // retry next tick
  }
}

console.log(`[PrintBridge] Polling ${API_URL} every 2s...`);
setInterval(poll, 2000);
