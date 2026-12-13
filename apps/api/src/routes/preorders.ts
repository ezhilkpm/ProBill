import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  MenuItemSubDishLink,
  PaymentMethod,
  PreOrder,
  PreOrderIngredientRequirement,
  PreOrderItem,
  PreOrderStatus,
  PreOrderSubDishSelection,
  SubDish,
  SubDishIngredient,
} from '@amazon-model/shared';
import { requireAuth, type AuthenticatedRequest } from '../auth.js';
import { normalizeQtyForStockUnit } from '../utils/units.js';

function getSubDishesWithIngredients(db: DatabaseSync): SubDish[] {
  const rows = db
    .prepare('SELECT id, name, unit_label, COALESCE(default_price_cents, 0) as default_price_cents, is_active FROM sub_dishes WHERE is_active = 1 ORDER BY name ASC')
    .all() as Array<{ id: string; name: string; unit_label: string; default_price_cents: number; is_active: number }>;

  const ingRows = db
    .prepare(
      `SELECT sdi.id, sdi.sub_dish_id, sdi.ingredient_id, sdi.qty_per_portion,
              i.name as ingredient_name, i.unit, i.current_qty
       FROM sub_dish_ingredients sdi
       JOIN ingredients i ON i.id = sdi.ingredient_id
       ORDER BY i.name ASC`
    )
    .all() as Array<{
    id: string;
    sub_dish_id: string;
    ingredient_id: string;
    qty_per_portion: number;
    ingredient_name: string;
    unit: string;
    current_qty: number;
  }>;

  const ingBySd = new Map<string, SubDishIngredient[]>();
  for (const r of ingRows) {
    const list = ingBySd.get(r.sub_dish_id) || [];
    list.push({
      id: r.id,
      subDishId: r.sub_dish_id,
      ingredientId: r.ingredient_id,
      ingredientName: r.ingredient_name,
      unit: r.unit,
      currentQty: Number(r.current_qty || 0),
      qtyPerPortion: Number(r.qty_per_portion || 0),
    });
    ingBySd.set(r.sub_dish_id, list);
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unitLabel: r.unit_label,
    defaultPriceCents: Number(r.default_price_cents || 0),
    isActive: Boolean(r.is_active),
    ingredients: ingBySd.get(r.id) || [],
  }));
}

function getMenuLinks(db: DatabaseSync): MenuItemSubDishLink[] {
  const rows = db
    .prepare(
      `SELECT misd.id, misd.menu_item_id, misd.sub_dish_id, misd.qty_per_main,
              sd.name as sub_dish_name, sd.unit_label
       FROM menu_item_sub_dishes misd
       JOIN sub_dishes sd ON sd.id = misd.sub_dish_id
       ORDER BY sd.name ASC`
    )
    .all() as Array<{
    id: string;
    menu_item_id: string;
    sub_dish_id: string;
    qty_per_main: number;
    sub_dish_name: string;
    unit_label: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    menuItemId: r.menu_item_id,
    subDishId: r.sub_dish_id,
    subDishName: r.sub_dish_name,
    unitLabel: r.unit_label,
    qtyPerMain: Number(r.qty_per_main || 1),
  }));
}

function computePreOrderIngredients(db: DatabaseSync, items: PreOrderItem[]): PreOrderIngredientRequirement[] {
  const allIngs = db.prepare('SELECT id, name, unit, current_qty FROM ingredients').all() as Array<{
    id: string;
    name: string;
    unit: string;
    current_qty: number;
  }>;
  const ingMap = new Map(allIngs.map((i) => [i.id, i]));
  const reqMap = new Map<string, number>();

  const mainRecStmt = db.prepare('SELECT ingredient_id, qty_per_portion FROM menu_item_ingredients WHERE menu_item_id = ?');
  const sdRecStmt = db.prepare('SELECT ingredient_id, qty_per_portion FROM sub_dish_ingredients WHERE sub_dish_id = ?');

  for (const item of items) {
    if (item.menuItemId) {
      const mainIngs = mainRecStmt.all(item.menuItemId) as Array<{ ingredient_id: string; qty_per_portion: number }>;
      for (const ing of mainIngs) {
        const unit = ingMap.get(ing.ingredient_id)?.unit || '';
        const normQty = normalizeQtyForStockUnit(ing.qty_per_portion, unit);
        reqMap.set(ing.ingredient_id, (reqMap.get(ing.ingredient_id) || 0) + normQty * item.quantity);
      }
    }
    for (const sd of item.subDishes) {
      if (!sd.subDishId || sd.quantity <= 0) continue;
      const sdIngs = sdRecStmt.all(sd.subDishId) as Array<{ ingredient_id: string; qty_per_portion: number }>;
      for (const ing of sdIngs) {
        const unit = ingMap.get(ing.ingredient_id)?.unit || '';
        const normQty = normalizeQtyForStockUnit(ing.qty_per_portion, unit);
        reqMap.set(ing.ingredient_id, (reqMap.get(ing.ingredient_id) || 0) + normQty * sd.quantity);
      }
    }
  }

  if (reqMap.size === 0) return [];

  const result: PreOrderIngredientRequirement[] = [];
  for (const [ingId, rawReq] of reqMap.entries()) {
    const info = ingMap.get(ingId);
    if (!info) continue;
    const requiredQty = Math.round(rawReq * 100) / 100;
    const availableQty = Math.round(Number(info.current_qty || 0) * 100) / 100;
    const shortageQty = Math.max(0, Math.round((requiredQty - availableQty) * 100) / 100);
    result.push({
      ingredientId: ingId,
      ingredientName: info.name,
      unit: info.unit,
      requiredQty,
      availableQty,
      shortageQty,
    });
  }
  return result.sort((a, b) => b.shortageQty - a.shortageQty || a.ingredientName.localeCompare(b.ingredientName));
}

function hydratePreOrder(db: DatabaseSync, id: string): PreOrder | null {
  const row = db.prepare('SELECT * FROM pre_orders WHERE id = ?').get(id) as
    | {
        id: string;
        preorder_number: string;
        customer_name: string;
        primary_phone: string;
        secondary_phone: string;
        delivery_address: string;
        delivery_date: string;
        delivery_time: string;
        notes: string;
        status: PreOrderStatus;
        subtotal_cents: number;
        tax_cents: number;
        total_cents: number;
        advance_paid_cents: number;
        advance_method: PaymentMethod;
        balance_paid_cents: number;
        balance_method: string;
        pre_purchase_done: number;
        prep_done: number;
        delivered_at: string | null;
        created_by: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;

  const itemRows = db
    .prepare('SELECT * FROM pre_order_items WHERE pre_order_id = ?')
    .all(id) as Array<{
    id: string;
    pre_order_id: string;
    menu_item_id: string | null;
    item_name: string;
    unit_price_cents: number;
    tax_rate_bps: number;
    quantity: number;
    sub_dishes_json: string;
  }>;

  const items: PreOrderItem[] = itemRows.map((it) => {
    let subDishes: PreOrderSubDishSelection[] = [];
    try {
      const parsed = JSON.parse(it.sub_dishes_json || '[]');
      if (Array.isArray(parsed)) subDishes = parsed;
    } catch {
      subDishes = [];
    }
    return {
      id: it.id,
      preOrderId: it.pre_order_id,
      menuItemId: it.menu_item_id,
      itemName: it.item_name,
      unitPriceCents: it.unit_price_cents,
      taxRateBps: it.tax_rate_bps,
      quantity: it.quantity,
      subDishes,
    };
  });

  const paidTotal = Number(row.advance_paid_cents || 0) + Number(row.balance_paid_cents || 0);
  const balanceDueCents = Math.max(0, Number(row.total_cents || 0) - paidTotal);

  return {
    id: row.id,
    preorderNumber: row.preorder_number,
    customerName: row.customer_name,
    primaryPhone: row.primary_phone,
    secondaryPhone: row.secondary_phone,
    deliveryAddress: row.delivery_address,
    deliveryDate: row.delivery_date,
    deliveryTime: row.delivery_time,
    notes: row.notes,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    advancePaidCents: row.advance_paid_cents,
    advanceMethod: row.advance_method,
    balancePaidCents: row.balance_paid_cents,
    balanceMethod: row.balance_method,
    balanceDueCents,
    prePurchaseDone: Boolean(row.pre_purchase_done),
    prepDone: Boolean(row.prep_done),
    deliveredAt: row.delivered_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    items,
    ingredientRequirements: computePreOrderIngredients(db, items),
  };
}

export function createPreOrdersRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth);

  // Sub-Dishes & Menu Item Links
  router.get('/sub-dishes', (_req, res) => {
    res.json({
      subDishes: getSubDishesWithIngredients(db),
      menuLinks: getMenuLinks(db),
    });
  });

  router.post('/sub-dishes', (req, res) => {
    const { name, unitLabel } = req.body as { name?: string; unitLabel?: string };
    const cleanName = (name || '').trim();
    if (!cleanName) {
      res.status(400).json({ error: 'Sub-dish name is required' });
      return;
    }
    const existing = db.prepare('SELECT id FROM sub_dishes WHERE LOWER(name) = LOWER(?)').get(cleanName) as
      | { id: string }
      | undefined;
    const id = existing?.id || `sd_${crypto.randomUUID().slice(0, 8)}`;
    if (!existing) {
      db.prepare('INSERT INTO sub_dishes (id, name, unit_label, is_active, created_at) VALUES (?, ?, ?, 1, ?)').run(
        id,
        cleanName,
        (unitLabel || '1 portion').trim(),
        new Date().toISOString()
      );
    }
    const subDish = getSubDishesWithIngredients(db).find((s) => s.id === id);
    res.status(existing ? 200 : 201).json({ subDish });
  });

  router.patch('/sub-dishes/:id', (req, res) => {
    const subDishId = String(req.params.id);
    const { name, unitLabel, defaultPriceCents } = req.body as {
      name?: string;
      unitLabel?: string;
      defaultPriceCents?: number;
    };
    const existing = db.prepare('SELECT id, name, unit_label, COALESCE(default_price_cents, 0) as default_price_cents FROM sub_dishes WHERE id = ?').get(subDishId) as
      | { id: string; name: string; unit_label: string; default_price_cents: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Sub-dish not found' });
      return;
    }
    const nextName = (name ?? existing.name).trim() || existing.name;
    const nextUnit = (unitLabel ?? existing.unit_label).trim() || existing.unit_label;
    const nextPrice =
      defaultPriceCents !== undefined
        ? Math.max(0, Math.round(Number(defaultPriceCents || 0)))
        : existing.default_price_cents;
    db.prepare('UPDATE sub_dishes SET name = ?, unit_label = ?, default_price_cents = ? WHERE id = ?').run(
      nextName,
      nextUnit,
      nextPrice,
      subDishId
    );
    const subDish = getSubDishesWithIngredients(db).find((s) => s.id === subDishId);
    res.json({ subDish });
  });

  router.post('/sub-dishes/:id/ingredients', (req, res) => {
    const subDishId = String(req.params.id);
    const { ingredientId, qtyPerPortion } = req.body as { ingredientId?: string; qtyPerPortion?: number };
    const qty = Number(qtyPerPortion || 0);
    if (!ingredientId || qty <= 0) {
      res.status(400).json({ error: 'ingredientId and positive qtyPerPortion are required' });
      return;
    }
    db.prepare(
      `INSERT INTO sub_dish_ingredients (id, sub_dish_id, ingredient_id, qty_per_portion)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(sub_dish_id, ingredient_id) DO UPDATE SET qty_per_portion = excluded.qty_per_portion`
    ).run(`sdi_${crypto.randomUUID().slice(0, 8)}`, subDishId, ingredientId, qty);
    const subDish = getSubDishesWithIngredients(db).find((s) => s.id === subDishId);
    res.json({ subDish });
  });

  router.delete('/sub-dishes/:id/ingredients/:ingId', (req, res) => {
    const del = db
      .prepare('DELETE FROM sub_dish_ingredients WHERE id = ? AND sub_dish_id = ?')
      .run(String(req.params.ingId), String(req.params.id));
    res.json({ deleted: del.changes > 0 });
  });

  router.post('/menu-items/:id/sub-dishes', (req, res) => {
    const menuItemId = String(req.params.id);
    const { subDishId, qtyPerMain } = req.body as { subDishId?: string; qtyPerMain?: number };
    if (!subDishId) {
      res.status(400).json({ error: 'subDishId is required' });
      return;
    }
    const qty = Math.max(0.1, Number(qtyPerMain || 1));
    db.prepare(
      `INSERT INTO menu_item_sub_dishes (id, menu_item_id, sub_dish_id, qty_per_main)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(menu_item_id, sub_dish_id) DO UPDATE SET qty_per_main = excluded.qty_per_main`
    ).run(`misd_${crypto.randomUUID().slice(0, 8)}`, menuItemId, subDishId, qty);
    res.json({ links: getMenuLinks(db).filter((l) => l.menuItemId === menuItemId) });
  });

  router.delete('/menu-items/:id/sub-dishes/:subDishId', (req, res) => {
    const del = db
      .prepare('DELETE FROM menu_item_sub_dishes WHERE menu_item_id = ? AND sub_dish_id = ?')
      .run(String(req.params.id), String(req.params.subDishId));
    res.json({ deleted: del.changes > 0 });
  });

  // Pre-Orders
  router.get('/', (req, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const rows = statusFilter
      ? (db
          .prepare('SELECT id FROM pre_orders WHERE status = ? ORDER BY delivery_date ASC, delivery_time ASC, created_at DESC')
          .all(statusFilter) as Array<{ id: string }>)
      : (db
          .prepare('SELECT id FROM pre_orders ORDER BY delivery_date ASC, delivery_time ASC, created_at DESC')
          .all() as Array<{ id: string }>);

    const preOrders = rows.map((r) => hydratePreOrder(db, r.id)).filter((p): p is PreOrder => p !== null);
    const activeAlertsCount = preOrders.filter((p) => p.status !== 'DELIVERED' && p.status !== 'CANCELLED').length;
    res.json({ preOrders, activeAlertsCount });
  });

  router.post('/', (req: AuthenticatedRequest, res) => {
    const {
      customerName,
      primaryPhone,
      secondaryPhone,
      deliveryAddress,
      deliveryDate,
      deliveryTime,
      notes,
      advancePaidCents,
      advanceMethod,
      items,
    } = req.body as {
      customerName?: string;
      primaryPhone?: string;
      secondaryPhone?: string;
      deliveryAddress?: string;
      deliveryDate?: string;
      deliveryTime?: string;
      notes?: string;
      advancePaidCents?: number;
      advanceMethod?: PaymentMethod;
      items?: Array<{
        menuItemId?: string | null;
        itemName: string;
        unitPriceCents: number;
        taxRateBps?: number;
        quantity: number;
        subDishes?: PreOrderSubDishSelection[];
      }>;
    };

    if (!customerName?.trim() || !primaryPhone?.trim() || !deliveryAddress?.trim() || !deliveryDate?.trim() || !deliveryTime?.trim()) {
      res.status(400).json({ error: 'Customer name, primary phone, address, delivery date and time are required' });
      return;
    }
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one dish is required for a pre-order' });
      return;
    }

    let subtotalCents = 0;
    let taxCents = 0;
    for (const it of items) {
      const qty = Math.max(1, Math.round(Number(it.quantity || 1)));
      const price = Math.max(0, Math.round(Number(it.unitPriceCents || 0)));
      const taxBps = Math.max(0, Math.round(Number(it.taxRateBps ?? 500)));
      const lineSub = price * qty;
      const lineTax = Math.round((lineSub * taxBps) / 10000);
      subtotalCents += lineSub;
      taxCents += lineTax;
    }
    const totalCents = subtotalCents + taxCents;
    const advCents = Math.max(0, Math.round(Number(advancePaidCents || 0)));

    const id = `pre_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const yymmdd = now.slice(2, 10).replace(/-/g, '');
    const countRow = db.prepare('SELECT COUNT(*) as c FROM pre_orders').get() as { c: number };
    const preorderNumber = `PRE-${yymmdd}-${String(countRow.c + 1).padStart(4, '0')}`;

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO pre_orders (
          id, preorder_number, customer_name, primary_phone, secondary_phone,
          delivery_address, delivery_date, delivery_time, notes, status,
          subtotal_cents, tax_cents, total_cents, advance_paid_cents, advance_method,
          balance_paid_cents, balance_method, pre_purchase_done, prep_done, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'BOOKED', ?, ?, ?, ?, ?, 0, '', 0, 0, ?, ?)`
      ).run(
        id,
        preorderNumber,
        customerName.trim(),
        primaryPhone.trim(),
        (secondaryPhone || '').trim(),
        deliveryAddress.trim(),
        deliveryDate.trim(),
        deliveryTime.trim(),
        (notes || '').trim(),
        subtotalCents,
        taxCents,
        totalCents,
        advCents,
        advanceMethod || 'CASH',
        req.user?.name || 'Staff',
        now
      );

      const insItem = db.prepare(
        `INSERT INTO pre_order_items (id, pre_order_id, menu_item_id, item_name, unit_price_cents, tax_rate_bps, quantity, sub_dishes_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of items) {
        insItem.run(
          `poi_${crypto.randomUUID().slice(0, 10)}`,
          id,
          it.menuItemId || null,
          it.itemName.trim(),
          Math.max(0, Math.round(Number(it.unitPriceCents || 0))),
          Math.max(0, Math.round(Number(it.taxRateBps ?? 500))),
          Math.max(1, Math.round(Number(it.quantity || 1))),
          JSON.stringify(Array.isArray(it.subDishes) ? it.subDishes : [])
        );
      }

      db.exec('COMMIT');
      res.status(201).json({ preOrder: hydratePreOrder(db, id) });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create pre-order' });
    }
  });

  router.patch('/:id', (req, res) => {
    const id = String(req.params.id);
    const existing = hydratePreOrder(db, id);
    if (!existing) {
      res.status(404).json({ error: 'Pre-order not found' });
      return;
    }

    const { status, prePurchaseDone, prepDone, balancePaidCents, balanceMethod } = req.body as {
      status?: PreOrderStatus;
      prePurchaseDone?: boolean;
      prepDone?: boolean;
      balancePaidCents?: number;
      balanceMethod?: PaymentMethod;
    };

    const nextStatus = status || existing.status;
    const nextPrePurchase = prePurchaseDone !== undefined ? (prePurchaseDone ? 1 : 0) : existing.prePurchaseDone ? 1 : 0;
    const nextPrep = prepDone !== undefined ? (prepDone ? 1 : 0) : existing.prepDone ? 1 : 0;
    const nextBalPaid =
      balancePaidCents !== undefined ? Math.max(0, Math.round(Number(balancePaidCents))) : existing.balancePaidCents;
    const nextBalMethod = balanceMethod !== undefined ? balanceMethod : existing.balanceMethod;
    const now = new Date().toISOString();
    const deliveredAt = nextStatus === 'DELIVERED' ? existing.deliveredAt || now : existing.deliveredAt;

    db.prepare(
      `UPDATE pre_orders
       SET status = ?, pre_purchase_done = ?, prep_done = ?, balance_paid_cents = ?, balance_method = ?, delivered_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      nextStatus === 'DELIVERED' ? 1 : nextPrePurchase,
      nextStatus === 'DELIVERED' ? 1 : nextPrep,
      nextBalPaid,
      nextBalMethod,
      deliveredAt,
      id
    );

    // Deduct stock when transitioning to DELIVERED for the first time
    if (nextStatus === 'DELIVERED' && existing.status !== 'DELIVERED' && existing.ingredientRequirements) {
      const deductStmt = db.prepare('UPDATE ingredients SET current_qty = MAX(0, current_qty - ?) WHERE id = ?');
      const movStmt = db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const reqIng of existing.ingredientRequirements) {
        if (reqIng.requiredQty > 0) {
          deductStmt.run(reqIng.requiredQty, reqIng.ingredientId);
          movStmt.run(
            `sm_${crypto.randomUUID().slice(0, 8)}`,
            reqIng.ingredientId,
            'CONSUME',
            -reqIng.requiredQty,
            `Pre-order delivered (${existing.preorderNumber})`,
            now
          );
        }
      }
    }

    res.json({ preOrder: hydratePreOrder(db, id) });
  });

  router.post('/:id/push-restock', (req, res) => {
    const id = String(req.params.id);
    const po = hydratePreOrder(db, id);
    if (!po) {
      res.status(404).json({ error: 'Pre-order not found' });
      return;
    }
    const shortages = (po.ingredientRequirements || []).filter((r) => r.shortageQty > 0);
    const updateMinStmt = db.prepare(
      'UPDATE ingredients SET min_stock_qty = MAX(min_stock_qty, ?) WHERE id = ?'
    );
    for (const s of shortages) {
      updateMinStmt.run(Math.ceil(s.requiredQty), s.ingredientId);
    }
    res.json({
      pushedCount: shortages.length,
      message:
        shortages.length > 0
          ? `Pushed ${shortages.length} shortage ingredient(s) for ${po.preorderNumber} to Stock Restock / Purchase Order.`
          : `All ingredients for ${po.preorderNumber} are already available in stock.`,
    });
  });

  return router;
}
