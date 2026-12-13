import type { DatabaseSync } from 'node:sqlite';
import cors from 'cors';
import express, { type Express } from 'express';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createPosRouter } from './routes/pos.js';
import { createPreOrdersRouter } from './routes/preorders.js';
import { createStockRouter } from './routes/stock.js';

export function createApp(db: DatabaseSync): Express {
  const app = express();
  const rawOrigins = process.env.CORS_ORIGIN?.trim();
  if (rawOrigins && rawOrigins !== '*') {
    const allowedOrigins = new Set(
      rawOrigins
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    );
    app.use(
      cors({
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.has(origin)) {
            callback(null, true);
            return;
          }
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
      })
    );
  } else {
    app.use(cors());
  }
  app.use(express.json({ limit: '10mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: '@amazon-model/api (Restaurant Billing)' });
  });

  app.use('/auth', createAuthRouter(db));
  app.use('/admin', createAdminRouter(db));
  app.use('/stock', createStockRouter(db));
  app.use('/preorders', createPreOrdersRouter(db));
  app.use('/', createPosRouter(db));

  return app;
}
