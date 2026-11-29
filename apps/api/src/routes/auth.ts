import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type { StaffRole, StaffUser } from '@amazon-model/shared';
import { requireAuth, signToken, verifyPassword, type AuthenticatedRequest } from '../auth.js';

interface StaffRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: StaffRole;
  created_at: string;
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const row = db
      .prepare('SELECT id, email, password_hash, name, role, created_at FROM staff_users WHERE email = ?')
      .get(email.trim().toLowerCase()) as StaffRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid staff credentials' });
      return;
    }

    const user: StaffUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      createdAt: row.created_at,
    };
    const token = signToken({ sub: row.id, email: row.email, name: row.name, role: row.role });
    res.json({ token, user });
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
