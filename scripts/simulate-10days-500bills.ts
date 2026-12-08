import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { RestaurantApiClient, type PaymentMethod } from '@amazon-model/shared';
import { createApp } from '../apps/api/src/app.js';
import { initDatabase } from '../apps/api/src/db.js';

const DAYS = 10;
const BILLS_PER_DAY = 500;
const SIM_DB_PATH =
  process.env.SIM_DB_PATH ||
  path.resolve(process.cwd(), '.sim-data', 'sim-10days-5000bills.db');

async function main() {
  const startedAt = Date.now();
  fs.mkdirSync(path.dirname(SIM_DB_PATH), { recursive: true });
  if (fs.existsSync(SIM_DB_PATH)) {
    fs.unlinkSync(SIM_DB_PATH);
  }
  process.env.DB_PATH = SIM_DB_PATH;
  process.env.BACKUP_DIR = path.join(path.dirname(SIM_DB_PATH), 'backups');

  const db = initDatabase(SIM_DB_PATH);

  const tables = db.prepare('SELECT id, table_number FROM dining_tables WHERE is_active = 1').all() as Array<{
    id: string;
    table_number: string;
  }>;
  const menuItems = db
    .prepare('SELECT id, name, name_ta, price_cents, tax_rate_bps FROM menu_items WHERE is_available = 1')
    .all() as Array<{ id: string; name: string; name_ta: string; price_cents: number; tax_rate_bps: number }>;
  const staff = db.prepare("SELECT id, name, role FROM staff_users WHERE is_active = 1").all() as Array<{
    id: string;
    name: string;
    role: string;
  }>;

  assert.ok(tables.length > 0, 'Need active tables');
  assert.ok(menuItems.length > 0, 'Need menu items');
  assert.ok(staff.length > 0, 'Need staff users');

  const payMethods: PaymentMethod[] = ['UPI', 'CASH', 'CARD', 'ONLINE'];
  const expCategories = ['Groceries & Vegetables', 'Meat & Seafood', 'Gas & Fuel', 'Milk & Dairy'];

  console.log(`[SIM] Generating ${DAYS} days x ${BILLS_PER_DAY} bills/day = ${DAYS * BILLS_PER_DAY} bills in ${SIM_DB_PATH}...`);
  const simInsertStart = Date.now();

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
     VALUES (?, ?, ?, ?, ?, 'Simulation expense', ?, 'Administrator', ?)`
  );

  const now = new Date();
  let totalExpectedDishes = 0;
  let totalExpectedRevenueCents = 0;
  let globalBillSeq = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    for (let dayOffset = DAYS - 1; dayOffset >= 0; dayOffset--) {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() - dayOffset);
      const ymd = d.toISOString().slice(0, 10);
      const yy = ymd.slice(2, 4);
      const mm = ymd.slice(5, 7);
      const dd = ymd.slice(8, 10);

      for (let b = 1; b <= BILLS_PER_DAY; b++) {
        globalBillSeq += 1;
        const orderId = `sim_ord_${dayOffset}_${b}`;
        const billNumber = `BP${yy}${mm}${dd}-${String(globalBillSeq).padStart(6, '0')}`;
        const orderType = b % 5 === 0 ? 'TAKEAWAY' : b % 12 === 0 ? 'DELIVERY' : 'DINE_IN';
        const tokenNumber = orderType === 'TAKEAWAY' ? `TK-${String(b).padStart(4, '0')}` : null;
        const table = orderType === 'DINE_IN' ? tables[(b + dayOffset) % tables.length] : null;
        const staffMember = staff[(b + dayOffset) % staff.length];

        const hour = 8 + (b % 14);
        const min = b % 60;
        const ts = `${ymd}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:15.000Z`;

        const itemCount = 1 + (b % 3); // 1 to 3 distinct dishes per bill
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
          totalExpectedDishes += qty;
          const lineSub = mi.price_cents * qty;
          subtotal += lineSub;
          tax += Math.round((lineSub * mi.tax_rate_bps) / 10000);
          pendingItems.push({
            id: `sim_oi_${dayOffset}_${b}_${k}`,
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
        totalExpectedRevenueCents += total;

        insOrder.run(
          orderId,
          billNumber,
          tokenNumber,
          table?.id || null,
          orderType,
          subtotal,
          tax,
          pkg,
          total,
          staffMember.id,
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
        insPay.run(`sim_pay_${orderId}`, orderId, method, total, `${method}-SIM-${globalBillSeq}`, ts);
      }

      // 2 daily expenses per day
      for (let e = 0; e < 2; e++) {
        const cat = expCategories[(dayOffset + e) % expCategories.length];
        insExp.run(
          `sim_exp_${dayOffset}_${e}`,
          `${cat} Day ${DAYS - dayOffset}`,
          cat,
          150000 + e * 50000,
          e === 0 ? 'CASH' : 'UPI',
          ymd,
          `${ymd}T09:00:00.000Z`
        );
      }
    }

    const latestYy = now.toISOString().slice(2, 4);
    db.prepare(
      `INSERT INTO bill_counters (counter_key, last_seq) VALUES (?, ?)
       ON CONFLICT(counter_key) DO UPDATE SET last_seq = excluded.last_seq`
    ).run(`BILL-${latestYy}`, globalBillSeq);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  console.log(`[SIM] Inserted 5,000 bills (${totalExpectedDishes} dishes) in ${Date.now() - simInsertStart}ms`);

  // Start real Express server and validate Reports, Audit Bills, Backup, Diagnosis, Restore
  const app = createApp(db);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    let token: string | null = null;
    const client = new RestaurantApiClient({ baseUrl, getToken: () => token });
    const auth = await client.login({ email: 'admin', password: 'Admin@123' });
    token = auth.token;

    const repStart = Date.now();
    const { report } = await client.getDailyReport({ range: '30d' });
    const repMs = Date.now() - repStart;

    assert.equal(report.paidBillsCount, DAYS * BILLS_PER_DAY);
    assert.equal(report.totalDishesSold, totalExpectedDishes);
    assert.equal(report.netRevenueCents, totalExpectedRevenueCents);
    assert.equal(report.dailyTrend.length, DAYS);
    assert.ok(report.topSellingDish);
    assert.ok(report.topStaff);
    console.log(
      `[SIM] Reports 30d validated in ${repMs}ms: bills=${report.paidBillsCount}, dishes=${report.totalDishesSold}, revenue=₹${(
        report.netRevenueCents / 100
      ).toFixed(2)}, spend=₹${(report.totalSpendCents / 100).toFixed(2)}, topDish=${report.topSellingDish?.itemName} (${
        report.topSellingDish?.quantity
      }x), topStaff=${report.topStaff?.staffName}`
    );

    const auditStart = Date.now();
    const audit = await client.getAuditBills({ range: '30d' });
    const auditMs = Date.now() - auditStart;
    assert.equal(audit.bills.length, DAYS * BILLS_PER_DAY);
    console.log(`[SIM] Audit Bills 30d validated in ${auditMs}ms: returned ${audit.bills.length} hydrated bills`);

    // Create live HTTP order on top of 5,000 bills to verify CR/BP serial continues at 5001
    const { order: liveOrd } = await client.createOrder({ tableId: tables[0].id, orderType: 'DINE_IN' });
    assert.match(liveOrd.billNumber, /-005001$/);
    console.log(`[SIM] Next live bill number after 5,000 bills: ${liveOrd.billNumber}`);
    await client.cancelOrder(liveOrd.id, 'Sim test cleanup');

    // Backup, Self-Diagnosis & Restore Validation
    const bakStart = Date.now();
    const { backup } = await client.createBackup('DB');
    const bakMs = Date.now() - bakStart;
    assert.ok(backup.sizeBytes > 0);
    console.log(`[SIM] Database backup created in ${bakMs}ms: ${backup.fileName} (${backup.sizeBytes} bytes)`);

    const { report: diag } = await client.runSystemDiagnosis();
    assert.equal(diag.overallStatus, 'HEALTHY');
    console.log(`[SIM] Self-Diagnosis: ${diag.overallStatus} (${diag.summary})`);

    // Add post-backup expense, then restore and verify rollback + 5,000 bills intact
    const { expense: tempExp } = await client.createExpense({
      title: 'Post-Backup Test Expense',
      category: 'Misc',
      amountCents: 99900,
      paymentMethod: 'CASH',
    });
    const resStart = Date.now();
    const restoreRes = await client.restoreBackup(backup.id);
    const resMs = Date.now() - resStart;
    assert.equal(restoreRes.restored, true);

    const { report: postRestoreRep } = await client.getDailyReport({ range: '30d' });
    assert.equal(postRestoreRep.paidBillsCount, DAYS * BILLS_PER_DAY);
    assert.equal(postRestoreRep.expenses.some((e) => e.id === tempExp.id), false);
    console.log(
      `[SIM] Safe Restore validated in ${resMs}ms: 5,000 bills intact, post-backup expense rolled back, safetyBackup=${restoreRes.safetyBackupId}`
    );

    const dbSizeBytes = fs.statSync(SIM_DB_PATH).size;
    console.log(
      `[SIM] ALL PASSED in ${Date.now() - startedAt}ms | Saved DB: ${SIM_DB_PATH} (${(
        dbSizeBytes /
        (1024 * 1024)
      ).toFixed(2)} MB)`
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    db.close();
  }
}

main().catch((err) => {
  console.error('[SIM] FAILED:', err);
  process.exit(1);
});
