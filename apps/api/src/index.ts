import path from 'node:path';
import { createApp } from './app.js';
import { initDatabase } from './db.js';
import { startBackupScheduler } from './routes/system.js';

const PORT = Number(process.env.PORT || 4000);
const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'restaurant-billing.db');

const db = initDatabase(DB_PATH);
startBackupScheduler(db);
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`Restaurant Billing API listening on http://localhost:${PORT}`);
});
