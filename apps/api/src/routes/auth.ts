import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type { StaffRole, StaffUser } from '@amazon-model/shared';
import { requireAuth, signToken, verifyPassword, type AuthenticatedRequest } from '../auth.js';

function logStaffActivity(
  db: DatabaseSync,
  staff: { id: string; name: string; role: StaffRole },
  action: 'LOGIN' | 'LOGOUT' | 'MOBILE_UNLOCK',
  source: 'WEB' | 'MOBILE',
  details = ''
): void {
  db.prepare(
    `INSERT INTO staff_activity_logs (id, staff_id, staff_name, staff_role, action, source, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 10)}`,
    staff.id,
    staff.name,
    staff.role,
    action,
    source,
    details,
    new Date().toISOString()
  );
}

interface StaffRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: StaffRole;
  is_active?: number;
  pin_code?: string;
  pattern_code?: string;
  created_at: string;
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Username/Email and password are required' });
      return;
    }

    const identifier = email.trim().toLowerCase();
    const row = db
      .prepare(
        `SELECT id, email, password_hash, name, role, is_active, pin_code, pattern_code, created_at
         FROM staff_users
         WHERE LOWER(email) = ? OR LOWER(name) = ?`
      )
      .get(identifier, identifier) as StaffRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid staff credentials' });
      return;
    }
    if (row.is_active === 0) {
      res.status(403).json({ error: 'Staff account is inactive' });
      return;
    }

    const user: StaffUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      pinCode: row.pin_code || '1234',
      patternCode: row.pattern_code || '1-2-3-6',
      createdAt: row.created_at,
    };
    const token = signToken({ sub: row.id, email: row.email, name: row.name, role: row.role });
    logStaffActivity(db, user, 'LOGIN', 'WEB', `Signed in as ${row.email}`);
    res.json({ token, user });
  });

  router.post('/verify-lock', (req, res) => {
    const { mode, code, userId } = req.body as { mode?: 'PIN' | 'PATTERN'; code?: string; userId?: string };
    const cleanCode = code?.trim();
    if (!cleanCode) {
      res.status(400).json({ error: 'Lock code is required' });
      return;
    }

    const col = mode === 'PATTERN' ? 'pattern_code' : 'pin_code';
    const row = (userId
      ? db
          .prepare(
            `SELECT id, email, name, role, is_active, pin_code, pattern_code, created_at
             FROM staff_users
             WHERE is_active = 1 AND id = ? AND ${col} = ?
             LIMIT 1`
          )
          .get(userId, cleanCode)
      : db
          .prepare(
            `SELECT id, email, name, role, is_active, pin_code, pattern_code, created_at
             FROM staff_users
             WHERE is_active = 1 AND ${col} = ?
             LIMIT 1`
          )
          .get(cleanCode)) as Omit<StaffRow, 'password_hash'> | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid PIN or Pattern' });
      return;
    }

    const user: StaffUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      pinCode: row.pin_code || '1234',
      patternCode: row.pattern_code || '1-2-3-6',
      createdAt: row.created_at,
    };
    const token = signToken({ sub: row.id, email: row.email, name: row.name, role: row.role });
    logStaffActivity(db, user, 'MOBILE_UNLOCK', 'MOBILE', `Unlocked via ${mode === 'PATTERN' ? 'Pattern' : 'PIN'}`);
    res.json({ token, user });
  });

  router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const source = (req.body as { source?: 'WEB' | 'MOBILE' })?.source === 'MOBILE' ? 'MOBILE' : 'WEB';
    if (req.user) {
      logStaffActivity(
        db,
        { id: req.user.sub, name: req.user.name, role: req.user.role },
        'LOGOUT',
        source,
        'Signed out'
      );
    }
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const row = db
      .prepare('SELECT id, email, name, role, created_at FROM staff_users WHERE id = ?')
      .get(req.user!.sub) as Omit<StaffRow, 'password_hash'> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Staff user not found' });
      return;
    }

    res.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        createdAt: row.created_at,
      },
    });
  });

  return router;
}
