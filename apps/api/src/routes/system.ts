import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import { Router } from 'express';
import type {
  ApkBuildStatus,
  BackupRecord,
  BackupSettings,
  BackupType,
  ClientDeviceRecord,
  ClientErrorLog,
  ClientPlatform,
  DeveloperTelemetryReport,
  DiagnosisCheck,
  DiagnosisReport,
  GitSyncStatus,
  PrinterMode,
  PrinterProfile,
} from '@amazon-model/shared';
import { hashPassword } from '../auth.js';
import { dispatchPrintJob, listOsPrinters } from '../printer.js';

const GITHUB_REPO = process.env.GITHUB_REPO || 'ezhilkpm/ProBill';
const APK_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/bistropos.apk`;

function escapeSqlLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

function getWorkspaceRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { workspaces?: unknown };
        if (parsed.workspaces) return dir;
      } catch {
        // continue
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function getBackupDir(): string {
  const envDir = process.env.BACKUP_DIR?.trim();
  const dbPath = process.env.DB_PATH?.trim();
  const preferred =
    envDir ||
    (dbPath && dbPath !== ':memory:'
      ? path.join(path.dirname(path.resolve(dbPath)), 'backups')
      : path.join(getWorkspaceRoot(), 'backups'));
  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'bistropos-backups');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function getBackupSettings(db: DatabaseSync): BackupSettings {
  db.prepare(
    `INSERT OR IGNORE INTO backup_settings (id, auto_backup_enabled, full_backup_interval_hours, db_backup_interval_hours, retention_count)
     VALUES ('default', 1, 12, 4, 15)`
  ).run();
  const row = db.prepare('SELECT * FROM backup_settings WHERE id = ?').get('default') as {
    auto_backup_enabled: number;
    full_backup_interval_hours: number;
    db_backup_interval_hours: number;
    retention_count: number;
    last_full_backup_at: string | null;
    last_db_backup_at: string | null;
  };
  return {
    autoBackupEnabled: Boolean(row.auto_backup_enabled),
    fullBackupIntervalHours: row.full_backup_interval_hours || 12,
    dbBackupIntervalHours: row.db_backup_interval_hours || 4,
    retentionCount: row.retention_count || 15,
    lastFullBackupAt: row.last_full_backup_at || null,
    lastDbBackupAt: row.last_db_backup_at || null,
  };
}

function pruneOldBackups(db: DatabaseSync, retentionCount: number): void {
  const keep = Math.max(3, retentionCount);
  const all = db
    .prepare('SELECT id, file_path FROM system_backups ORDER BY created_at DESC')
    .all() as Array<{ id: string; file_path: string }>;
  const toDelete = all.slice(keep);
  for (const row of toDelete) {
    try {
      if (row.file_path && fs.existsSync(row.file_path)) {
        fs.unlinkSync(row.file_path);
      }
    } catch {
      // ignore file cleanup failure
    }
    db.prepare('DELETE FROM system_backups WHERE id = ?').run(row.id);
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const crc = crc32(entry.data);
    const compressed = zlib.deflateRawSync(entry.data, { level: 6 });

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, compressed);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function extractEntryFromZip(zipBuf: Buffer, targetName: string): Buffer | null {
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  let ptr = zipBuf.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (zipBuf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(ptr + 10);
    const compSize = zipBuf.readUInt32LE(ptr + 20);
    const nameLen = zipBuf.readUInt16LE(ptr + 28);
    const extraLen = zipBuf.readUInt16LE(ptr + 30);
    const commentLen = zipBuf.readUInt16LE(ptr + 32);
    const localOffset = zipBuf.readUInt32LE(ptr + 42);
    const name = zipBuf.toString('utf8', ptr + 46, ptr + 46 + nameLen);

    if (name === targetName) {
      const lNameLen = zipBuf.readUInt16LE(localOffset + 26);
      const lExtraLen = zipBuf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const slice = zipBuf.subarray(dataStart, dataStart + compSize);
      return method === 8 ? zlib.inflateRawSync(slice) : Buffer.from(slice);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const EXCLUDED_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.gradle', 'backups', '.expo']);

function collectCodeEntries(root: string, relDir: string, out: Array<{ name: string; data: Buffer }>): void {
  const fullDir = relDir ? path.join(root, relDir) : root;
  if (!fs.existsSync(fullDir)) return;
  for (const item of fs.readdirSync(fullDir, { withFileTypes: true })) {
    if (EXCLUDED_DIRS.has(item.name)) continue;
    const relPath = relDir ? `${relDir}/${item.name}` : item.name;
    const fullPath = path.join(fullDir, item.name);
    if (item.isDirectory()) {
      collectCodeEntries(root, relPath, out);
    } else if (item.isFile()) {
      if (item.name.endsWith('.db') || item.name.endsWith('.db-wal') || item.name.endsWith('.db-shm')) continue;
      out.push({ name: relPath, data: fs.readFileSync(fullPath) });
    }
  }
}

export function performBackup(
  db: DatabaseSync,
  type: BackupType,
  trigger: 'AUTO' | 'MANUAL' | 'PRE_RESTORE'
): BackupRecord {
  const backupDir = getBackupDir();
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const id = `bak_${crypto.randomUUID().slice(0, 8)}`;

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bistropos-bak-'));
  const snapshotPath = path.join(tempDir, 'bistropos_db_snapshot.db');
  try {
    db.exec(`VACUUM INTO '${escapeSqlLiteral(snapshotPath)}'`);

    let integrityOk = false;
    try {
      const checkDb = new DatabaseSync(snapshotPath, { readOnly: true });
      const res = checkDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
      integrityOk = res?.integrity_check === 'ok';
      checkDb.close();
    } catch {
      integrityOk = false;
    }

    const counts = {
      orders: (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c,
      menuItems: (db.prepare('SELECT COUNT(*) as c FROM menu_items').get() as { c: number }).c,
      tables: (db.prepare('SELECT COUNT(*) as c FROM dining_tables').get() as { c: number }).c,
      kitchens: (db.prepare('SELECT COUNT(*) as c FROM kitchen_stations').get() as { c: number }).c,
      staff: (db.prepare('SELECT COUNT(*) as c FROM staff_users').get() as { c: number }).c,
    };

    const root = getWorkspaceRoot();
    const manifest = {
      createdAt: now.toISOString(),
      type,
      trigger,
      dbIntegrity: integrityOk,
      counts,
    };

    const entries: Array<{ name: string; data: Buffer }> = [
      { name: 'bistropos_db_snapshot.db', data: fs.readFileSync(snapshotPath) },
      { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') },
    ];

    if (type === 'FULL') {
      for (const top of ['apps', 'packages', '.github']) {
        collectCodeEntries(root, top, entries);
      }
      const rootPkg = path.join(root, 'package.json');
      if (fs.existsSync(rootPkg)) {
        entries.push({ name: 'package.json', data: fs.readFileSync(rootPkg) });
      }
    }

    const zipBuffer = createZipBuffer(entries);
    const fileName = type === 'FULL' ? `bistropos_full_${stamp}.zip` : `bistropos_db_${stamp}.zip`;
    const filePath = path.join(backupDir, fileName);
    fs.writeFileSync(filePath, zipBuffer);

    const summary =
      type === 'FULL'
        ? `Full Code + DB + Settings ZIP (${counts.menuItems} dishes, ${counts.tables} tables, ${counts.kitchens} kitchens)`
        : `DB Snapshot ZIP (${counts.menuItems} dishes, ${counts.tables} tables, ${counts.orders} orders)`;
    const createdAt = now.toISOString();

    db.prepare(
      `INSERT INTO system_backups (id, type, trigger_type, file_name, file_path, size_bytes, status, integrity_ok, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, type, trigger, fileName, filePath, zipBuffer.length, 'READY', integrityOk ? 1 : 0, summary, createdAt);

    if (trigger !== 'PRE_RESTORE') {
      const col = type === 'FULL' ? 'last_full_backup_at' : 'last_db_backup_at';
      db.prepare(`UPDATE backup_settings SET ${col} = ? WHERE id = ?`).run(createdAt, 'default');
    }
    const settings = getBackupSettings(db);
    pruneOldBackups(db, settings.retentionCount);

    return {
      id,
      type,
      trigger,
      fileName,
      sizeBytes: zipBuffer.length,
      status: 'READY',
      integrityOk,
      summary,
      createdAt,
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

const CORE_RESTORE_TABLES = [
  'bill_settings',
  'payment_options',
  'coupons',
  'kitchen_stations',
  'dining_tables',
  'menu_categories',
  'menu_items',
  'staff_users',
  'ingredients',
  'stock_movements',
  'menu_item_ingredients',
  'daily_make_plan',
  'orders',
  'order_items',
  'payments',
  'staff_payroll',
  'staff_activity_logs',
  'printer_profiles',
  'daily_expenses',
  'bill_counters',
];

function safeRestoreFromBackup(
  db: DatabaseSync,
  backupId: string
): { restored: boolean; safetyBackupId: string; summary: string } {
  const row = db
    .prepare('SELECT * FROM system_backups WHERE id = ?')
    .get(backupId) as
    | { id: string; type: BackupType; file_name: string; file_path: string }
    | undefined;
  if (!row) {
    throw new Error('Backup record not found');
  }
  if (!row.file_path || !fs.existsSync(row.file_path)) {
    throw new Error('Backup file is missing on disk');
  }

  let tempDir: string | null = null;
  let candidateDbPath = row.file_path;

  try {
    if (row.file_name.endsWith('.zip')) {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bistropos-restore-'));
      const zipBuf = fs.readFileSync(row.file_path);
      const dbBuf = extractEntryFromZip(zipBuf, 'bistropos_db_snapshot.db');
      if (!dbBuf) {
        throw new Error('Backup ZIP does not contain bistropos_db_snapshot.db');
      }
      candidateDbPath = path.join(tempDir, 'bistropos_db_snapshot.db');
      fs.writeFileSync(candidateDbPath, dbBuf);
    } else if (row.file_name.endsWith('.tar.gz')) {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bistropos-restore-'));
      execFileSync('tar', ['-xzf', row.file_path, '-C', tempDir, 'bistropos_db_snapshot.db'], {
        stdio: 'pipe',
      });
      candidateDbPath = path.join(tempDir, 'bistropos_db_snapshot.db');
      if (!fs.existsSync(candidateDbPath)) {
        throw new Error('Backup archive does not contain a valid database snapshot');
      }
    }

    // 1. Pre-Restore Read-Only Validation (never touches live DB if invalid)
    const checkDb = new DatabaseSync(candidateDbPath, { readOnly: true });
    try {
      const integ = checkDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
      if (integ?.integrity_check !== 'ok') {
        throw new Error(`Backup failed SQLite integrity check: ${integ?.integrity_check}`);
      }
      const existingTables = new Set(
        (
          checkDb
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
            .all() as Array<{ name: string }>
        ).map((t) => t.name)
      );
      for (const reqTable of ['bill_settings', 'dining_tables', 'menu_items', 'staff_users', 'orders']) {
        if (!existingTables.has(reqTable)) {
          throw new Error(`Backup is missing required table: ${reqTable}`);
        }
      }
    } finally {
      checkDb.close();
    }

    // 2. Take an automatic PRE_RESTORE safety backup of the live database
    const safetyBackup = performBackup(db, 'DB', 'PRE_RESTORE');

    // 3. Atomic table-by-table restore preserving schema compatibility
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`ATTACH DATABASE '${escapeSqlLiteral(candidateDbPath)}' AS bak;`);
    let restoredTablesCount = 0;
    try {
      db.exec('BEGIN IMMEDIATE;');
      const bakTables = new Set(
        (
          db
            .prepare("SELECT name FROM bak.sqlite_master WHERE type = 'table'")
            .all() as Array<{ name: string }>
        ).map((t) => t.name)
      );

      for (const tbl of CORE_RESTORE_TABLES) {
        if (!bakTables.has(tbl)) continue;
        const mainCols = (
          db.prepare(`PRAGMA main.table_info(${tbl})`).all() as Array<{ name: string }>
        ).map((c) => c.name);
        const bakCols = new Set(
          (
            db.prepare(`PRAGMA bak.table_info(${tbl})`).all() as Array<{ name: string }>
          ).map((c) => c.name)
        );
        const commonCols = mainCols.filter((c) => bakCols.has(c));
        if (commonCols.length === 0) continue;

        const colList = commonCols.map((c) => `"${c}"`).join(', ');
        db.exec(`DELETE FROM main."${tbl}";`);
        db.exec(`INSERT INTO main."${tbl}" (${colList}) SELECT ${colList} FROM bak."${tbl}";`);
        restoredTablesCount++;
      }
      db.exec('COMMIT;');
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      try {
        db.exec('DETACH DATABASE bak;');
      } catch {
        // ignore
      }
      db.exec('PRAGMA foreign_keys = ON;');
    }

    return {
      restored: true,
      safetyBackupId: safetyBackup.id,
      summary: `Safely restored ${restoredTablesCount} tables from ${row.file_name} (pre-restore safety snapshot: ${safetyBackup.fileName})`,
    };
  } finally {
    if (tempDir) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }
}

export function runSystemDiagnosis(db: DatabaseSync, autoFix = true): DiagnosisReport {
  const checks: DiagnosisCheck[] = [];

  // 1. SQLite Integrity
  try {
    const integ = db.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
    const ok = integ?.integrity_check === 'ok';
    checks.push({
      id: 'sqlite_integrity',
      name: 'Database Integrity (PRAGMA integrity_check)',
      status: ok ? 'OK' : 'ERROR',
      details: ok ? 'SQLite database structure is clean (ok)' : `Failed: ${integ?.integrity_check}`,
      autoFixed: false,
    });
  } catch (err) {
    checks.push({
      id: 'sqlite_integrity',
      name: 'Database Integrity',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Unable to check DB integrity',
      autoFixed: false,
    });
  }

  // 2. Default Settings & Tables Check
  try {
    const bs = db.prepare('SELECT id, restaurant_name FROM bill_settings WHERE id = ?').get('default') as
      | { id: string; restaurant_name: string }
      | undefined;
    if (!bs && autoFix) {
      db.prepare("INSERT OR IGNORE INTO bill_settings (id, restaurant_name) VALUES ('default', 'BistroPOS Restaurant')").run();
      checks.push({
        id: 'bill_settings',
        name: 'Bill & Restaurant Settings',
        status: 'FIXED',
        details: 'Missing default bill_settings row was automatically recreated.',
        autoFixed: true,
      });
    } else {
      checks.push({
        id: 'bill_settings',
        name: 'Bill & Restaurant Settings',
        status: bs ? 'OK' : 'ERROR',
        details: bs ? `Configured for "${bs.restaurant_name}"` : 'Default settings row missing',
        autoFixed: false,
      });
    }
  } catch (err) {
    checks.push({
      id: 'bill_settings',
      name: 'Bill & Restaurant Settings',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Settings check failed',
      autoFixed: false,
    });
  }

  // 3. Orphan / Stuck Table State Auto-Heal
  try {
    const stuckTables = db
      .prepare(
        `SELECT t.id, t.table_number
         FROM dining_tables t
         WHERE t.status != 'AVAILABLE'
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.table_id = t.id AND o.status NOT IN ('PAID', 'CANCELLED')
           )`
      )
      .all() as Array<{ id: string; table_number: string }>;

    if (stuckTables.length > 0 && autoFix) {
      for (const st of stuckTables) {
        db.prepare("UPDATE dining_tables SET status = 'AVAILABLE' WHERE id = ?").run(st.id);
      }
      checks.push({
        id: 'table_sync',
        name: 'Dining Table Occupancy Sync',
        status: 'FIXED',
        details: `Auto-released ${stuckTables.length} stuck table(s) (${stuckTables.map((t) => t.table_number).join(', ')}) back to AVAILABLE.`,
        autoFixed: true,
      });
    } else {
      checks.push({
        id: 'table_sync',
        name: 'Dining Table Occupancy Sync',
        status: stuckTables.length === 0 ? 'OK' : 'ERROR',
        details:
          stuckTables.length === 0
            ? 'All dining tables match their active order states.'
            : `${stuckTables.length} stuck table(s) found.`,
        autoFixed: false,
      });
    }
  } catch (err) {
    checks.push({
      id: 'table_sync',
      name: 'Dining Table Occupancy Sync',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Table sync check failed',
      autoFixed: false,
    });
  }

  // 4. Kitchens, Menu & Staff Readiness
  try {
    const menuCnt = (db.prepare('SELECT COUNT(*) as c FROM menu_items').get() as { c: number }).c;
    const kitchenCnt = (db.prepare('SELECT COUNT(*) as c FROM kitchen_stations WHERE is_active = 1').get() as { c: number }).c;
    const staffCnt = (db.prepare("SELECT COUNT(*) as c FROM staff_users WHERE is_active = 1 AND role = 'MANAGER'").get() as { c: number }).c;
    const ok = menuCnt > 0 && kitchenCnt > 0 && staffCnt > 0;
    checks.push({
      id: 'pos_readiness',
      name: 'Menu, Kitchens & Manager Access',
      status: ok ? 'OK' : 'ERROR',
      details: `${menuCnt} menu items · ${kitchenCnt} active kitchens · ${staffCnt} active manager(s)`,
      autoFixed: false,
    });
  } catch (err) {
    checks.push({
      id: 'pos_readiness',
      name: 'Menu, Kitchens & Manager Access',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Readiness check failed',
      autoFixed: false,
    });
  }

  // 5. Workspace Scripts & Config Validation
  try {
    const root = getWorkspaceRoot();
    const requiredFiles = [
      'package.json',
      'apps/api/package.json',
      'apps/web/package.json',
      'apps/mobile/app.json',
      'packages/shared/package.json',
    ];
    const missing: string[] = [];
    for (const rel of requiredFiles) {
      const full = path.join(root, rel);
      if (!fs.existsSync(full)) {
        missing.push(rel);
      } else if (rel.endsWith('.json')) {
        JSON.parse(fs.readFileSync(full, 'utf8'));
      }
    }
    checks.push({
      id: 'workspace_scripts',
      name: 'Workspace Configs & Scripts Validation',
      status: missing.length === 0 ? 'OK' : 'ERROR',
      details:
        missing.length === 0
          ? 'All API, Web, Mobile, and Shared JSON configs are present and valid.'
          : `Missing config files: ${missing.join(', ')}`,
      autoFixed: false,
    });
  } catch (err) {
    checks.push({
      id: 'workspace_scripts',
      name: 'Workspace Configs & Scripts Validation',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Script validation error',
      autoFixed: false,
    });
  }

  // 6. Backup Health Check
  try {
    const latestDb = db
      .prepare("SELECT file_name, file_path, created_at FROM system_backups WHERE type = 'DB' ORDER BY created_at DESC LIMIT 1")
      .get() as { file_name: string; file_path: string; created_at: string } | undefined;
    if (!latestDb || !fs.existsSync(latestDb.file_path)) {
      if (autoFix) {
        const created = performBackup(db, 'DB', 'AUTO');
        checks.push({
          id: 'backup_health',
          name: 'Backup Availability & Integrity',
          status: 'FIXED',
          details: `No valid DB backup found; automatically created ${created.fileName}.`,
          autoFixed: true,
        });
      } else {
        checks.push({
          id: 'backup_health',
          name: 'Backup Availability & Integrity',
          status: 'ERROR',
          details: 'No valid database backup found on disk.',
          autoFixed: false,
        });
      }
    } else {
      checks.push({
        id: 'backup_health',
        name: 'Backup Availability & Integrity',
        status: 'OK',
        details: `Latest DB backup verified: ${latestDb.file_name}`,
        autoFixed: false,
      });
    }
  } catch (err) {
    checks.push({
      id: 'backup_health',
      name: 'Backup Availability & Integrity',
      status: 'ERROR',
      details: err instanceof Error ? err.message : 'Backup health check failed',
      autoFixed: false,
    });
  }

  const hasError = checks.some((c) => c.status === 'ERROR');
  const hasFixed = checks.some((c) => c.status === 'FIXED');
  const overallStatus = hasError ? 'ERROR' : hasFixed ? 'FIXED' : 'HEALTHY';
  const summary =
    overallStatus === 'HEALTHY'
      ? `All ${checks.length} system checks passed with no errors.`
      : overallStatus === 'FIXED'
        ? `System diagnosis auto-fixed ${checks.filter((c) => c.autoFixed).length} issue(s) cleanly.`
        : `${checks.filter((c) => c.status === 'ERROR').length} check(s) reported errors.`;

  return {
    overallStatus,
    checkedAt: new Date().toISOString(),
    checks,
    summary,
  };
}

export function startBackupScheduler(db: DatabaseSync): void {
  const tick = () => {
    try {
      const settings = getBackupSettings(db);
      if (!settings.autoBackupEnabled) return;
      const nowMs = Date.now();

      const dbIntervalMs = Math.max(1, settings.dbBackupIntervalHours) * 3600 * 1000;
      const lastDbMs = settings.lastDbBackupAt ? new Date(settings.lastDbBackupAt).getTime() : 0;
      if (!lastDbMs || nowMs - lastDbMs >= dbIntervalMs) {
        performBackup(db, 'DB', 'AUTO');
      }

      const fullIntervalMs = Math.max(1, settings.fullBackupIntervalHours) * 3600 * 1000;
      const lastFullMs = settings.lastFullBackupAt ? new Date(settings.lastFullBackupAt).getTime() : 0;
      if (!lastFullMs || nowMs - lastFullMs >= fullIntervalMs) {
        performBackup(db, 'FULL', 'AUTO');
      }
    } catch {
      // keep background scheduler resilient
    }
  };

  setTimeout(tick, 15_000).unref();
  setInterval(tick, 5 * 60 * 1000).unref();
}

export function createSystemRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/backups', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM system_backups ORDER BY created_at DESC')
      .all() as Array<{
      id: string;
      type: BackupType;
      trigger_type: 'AUTO' | 'MANUAL' | 'PRE_RESTORE';
      file_name: string;
      size_bytes: number;
      status: 'READY' | 'FAILED';
      integrity_ok: number;
      summary: string;
      created_at: string;
    }>;

    res.json({
      backups: rows.map((r) => ({
        id: r.id,
        type: r.type,
        trigger: r.trigger_type,
        fileName: r.file_name,
        sizeBytes: r.size_bytes,
        status: r.status,
        integrityOk: Boolean(r.integrity_ok),
        summary: r.summary,
        createdAt: r.created_at,
      })),
      settings: getBackupSettings(db),
    });
  });

  router.patch('/backup-settings', (req, res) => {
    const body = req.body as Partial<BackupSettings>;
    const cur = getBackupSettings(db);
    const nextEnabled = body.autoBackupEnabled ?? cur.autoBackupEnabled;
    const nextFullH = Math.max(1, Math.round(Number(body.fullBackupIntervalHours ?? cur.fullBackupIntervalHours)));
    const nextDbH = Math.max(1, Math.round(Number(body.dbBackupIntervalHours ?? cur.dbBackupIntervalHours)));
    const nextRetention = Math.max(3, Math.round(Number(body.retentionCount ?? cur.retentionCount)));

    db.prepare(
      `UPDATE backup_settings
       SET auto_backup_enabled = ?, full_backup_interval_hours = ?, db_backup_interval_hours = ?, retention_count = ?
       WHERE id = 'default'`
    ).run(nextEnabled ? 1 : 0, nextFullH, nextDbH, nextRetention);

    res.json({ settings: getBackupSettings(db) });
  });

  router.post('/backups', (req, res) => {
    const type: BackupType = (req.body as { type?: BackupType })?.type === 'FULL' ? 'FULL' : 'DB';
    try {
      const backup = performBackup(db, type, 'MANUAL');
      res.status(201).json({ backup });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Backup failed' });
    }
  });

  router.get('/backups/:id/download', (req, res) => {
    const id = String(req.params.id);
    const row = db
      .prepare('SELECT file_name, file_path FROM system_backups WHERE id = ?')
      .get(id) as { file_name: string; file_path: string } | undefined;
    if (!row || !row.file_path || !fs.existsSync(row.file_path)) {
      res.status(404).json({ error: 'Backup file not found' });
      return;
    }
    res.download(row.file_path, row.file_name);
  });

  router.delete('/backups/:id', (req, res) => {
    const id = String(req.params.id);
    const row = db
      .prepare('SELECT file_path FROM system_backups WHERE id = ?')
      .get(id) as { file_path: string } | undefined;
    if (row?.file_path && fs.existsSync(row.file_path)) {
      try {
        fs.unlinkSync(row.file_path);
      } catch {
        // ignore
      }
    }
    db.prepare('DELETE FROM system_backups WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  router.post('/restore/:id', (req, res) => {
    const id = String(req.params.id);
    try {
      const result = safeRestoreFromBackup(db, id);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Safe restore aborted' });
    }
  });

  router.post('/diagnose', (req, res) => {
    const autoFix = (req.body as { autoFix?: boolean })?.autoFix !== false;
    const report = runSystemDiagnosis(db, autoFix);
    res.json({ report });
  });

  router.get('/apk-status', async (_req, res) => {
    try {
      const resp = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/actions/runs?per_page=5`,
        {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'BistroPOS-Admin' },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!resp.ok) {
        res.json({ build: null });
        return;
      }
      const data = (await resp.json()) as {
        workflow_runs?: Array<{
          id: number;
          name: string;
          status: string;
          conclusion: string | null;
          head_sha: string;
          updated_at: string;
          html_url: string;
        }>;
      };
      const run = (data.workflow_runs || []).find((r) => r.name === 'Build Android APK');
      if (!run) {
        res.json({ build: null });
        return;
      }
      const build: ApkBuildStatus = {
        runId: run.id,
        status: run.status,
        conclusion: run.conclusion,
        headSha: run.head_sha.slice(0, 7),
        updatedAt: run.updated_at,
        htmlUrl: run.html_url,
        apkUrl: APK_RELEASE_URL,
      };
      res.json({ build });
    } catch {
      res.json({ build: null });
    }
  });

  router.post('/trigger-apk-build', async (req, res) => {
    const token =
      (req.body as { githubToken?: string })?.githubToken?.trim() || process.env.GITHUB_TOKEN?.trim();
    if (!token) {
      res.json({
        triggered: false,
        message:
          'No GITHUB_TOKEN configured on API. Provide a GitHub Personal Access Token (Actions: write) or trigger from GitHub Actions directly.',
        htmlUrl: `https://github.com/${GITHUB_REPO}/actions/workflows/build-apk.yml`,
      });
      return;
    }
    try {
      const resp = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/build-apk.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'User-Agent': 'BistroPOS-Admin',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ref: 'main' }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!resp.ok) {
        const errText = await resp.text();
        res.status(resp.status).json({ error: `GitHub API error: ${errText || resp.statusText}` });
        return;
      }
      res.json({
        triggered: true,
        message: 'Android APK build triggered on GitHub Actions! Check status in ~3-5 minutes.',
        htmlUrl: `https://github.com/${GITHUB_REPO}/actions/workflows/build-apk.yml`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to trigger APK build' });
    }
  });

  router.get('/printers', (_req, res) => {
    res.json({ printers: listOsPrinters() });
  });

  router.get('/print-jobs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM print_jobs ORDER BY created_at DESC LIMIT 30')
      .all() as Array<{
      id: string;
      target_type: 'BILL' | 'KOT';
      order_id: string;
      printer_mode: PrinterMode;
      printer_ip: string;
      printer_port: number;
      printer_name: string;
      payload_text: string;
      status: 'PENDING' | 'PRINTED' | 'FAILED';
      error: string;
      created_at: string;
    }>;
    res.json({
      jobs: rows.map((r) => ({
        id: r.id,
        targetType: r.target_type,
        orderId: r.order_id,
        printerMode: r.printer_mode,
        printerIp: r.printer_ip,
        printerPort: r.printer_port,
        printerName: r.printer_name,
        payloadText: r.payload_text,
        status: r.status,
        error: r.error,
        createdAt: r.created_at,
      })),
    });
  });

  router.get('/print-jobs/pending', (_req, res) => {
    const rows = db
      .prepare("SELECT * FROM print_jobs WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 20")
      .all();
    res.json({ jobs: rows });
  });

  router.post('/print-jobs/:id/ack', (req, res) => {
    const id = String(req.params.id);
    const { ok, error } = req.body as { ok?: boolean; error?: string };
    db.prepare('UPDATE print_jobs SET status = ?, error = ? WHERE id = ?').run(
      ok === false ? 'FAILED' : 'PRINTED',
      error || '',
      id
    );
    res.json({ ok: true });
  });

  router.post('/test-print', async (req, res) => {
    const body = req.body as {
      printerMode?: PrinterMode;
      printerIp?: string;
      printerPort?: number;
      printerName?: string;
      paperWidthMm?: 80 | 58;
      autoCut?: boolean;
      cashDrawer?: boolean;
    };
    const width = body.paperWidthMm === 58 ? 32 : 48;
    const line = '-'.repeat(width);
    const text = [
      '         BISTROPOS PRINTER TEST',
      line,
      `Mode   : ${body.printerMode || 'OS_BROWSER'}`,
      `Target : ${body.printerIp ? `${body.printerIp}:${body.printerPort || 9100}` : body.printerName || 'Default'}`,
      `Paper  : ${body.paperWidthMm === 58 ? '58mm' : '80mm (3-inch)'}`,
      `Time   : ${new Date().toLocaleString('en-IN')}`,
      line,
      '1x Masala Dosa               Rs.120.00',
      '2x Filter Coffee             Rs.80.00',
      line,
      'TEST OK - PRINTER CONNECTED!',
    ].join('\n');

    const result = await dispatchPrintJob(db, {
      targetType: 'BILL',
      orderId: 'TEST_PRINT',
      printerMode: body.printerMode || 'OS_BROWSER',
      printerIp: body.printerIp || '',
      printerPort: body.printerPort || 9100,
      printerName: body.printerName || '',
      text,
      autoCut: body.autoCut !== false,
      cashDrawer: Boolean(body.cashDrawer),
    });
    res.json(result);
  });

  const hydratePrinter = (r: {
    id: string;
    name: string;
    mode: PrinterMode;
    ip: string;
    port: number;
    os_printer_name: string;
    paper_width_mm: number;
    auto_cut: number;
    cash_drawer: number;
    assigned_roles_json: string;
    assigned_user_ids_json: string;
    is_default: number;
    is_active: number;
    created_at: string;
  }): PrinterProfile => ({
    id: r.id,
    name: r.name,
    mode: r.mode || 'OS_BROWSER',
    ip: r.ip || '',
    port: r.port || 9100,
    osPrinterName: r.os_printer_name || '',
    paperWidthMm: r.paper_width_mm === 58 ? 58 : 80,
    autoCut: r.auto_cut !== 0,
    cashDrawer: Boolean(r.cash_drawer),
    assignedRoles: JSON.parse(r.assigned_roles_json || '[]') as string[],
    assignedUserIds: JSON.parse(r.assigned_user_ids_json || '[]') as string[],
    isDefault: Boolean(r.is_default),
    isActive: r.is_active !== 0,
    createdAt: r.created_at,
  });

  router.get('/printer-profiles', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM printer_profiles ORDER BY is_default DESC, created_at ASC')
      .all() as Parameters<typeof hydratePrinter>[0][];
    res.json({ printers: rows.map(hydratePrinter) });
  });

  router.post('/printer-profiles', (req, res) => {
    const body = req.body as Partial<PrinterProfile>;
    if (!body.name?.trim()) {
      res.status(400).json({ error: 'Printer name is required' });
      return;
    }
    const id = `prt_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (body.isDefault) {
      db.prepare('UPDATE printer_profiles SET is_default = 0').run();
    }
    db.prepare(
      `INSERT INTO printer_profiles
       (id, name, mode, ip, port, os_printer_name, paper_width_mm, auto_cut, cash_drawer, assigned_roles_json, assigned_user_ids_json, is_default, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      body.name.trim(),
      body.mode || 'OS_BROWSER',
      (body.ip || '').trim(),
      Math.max(1, Math.round(Number(body.port || 9100))),
      (body.osPrinterName || '').trim(),
      body.paperWidthMm === 58 ? 58 : 80,
      body.autoCut !== false ? 1 : 0,
      body.cashDrawer ? 1 : 0,
      JSON.stringify(body.assignedRoles || []),
      JSON.stringify(body.assignedUserIds || []),
      body.isDefault ? 1 : 0,
      body.isActive !== false ? 1 : 0,
      now
    );
    const created = db.prepare('SELECT * FROM printer_profiles WHERE id = ?').get(id) as Parameters<typeof hydratePrinter>[0];
    res.status(201).json({ printer: hydratePrinter(created) });
  });

  router.patch('/printer-profiles/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM printer_profiles WHERE id = ?').get(id) as
      | Parameters<typeof hydratePrinter>[0]
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Printer profile not found' });
      return;
    }
    const body = req.body as Partial<PrinterProfile>;
    if (body.isDefault) {
      db.prepare('UPDATE printer_profiles SET is_default = 0').run();
    }
    db.prepare(
      `UPDATE printer_profiles
       SET name = ?, mode = ?, ip = ?, port = ?, os_printer_name = ?, paper_width_mm = ?,
           auto_cut = ?, cash_drawer = ?, assigned_roles_json = ?, assigned_user_ids_json = ?,
           is_default = ?, is_active = ?
       WHERE id = ?`
    ).run(
      body.name?.trim() || cur.name,
      body.mode || cur.mode,
      body.ip !== undefined ? body.ip.trim() : cur.ip,
      body.port !== undefined ? Math.max(1, Math.round(Number(body.port || 9100))) : cur.port,
      body.osPrinterName !== undefined ? body.osPrinterName.trim() : cur.os_printer_name,
      body.paperWidthMm !== undefined ? (body.paperWidthMm === 58 ? 58 : 80) : cur.paper_width_mm,
      body.autoCut !== undefined ? (body.autoCut ? 1 : 0) : cur.auto_cut,
      body.cashDrawer !== undefined ? (body.cashDrawer ? 1 : 0) : cur.cash_drawer,
      body.assignedRoles !== undefined ? JSON.stringify(body.assignedRoles) : cur.assigned_roles_json,
      body.assignedUserIds !== undefined ? JSON.stringify(body.assignedUserIds) : cur.assigned_user_ids_json,
      body.isDefault !== undefined ? (body.isDefault ? 1 : 0) : cur.is_default,
      body.isActive !== undefined ? (body.isActive ? 1 : 0) : cur.is_active,
      id
    );
    const updated = db.prepare('SELECT * FROM printer_profiles WHERE id = ?').get(id) as Parameters<typeof hydratePrinter>[0];
    res.json({ printer: hydratePrinter(updated) });
  });

  router.delete('/printer-profiles/:id', (req, res) => {
    const id = String(req.params.id);
    const resDel = db.prepare('DELETE FROM printer_profiles WHERE id = ?').run(id);
    res.json({ deleted: resDel.changes > 0 });
  });

  router.post('/simulate-bulk', (req, res) => {
    const startedAt = Date.now();
    const { days, billsPerDay, waitersCount } = req.body as {
      days?: number;
      billsPerDay?: number;
      waitersCount?: number;
    };
    const numDays = Math.min(30, Math.max(1, Math.round(Number(days || 10))));
    const perDay = Math.min(1000, Math.max(1, Math.round(Number(billsPerDay || 500))));
    const numWaiters = Math.min(20, Math.max(1, Math.round(Number(waitersCount || 5))));

    let waiters = db
      .prepare("SELECT id, name FROM staff_users WHERE role = 'WAITER' AND is_active = 1 ORDER BY created_at ASC")
      .all() as Array<{ id: string; name: string }>;

    const nowIso = new Date().toISOString();
    while (waiters.length < numWaiters) {
      const idx = waiters.length + 1;
      const email = `waiter${idx}@bistro-pos.dev`;
      const existing = db.prepare('SELECT id, name FROM staff_users WHERE LOWER(email) = LOWER(?)').get(email) as
        | { id: string; name: string }
        | undefined;
      if (existing) {
        db.prepare("UPDATE staff_users SET is_active = 1, role = 'WAITER' WHERE id = ?").run(existing.id);
        waiters.push(existing);
      } else {
        const wId = `stf_sim_w${idx}_${crypto.randomUUID().slice(0, 4)}`;
        const wName = `Waiter ${idx}`;
        db.prepare(
          `INSERT INTO staff_users (id, email, password_hash, name, role, phone, base_salary_cents, pin_code, pattern_code, is_active, created_at)
           VALUES (?, ?, ?, ?, 'WAITER', ?, 1800000, '1234', '1-2-3-6', 1, ?)`
        ).run(wId, email, hashPassword('Demo1234!'), wName, `98765000${String(idx).padStart(2, '0')}`, nowIso);
        waiters.push({ id: wId, name: wName });
      }
    }
    waiters = waiters.slice(0, numWaiters);

    const tables = db.prepare('SELECT id FROM dining_tables WHERE is_active = 1').all() as Array<{ id: string }>;
    const menuItems = db
      .prepare('SELECT id, name, name_ta, price_cents, tax_rate_bps FROM menu_items WHERE is_available = 1')
      .all() as Array<{ id: string; name: string; name_ta: string; price_cents: number; tax_rate_bps: number }>;

    if (menuItems.length === 0) {
      res.status(400).json({ error: 'No available menu items to simulate' });
      return;
    }

    const bsRow = db
      .prepare('SELECT restaurant_name FROM bill_settings WHERE id = ?')
      .get('default') as { restaurant_name?: string } | undefined;
    const words = (bsRow?.restaurant_name || 'Classic Restaurant')
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
      .filter(Boolean);
    const prefix =
      words.length >= 2
        ? words
            .slice(0, 4)
            .map((w) => w[0].toUpperCase())
            .join('')
        : words[0]?.slice(0, 2).toUpperCase() || 'CR';

    const insOrder = db.prepare(
      `INSERT INTO orders (
         id, bill_number, token_number, table_id, order_type, status,
         subtotal_cents, tax_cents, service_charge_cents, packaging_charge_cents,
         discount_cents, total_cents, staff_id, idempotency_key,
         created_at, kot_sent_at, served_at, billed_at, paid_at
       ) VALUES (?, ?, ?, ?, ?, 'PAID', ?, ?, 0, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insItem = db.prepare(
      `INSERT INTO order_items (id, order_id, menu_item_id, item_name, item_name_ta, unit_price_cents, tax_rate_bps, quantity, notes, kot_sent, kot_status, served_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 1, 'SERVED', ?)`
    );
    const insPay = db.prepare(
      `INSERT INTO payments (id, order_id, method, amount_cents, reference, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insExp = db.prepare(
      `INSERT INTO daily_expenses (id, title, category, amount_cents, payment_method, notes, expense_date, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, 'Live simulation expense', ?, 'Simulator', ?)`
    );

    const payMethods = ['UPI', 'CASH', 'CARD', 'ONLINE'] as const;
    const expCategories = ['Groceries & Vegetables', 'Meat & Seafood', 'Gas & Fuel', 'Milk & Dairy'];
    const batchTag = crypto.randomUUID().slice(0, 6);
    const now = new Date();
    const curYy = now.toISOString().slice(2, 4);
    const curCounter = db
      .prepare('SELECT last_seq FROM bill_counters WHERE counter_key = ?')
      .get(`BILL-${curYy}`) as { last_seq: number } | undefined;
    let seq = curCounter?.last_seq || 0;
    let totalDishes = 0;
    let totalRevenueCents = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      for (let dayOffset = numDays - 1; dayOffset >= 0; dayOffset--) {
        const d = new Date(now);
        d.setUTCDate(d.getUTCDate() - dayOffset);
        const ymd = d.toISOString().slice(0, 10);
        const yy = ymd.slice(2, 4);
        const mm = ymd.slice(5, 7);
        const dd = ymd.slice(8, 10);

        for (let b = 1; b <= perDay; b++) {
          seq += 1;
          const orderId = `sim_${batchTag}_${dayOffset}_${b}`;
          const billNumber = `${prefix}${yy}${mm}${dd}-${String(seq).padStart(6, '0')}`;
          const orderType = b % 5 === 0 ? 'TAKEAWAY' : b % 12 === 0 ? 'DELIVERY' : 'DINE_IN';
          const tokenNumber = orderType === 'TAKEAWAY' ? `TK-${String(b).padStart(4, '0')}` : null;
          const tableId =
            orderType === 'DINE_IN' && tables.length > 0 ? tables[(b + dayOffset) % tables.length].id : null;
          const waiter = waiters[(b + dayOffset) % waiters.length];
          const hour = 8 + (b % 14);
          const min = b % 60;
          const ts = `${ymd}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:10.000Z`;

          const itemCount = 1 + (b % 3);
          let subtotal = 0;
          let tax = 0;
          const pendingItems: Array<{
            id: string;
            miId: string;
            name: string;
            nameTa: string;
            price: number;
            taxBps: number;
            qty: number;
          }> = [];

          for (let k = 0; k < itemCount; k++) {
            const mi = menuItems[(b + k * 3 + dayOffset) % menuItems.length];
            const qty = 1 + ((b + k) % 2);
            totalDishes += qty;
            const lineSub = mi.price_cents * qty;
            subtotal += lineSub;
            tax += Math.round((lineSub * mi.tax_rate_bps) / 10000);
            pendingItems.push({
              id: `sim_oi_${batchTag}_${dayOffset}_${b}_${k}`,
              miId: mi.id,
              name: mi.name,
              nameTa: mi.name_ta || '',
              price: mi.price_cents,
              taxBps: mi.tax_rate_bps,
              qty,
            });
          }

          const pkg = orderType === 'TAKEAWAY' ? 1000 : 0;
          const total = subtotal + tax + pkg;
          totalRevenueCents += total;

          insOrder.run(
            orderId,
            billNumber,
            tokenNumber,
            tableId,
            orderType,
            subtotal,
            tax,
            pkg,
            total,
            waiter.id,
            `sim_idem_${orderId}`,
            ts,
            ts,
            ts,
            ts,
            ts
          );
          for (const pi of pendingItems) {
            insItem.run(pi.id, orderId, pi.miId, pi.name, pi.nameTa, pi.price, pi.taxBps, pi.qty, ts);
          }
          const method = payMethods[(b + dayOffset) % payMethods.length];
          insPay.run(`sim_pay_${orderId}`, orderId, method, total, `${method}-SIM-${seq}`, ts);
        }

        for (let e = 0; e < 2; e++) {
          const cat = expCategories[(dayOffset + e) % expCategories.length];
          insExp.run(
            `sim_exp_${batchTag}_${dayOffset}_${e}`,
            `${cat} (Sim Day ${numDays - dayOffset})`,
            cat,
            150000 + e * 50000,
            e === 0 ? 'CASH' : 'UPI',
            ymd,
            `${ymd}T09:00:00.000Z`
          );
        }
      }

      db.prepare(
        `INSERT INTO bill_counters (counter_key, last_seq) VALUES (?, ?)
         ON CONFLICT(counter_key) DO UPDATE SET last_seq = excluded.last_seq`
      ).run(`BILL-${curYy}`, seq);

      // Deduct mapped recipe ingredients for simulated sales
      const simIngRows = db
        .prepare(
          `SELECT mii.ingredient_id, SUM(mii.qty_per_portion * oi.quantity) as total_deduct
           FROM order_items oi
           JOIN menu_item_ingredients mii ON mii.menu_item_id = oi.menu_item_id
           WHERE oi.order_id LIKE ?
           GROUP BY mii.ingredient_id`
        )
        .all(`sim_${batchTag}_%`) as Array<{ ingredient_id: string; total_deduct: number }>;
      const updSimIng = db.prepare('UPDATE ingredients SET current_qty = MAX(0, current_qty - ?) WHERE id = ?');
      const insSimMove = db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      const simNow = new Date().toISOString();
      for (const si of simIngRows) {
        if (si.total_deduct > 0) {
          updSimIng.run(si.total_deduct, si.ingredient_id);
          insSimMove.run(
            `sm_${crypto.randomUUID().slice(0, 8)}`,
            si.ingredient_id,
            'CONSUME',
            -si.total_deduct,
            `Simulation stock deduction (${batchTag})`,
            simNow
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Simulation failed' });
      return;
    }

    res.status(201).json({
      createdBills: numDays * perDay,
      totalDishes,
      totalRevenueCents,
      waitersUsed: waiters.length,
      durationMs: Date.now() - startedAt,
    });
  });

  router.get('/git-status', (req, res) => {
    const root = getWorkspaceRoot();
    const checkRemote = req.query.fetch === '1';
    const git = (args: string[]) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 8000 }).trim();

    try {
      const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
      const commitHash = git(['rev-parse', '--short', 'HEAD']);
      const commitMessage = git(['log', '-1', '--pretty=%s']);
      const commitDate = git(['log', '-1', '--pretty=%ci']);
      let remoteUrl = '';
      try {
        remoteUrl = git(['remote', 'get-url', 'origin']);
      } catch {
        remoteUrl = '';
      }

      let behindCount = 0;
      let canCheckRemote = false;
      let message = '';
      if (checkRemote && remoteUrl) {
        try {
          git(['fetch', 'origin', branch]);
          const cnt = git(['rev-list', `HEAD..origin/${branch}`, '--count']);
          behindCount = Number(cnt || 0);
          canCheckRemote = true;
          message =
            behindCount > 0
              ? `${behindCount} new developer update(s) available on origin/${branch}.`
              : 'Server is up to date with developer Git.';
        } catch (err) {
          message = err instanceof Error ? err.message : 'Unable to reach Git remote';
        }
      }

      res.json({
        status: {
          branch,
          commitHash,
          commitMessage,
          commitDate,
          remoteUrl,
          behindCount,
          canCheckRemote,
          message,
        } satisfies GitSyncStatus,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Git status unavailable' });
    }
  });

  router.post('/git-sync', (_req, res) => {
    const root = getWorkspaceRoot();
    const logLines: string[] = [];
    try {
      const bak = performBackup(db, 'DB', 'MANUAL');
      logLines.push(`1. Pre-sync safety DB backup created: ${bak.fileName}`);
    } catch (err) {
      logLines.push(`1. Backup warning: ${err instanceof Error ? err.message : 'skipped'}`);
    }

    try {
      try {
        execFileSync('git', ['checkout', '--', 'package-lock.json'], { cwd: root, encoding: 'utf8', timeout: 5000 });
      } catch {
        // ignore if unchanged
      }
      execFileSync('git', ['fetch', 'origin', 'main'], { cwd: root, encoding: 'utf8', timeout: 15000 });
      const incomingFiles = execFileSync('git', ['diff', '--name-only', 'HEAD..origin/main'], {
        cwd: root,
        encoding: 'utf8',
        timeout: 8000,
      })
        .split(/\r?\n/)
        .map((f) => f.trim())
        .filter(Boolean);
      const dbFiles = incomingFiles.filter((f) => /\.(db|sqlite|sqlite3|db-wal|db-shm)$/i.test(f));
      if (dbFiles.length > 0) {
        res.status(409).json({
          ok: false,
          logs: [
            ...logLines,
            `BLOCKED: Incoming Git update contains database file(s): ${dbFiles.join(', ')}. Live DB was NOT touched.`,
          ],
        });
        return;
      }
      const pullOut = execFileSync('git', ['pull', 'origin', 'main'], {
        cwd: root,
        encoding: 'utf8',
        timeout: 25000,
      }).trim();
      logLines.push(`2. git pull origin main:\n${pullOut}`);
    } catch (err) {
      res.status(500).json({
        ok: false,
        logs: [...logLines, `Git pull failed: ${err instanceof Error ? err.message : 'Unknown error'}`],
      });
      return;
    }

    const logFile = path.join(os.tmpdir(), 'bistropos-git-sync.log');
    const ubuntuScript = path.join(root, 'scripts', 'update-ubuntu.sh');
    if (process.platform === 'linux' && fs.existsSync(ubuntuScript)) {
      try {
        fs.writeFileSync(
          logFile,
          `[${new Date().toISOString()}] Starting Ubuntu rebuild & service restart...\n`,
          'utf8'
        );
        const cmd = [
          `cd "${root}"`,
          `sed -i 's/\\r$//' "${ubuntuScript}" scripts/setup-ubuntu-systemd.sh`,
          'echo "[Step 1/3] Building @amazon-model/shared, api & web..."',
          'npm run build:shared && npm run build --workspace=@amazon-model/api && npm run build --workspace=@amazon-model/web',
          'echo "[Step 2/3] Restarting bistropos-web service..."',
          'sudo -n systemctl restart bistropos-web || systemctl restart bistropos-web || true',
          'echo "[Step 3/3] Finalizing & restarting bistropos-api..."',
          'echo "✅ LIVE_SYNC_COMPLETE: Server rebuilt, restarted & ready for new updates!"',
          'sudo -n systemctl restart bistropos-api || systemctl restart bistropos-api || true',
        ].join(' && ');
        const outFd = fs.openSync(logFile, 'a');
        const child = spawn('bash', ['-c', cmd], {
          cwd: root,
          detached: true,
          stdio: ['ignore', outFd, outFd],
        });
        child.unref();
        logLines.push('3. Live rebuild & service restart started in background — streaming live process log below...');
      } catch (err) {
        logLines.push(`3. Background restart warning: ${err instanceof Error ? err.message : 'Manual restart needed'}`);
      }
    } else {
      fs.writeFileSync(
        logFile,
        `[Step 1/1] Code pulled from Git (${new Date().toISOString()}).\n✅ LIVE_SYNC_COMPLETE: Ready on dev host.\n`,
        'utf8'
      );
      logLines.push(
        '3. Code pulled from Git. On non-Linux dev host, run npm run build and restart API/Web if needed.'
      );
    }

    res.json({ ok: true, logs: logLines });
  });

  router.get('/git-sync-log', (_req, res) => {
    const logFile = path.join(os.tmpdir(), 'bistropos-git-sync.log');
    if (!fs.existsSync(logFile)) {
      res.json({ log: '', completed: true });
      return;
    }
    const log = fs.readFileSync(logFile, 'utf8');
    const completed = log.includes('LIVE_SYNC_COMPLETE');
    res.json({ log, completed });
  });

  function buildDeveloperTelemetryReport(): DeveloperTelemetryReport {
    const root = getWorkspaceRoot();
    const bs = db
      .prepare('SELECT restaurant_name, phone FROM bill_settings WHERE id = ?')
      .get('default') as { restaurant_name?: string; phone?: string } | undefined;

    let latestMobileVersion = { version: '1.0.3', versionCode: 4 };
    try {
      const appJsonPath = path.join(root, 'apps', 'mobile', 'app.json');
      if (fs.existsSync(appJsonPath)) {
        const parsed = JSON.parse(fs.readFileSync(appJsonPath, 'utf8')) as {
          expo?: { version?: string; android?: { versionCode?: number } };
        };
        if (parsed.expo?.version) latestMobileVersion.version = parsed.expo.version;
        if (parsed.expo?.android?.versionCode) latestMobileVersion.versionCode = Number(parsed.expo.android.versionCode);
      }
    } catch {
      // ignore
    }

    let gitInfo: GitSyncStatus | null = null;
    try {
      const git = (args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 5000 }).trim();
      const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
      const commitHash = git(['rev-parse', '--short', 'HEAD']);
      const commitMessage = git(['log', '-1', '--pretty=%s']);
      const commitDate = git(['log', '-1', '--pretty=%ci']);
      let remoteUrl = '';
      try {
        remoteUrl = git(['remote', 'get-url', 'origin']);
      } catch {
        remoteUrl = '';
      }
      let behindCount = 0;
      let canCheckRemote = false;
      try {
        behindCount = Number(git(['rev-list', `HEAD..origin/${branch}`, '--count']) || 0);
        canCheckRemote = true;
      } catch {
        behindCount = 0;
      }
      gitInfo = {
        branch,
        commitHash,
        commitMessage,
        commitDate,
        remoteUrl,
        behindCount,
        canCheckRemote,
      };
    } catch {
      gitInfo = null;
    }

    const devRows = db
      .prepare('SELECT * FROM client_devices ORDER BY last_seen_at DESC LIMIT 200')
      .all() as Array<{
      id: string;
      device_name: string;
      platform: ClientPlatform;
      app_version: string;
      version_code: number;
      staff_name: string;
      staff_role: string;
      ip_address: string;
      last_error: string;
      last_seen_at: string;
      created_at: string;
    }>;

    const devices: ClientDeviceRecord[] = devRows.map((d) => ({
      id: d.id,
      deviceName: d.device_name,
      platform: d.platform,
      appVersion: d.app_version,
      versionCode: Number(d.version_code || 1),
      staffName: d.staff_name || '',
      staffRole: d.staff_role || '',
      ipAddress: d.ip_address || '',
      lastError: d.last_error || '',
      isOutdated:
        d.platform === 'ANDROID'
          ? Number(d.version_code || 1) < latestMobileVersion.versionCode
          : false,
      lastSeenAt: d.last_seen_at,
      createdAt: d.created_at,
    }));

    const errRows = db
      .prepare('SELECT * FROM client_error_logs ORDER BY created_at DESC LIMIT 100')
      .all() as Array<{
      id: string;
      source: 'SERVER' | 'WEB' | 'MOBILE' | 'DESKTOP';
      severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
      message: string;
      details: string;
      platform: string;
      app_version: string;
      created_at: string;
    }>;

    const errors: ClientErrorLog[] = errRows.map((e) => ({
      id: e.id,
      source: e.source,
      severity: e.severity,
      message: e.message,
      details: e.details || '',
      platform: e.platform || '',
      appVersion: e.app_version || '',
      createdAt: e.created_at,
    }));

    const diagnosis = runSystemDiagnosis(db, false);
    const totalOrders = Number((db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c || 0);
    const activeStaff = Number(
      (db.prepare('SELECT COUNT(*) as c FROM staff_users WHERE is_active = 1').get() as { c: number }).c || 0
    );
    const lowStockCount = Number(
      (db.prepare('SELECT COUNT(*) as c FROM ingredients WHERE current_qty <= min_stock_qty').get() as { c: number }).c || 0
    );
    const backupsCount = Number((db.prepare('SELECT COUNT(*) as c FROM system_backups').get() as { c: number }).c || 0);

    return {
      generatedAt: new Date().toISOString(),
      restaurantName: bs?.restaurant_name || 'BistroPOS Restaurant',
      restaurantPhone: bs?.phone || '',
      git: gitInfo,
      latestMobileVersion,
      summary: {
        totalClients: devices.length,
        androidClients: devices.filter((d) => d.platform === 'ANDROID').length,
        desktopClients: devices.filter((d) => d.platform === 'WINDOWS' || d.platform === 'UBUNTU' || d.platform === 'MACOS').length,
        outdatedClients: devices.filter((d) => d.isOutdated).length,
        criticalErrorsCount: errors.filter((e) => e.severity === 'CRITICAL' || e.severity === 'ERROR').length,
        totalOrders,
        activeStaff,
        lowStockCount,
        backupsCount,
      },
      devices,
      errors,
      diagnosis,
    };
  }

  router.get('/developer-report', (_req, res) => {
    res.json({ report: buildDeveloperTelemetryReport() });
  });

  router.get('/developer-report/download', (_req, res) => {
    const report = buildDeveloperTelemetryReport();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="BistroPOS-Developer-Report-${stamp}.json"`);
    res.send(JSON.stringify(report, null, 2));
  });

  router.post('/client-setup-bundle', (req, res) => {
    const body = req.body as {
      os?: 'WINDOWS' | 'UBUNTU' | 'MACOS' | 'CONFIG_JSON';
      webUrl?: string;
      apiUrl?: string;
      restaurantName?: string;
    };
    const osKind = body.os || 'WINDOWS';
    const webUrl = (body.webUrl || 'http://192.168.1.8:3000').replace(/\/+$/, '');
    const apiUrl = (body.apiUrl || 'http://192.168.1.8:4001/api').replace(/\/+$/, '');
    const restaurantName = (body.restaurantName || 'BistroPOS').replace(/["'`]/g, '');

    if (osKind === 'CONFIG_JSON') {
      res.json({
        filename: 'server-config.json',
        content: JSON.stringify({ restaurantName, webUrl, apiUrl, createdAt: new Date().toISOString() }, null, 2),
        instructions: 'Place server-config.json inside apps/desktop/ before running npm run build or electron .',
      });
      return;
    }

    if (osKind === 'WINDOWS') {
      const content = [
        '@echo off',
        `title ${restaurantName} Desktop POS`,
        `set "APP_URL=${webUrl}"`,
        `set "API_URL=${apiUrl}"`,
        'REM Register client heartbeat with main server',
        'powershell -NoProfile -Command "try { Invoke-RestMethod -Uri \'%API_URL%/admin/client-heartbeat\' -Method Post -ContentType \'application/json\' -Body (\'{\\\"deviceId\\\":\\\"win_\' + $env:COMPUTERNAME + \'\\\",\\\"deviceName\\\":\\\"\' + $env:COMPUTERNAME + \'\\\",\\\"platform\\\":\\\"WINDOWS\\\",\\\"appVersion\\\":\\\"1.0.3\\\",\\\"versionCode\\\":4}\') } catch {}" >nul 2>&1',
        'REM Launch standalone native-style app window (no browser tabs/address bar)',
        'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
        '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL% --window-size=1366,800',
        '  exit /b',
        ')',
        'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
        '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL% --window-size=1366,800',
        '  exit /b',
        ')',
        'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
        '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%APP_URL% --window-size=1366,800',
        '  exit /b',
        ')',
        'start "" "%APP_URL%"',
      ].join('\r\n');
      res.json({
        filename: 'BistroPOS-Windows-App.bat',
        content,
        instructions: 'Save on Windows Desktop and double-click to open BistroPOS as a standalone desktop app synced to your Main Server.',
      });
      return;
    }

    if (osKind === 'UBUNTU') {
      const content = [
        '#!/usr/bin/env bash',
        `# ${restaurantName} Ubuntu Desktop Standalone App`,
        `APP_URL="${webUrl}"`,
        `API_URL="${apiUrl}"`,
        'HOST_ID="ubuntu_$(hostname)"',
        'curl -fsS -X POST "$API_URL/admin/client-heartbeat" -H "Content-Type: application/json" -d "{\\"deviceId\\":\\"$HOST_ID\\",\\"deviceName\\":\\"$(hostname)\\",\\"platform\\":\\"UBUNTU\\",\\"appVersion\\":\\"1.0.3\\",\\"versionCode\\":4}" >/dev/null 2>&1 || true',
        'if command -v google-chrome >/dev/null 2>&1; then',
        '  exec google-chrome --app="$APP_URL" --start-maximized',
        'elif command -v chromium-browser >/dev/null 2>&1; then',
        '  exec chromium-browser --app="$APP_URL" --start-maximized',
        'elif command -v chromium >/dev/null 2>&1; then',
        '  exec chromium --app="$APP_URL" --start-maximized',
        'else',
        '  xdg-open "$APP_URL"',
        'fi',
      ].join('\n');
      res.json({
        filename: 'BistroPOS-Ubuntu-App.sh',
        content,
        instructions: 'On Ubuntu desktop run: chmod +x BistroPOS-Ubuntu-App.sh && ./BistroPOS-Ubuntu-App.sh',
      });
      return;
    }

    const macContent = [
      '#!/usr/bin/env bash',
      `# ${restaurantName} macOS Desktop Standalone App`,
      `APP_URL="${webUrl}"`,
      `API_URL="${apiUrl}"`,
      'HOST_ID="mac_$(hostname -s)"',
      'curl -fsS -X POST "$API_URL/admin/client-heartbeat" -H "Content-Type: application/json" -d "{\\"deviceId\\":\\"$HOST_ID\\",\\"deviceName\\":\\"$(hostname -s)\\",\\"platform\\":\\"MACOS\\",\\"appVersion\\":\\"1.0.3\\",\\"versionCode\\":4}" >/dev/null 2>&1 || true',
      'if [ -d "/Applications/Google Chrome.app" ]; then',
      '  open -na "Google Chrome" --args --app="$APP_URL"',
      'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
      '  open -na "Microsoft Edge" --args --app="$APP_URL"',
      'else',
      '  open "$APP_URL"',
      'fi',
    ].join('\n');
    res.json({
      filename: 'BistroPOS-macOS-App.command',
      content: macContent,
      instructions: 'On macOS run: chmod +x BistroPOS-macOS-App.command and double-click to launch.',
    });
  });

  return router;
}
