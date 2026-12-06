import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { PrinterMode, PrintJobRecord, RestaurantOrder } from '@amazon-model/shared';

export function buildEscPosBuffer(
  text: string,
  opts: { autoCut?: boolean; cashDrawer?: boolean } = {}
): Buffer {
  const chunks: Buffer[] = [
    Buffer.from([0x1b, 0x40]), // ESC @ initialize
    Buffer.from(text + '\n\n\n\n', 'utf8'),
  ];
  if (opts.autoCut !== false) {
    chunks.push(Buffer.from([0x1d, 0x56, 0x42, 0x00])); // GS V 66 0 partial cut
  }
  if (opts.cashDrawer) {
    chunks.push(Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa])); // ESC p kick drawer
  }
  return Buffer.concat(chunks);
}

export function formatReceiptText(
  order: RestaurantOrder,
  settings: {
    restaurantName?: string;
    invoiceTitle?: string;
    addressLine?: string;
    gstin?: string;
    phone?: string;
    footerText?: string;
    paperWidthMm?: 80 | 58;
  },
  target: 'BILL' | 'KOT' = 'BILL'
): string {
  const width = settings.paperWidthMm === 58 ? 32 : 48;
  const line = '-'.repeat(width);
  const center = (s: string) => {
    const clean = s.slice(0, width);
    const pad = Math.max(0, Math.floor((width - clean.length) / 2));
    return ' '.repeat(pad) + clean;
  };
  const twoCol = (left: string, right: string) => {
    const maxL = Math.max(8, width - right.length - 1);
    const l = left.slice(0, maxL);
    const spaces = Math.max(1, width - l.length - right.length);
    return l + ' '.repeat(spaces) + right;
  };

  if (target === 'KOT') {
    const out: string[] = [
      center('*** KITCHEN ORDER TICKET ***'),
      center(settings.restaurantName || 'BistroPOS'),
      line,
      `Table : ${order.tableNumber || order.tokenNumber || order.orderType}`,
      `Bill  : ${order.billNumber}`,
      `Time  : ${new Date().toLocaleTimeString('en-IN')}`,
      line,
      ...order.items.map(
        (i) => `${i.quantity}x ${i.itemName}${i.notes ? `\n   [Note: ${i.notes}]` : ''}`
      ),
      line,
    ];
    return out.join('\n');
  }

  const out: string[] = [
    center(settings.restaurantName || 'BistroPOS Restaurant'),
    center(settings.invoiceTitle || 'Tax Invoice / Bill of Supply'),
    ...(settings.addressLine ? [center(settings.addressLine)] : []),
    ...(settings.phone ? [center(`Ph: ${settings.phone}`)] : []),
    ...(settings.gstin ? [center(`GSTIN: ${settings.gstin}`)] : []),
    line,
    `Bill No : ${order.billNumber}`,
    `Table   : ${order.tableNumber || `${order.orderType} ${order.tokenNumber || ''}`.trim()}`,
    `Date    : ${new Date(order.paidAt || order.createdAt).toLocaleString('en-IN')}`,
    ...(order.customerName ? [`Guest   : ${order.customerName}`] : []),
    line,
    ...order.items.map((i) =>
      twoCol(
        `${i.quantity}x ${i.itemName}`,
        `Rs.${((i.unitPriceCents * i.quantity) / 100).toFixed(2)}`
      )
    ),
    line,
    twoCol('Subtotal', `Rs.${(order.subtotalCents / 100).toFixed(2)}`),
    twoCol('GST Tax', `Rs.${(order.taxCents / 100).toFixed(2)}`),
    ...(order.serviceChargeCents > 0
      ? [twoCol('Service Charge', `Rs.${(order.serviceChargeCents / 100).toFixed(2)}`)]
      : []),
    ...(order.packagingChargeCents > 0
      ? [twoCol('Packaging', `Rs.${(order.packagingChargeCents / 100).toFixed(2)}`)]
      : []),
    ...(order.discountCents > 0
      ? [twoCol('Discount', `-Rs.${(order.discountCents / 100).toFixed(2)}`)]
      : []),
    line,
    twoCol('GRAND TOTAL', `Rs.${(order.totalCents / 100).toFixed(2)}`),
    line,
    center(settings.footerText || 'Thank you! Visit again!'),
  ];
  return out.join('\n');
}

export function sendRawTcpPrint(ip: string, port: number, payload: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!ip.trim()) {
      reject(new Error('Printer IP address is required for Raw TCP / Wi-Fi printing'));
      return;
    }
    const socket = net.createConnection({ host: ip.trim(), port: port || 9100 });
    let done = false;
    socket.setTimeout(4000);
    socket.on('connect', () => {
      socket.write(payload, () => {
        done = true;
        socket.end();
        resolve();
      });
    });
    socket.on('timeout', () => {
      if (!done) {
        done = true;
        socket.destroy();
        reject(new Error(`Printer connection timed out (${ip}:${port})`));
      }
    });
    socket.on('error', (err) => {
      if (!done) {
        done = true;
        reject(new Error(`Printer error (${ip}:${port}): ${err.message}`));
      }
    });
  });
}

export function sendOsSpoolerPrint(printerName: string, text: string): void {
  const tmpFile = path.join(os.tmpdir(), `bistro-print-${Date.now()}.txt`);
  fs.writeFileSync(tmpFile, text, 'utf8');
  try {
    if (process.platform === 'win32') {
      const target = printerName.trim()
        ? `Get-Content -Raw '${tmpFile.replace(/'/g, "''")}' | Out-Printer -Name '${printerName.trim().replace(/'/g, "''")}'`
        : `Get-Content -Raw '${tmpFile.replace(/'/g, "''")}' | Out-Printer`;
      execFileSync('powershell', ['-NoProfile', '-Command', target], { stdio: 'pipe', timeout: 8000 });
    } else {
      const args = printerName.trim() ? ['-d', printerName.trim(), tmpFile] : [tmpFile];
      execFileSync('lp', args, { stdio: 'pipe', timeout: 8000 });
    }
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

export function listOsPrinters(): string[] {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', 'Get-Printer | Select-Object -ExpandProperty Name'],
        { encoding: 'utf8', timeout: 5000 }
      );
      return out
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    const out = execFileSync('lpstat', ['-a'], { encoding: 'utf8', timeout: 5000 });
    return out
      .split(/\r?\n/)
      .map((l) => l.split(/\s+/)[0]?.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function dispatchPrintJob(
  db: DatabaseSync,
  input: {
    targetType: 'BILL' | 'KOT';
    orderId: string;
    printerMode: PrinterMode;
    printerIp: string;
    printerPort: number;
    printerName: string;
    text: string;
    autoCut?: boolean;
    cashDrawer?: boolean;
  }
): Promise<{ ok: boolean; mode: PrinterMode; message: string; jobId: string }> {
  const jobId = `prj_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  let status: PrintJobRecord['status'] = 'PRINTED';
  let error = '';
  let message = 'Printed successfully';

  try {
    if (input.printerMode === 'RAW_TCP' || input.printerMode === 'WIFI_TCP') {
      const buf = buildEscPosBuffer(input.text, {
        autoCut: input.autoCut,
        cashDrawer: input.targetType === 'BILL' ? input.cashDrawer : false,
      });
      await sendRawTcpPrint(input.printerIp, input.printerPort || 9100, buf);
      message = `Sent ${input.targetType} via ${input.printerMode} to ${input.printerIp}:${input.printerPort || 9100}`;
    } else if (input.printerMode === 'OS_SPOOLER') {
      sendOsSpoolerPrint(input.printerName, input.text);
      message = `Sent ${input.targetType} to OS printer${input.printerName ? ` "${input.printerName}"` : ' (Default)'}`;
    } else if (input.printerMode === 'CLOUD_BRIDGE') {
      status = 'PENDING';
      message = `Queued ${input.targetType} job (${jobId}) for Shop Print Bridge`;
    } else {
      message = 'Browser / OS print ready';
    }
  } catch (err) {
    status = 'FAILED';
    error = err instanceof Error ? err.message : 'Print failed';
    message = error;
  }

  db.prepare(
    `INSERT INTO print_jobs (id, target_type, order_id, printer_mode, printer_ip, printer_port, printer_name, payload_text, status, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    jobId,
    input.targetType,
    input.orderId,
    input.printerMode,
    input.printerIp,
    input.printerPort || 9100,
    input.printerName,
    input.text,
    status,
    error,
    now
  );

  return { ok: status !== 'FAILED', mode: input.printerMode, message, jobId };
}
