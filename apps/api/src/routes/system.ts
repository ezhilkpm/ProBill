import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  ApkBuildStatus,
  BackupRecord,
  BackupSettings,
  BackupType,
  DiagnosisCheck,
  DiagnosisReport,
} from '@amazon-model/shared';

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
  const root = getWorkspaceRoot();
  const preferred = path.join(root, 'backups');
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

export function performBackup(
  db: DatabaseSync,
  type: BackupType,
  trigger: 'AUTO' | 'MANUAL' | 'PRE_RESTORE'
): BackupRecord {
  const backupDir = getBackupDir();
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const id = `bak_${crypto.randomUUID().slice(0, 8)}`;

  if (type === 'DB') {
    const fileName = `bistropos_db_${stamp}.db`;
    const filePath = path.join(backupDir, fileName);
    db.exec(`VACUUM INTO '${escapeSqlLiteral(filePath)}'`);

    let integrityOk = false;
    try {
      const checkDb = new DatabaseSync(filePath, { readOnly: true });
      const res = checkDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
      integrityOk = res?.integrity_check === 'ok';
      checkDb.close();
    } catch {
      integrityOk = false;
    }

    const stat = fs.statSync(filePath);
    const counts = {
      orders: (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c,
      menu: (db.prepare('SELECT COUNT(*) as c FROM menu_items').get() as { c: number }).c,
      tables: (db.prepare('SELECT COUNT(*) as c FROM dining_tables').get() as { c: number }).c,
    };
    const summary = `DB Snapshot (${counts.menu} dishes, ${counts.tables} tables, ${counts.orders} orders)`;
    const createdAt = now.toISOString();

    db.prepare(
      `INSERT INTO system_backups (id, type, trigger_type, file_name, file_path, size_bytes, status, integrity_ok, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, 'DB', trigger, fileName, filePath, stat.size, 'READY', integrityOk ? 1 : 0, summary, createdAt);

    if (trigger !== 'PRE_RESTORE') {
      db.prepare('UPDATE backup_settings SET last_db_backup_at = ? WHERE id = ?').run(createdAt, 'default');
    }
    const settings = getBackupSettings(db);
    pruneOldBackups(db, settings.retentionCount);

    return {
      id,
      type: 'DB',
      trigger,
      fileName,
      sizeBytes: stat.size,
      status: 'READY',
      integrityOk,
      summary,
      createdAt,
    };
  }

  // FULL Backup: Entire codebase + hot DB snapshot + manifest
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bistropos-full-'));
  const snapshotPath = path.join(tempDir, 'bistropos_db_snapshot.db');
  const manifestPath = path.join(tempDir, 'manifest.json');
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

  const root = getWorkspaceRoot();
  const manifest = {
    createdAt: now.toISOString(),
    type: 'FULL',
    trigger,
    workspaceRoot: root,
    dbIntegrity: integrityOk,
    counts: {
      orders: (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c,
      menuItems: (db.prepare('SELECT COUNT(*) as c FROM menu_items').get() as { c: number }).c,
      tables: (db.prepare('SELECT COUNT(*) as c FROM dining_tables').get() as { c: number }).c,
      kitchens: (db.prepare('SELECT COUNT(*) as c FROM kitchen_stations').get() as { c: number }).c,
      staff: (db.prepare('SELECT COUNT(*) as c FROM staff_users').get() as { c: number }).c,
    },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  let fileName = `bistropos_full_${stamp}.tar.gz`;
  let filePath = path.join(backupDir, fileName);
  let summary = `Full Code + DB + Settings (${manifest.counts.menuItems} dishes, ${manifest.counts.tables} tables, ${manifest.counts.kitchens} kitchens)`;

  try {
    const includePaths = ['apps', 'packages', 'package.json', '.github'].filter((p) =>
      fs.existsSync(path.join(root, p))
    );
    execFileSync(
      'tar',
      [
        '--exclude=node_modules',
        '--exclude=.git',
        '--exclude=.next',
        '--exclude=dist',
        '--exclude=android/build',
        '--exclude=android/.gradle',
        '--exclude=backups',
        '--exclude=*.db',
        '--exclude=*.db-wal',
        '--exclude=*.db-shm',
        '-czf',
        filePath,
        '-C',
        root,
        ...includePaths,
        '-C',
        tempDir,
        'bistropos_db_snapshot.db',
        'manifest.json',
      ],
      { stdio: 'pipe' }
    );
  } catch {
    // Fallback to DB snapshot file if tar is unavailable
    fileName = `bistropos_full_db_${stamp}.db`;
    filePath = path.join(backupDir, fileName);
    fs.copyFileSync(snapshotPath, filePath);
    summary += ' [DB-only fallback]';
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  const stat = fs.statSync(filePath);
  const createdAt = now.toISOString();
  db.prepare(
    `INSERT INTO system_backups (id, type, trigger_type, file_name, file_path, size_bytes, status, integrity_ok, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, 'FULL', trigger, fileName, filePath, stat.size, 'READY', integrityOk ? 1 : 0, summary, createdAt);

  db.prepare('UPDATE backup_settings SET last_full_backup_at = ? WHERE id = ?').run(createdAt, 'default');
  const settings = getBackupSettings(db);
  pruneOldBackups(db, settings.retentionCount);

  return {
    id,
    type: 'FULL',
    trigger,
    fileName,
    sizeBytes: stat.size,
    status: 'READY',
    integrityOk,
    summary,
    createdAt,
  };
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
  'menu_item_ingredients',
  'daily_make_plan',
  'orders',
  'order_items',
  'payments',
  'staff_payroll',
  'staff_activity_logs',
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
    if (row.file_name.endsWith('.tar.gz')) {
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

  return router;
}
