import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  BillStatus,
  DailyExpenseRecord,
  DailyReport,
  DailyTrendPoint,
  DiningTable,
  DishSaleSummary,
  KotStatus,
  MenuCategory,
  MenuItem,
  OrderItem,
  OrderType,
  Payment,
  PaymentMethod,
  PrinterMode,
  RestaurantOrder,
  SeatAllocation,
  StaffAttendanceRecord,
  StaffPerformanceSummary,
  StaffRole,
  TableStatus,
} from '@amazon-model/shared';
import { requireAuth, type AuthenticatedRequest } from '../auth.js';
import { dispatchPrintJob, formatReceiptText } from '../printer.js';
import { normalizeQtyForStockUnit } from '../utils/units.js';

interface OrderRow {
  id: string;
  bill_number: string;
  token_number: string | null;
  table_id: string | null;
  table_number: string | null;
  order_type: OrderType;
  status: BillStatus;
  subtotal_cents: number;
  tax_cents: number;
  service_charge_cents: number;
  packaging_charge_cents: number;
  discount_cents: number;
  coupon_code: string | null;
  total_cents: number;
  customer_name: string | null;
  customer_phone: string | null;
  customer_gstin: string | null;
  cancel_reason: string | null;
  staff_id: string | null;
  staff_name: string | null;
  idempotency_key: string | null;
  created_at: string;
  kot_sent_at: string | null;
  preparing_at: string | null;
  served_at: string | null;
  billed_at: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  upi_alert_at?: string | null;
  guest_count?: number;
  seat_allocations?: string | null;
}

function parseSeatAllocations(raw?: string | null): SeatAllocation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getOrderTableIds(tableId: string | null, seatAllocationsRaw?: string | null): string[] {
  const ids = new Set<string>();
  if (tableId) ids.add(tableId);
  for (const alloc of parseSeatAllocations(seatAllocationsRaw)) {
    if (alloc.tableId) ids.add(alloc.tableId);
  }
  return Array.from(ids);
}

function refreshTableStatuses(db: DatabaseSync, tableIds: string[]) {
  if (tableIds.length === 0) return;
  const activeOrders = db
    .prepare("SELECT table_id, seat_allocations FROM orders WHERE status NOT IN ('PAID', 'CANCELLED')")
    .all() as Array<{ table_id: string | null; seat_allocations?: string | null }>;
  const occupiedSet = new Set<string>();
  for (const o of activeOrders) {
    for (const tid of getOrderTableIds(o.table_id, o.seat_allocations)) {
      occupiedSet.add(tid);
    }
  }
  const updateStmt = db.prepare('UPDATE dining_tables SET status = ? WHERE id = ?');
  for (const tid of new Set(tableIds)) {
    updateStmt.run((occupiedSet.has(tid) ? 'OCCUPIED' : 'AVAILABLE') satisfies TableStatus, tid);
  }
}

function hydrateOrder(db: DatabaseSync, orderId: string): RestaurantOrder | null {
  const row = db
    .prepare(
      `SELECT o.*, t.table_number, s.name as staff_name
       FROM orders o
       LEFT JOIN dining_tables t ON t.id = o.table_id
       LEFT JOIN staff_users s ON s.id = o.staff_id
       WHERE o.id = ?`
    )
    .get(orderId) as OrderRow | undefined;
  if (!row) return null;

  const itemRows = db
    .prepare(
      `SELECT oi.*, COALESCE(NULLIF(oi.item_name_ta, ''), m.name_ta, '') as resolved_name_ta,
              COALESCE(NULLIF(m.kitchen_station, ''), 'Main Kitchen') as kitchen_station
       FROM order_items oi
       LEFT JOIN menu_items m ON m.id = oi.menu_item_id
       WHERE oi.order_id = ?`
    )
    .all(orderId) as {
    id: string;
    order_id: string;
    menu_item_id: string;
    item_name: string;
    resolved_name_ta: string;
    kitchen_station: string;
    unit_price_cents: number;
    tax_rate_bps: number;
    quantity: number;
    notes: string;
    kot_sent: number;
    kot_status: KotStatus;
    preparing_at: string | null;
    served_at: string | null;
  }[];

  const items: OrderItem[] = itemRows.map((i) => ({
    id: i.id,
    orderId: i.order_id,
    menuItemId: i.menu_item_id,
    itemName: i.item_name,
    itemNameTa: i.resolved_name_ta || undefined,
    kitchenStation: i.kitchen_station || 'Main Kitchen',
    unitPriceCents: i.unit_price_cents,
    taxRateBps: i.tax_rate_bps,
    quantity: i.quantity,
    notes: i.notes,
    kotSent: Boolean(i.kot_sent),
    kotStatus: i.kot_status,
    preparingAt: i.preparing_at || null,
    servedAt: i.served_at || null,
  }));

  const paymentRows = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at ASC').all(orderId) as {
    id: string;
    order_id: string;
    method: PaymentMethod;
    amount_cents: number;
    reference: string;
    created_at: string;
  }[];

  const payments: Payment[] = paymentRows.map((p) => ({
    id: p.id,
    orderId: p.order_id,
    method: p.method,
    amountCents: p.amount_cents,
    reference: p.reference,
    createdAt: p.created_at,
  }));

  return {
    id: row.id,
    billNumber: row.bill_number,
    tokenNumber: row.token_number || null,
    tableId: row.table_id,
    tableNumber: row.table_number,
    orderType: row.order_type,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    taxCents: row.tax_cents,
    serviceChargeCents: row.service_charge_cents || 0,
    packagingChargeCents: row.packaging_charge_cents || 0,
    discountCents: row.discount_cents,
    couponCode: row.coupon_code,
    totalCents: row.total_cents,
    customerName: row.customer_name || null,
    guestCount: Number(row.guest_count || 0),
    seatAllocations: parseSeatAllocations(row.seat_allocations),
    customerPhone: row.customer_phone || null,
    customerGstin: row.customer_gstin || null,
    cancelReason: row.cancel_reason || null,
    staffId: row.staff_id,
    staffName: row.staff_name,
    idempotencyKey: row.idempotency_key,
    createdAt: row.created_at,
    kotSentAt: row.kot_sent_at || null,
    preparingAt: row.preparing_at || null,
    servedAt: row.served_at || null,
    billedAt: row.billed_at || null,
    paidAt: row.paid_at,
    deliveredAt: row.delivered_at || null,
    upiAlertAt: row.upi_alert_at || null,
    items,
    payments,
  };
}

function getRestaurantInitials(name?: string | null): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0].toUpperCase())
      .join('');
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase() || 'CR';
  }
  return 'CR';
}

function getBillingDateParts(date = new Date()): {
  yy: string;
  mm: string;
  dd: string;
  yymmdd: string;
  isoDate: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.TZ || 'Asia/Kolkata',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const yy = get('year');
  const mm = get('month');
  const dd = get('day');
  return { yy, mm, dd, yymmdd: `${yy}${mm}${dd}`, isoDate: `20${yy}-${mm}-${dd}` };
}

function nextAtomicCounter(db: DatabaseSync, counterKey: string, maxSeq?: number): number {
  if (typeof maxSeq === 'number') {
    const row = db
      .prepare(
        `INSERT INTO bill_counters (counter_key, last_seq) VALUES (?, 1)
         ON CONFLICT(counter_key) DO UPDATE SET last_seq = CASE WHEN last_seq >= ? THEN 1 ELSE last_seq + 1 END
         RETURNING last_seq`
      )
      .get(counterKey, maxSeq) as { last_seq: number };
    return row.last_seq;
  }
  const row = db
    .prepare(
      `INSERT INTO bill_counters (counter_key, last_seq) VALUES (?, 1)
       ON CONFLICT(counter_key) DO UPDATE SET last_seq = last_seq + 1
       RETURNING last_seq`
    )
    .get(counterKey) as { last_seq: number };
  return row.last_seq;
}

function recalculateOrderTotals(db: DatabaseSync, orderId: string): void {
  const items = db
    .prepare('SELECT unit_price_cents, tax_rate_bps, quantity FROM order_items WHERE order_id = ?')
    .all(orderId) as { unit_price_cents: number; tax_rate_bps: number; quantity: number }[];

  let subtotalCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const lineSub = item.unit_price_cents * item.quantity;
    subtotalCents += lineSub;
    taxCents += Math.round((lineSub * item.tax_rate_bps) / 10000);
  }

  const order = db.prepare('SELECT order_type, discount_cents, coupon_code FROM orders WHERE id = ?').get(orderId) as {
    order_type: OrderType;
    discount_cents: number;
    coupon_code: string | null;
  };

  const bs = db
    .prepare('SELECT service_charge_bps, takeaway_packaging_cents FROM bill_settings WHERE id = ?')
    .get('default') as { service_charge_bps: number; takeaway_packaging_cents: number } | undefined;

  const serviceChargeCents =
    order.order_type === 'DINE_IN' && bs?.service_charge_bps
      ? Math.round((subtotalCents * bs.service_charge_bps) / 10000)
      : 0;
  const packagingChargeCents =
    order.order_type === 'TAKEAWAY' && subtotalCents > 0 && bs?.takeaway_packaging_cents
      ? bs.takeaway_packaging_cents
      : 0;

  let discount = order.discount_cents;
  if (order.coupon_code) {
    const c = db
      .prepare('SELECT discount_type, value FROM coupons WHERE code = ? AND is_enabled = 1')
      .get(order.coupon_code) as { discount_type: 'PERCENT' | 'FLAT'; value: number } | undefined;
    if (c) {
      discount = c.discount_type === 'PERCENT' ? Math.round((subtotalCents * c.value) / 100) : c.value;
    }
  }

  const grossPlusCharges = subtotalCents + taxCents + serviceChargeCents + packagingChargeCents;
  discount = Math.min(discount, grossPlusCharges);
  const totalCents = Math.max(0, grossPlusCharges - discount);

  db.prepare(
    `UPDATE orders
     SET subtotal_cents = ?, tax_cents = ?, service_charge_cents = ?, packaging_charge_cents = ?,
         discount_cents = ?, total_cents = ?
     WHERE id = ?`
  ).run(subtotalCents, taxCents, serviceChargeCents, packagingChargeCents, discount, totalCents, orderId);
}

export function createPosRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/tables', (req, res) => {
    const includeAll = req.query.all === '1';
    const where = includeAll ? '' : 'WHERE t.is_active = 1';
    const rows = db
      .prepare(
        `SELECT t.id, t.table_number as tableNumber, t.zone, t.capacity, t.status, t.is_active as isActive,
                (SELECT o.id FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('PAID', 'CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as activeOrderId
         FROM dining_tables t
         ${where}
         ORDER BY t.table_number ASC`
      )
      .all() as (Omit<DiningTable, 'isActive'> & { isActive: number })[];
    rows.sort((a, b) =>
      a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true, sensitivity: 'base' })
    );
    res.json({
      tables: rows.map((t) => ({ ...t, isActive: Boolean(t.isActive) })),
    });
  });

  router.post('/tables/:id/release', (req, res) => {
    const tableId = String(req.params.id);
    const existing = db
      .prepare('SELECT id, table_number as tableNumber, zone, capacity, status, is_active as isActive FROM dining_tables WHERE id = ?')
      .get(tableId) as (Omit<DiningTable, 'isActive'> & { isActive: number }) | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }

    db.prepare(
      "UPDATE orders SET status = 'CANCELLED', cancel_reason = COALESCE(cancel_reason, 'Table released to available') WHERE table_id = ? AND status NOT IN ('PAID', 'CANCELLED')"
    ).run(tableId);
    db.prepare('UPDATE dining_tables SET status = ? WHERE id = ?').run('AVAILABLE' satisfies TableStatus, tableId);

    const updated = db
      .prepare('SELECT id, table_number as tableNumber, zone, capacity, status, is_active as isActive FROM dining_tables WHERE id = ?')
      .get(tableId) as Omit<DiningTable, 'isActive'> & { isActive: number };
    res.json({ table: { ...updated, isActive: Boolean(updated.isActive), activeOrderId: null } });
  });

  router.get('/menu', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const categories = db
      .prepare('SELECT id, name, slug, sort_order as sortOrder FROM menu_categories ORDER BY sort_order ASC')
      .all() as unknown as MenuCategory[];

    const conditions: string[] = [];
    const params: string[] = [];
    if (q) {
      conditions.push('(m.name LIKE ? OR m.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (category) {
      conditions.push('c.slug = ?');
      params.push(category);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT m.*, c.name as category_name, c.slug as category_slug
         FROM menu_items m
         JOIN menu_categories c ON c.id = m.category_id
         ${where}
         ORDER BY c.sort_order ASC, m.name ASC`
      )
      .all(...params) as {
      id: string;
      category_id: string;
      category_name: string;
      category_slug: string;
      name: string;
      name_ta: string;
      kitchen_station: string;
      description: string;
      image_url: string;
      price_cents: number;
      tax_rate_bps: number;
      is_veg: number;
      is_available: number;
      modifiers_json: string;
    }[];

    const items: MenuItem[] = rows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      categoryName: r.category_name,
      categorySlug: r.category_slug,
      name: r.name,
      nameTa: r.name_ta || undefined,
      kitchenStation: r.kitchen_station || 'Main Kitchen',
      description: r.description,
      imageUrl: r.image_url,
      priceCents: r.price_cents,
      taxRateBps: r.tax_rate_bps,
      isVeg: Boolean(r.is_veg),
      isAvailable: Boolean(r.is_available),
      modifiers: JSON.parse(r.modifiers_json) as string[],
    }));

    res.json({ categories, items });
  });

  router.patch('/menu/:id/availability', (req, res) => {
    const { isAvailable } = req.body as { isAvailable?: boolean };
    const id = String(req.params.id);
    const result = db
      .prepare('UPDATE menu_items SET is_available = ? WHERE id = ?')
      .run(isAvailable ? 1 : 0, id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }
    const row = db
      .prepare(
        `SELECT m.*, c.name as category_name, c.slug as category_slug
         FROM menu_items m JOIN menu_categories c ON c.id = m.category_id WHERE m.id = ?`
      )
      .get(id) as {
      id: string;
      category_id: string;
      category_name: string;
      category_slug: string;
      name: string;
      description: string;
      image_url: string;
      price_cents: number;
      tax_rate_bps: number;
      is_veg: number;
      is_available: number;
      modifiers_json: string;
    };
    res.json({
      item: {
        id: row.id,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categorySlug: row.category_slug,
        name: row.name,
        description: row.description,
        imageUrl: row.image_url,
        priceCents: row.price_cents,
        taxRateBps: row.tax_rate_bps,
        isVeg: Boolean(row.is_veg),
        isAvailable: Boolean(row.is_available),
        modifiers: JSON.parse(row.modifiers_json) as string[],
      },
    });
  });

  router.get('/orders', (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const rows = status
      ? (db
          .prepare('SELECT id FROM orders WHERE status = ? ORDER BY created_at DESC')
          .all(status) as { id: string }[])
      : (db.prepare('SELECT id FROM orders ORDER BY created_at DESC LIMIT 50').all() as { id: string }[]);

    const orders = rows.map((r) => hydrateOrder(db, r.id)).filter(Boolean) as RestaurantOrder[];
    res.json({ orders });
  });

  router.get('/orders/:id', (req, res) => {
    const order = hydrateOrder(db, String(req.params.id));
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json({ order });
  });

  router.post('/orders', (req: AuthenticatedRequest, res) => {
    const { tableId, orderType, guestCount, customerName, newSeatGroup, seatAllocations } = req.body as {
      tableId?: string | null;
      orderType?: OrderType;
      guestCount?: number;
      customerName?: string;
      newSeatGroup?: boolean;
      seatAllocations?: Array<{ tableId: string; seats: number }>;
    };
    const normalizedAllocations: SeatAllocation[] = [];
    if (Array.isArray(seatAllocations)) {
      for (const item of seatAllocations) {
        const seats = Math.max(0, Math.round(Number(item?.seats || 0)));
        if (!item?.tableId || seats <= 0) continue;
        const tbl = db.prepare('SELECT id, table_number FROM dining_tables WHERE id = ?').get(item.tableId) as
          | { id: string; table_number: string }
          | undefined;
        if (tbl) {
          normalizedAllocations.push({ tableId: tbl.id, tableNumber: tbl.table_number, seats });
        }
      }
    }

    const primaryTableId = normalizedAllocations[0]?.tableId || tableId || null;
    const type: OrderType = orderType || (primaryTableId ? 'DINE_IN' : 'TAKEAWAY');

    if (type === 'DINE_IN' && !primaryTableId) {
      res.status(400).json({ error: 'tableId or seatAllocations is required for DINE_IN orders' });
      return;
    }

    let resolvedCustomerName = (customerName || '').trim();
    const resolvedGuestCount =
      normalizedAllocations.length > 0
        ? normalizedAllocations.reduce((sum, a) => sum + a.seats, 0)
        : Math.max(0, Math.round(Number(guestCount || 0)));

    if (primaryTableId) {
      const existingActiveRows = db
        .prepare("SELECT id, table_id, seat_allocations FROM orders WHERE status NOT IN ('PAID', 'CANCELLED') ORDER BY created_at ASC")
        .all() as Array<{ id: string; table_id: string | null; seat_allocations?: string | null }>;
      const matchingTableOrders = existingActiveRows.filter((o) =>
        getOrderTableIds(o.table_id, o.seat_allocations).includes(primaryTableId)
      );

      if (matchingTableOrders.length > 0 && !newSeatGroup && resolvedGuestCount <= 0 && normalizedAllocations.length === 0) {
        res.status(200).json({ order: hydrateOrder(db, matchingTableOrders[0].id) });
        return;
      }
      if (!resolvedCustomerName) {
        if (normalizedAllocations.length > 1) {
          const summary = normalizedAllocations.map((a) => `${a.tableNumber}×${a.seats}`).join(' + ');
          resolvedCustomerName = `Group (${resolvedGuestCount} Seats: ${summary})`;
        } else {
          const custNum = matchingTableOrders.length + 1;
          resolvedCustomerName =
            resolvedGuestCount > 0 ? `Customer ${custNum} (${resolvedGuestCount} Seats)` : `Customer ${custNum}`;
        }
      }
      const tablesToOccupy =
        normalizedAllocations.length > 0 ? normalizedAllocations.map((a) => a.tableId) : [primaryTableId];
      const occupyStmt = db.prepare('UPDATE dining_tables SET status = ? WHERE id = ?');
      for (const tid of new Set(tablesToOccupy)) {
        occupyStmt.run('OCCUPIED' satisfies TableStatus, tid);
      }
    }

    const id = `ord_${crypto.randomUUID()}`;
    const bsRow = db
      .prepare('SELECT restaurant_name FROM bill_settings WHERE id = ?')
      .get('default') as { restaurant_name?: string } | undefined;
    const prefix = getRestaurantInitials(bsRow?.restaurant_name);
    const { yy, yymmdd, isoDate } = getBillingDateParts();
    const billSeq = nextAtomicCounter(db, `BILL-${yy}`);
    const billNumber = `${prefix}${yymmdd}-${String(billSeq).padStart(6, '0')}`;

    let tokenNumber: string | null = null;
    if (type === 'TAKEAWAY') {
      const tkSeq = nextAtomicCounter(db, `TK-${isoDate}`, 9999);
      tokenNumber = `TK-${String(tkSeq).padStart(4, '0')}`;
    }
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO orders (id, bill_number, token_number, table_id, order_type, status, customer_name, guest_count, seat_allocations, staff_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
    ).run(
      id,
      billNumber,
      tokenNumber,
      primaryTableId,
      type,
      resolvedCustomerName,
      resolvedGuestCount,
      normalizedAllocations.length > 0 ? JSON.stringify(normalizedAllocations) : null,
      req.user?.sub || null,
      now
    );

    res.status(201).json({ order: hydrateOrder(db, id) });
  });

  router.post('/orders/:id/items', (req, res) => {
    const orderId = String(req.params.id);
    const { menuItemId, quantity, notes } = req.body as {
      menuItemId?: string;
      quantity?: number;
      notes?: string;
    };
    const qty = Math.max(1, Math.round(Number(quantity || 1)));

    const order = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; status: BillStatus }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.status === 'PAID' || order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cannot modify a closed order' });
      return;
    }

    const menuItem = db
      .prepare('SELECT id, name, name_ta, price_cents, tax_rate_bps, is_available FROM menu_items WHERE id = ?')
      .get(menuItemId || '') as
      | { id: string; name: string; name_ta: string; price_cents: number; tax_rate_bps: number; is_available: number }
      | undefined;

    if (!menuItem) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }
    if (!menuItem.is_available) {
      res.status(400).json({ error: `${menuItem.name} is currently unavailable (86'd)` });
      return;
    }

    const noteText = (notes || '').trim();
    const existingItem = db
      .prepare(
        'SELECT id, quantity FROM order_items WHERE order_id = ? AND menu_item_id = ? AND notes = ? AND kot_sent = 0'
      )
      .get(orderId, menuItem.id, noteText) as { id: string; quantity: number } | undefined;

    if (existingItem) {
      db.prepare('UPDATE order_items SET quantity = ? WHERE id = ?').run(existingItem.quantity + qty, existingItem.id);
    } else {
      db.prepare(
        `INSERT INTO order_items (id, order_id, menu_item_id, item_name, item_name_ta, unit_price_cents, tax_rate_bps, quantity, notes, kot_sent, kot_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'NEW')`
      ).run(
        `oi_${crypto.randomUUID()}`,
        orderId,
        menuItem.id,
        menuItem.name,
        menuItem.name_ta || '',
        menuItem.price_cents,
        menuItem.tax_rate_bps,
        qty,
        noteText
      );
    }

    recalculateOrderTotals(db, orderId);
    res.status(201).json({ order: hydrateOrder(db, orderId) });
  });

  router.patch('/orders/:id/items/:itemId', (req, res) => {
    const orderId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const qty = Math.round(Number((req.body as { quantity?: number }).quantity));

    if (Number.isNaN(qty) || qty < 0) {
      res.status(400).json({ error: 'Valid quantity required' });
      return;
    }

    if (qty === 0) {
      db.prepare('DELETE FROM order_items WHERE id = ? AND order_id = ?').run(itemId, orderId);
    } else {
      db.prepare('UPDATE order_items SET quantity = ? WHERE id = ? AND order_id = ?').run(qty, itemId, orderId);
    }

    recalculateOrderTotals(db, orderId);
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.patch('/orders/:id/discount', (req, res) => {
    const orderId = String(req.params.id);
    const { couponCode, discountCents } = req.body as { couponCode?: string; discountCents?: number };

    if (couponCode !== undefined) {
      const code = couponCode.trim().toUpperCase();
      if (code === '') {
        db.prepare('UPDATE orders SET coupon_code = NULL, discount_cents = 0 WHERE id = ?').run(orderId);
      } else {
        const coupon = db
          .prepare('SELECT id FROM coupons WHERE code = ? AND is_enabled = 1')
          .get(code) as { id: string } | undefined;
        if (!coupon) {
          res.status(400).json({ error: `Coupon "${code}" is invalid or disabled by admin.` });
          return;
        }
        db.prepare('UPDATE orders SET coupon_code = ? WHERE id = ?').run(code, orderId);
      }
    } else {
      const cents = Math.max(0, Math.round(Number(discountCents || 0)));
      db.prepare('UPDATE orders SET coupon_code = NULL, discount_cents = ? WHERE id = ?').run(cents, orderId);
    }

    recalculateOrderTotals(db, orderId);
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/kot', (req, res) => {
    const orderId = String(req.params.id);
    const ord = db.prepare('SELECT order_type, paid_at FROM orders WHERE id = ?').get(orderId) as
      | { order_type: OrderType; paid_at: string | null }
      | undefined;

    if (ord?.order_type === 'TAKEAWAY' && !ord.paid_at) {
      res.status(400).json({
        error: 'Takeaway orders must be sent to Biller and PAID before moving to Kitchen.',
      });
      return;
    }

    const resUpdate = db
      .prepare('UPDATE order_items SET kot_sent = 1, kot_status = ? WHERE order_id = ? AND kot_sent = 0')
      .run('NEW' satisfies KotStatus, orderId);

    if (resUpdate.changes > 0) {
      const now = new Date().toISOString();
      if (ord?.order_type === 'TAKEAWAY') {
        db.prepare(
          `UPDATE orders
           SET status = CASE WHEN status = 'PAID' THEN 'PAID' ELSE 'KOT_SENT' END,
               kot_sent_at = ?,
               billed_at = COALESCE(billed_at, ?),
               preparing_at = NULL,
               served_at = NULL
           WHERE id = ?`
        ).run(now, now, orderId);
      } else {
        db.prepare(
          `UPDATE orders
           SET status = 'KOT_SENT',
               kot_sent_at = ?,
               preparing_at = NULL,
               served_at = NULL
           WHERE id = ? AND status IN ('OPEN', 'SERVED', 'READY', 'PREPARING')`
        ).run(now, orderId);
      }
    }

    res.json({ order: hydrateOrder(db, orderId), firedCount: Number(resUpdate.changes) });
  });

  router.patch('/orders/:id/kot-status', (req, res) => {
    const orderId = String(req.params.id);
    const { kotStatus } = req.body as { kotStatus?: KotStatus };
    if (!kotStatus || !['NEW', 'PREPARING', 'READY', 'SERVED'].includes(kotStatus)) {
      res.status(400).json({ error: 'Invalid kotStatus' });
      return;
    }

    const cur = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId) as
      | { status: BillStatus }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    // Strict forward-only KDS transitions: KOT_SENT -> PREPARING -> READY -> SERVED
    if (cur.status === 'SERVED' || cur.status === 'BILLED' || cur.status === 'PAID') {
      res.status(400).json({ error: 'Order is already SERVED/completed and cannot be moved back in KDS' });
      return;
    }

    const validNext: Record<string, KotStatus> = {
      KOT_SENT: 'PREPARING',
      PREPARING: 'READY',
      READY: 'SERVED',
    };
    const expected = validNext[cur.status];
    if (expected && kotStatus !== expected) {
      res.status(400).json({
        error: `Invalid KDS step: from ${cur.status}, next step must be ${expected}`,
      });
      return;
    }

    const ordCheck = db.prepare('SELECT order_type, paid_at FROM orders WHERE id = ?').get(orderId) as
      | { order_type: OrderType; paid_at: string | null }
      | undefined;
    if (ordCheck?.order_type === 'TAKEAWAY' && kotStatus === 'SERVED' && !ordCheck.paid_at) {
      res.status(400).json({ error: 'Takeaway order must be PAID at Biller before marking SERVED!' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      "UPDATE order_items SET kot_status = ? WHERE order_id = ? AND kot_sent = 1 AND kot_status != 'SERVED'"
    ).run(kotStatus, orderId);

    if (kotStatus === 'PREPARING') {
      db.prepare(
        "UPDATE orders SET status = 'PREPARING', preparing_at = COALESCE(preparing_at, ?) WHERE id = ?"
      ).run(now, orderId);
    } else if (kotStatus === 'READY') {
      db.prepare("UPDATE orders SET status = 'READY' WHERE id = ?").run(orderId);
    } else if (kotStatus === 'SERVED') {
      db.prepare(
        "UPDATE orders SET status = 'SERVED', served_at = COALESCE(served_at, ?) WHERE id = ?"
      ).run(now, orderId);
    }

    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.patch('/orders/:id/items/:itemId/kot-status', (req, res) => {
    const orderId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const { kotStatus } = req.body as { kotStatus?: KotStatus };
    if (!kotStatus || !['PREPARING', 'READY', 'SERVED'].includes(kotStatus)) {
      res.status(400).json({ error: 'Invalid kotStatus (must be PREPARING, READY, or SERVED)' });
      return;
    }

    const item = db
      .prepare('SELECT id, kot_status, kot_sent FROM order_items WHERE id = ? AND order_id = ?')
      .get(itemId, orderId) as { id: string; kot_status: KotStatus; kot_sent: number } | undefined;

    if (!item || !item.kot_sent) {
      res.status(404).json({ error: 'Sent kitchen item not found' });
      return;
    }

    if (item.kot_status === 'SERVED') {
      res.status(400).json({ error: 'Dish is already SERVED and locked in KDS' });
      return;
    }

    const validNext: Record<string, KotStatus> = {
      NEW: 'PREPARING',
      PREPARING: 'READY',
      READY: 'SERVED',
    };
    if (kotStatus !== validNext[item.kot_status]) {
      res.status(400).json({
        error: `Invalid step: from ${item.kot_status}, next step must be ${validNext[item.kot_status]}`,
      });
      return;
    }

    const ordCheck = db.prepare('SELECT order_type, paid_at FROM orders WHERE id = ?').get(orderId) as
      | { order_type: OrderType; paid_at: string | null }
      | undefined;
    if (ordCheck?.order_type === 'TAKEAWAY' && kotStatus === 'SERVED' && !ordCheck.paid_at) {
      res.status(400).json({ error: 'Takeaway order must be PAID at Biller before marking SERVED!' });
      return;
    }

    const now = new Date().toISOString();
    if (kotStatus === 'PREPARING') {
      db.prepare('UPDATE order_items SET kot_status = ?, preparing_at = COALESCE(preparing_at, ?) WHERE id = ?').run(
        kotStatus,
        now,
        itemId
      );
    } else if (kotStatus === 'SERVED') {
      db.prepare('UPDATE order_items SET kot_status = ?, served_at = COALESCE(served_at, ?) WHERE id = ?').run(
        kotStatus,
        now,
        itemId
      );
    } else {
      db.prepare('UPDATE order_items SET kot_status = ? WHERE id = ?').run(kotStatus, itemId);
    }

    // Sync parent order status from all sent items
    const allSent = db
      .prepare('SELECT kot_status FROM order_items WHERE order_id = ? AND kot_sent = 1')
      .all(orderId) as { kot_status: KotStatus }[];

    if (allSent.length > 0) {
      const allServed = allSent.every((i) => i.kot_status === 'SERVED');
      const anyReady = allSent.some((i) => i.kot_status === 'READY');
      const anyPreparing = allSent.some((i) => i.kot_status === 'PREPARING');

      if (allServed) {
        db.prepare(
          "UPDATE orders SET status = 'SERVED', served_at = COALESCE(served_at, ?) WHERE id = ? AND status NOT IN ('BILLED', 'PAID')"
        ).run(now, orderId);
      } else if (anyPreparing) {
        db.prepare(
          "UPDATE orders SET status = 'PREPARING', preparing_at = COALESCE(preparing_at, ?) WHERE id = ? AND status NOT IN ('BILLED', 'PAID')"
        ).run(now, orderId);
      } else if (anyReady) {
        db.prepare(
          "UPDATE orders SET status = 'READY' WHERE id = ? AND status NOT IN ('BILLED', 'PAID')"
        ).run(orderId);
      }
    }

    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/send-to-biller', (req, res) => {
    const orderId = String(req.params.id);
    const existing = db.prepare('SELECT id, table_id, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; table_id: string | null; status: BillStatus }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (existing.status === 'PAID') {
      res.status(400).json({ error: 'Order is already paid' });
      return;
    }

    db.prepare('UPDATE orders SET status = ?, billed_at = COALESCE(billed_at, ?) WHERE id = ?').run(
      'BILLED' satisfies BillStatus,
      new Date().toISOString(),
      orderId
    );
    if (existing.table_id) {
      db.prepare('UPDATE dining_tables SET status = ? WHERE id = ?').run(
        'BILLED' satisfies TableStatus,
        existing.table_id
      );
    }

    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/deliver', (req, res) => {
    const orderId = String(req.params.id);
    const order = db.prepare('SELECT id, order_type, paid_at FROM orders WHERE id = ?').get(orderId) as
      | { id: string; order_type: string; paid_at: string | null }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.order_type === 'TAKEAWAY' && !order.paid_at) {
      res.status(400).json({ error: 'Order must be paid before delivery counter handover' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      "UPDATE order_items SET kot_status = 'SERVED', served_at = COALESCE(served_at, ?) WHERE order_id = ? AND kot_sent = 1 AND kot_status = 'READY'"
    ).run(now, orderId);
    const pendingRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM order_items WHERE order_id = ? AND kot_sent = 1 AND kot_status IN ('NEW', 'PREPARING')"
      )
      .get(orderId) as { cnt: number };
    if (pendingRow.cnt === 0) {
      db.prepare('UPDATE orders SET delivered_at = COALESCE(delivered_at, ?) WHERE id = ?').run(
        now,
        orderId
      );
    }
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/transfer', (req, res) => {
    const orderId = String(req.params.id);
    const { targetTableId } = req.body as { targetTableId?: string };
    if (!targetTableId) {
      res.status(400).json({ error: 'targetTableId is required' });
      return;
    }

    const order = db.prepare('SELECT id, table_id, seat_allocations, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; table_id: string | null; seat_allocations?: string | null; status: BillStatus }
      | undefined;
    if (!order || order.status === 'PAID' || order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Active order not found' });
      return;
    }

    const target = db.prepare('SELECT id, status FROM dining_tables WHERE id = ? AND is_active = 1').get(targetTableId) as
      | { id: string; status: TableStatus }
      | undefined;
    if (!target || target.status !== 'AVAILABLE') {
      res.status(400).json({ error: 'Target table must be available' });
      return;
    }

    db.prepare('UPDATE orders SET table_id = ?, seat_allocations = NULL, order_type = ? WHERE id = ?').run(
      targetTableId,
      'DINE_IN',
      orderId
    );
    refreshTableStatuses(db, getOrderTableIds(order.table_id, order.seat_allocations));
    const nextTableStatus: TableStatus = order.status === 'BILLED' ? 'BILLED' : 'OCCUPIED';
    db.prepare('UPDATE dining_tables SET status = ? WHERE id = ?').run(nextTableStatus, targetTableId);

    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/cancel', (req, res) => {
    const orderId = String(req.params.id);
    const { reason } = req.body as { reason?: string };
    const order = db.prepare('SELECT id, table_id, seat_allocations, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; table_id: string | null; seat_allocations?: string | null; status: BillStatus }
      | undefined;
    if (!order || order.status === 'PAID') {
      res.status(400).json({ error: 'Cannot cancel a paid or missing order' });
      return;
    }

    db.prepare('UPDATE orders SET status = ?, cancel_reason = ? WHERE id = ?').run(
      'CANCELLED' satisfies BillStatus,
      (reason || 'Cancelled by staff').trim(),
      orderId
    );
    refreshTableStatuses(db, getOrderTableIds(order.table_id, order.seat_allocations));
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.patch('/orders/:id/customer', (req, res) => {
    const orderId = String(req.params.id);
    const { customerName, customerPhone, customerGstin } = req.body as {
      customerName?: string;
      customerPhone?: string;
      customerGstin?: string;
    };
    db.prepare('UPDATE orders SET customer_name = ?, customer_phone = ?, customer_gstin = ? WHERE id = ?').run(
      customerName?.trim() || null,
      customerPhone?.trim() || null,
      customerGstin?.trim().toUpperCase() || null,
      orderId
    );
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/upi-alert', (req, res) => {
    const orderId = String(req.params.id);
    const existing = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; status: BillStatus }
      | undefined;
    if (!existing || existing.status === 'PAID' || existing.status === 'CANCELLED') {
      res.status(400).json({ error: 'Order not active for UPI payment alert' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE orders SET upi_alert_at = ? WHERE id = ?').run(now, orderId);
    res.json({ order: hydrateOrder(db, orderId) });
  });

  router.post('/orders/:id/settle', (req, res) => {
    const orderId = String(req.params.id);
    const { idempotencyKey, payments } = req.body as {
      idempotencyKey?: string;
      payments?: Array<{ method: PaymentMethod; amountCents: number; reference?: string }>;
    };

    if (!idempotencyKey?.trim() || !payments || payments.length === 0) {
      res.status(400).json({ error: 'idempotencyKey and at least one payment are required' });
      return;
    }

    const existing = db
      .prepare('SELECT id, order_type, status, idempotency_key, table_id, seat_allocations, total_cents FROM orders WHERE id = ?')
      .get(orderId) as
      | {
          id: string;
          order_type: OrderType;
          status: BillStatus;
          idempotency_key: string | null;
          table_id: string | null;
          seat_allocations?: string | null;
          total_cents: number;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    if (existing.status === 'PAID' && existing.idempotency_key === idempotencyKey.trim()) {
      res.status(200).json({ order: hydrateOrder(db, orderId) });
      return;
    }

    if (existing.status === 'PAID') {
      res.status(400).json({ error: 'Order is already paid' });
      return;
    }

    const paidSum = payments.reduce((sum, p) => sum + Math.round(p.amountCents), 0);
    if (paidSum < existing.total_cents) {
      res.status(400).json({ error: 'Payment total is less than bill total' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const now = new Date().toISOString();
      const insertPay = db.prepare(
        `INSERT INTO payments (id, order_id, method, amount_cents, reference, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const p of payments) {
        insertPay.run(
          `pay_${crypto.randomUUID()}`,
          orderId,
          p.method,
          Math.round(p.amountCents),
          p.reference || `${p.method}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
          now
        );
      }

      db.prepare('UPDATE orders SET status = ?, idempotency_key = ?, paid_at = ?, upi_alert_at = NULL WHERE id = ?').run(
        'PAID' satisfies BillStatus,
        idempotencyKey.trim(),
        now,
        orderId
      );

      // For Takeaway: once payment succeeds, automatically move order to Kitchen!
      if (existing.order_type === 'TAKEAWAY') {
        const sent = db
          .prepare("UPDATE order_items SET kot_sent = 1, kot_status = 'NEW' WHERE order_id = ? AND kot_sent = 0")
          .run(orderId);
        if (sent.changes > 0) {
          db.prepare('UPDATE orders SET kot_sent_at = COALESCE(kot_sent_at, ?) WHERE id = ?').run(
            now,
            orderId
          );
        }
      }

      refreshTableStatuses(db, getOrderTableIds(existing.table_id, existing.seat_allocations));

      // Auto-deduct mapped recipe ingredients (main dish + linked sub-dishes) from stock on sale
      const soldIngs = db
        .prepare(
          `SELECT mii.ingredient_id, oi.quantity, mii.qty_per_portion, i.unit
           FROM order_items oi
           JOIN menu_item_ingredients mii ON mii.menu_item_id = oi.menu_item_id
           JOIN ingredients i ON i.id = mii.ingredient_id
           WHERE oi.order_id = ?`
        )
        .all(orderId) as Array<{ ingredient_id: string; quantity: number; qty_per_portion: number; unit: string }>;

      const soldSubIngs = db
        .prepare(
          `SELECT sdi.ingredient_id, oi.quantity, misd.qty_per_main, sdi.qty_per_portion, i.unit
           FROM order_items oi
           JOIN menu_item_sub_dishes misd ON misd.menu_item_id = oi.menu_item_id
           JOIN sub_dish_ingredients sdi ON sdi.sub_dish_id = misd.sub_dish_id
           JOIN ingredients i ON i.id = sdi.ingredient_id
           WHERE oi.order_id = ?`
        )
        .all(orderId) as Array<{
        ingredient_id: string;
        quantity: number;
        qty_per_main: number;
        qty_per_portion: number;
        unit: string;
      }>;

      const deductMap = new Map<string, number>();
      for (const si of soldIngs) {
        const amt = Number(si.quantity || 0) * normalizeQtyForStockUnit(si.qty_per_portion, si.unit);
        deductMap.set(si.ingredient_id, (deductMap.get(si.ingredient_id) || 0) + amt);
      }
      for (const si of soldSubIngs) {
        const amt =
          Number(si.quantity || 0) *
          Number(si.qty_per_main || 1) *
          normalizeQtyForStockUnit(si.qty_per_portion, si.unit);
        deductMap.set(si.ingredient_id, (deductMap.get(si.ingredient_id) || 0) + amt);
      }

      const deductIngStmt = db.prepare(
        'UPDATE ingredients SET current_qty = MAX(0, current_qty - ?) WHERE id = ?'
      );
      const insertConsumeStmt = db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const [ingId, totalDeduct] of deductMap.entries()) {
        if (totalDeduct > 0) {
          deductIngStmt.run(totalDeduct, ingId);
          insertConsumeStmt.run(
            `sm_${crypto.randomUUID().slice(0, 8)}`,
            ingId,
            'CONSUME',
            -totalDeduct,
            `Auto-deducted on sale (${orderId})`,
            now
          );
        }
      }

      db.exec('COMMIT');
      res.status(200).json({ order: hydrateOrder(db, orderId) });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Settlement failed' });
    }
  });

  router.post('/orders/:id/print', async (req: AuthenticatedRequest, res) => {
    const orderId = String(req.params.id);
    const body = req.body as { target?: 'BILL' | 'KOT'; printerId?: string };
    const target: 'BILL' | 'KOT' = body?.target === 'KOT' ? 'KOT' : 'BILL';
    const order = hydrateOrder(db, orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const bs = db.prepare('SELECT * FROM bill_settings WHERE id = ?').get('default') as {
      restaurant_name: string;
      invoice_title: string;
      address_line: string;
      gstin: string;
      phone: string;
      footer_text: string;
      printer_mode?: PrinterMode;
      printer_ip?: string;
      printer_port?: number;
      printer_name?: string;
      printer_auto_cut?: number;
      printer_cash_drawer?: number;
      printer_paper_width_mm?: number;
    };

    let printerMode: PrinterMode = bs.printer_mode || 'OS_BROWSER';
    let printerIp = bs.printer_ip || '';
    let printerPort = bs.printer_port || 9100;
    let printerName = bs.printer_name || '';
    let autoCut = bs.printer_auto_cut !== 0;
    let cashDrawer = Boolean(bs.printer_cash_drawer);
    let paperWidthMm: 80 | 58 = bs.printer_paper_width_mm === 58 ? 58 : 80;

    // Resolve multi-printer profile: explicit printerId -> user ID -> user Role -> default profile
    const profiles = db
      .prepare('SELECT * FROM printer_profiles WHERE is_active = 1 ORDER BY is_default DESC, created_at ASC')
      .all() as Array<{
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
    }>;

    const userId = req.user?.sub;
    const userRole = req.user?.role;
    const matchedProfile =
      (body.printerId && profiles.find((p) => p.id === body.printerId)) ||
      (userId &&
        profiles.find((p) => {
          const users = JSON.parse(p.assigned_user_ids_json || '[]') as string[];
          return users.includes(userId);
        })) ||
      (userRole &&
        profiles.find((p) => {
          const roles = JSON.parse(p.assigned_roles_json || '[]') as string[];
          return roles.includes(userRole);
        })) ||
      profiles.find((p) => p.is_default === 1);

    if (matchedProfile) {
      printerMode = matchedProfile.mode;
      printerIp = matchedProfile.ip || '';
      printerPort = matchedProfile.port || 9100;
      printerName = matchedProfile.os_printer_name || '';
      autoCut = matchedProfile.auto_cut !== 0;
      cashDrawer = Boolean(matchedProfile.cash_drawer);
      paperWidthMm = matchedProfile.paper_width_mm === 58 ? 58 : 80;
    }

    if (target === 'KOT' && order.items.length > 0) {
      const stationName = order.items[0].kitchenStation || 'Main Kitchen';
      const kit = db
        .prepare('SELECT printer_name, printer_ip, printer_port FROM kitchen_stations WHERE LOWER(name) = LOWER(?)')
        .get(stationName) as { printer_name?: string; printer_ip?: string; printer_port?: number } | undefined;
      if (kit?.printer_ip) {
        printerIp = kit.printer_ip;
        printerPort = kit.printer_port || 9100;
        if (printerMode === 'OS_BROWSER') printerMode = 'RAW_TCP';
      }
      if (kit?.printer_name) printerName = kit.printer_name;
    }

    const text = formatReceiptText(
      order,
      {
        restaurantName: bs.restaurant_name,
        invoiceTitle: bs.invoice_title,
        addressLine: bs.address_line,
        gstin: bs.gstin,
        phone: bs.phone,
        footerText: bs.footer_text,
        paperWidthMm,
      },
      target
    );

    const result = await dispatchPrintJob(db, {
      targetType: target,
      orderId,
      printerMode,
      printerIp,
      printerPort,
      printerName,
      text,
      autoCut,
      cashDrawer,
    });
    res.json(result);
  });

  function resolveReportDateRange(query: Record<string, unknown>) {
    const range = typeof query.range === 'string' ? query.range : 'today';
    const customFrom = typeof query.from === 'string' ? query.from : '';
    const customTo = typeof query.to === 'string' ? query.to : '';

    const now = new Date();
    const toYmd = (d: Date) => d.toISOString().slice(0, 10);
    let fromDate = toYmd(now);
    let toDate = toYmd(now);
    let rangeLabel = 'Today';

    if (range === 'custom' && customFrom && customTo) {
      fromDate = customFrom;
      toDate = customTo;
      rangeLabel = `${fromDate} to ${toDate}`;
    } else if (range === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      fromDate = toYmd(d);
      rangeLabel = 'Last 7 Days (Weekly)';
    } else if (range === '30d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      fromDate = toYmd(d);
      rangeLabel = 'Last 30 Days (Monthly)';
    } else if (range === '3m') {
      const d = new Date(now);
      d.setMonth(d.getMonth() - 3);
      fromDate = toYmd(d);
      rangeLabel = 'Last 3 Months';
    } else if (range === '6m') {
      const d = new Date(now);
      d.setMonth(d.getMonth() - 6);
      fromDate = toYmd(d);
      rangeLabel = 'Last 6 Months';
    }

    return {
      now,
      toYmd,
      fromDate,
      toDate,
      rangeLabel,
      startIso: `${fromDate}T00:00:00.000Z`,
      endIso: `${toDate}T23:59:59.999Z`,
    };
  }

  router.get('/reports/audit-bills', (req, res) => {
    const { fromDate, toDate, rangeLabel, startIso, endIso } = resolveReportDateRange(
      req.query as Record<string, unknown>
    );
    const idRows = db
      .prepare(
        `SELECT id FROM orders
         WHERE status IN ('PAID', 'CANCELLED')
           AND COALESCE(paid_at, created_at) BETWEEN ? AND ?
         ORDER BY COALESCE(paid_at, created_at) DESC`
      )
      .all(startIso, endIso) as Array<{ id: string }>;

    const bills = idRows
      .map((r) => hydrateOrder(db, r.id))
      .filter((o): o is RestaurantOrder => Boolean(o));

    res.json({ fromDate, toDate, rangeLabel, bills });
  });

  router.get('/reports/daily', (req, res) => {
    const { now, toYmd, fromDate, toDate, rangeLabel, startIso, endIso } = resolveReportDateRange(
      req.query as Record<string, unknown>
    );

    const stats = db
      .prepare(
        `SELECT COUNT(*) as paidCount,
                COALESCE(SUM(subtotal_cents), 0) as gross,
                COALESCE(SUM(tax_cents), 0) as tax,
                COALESCE(SUM(discount_cents), 0) as discount,
                COALESCE(SUM(total_cents), 0) as net
         FROM orders
         WHERE status = 'PAID' AND COALESCE(paid_at, created_at) BETWEEN ? AND ?`
      )
      .get(startIso, endIso) as { paidCount: number; gross: number; tax: number; discount: number; net: number };

    const openRow = db
      .prepare("SELECT COUNT(*) as openCount FROM orders WHERE status NOT IN ('PAID', 'CANCELLED')")
      .get() as { openCount: number };

    const payRows = db
      .prepare(
        `SELECT p.method, COALESCE(SUM(p.amount_cents), 0) as total
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE o.status = 'PAID' AND COALESCE(o.paid_at, o.created_at) BETWEEN ? AND ?
         GROUP BY p.method`
      )
      .all(startIso, endIso) as { method: PaymentMethod; total: number }[];

    const byPaymentMethod: Record<PaymentMethod, number> = { CASH: 0, CARD: 0, UPI: 0, ONLINE: 0 };
    for (const r of payRows) {
      byPaymentMethod[r.method] = r.total;
    }

    const allDishRows = db
      .prepare(
        `SELECT oi.item_name as itemName,
                COALESCE(SUM(oi.quantity), 0) as quantity,
                COALESCE(SUM(oi.unit_price_cents * oi.quantity), 0) as revenueCents
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'PAID' AND COALESCE(o.paid_at, o.created_at) BETWEEN ? AND ?
         GROUP BY oi.item_name
         ORDER BY quantity DESC, revenueCents DESC`
      )
      .all(startIso, endIso) as Array<{ itemName: string; quantity: number; revenueCents: number }>;

    const totalDishesSold = allDishRows.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
    const dishSales: DishSaleSummary[] = allDishRows.map((r) => ({
      itemName: r.itemName,
      quantity: Number(r.quantity || 0),
      revenueCents: Number(r.revenueCents || 0),
      sharePercent: totalDishesSold > 0 ? Math.round((Number(r.quantity || 0) / totalDishesSold) * 1000) / 10 : 0,
    }));
    const topSellingDish = dishSales[0] || null;
    const topItems = dishSales.slice(0, 5).map(({ itemName, quantity, revenueCents }) => ({
      itemName,
      quantity,
      revenueCents,
    }));

    const orderTypeRows = db
      .prepare(
        `SELECT order_type as orderType, COUNT(*) as billsCount, COALESCE(SUM(total_cents), 0) as revenueCents
         FROM orders
         WHERE status = 'PAID' AND COALESCE(paid_at, created_at) BETWEEN ? AND ?
         GROUP BY order_type`
      )
      .all(startIso, endIso) as Array<{ orderType: OrderType; billsCount: number; revenueCents: number }>;

    const byOrderType: Record<OrderType, { billsCount: number; revenueCents: number }> = {
      DINE_IN: { billsCount: 0, revenueCents: 0 },
      TAKEAWAY: { billsCount: 0, revenueCents: 0 },
      DELIVERY: { billsCount: 0, revenueCents: 0 },
    };
    for (const r of orderTypeRows) {
      if (byOrderType[r.orderType]) {
        byOrderType[r.orderType] = {
          billsCount: Number(r.billsCount || 0),
          revenueCents: Number(r.revenueCents || 0),
        };
      }
    }

    const staffRows = db
      .prepare(
        `SELECT COALESCE(o.staff_id, 'counter') as staffId,
                COALESCE(su.name, 'Counter / Unassigned') as staffName,
                COALESCE(su.role, 'COUNTER') as staffRole,
                COUNT(DISTINCT o.id) as billsCount,
                COALESCE(SUM(oi_sum.qty), 0) as dishesCount,
                COALESCE(SUM(o.total_cents), 0) as revenueCents
         FROM orders o
         LEFT JOIN staff_users su ON su.id = o.staff_id
         LEFT JOIN (
           SELECT order_id, SUM(quantity) as qty
           FROM order_items
           GROUP BY order_id
         ) oi_sum ON oi_sum.order_id = o.id
         WHERE o.status = 'PAID' AND COALESCE(o.paid_at, o.created_at) BETWEEN ? AND ?
         GROUP BY COALESCE(o.staff_id, 'counter'), COALESCE(su.name, 'Counter / Unassigned'), COALESCE(su.role, 'COUNTER')
         ORDER BY billsCount DESC, revenueCents DESC`
      )
      .all(startIso, endIso) as Array<{
      staffId: string;
      staffName: string;
      staffRole: StaffRole | 'COUNTER';
      billsCount: number;
      dishesCount: number;
      revenueCents: number;
    }>;

    const staffPerformance: StaffPerformanceSummary[] = staffRows.map((r) => {
      const bills = Number(r.billsCount || 0);
      const rev = Number(r.revenueCents || 0);
      return {
        staffId: r.staffId,
        staffName: r.staffName,
        staffRole: r.staffRole,
        billsCount: bills,
        dishesCount: Number(r.dishesCount || 0),
        revenueCents: rev,
        avgBillCents: bills > 0 ? Math.round(rev / bills) : 0,
      };
    });
    const topStaff = staffPerformance[0] || null;

    const stockSpendRow = db
      .prepare(
        `SELECT COALESCE(SUM(ROUND(sm.qty_delta * i.cost_per_unit_cents)), 0) as total
         FROM stock_movements sm
         JOIN ingredients i ON i.id = sm.ingredient_id
         WHERE sm.movement_type = 'RESTOCK' AND sm.qty_delta > 0 AND sm.created_at BETWEEN ? AND ?`
      )
      .get(startIso, endIso) as { total: number };
    const stockSpendCents = Number(stockSpendRow?.total || 0);

    const payrollSpendRow = db
      .prepare(
        `SELECT COALESCE(SUM(net_pay_cents), 0) as total
         FROM staff_payroll
         WHERE status = 'PAID' AND COALESCE(paid_at, created_at) BETWEEN ? AND ?`
      )
      .get(startIso, endIso) as { total: number };
    const payrollSpendCents = Number(payrollSpendRow?.total || 0);

    const expenseRows = db
      .prepare(
        `SELECT id, title, category, amount_cents, payment_method, notes, expense_date, created_by, created_at
         FROM daily_expenses
         WHERE expense_date BETWEEN ? AND ?
         ORDER BY expense_date DESC, created_at DESC`
      )
      .all(fromDate, toDate) as Array<{
      id: string;
      title: string;
      category: string;
      amount_cents: number;
      payment_method: PaymentMethod;
      notes: string;
      expense_date: string;
      created_by: string;
      created_at: string;
    }>;

    const expenses: DailyExpenseRecord[] = expenseRows.map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      amountCents: e.amount_cents,
      paymentMethod: e.payment_method,
      notes: e.notes,
      expenseDate: e.expense_date,
      createdBy: e.created_by,
      createdAt: e.created_at,
    }));
    const loggedExpensesCents = expenses.reduce((sum, e) => sum + e.amountCents, 0);
    const totalSpendCents = stockSpendCents + payrollSpendCents + loggedExpensesCents;
    const netProfitCents = stats.net - totalSpendCents;

    // Day-by-day income & spend trend
    const dailyIncomeRows = db
      .prepare(
        `SELECT substr(COALESCE(o.paid_at, o.created_at), 1, 10) as day,
                COUNT(DISTINCT o.id) as billsCount,
                COALESCE(SUM(oi_sum.qty), 0) as dishesCount,
                COALESCE(SUM(o.total_cents), 0) as incomeCents
         FROM orders o
         LEFT JOIN (
           SELECT order_id, SUM(quantity) as qty
           FROM order_items
           GROUP BY order_id
         ) oi_sum ON oi_sum.order_id = o.id
         WHERE o.status = 'PAID' AND COALESCE(o.paid_at, o.created_at) BETWEEN ? AND ?
         GROUP BY day`
      )
      .all(startIso, endIso) as Array<{ day: string; billsCount: number; dishesCount: number; incomeCents: number }>;

    const dailySpendMap = new Map<string, number>();
    for (const e of expenses) {
      dailySpendMap.set(e.expenseDate, (dailySpendMap.get(e.expenseDate) || 0) + e.amountCents);
    }
    const dailyStockRows = db
      .prepare(
        `SELECT substr(sm.created_at, 1, 10) as day,
                COALESCE(SUM(ROUND(sm.qty_delta * i.cost_per_unit_cents)), 0) as total
         FROM stock_movements sm
         JOIN ingredients i ON i.id = sm.ingredient_id
         WHERE sm.movement_type = 'RESTOCK' AND sm.qty_delta > 0 AND sm.created_at BETWEEN ? AND ?
         GROUP BY day`
      )
      .all(startIso, endIso) as Array<{ day: string; total: number }>;
    for (const r of dailyStockRows) {
      dailySpendMap.set(r.day, (dailySpendMap.get(r.day) || 0) + Number(r.total || 0));
    }
    const dailyPayrollRows = db
      .prepare(
        `SELECT substr(COALESCE(paid_at, created_at), 1, 10) as day,
                COALESCE(SUM(net_pay_cents), 0) as total
         FROM staff_payroll
         WHERE status = 'PAID' AND COALESCE(paid_at, created_at) BETWEEN ? AND ?
         GROUP BY day`
      )
      .all(startIso, endIso) as Array<{ day: string; total: number }>;
    for (const r of dailyPayrollRows) {
      dailySpendMap.set(r.day, (dailySpendMap.get(r.day) || 0) + Number(r.total || 0));
    }

    const dailyIncomeMap = new Map(dailyIncomeRows.map((r) => [r.day, r]));
    const allDays = Array.from(new Set([...dailyIncomeMap.keys(), ...dailySpendMap.keys()])).sort().reverse();
    const dailyTrend: DailyTrendPoint[] = allDays.map((day) => {
      const inc = dailyIncomeMap.get(day);
      const incomeCents = Number(inc?.incomeCents || 0);
      const spendCents = dailySpendMap.get(day) || 0;
      return {
        date: day,
        billsCount: Number(inc?.billsCount || 0),
        dishesCount: Number(inc?.dishesCount || 0),
        incomeCents,
        spendCents,
        netCents: incomeCents - spendCents,
      };
    });

    const report: DailyReport = {
      date: toYmd(now),
      fromDate,
      toDate,
      rangeLabel,
      paidBillsCount: stats.paidCount,
      openOrdersCount: openRow.openCount,
      totalDishesSold,
      grossSalesCents: stats.gross,
      taxCollectedCents: stats.tax,
      discountGivenCents: stats.discount,
      netRevenueCents: stats.net,
      stockSpendCents,
      payrollSpendCents,
      loggedExpensesCents,
      totalSpendCents,
      netProfitCents,
      byPaymentMethod,
      byOrderType,
      topSellingDish,
      topItems,
      dishSales,
      topStaff,
      staffPerformance,
      expenses,
      dailyTrend,
    };

    res.json({ report });
  });

  router.post('/reports/expenses', (req: AuthenticatedRequest, res) => {
    const { title, category, amountCents, paymentMethod, notes, expenseDate } = req.body as {
      title?: string;
      category?: string;
      amountCents?: number;
      paymentMethod?: PaymentMethod;
      notes?: string;
      expenseDate?: string;
    };
    if (!title?.trim() || typeof amountCents !== 'number' || !Number.isFinite(amountCents) || amountCents < 0) {
      res.status(400).json({ error: 'Valid expense title and non-negative amountCents are required' });
      return;
    }
    const id = `exp_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const cleanDate = expenseDate?.trim() || now.slice(0, 10);
    const cleanMethod: PaymentMethod =
      paymentMethod === 'UPI' || paymentMethod === 'CARD' || paymentMethod === 'ONLINE' ? paymentMethod : 'CASH';
    const cleanCategory = (category || 'General').trim();
    const cleanNotes = (notes || '').trim();
    const createdBy = req.user?.name || 'Staff';
    const roundedCents = Math.round(amountCents);

    db.prepare(
      `INSERT INTO daily_expenses (id, title, category, amount_cents, payment_method, notes, expense_date, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, title.trim(), cleanCategory, roundedCents, cleanMethod, cleanNotes, cleanDate, createdBy, now);

    const expense: DailyExpenseRecord = {
      id,
      title: title.trim(),
      category: cleanCategory,
      amountCents: roundedCents,
      paymentMethod: cleanMethod,
      notes: cleanNotes,
      expenseDate: cleanDate,
      createdBy,
      createdAt: now,
    };
    res.status(201).json({ expense });
  });

  router.post('/reports/expenses/bulk', (req: AuthenticatedRequest, res) => {
    const { expenses } = req.body as {
      expenses?: Array<{
        title?: string;
        category?: string;
        amountRupees?: number;
        amountCents?: number;
        paymentMethod?: PaymentMethod;
        notes?: string;
        expenseDate?: string;
      }>;
    };
    if (!Array.isArray(expenses) || expenses.length === 0) {
      res.status(400).json({ error: 'expenses array is required' });
      return;
    }

    const now = new Date().toISOString();
    const createdBy = req.user?.name || 'Staff';
    const created: DailyExpenseRecord[] = [];

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const raw of expenses) {
        const title = (raw.title || '').trim();
        const cents =
          typeof raw.amountCents === 'number'
            ? Math.round(raw.amountCents)
            : Math.round(Number(raw.amountRupees || 0) * 100);
        if (!title || !Number.isFinite(cents) || cents <= 0) continue;

        const id = `exp_${crypto.randomUUID().slice(0, 10)}`;
        const category = (raw.category || 'General').trim();
        const method: PaymentMethod =
          raw.paymentMethod === 'UPI' || raw.paymentMethod === 'CARD' || raw.paymentMethod === 'ONLINE'
            ? raw.paymentMethod
            : 'CASH';
        const expenseDate = (raw.expenseDate || now.slice(0, 10)).slice(0, 10);
        const notes = (raw.notes || '').trim();

        db.prepare(
          `INSERT INTO daily_expenses (id, title, category, amount_cents, payment_method, notes, expense_date, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(id, title, category, cents, method, notes, expenseDate, createdBy, now);

        created.push({
          id,
          title,
          category,
          amountCents: cents,
          paymentMethod: method,
          notes,
          expenseDate,
          createdBy,
          createdAt: now,
        });
      }
      db.exec('COMMIT');
      res.status(201).json({ createdCount: created.length, expenses: created });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk expense upload failed' });
    }
  });

  router.delete('/reports/expenses/:id', (req, res) => {
    const id = String(req.params.id);
    const result = db.prepare('DELETE FROM daily_expenses WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    res.json({ ok: true });
  });

  const hydrateAttendance = (r: {
    id: string;
    staff_id: string;
    staff_name: string;
    staff_role: StaffRole;
    work_date: string;
    punch_in_at: string;
    punch_out_at: string | null;
    marked_by_admin: number;
    notes: string;
    created_at: string;
  }): StaffAttendanceRecord => ({
    id: r.id,
    staffId: r.staff_id,
    staffName: r.staff_name,
    staffRole: r.staff_role,
    workDate: r.work_date,
    punchInAt: r.punch_in_at,
    punchOutAt: r.punch_out_at,
    markedByAdmin: Boolean(r.marked_by_admin),
    notes: r.notes || '',
    createdAt: r.created_at,
  });

  router.get('/attendance/me', (req: AuthenticatedRequest, res) => {
    const staffId = req.user!.sub;
    const today = new Date().toISOString().slice(0, 10);
    const activeRow = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a
         JOIN staff_users s ON s.id = a.staff_id
         WHERE a.staff_id = ? AND a.punch_out_at IS NULL
         ORDER BY a.punch_in_at DESC LIMIT 1`
      )
      .get(staffId) as Parameters<typeof hydrateAttendance>[0] | undefined;

    const todayRows = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a
         JOIN staff_users s ON s.id = a.staff_id
         WHERE a.staff_id = ? AND a.work_date = ?
         ORDER BY a.punch_in_at DESC`
      )
      .all(staffId, today) as Array<Parameters<typeof hydrateAttendance>[0]>;

    res.json({
      activeShift: activeRow ? hydrateAttendance(activeRow) : null,
      todayLogs: todayRows.map(hydrateAttendance),
    });
  });

  router.post('/attendance/punch-in', (req: AuthenticatedRequest, res) => {
    const staffId = req.user!.sub;
    const existing = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a
         JOIN staff_users s ON s.id = a.staff_id
         WHERE a.staff_id = ? AND a.punch_out_at IS NULL
         ORDER BY a.punch_in_at DESC LIMIT 1`
      )
      .get(staffId) as Parameters<typeof hydrateAttendance>[0] | undefined;

    if (existing) {
      res.json({ record: hydrateAttendance(existing) });
      return;
    }

    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const id = `att_${crypto.randomUUID().slice(0, 8)}`;
    const notes = typeof (req.body as { notes?: string })?.notes === 'string' ? (req.body as { notes?: string }).notes!.trim() : '';

    db.prepare(
      `INSERT INTO staff_attendance (id, staff_id, work_date, punch_in_at, punch_out_at, marked_by_admin, notes, created_at)
       VALUES (?, ?, ?, ?, NULL, 0, ?, ?)`
    ).run(id, staffId, today, now, notes, now);

    const row = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a JOIN staff_users s ON s.id = a.staff_id WHERE a.id = ?`
      )
      .get(id) as Parameters<typeof hydrateAttendance>[0];
    res.status(201).json({ record: hydrateAttendance(row) });
  });

  router.post('/attendance/punch-out', (req: AuthenticatedRequest, res) => {
    const staffId = req.user!.sub;
    const active = db
      .prepare('SELECT id FROM staff_attendance WHERE staff_id = ? AND punch_out_at IS NULL ORDER BY punch_in_at DESC LIMIT 1')
      .get(staffId) as { id: string } | undefined;

    if (!active) {
      res.status(400).json({ error: 'No active shift found to punch out' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE staff_attendance SET punch_out_at = ? WHERE id = ?').run(now, active.id);
    const row = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a JOIN staff_users s ON s.id = a.staff_id WHERE a.id = ?`
      )
      .get(active.id) as Parameters<typeof hydrateAttendance>[0];
    res.json({ record: hydrateAttendance(row) });
  });

  return router;
}
