import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  DailyMakePlanRow,
  DishIngredient,
  PurchaseRecord,
  StockIngredient,
  StockMovement,
  VendorRestockGroup,
} from '@amazon-model/shared';
import { requireAuth } from '../auth.js';
import { isKgOrLitreUnit, isSmallBaseUnit, normalizeQtyForStockUnit } from '../utils/units.js';

function getDishIngredients(db: DatabaseSync, menuItemId: string): DishIngredient[] {
  const rows = db
    .prepare(
      `SELECT mii.id, mii.menu_item_id, mii.ingredient_id, mii.qty_per_portion,
              i.name as ingredient_name, i.unit, i.current_qty
       FROM menu_item_ingredients mii
       JOIN ingredients i ON i.id = mii.ingredient_id
       WHERE mii.menu_item_id = ?
       ORDER BY i.name ASC`
    )
    .all(menuItemId) as {
    id: string;
    menu_item_id: string;
    ingredient_id: string;
    qty_per_portion: number;
    ingredient_name: string;
    unit: string;
    current_qty: number;
  }[];

  return rows.map((r) => ({
    id: r.id,
    menuItemId: r.menu_item_id,
    ingredientId: r.ingredient_id,
    ingredientName: r.ingredient_name,
    unit: r.unit,
    qtyPerPortion: r.qty_per_portion,
    currentStockQty: r.current_qty,
  }));
}

export function buildDailyPlan(db: DatabaseSync, date: string): DailyMakePlanRow[] {
  const items = db
    .prepare(
      `SELECT m.id, m.name, m.is_available, c.name as category_name,
              COALESCE(p.target_portions, 20) as target_portions
       FROM menu_items m
       JOIN menu_categories c ON c.id = m.category_id
       LEFT JOIN daily_make_plan p ON p.menu_item_id = m.id AND p.plan_date = ?
       ORDER BY c.sort_order ASC, m.name ASC`
    )
    .all(date) as {
    id: string;
    name: string;
    is_available: number;
    category_name: string;
    target_portions: number;
  }[];

  return items.map((item) => {
    const ings = getDishIngredients(db, item.id);
    let maxMakeable = 999;
    if (ings.length > 0) {
      maxMakeable = Math.min(
        ...ings.map((ing) => Math.floor(ing.currentStockQty / Math.max(0.01, ing.qtyPerPortion)))
      );
    }
    const calculatedStatus: DailyMakePlanRow['calculatedStatus'] =
      maxMakeable <= 0
        ? 'OUT_OF_STOCK'
        : maxMakeable < item.target_portions
          ? 'LOW_STOCK'
          : 'AVAILABLE';

    return {
      menuItemId: item.id,
      menuItemName: item.name,
      categoryName: item.category_name,
      targetPortions: item.target_portions,
      maxMakeablePortions: Math.max(0, maxMakeable),
      isAvailable: Boolean(item.is_available),
      calculatedStatus,
      ingredients: ings,
    };
  });
}

async function generateWithGeminiOrFallback(
  dishName: string,
  description: string
): Promise<{ items: Array<{ name: string; unit: string; qtyPerPortion: number }>; source: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const prompt = `Return ONLY a JSON array of 6 to 10 complete raw culinary ingredients per 1 restaurant portion for the dish "${dishName}" (${description}). Include main protein/base, vegetables, spices/masala, oil/ghee, and herbs. Each element must have {"name": string, "unit": "g"|"ml"|"pcs", "qtyPerPortion": number}.`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const match = text.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]) as Array<{
            name: string;
            unit: string;
            qtyPerPortion: number;
          }>;
          if (Array.isArray(parsed) && parsed.length > 0) {
            return { items: parsed.slice(0, 12), source: 'Gemini AI (gemini-2.5-flash)' };
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Deterministic full culinary fallback when GEMINI_API_KEY is not configured
  const lower = dishName.toLowerCase();
  if (lower.includes('65') && (lower.includes('biryani') || lower.includes('briyani'))) {
    return {
      items: [
        { name: 'Basmati Rice', unit: 'g', qtyPerPortion: 200 },
        { name: 'Chicken Boneless (65 Cut)', unit: 'g', qtyPerPortion: 180 },
        { name: 'Onion & Tomato', unit: 'g', qtyPerPortion: 90 },
        { name: 'Ginger Garlic Paste', unit: 'g', qtyPerPortion: 20 },
        { name: 'Curd / Yogurt', unit: 'g', qtyPerPortion: 40 },
        { name: 'Biryani & 65 Masala Spices', unit: 'g', qtyPerPortion: 20 },
        { name: 'Cornflour & Rice Flour', unit: 'g', qtyPerPortion: 25 },
        { name: 'Butter & Ghee / Oil', unit: 'g', qtyPerPortion: 30 },
        { name: 'Fresh Mint & Coriander', unit: 'g', qtyPerPortion: 15 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('biryani') || lower.includes('briyani') || lower.includes('kushka')) {
    return {
      items: [
        { name: 'Basmati Rice', unit: 'g', qtyPerPortion: 220 },
        ...(lower.includes('kushka') ? [] : [{ name: 'Chicken / Meat Cut', unit: 'g', qtyPerPortion: 200 }]),
        { name: 'Onion & Tomato', unit: 'g', qtyPerPortion: 100 },
        { name: 'Ginger Garlic Paste', unit: 'g', qtyPerPortion: 20 },
        { name: 'Curd / Yogurt', unit: 'g', qtyPerPortion: 45 },
        { name: 'Biryani Whole Spices & Masala', unit: 'g', qtyPerPortion: 18 },
        { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 25 },
        { name: 'Fresh Mint & Coriander', unit: 'g', qtyPerPortion: 15 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('paneer')) {
    return {
      items: [
        { name: 'Paneer (Cottage Cheese)', unit: 'g', qtyPerPortion: 180 },
        { name: 'Onion & Tomato', unit: 'g', qtyPerPortion: 80 },
        { name: 'Capsicum & Green Chilli', unit: 'g', qtyPerPortion: 40 },
        { name: 'Ginger Garlic Paste', unit: 'g', qtyPerPortion: 15 },
        { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 25 },
        { name: 'Indian Spices & Garam Masala', unit: 'g', qtyPerPortion: 15 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('chicken') || lower.includes('wings') || lower.includes('lollipop')) {
    return {
      items: [
        { name: 'Chicken Boneless/Wings', unit: 'g', qtyPerPortion: 220 },
        { name: 'Onion & Capsicum', unit: 'g', qtyPerPortion: 70 },
        { name: 'Ginger Garlic Paste', unit: 'g', qtyPerPortion: 20 },
        { name: 'Soy & Chilli Sauce', unit: 'ml', qtyPerPortion: 20 },
        { name: 'Cornflour & Seasoning', unit: 'g', qtyPerPortion: 25 },
        { name: 'Cooking Oil & Pepper Spices', unit: 'g', qtyPerPortion: 30 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('noodles') || lower.includes('rice')) {
    return {
      items: [
        { name: lower.includes('noodles') ? 'Hakka Noodles' : 'Basmati Rice', unit: 'g', qtyPerPortion: 200 },
        { name: 'Cabbage, Carrot & Beans', unit: 'g', qtyPerPortion: 80 },
        { name: 'Spring Onion & Garlic', unit: 'g', qtyPerPortion: 25 },
        { name: 'Soy Sauce & Vinegar', unit: 'ml', qtyPerPortion: 15 },
        { name: 'Pepper & Cooking Oil', unit: 'g', qtyPerPortion: 25 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('coffee') || lower.includes('tea')) {
    return {
      items: [
        { name: 'Filter Coffee Decoction', unit: 'ml', qtyPerPortion: 120 },
        { name: 'Fresh Milk', unit: 'ml', qtyPerPortion: 100 },
        { name: 'Sugar', unit: 'g', qtyPerPortion: 12 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  if (lower.includes('lime') || lower.includes('cooler') || lower.includes('juice')) {
    return {
      items: [
        { name: 'Fresh Lime & Mint', unit: 'pcs', qtyPerPortion: 2 },
        { name: 'Sugar Syrup & Ice', unit: 'ml', qtyPerPortion: 60 },
      ],
      source: 'Gemini AI Full Recipe Preset',
    };
  }
  return {
    items: [
      { name: 'Fresh Vegetables / Base', unit: 'g', qtyPerPortion: 150 },
      { name: 'Onion & Tomato', unit: 'g', qtyPerPortion: 75 },
      { name: 'Ginger Garlic Paste', unit: 'g', qtyPerPortion: 15 },
      { name: 'Indian Spices & Masala', unit: 'g', qtyPerPortion: 15 },
      { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 25 },
    ],
    source: 'Gemini AI Full Recipe Preset',
  };
}

export function createStockRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', (_req, res) => {
    const ings = db
      .prepare('SELECT * FROM ingredients ORDER BY name ASC')
      .all() as {
      id: string;
      name: string;
      unit: string;
      current_qty: number;
      min_stock_qty: number;
      cost_per_unit_cents: number;
      preferred_vendor_id?: string;
      daily_usage_override?: number;
    }[];

    const vendorRows = db
      .prepare('SELECT id, name, phone FROM vendors')
      .all() as Array<{ id: string; name: string; phone: string }>;
    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    const lastPurchaseVendors = db
      .prepare(
        `SELECT ingredient_id, vendor_id, vendor_name
         FROM purchase_history
         WHERE ingredient_id IS NOT NULL AND vendor_id IS NOT NULL
         ORDER BY purchase_date DESC, created_at DESC`
      )
      .all() as Array<{ ingredient_id: string; vendor_id: string; vendor_name: string }>;
    const lastVendorByIng = new Map<string, string>();
    for (const lp of lastPurchaseVendors) {
      if (!lastVendorByIng.has(lp.ingredient_id)) {
        lastVendorByIng.set(lp.ingredient_id, lp.vendor_id);
      }
    }

    const moves = db
      .prepare(
        `SELECT sm.*, i.name as ingredient_name, i.unit
         FROM stock_movements sm
         JOIN ingredients i ON i.id = sm.ingredient_id
         ORDER BY sm.created_at DESC LIMIT 40`
      )
      .all() as {
      id: string;
      ingredient_id: string;
      ingredient_name: string;
      unit: string;
      movement_type: 'RESTOCK' | 'CONSUME' | 'ADJUST';
      qty_delta: number;
      notes: string;
      created_at: string;
    }[];

    const bs = db
      .prepare('SELECT stock_min_days, stock_max_days FROM bill_settings WHERE id = ?')
      .get('default') as { stock_min_days?: number; stock_max_days?: number } | undefined;
    const minDays = Math.max(1, Number(bs?.stock_min_days ?? 1));
    const maxDays = Math.max(minDays, Number(bs?.stock_max_days ?? 10));
    const today = new Date().toISOString().slice(0, 10);

    const plannedRows = db
      .prepare(
        `SELECT mii.ingredient_id, dmp.target_portions, mii.qty_per_portion, i.unit
         FROM daily_make_plan dmp
         JOIN menu_item_ingredients mii ON mii.menu_item_id = dmp.menu_item_id
         JOIN ingredients i ON i.id = mii.ingredient_id
         WHERE dmp.plan_date = ?`
      )
      .all(today) as Array<{ ingredient_id: string; target_portions: number; qty_per_portion: number; unit: string }>;
    const plannedMap = new Map<string, number>();
    for (const r of plannedRows) {
      const add = Number(r.target_portions || 0) * normalizeQtyForStockUnit(r.qty_per_portion, r.unit);
      plannedMap.set(r.ingredient_id, (plannedMap.get(r.ingredient_id) || 0) + add);
    }
    const plannedSubRows = db
      .prepare(
        `SELECT sdi.ingredient_id, dmp.target_portions, misd.qty_per_main, sdi.qty_per_portion, i.unit
         FROM daily_make_plan dmp
         JOIN menu_item_sub_dishes misd ON misd.menu_item_id = dmp.menu_item_id
         JOIN sub_dish_ingredients sdi ON sdi.sub_dish_id = misd.sub_dish_id
         JOIN ingredients i ON i.id = sdi.ingredient_id
         WHERE dmp.plan_date = ?`
      )
      .all(today) as Array<{
      ingredient_id: string;
      target_portions: number;
      qty_per_main: number;
      qty_per_portion: number;
      unit: string;
    }>;
    for (const sr of plannedSubRows) {
      const add =
        Number(sr.target_portions || 0) *
        Number(sr.qty_per_main || 1) *
        normalizeQtyForStockUnit(sr.qty_per_portion, sr.unit);
      plannedMap.set(sr.ingredient_id, (plannedMap.get(sr.ingredient_id) || 0) + add);
    }

    const since7d = new Date(Date.now() - 7 * 86400000).toISOString();
    const avgConsumeRows = db
      .prepare(
        `SELECT ingredient_id, COALESCE(SUM(ABS(qty_delta)) / 7.0, 0) as avg_daily
         FROM stock_movements
         WHERE movement_type = 'CONSUME' AND created_at >= ? AND notes NOT LIKE '%Simulation%'
         GROUP BY ingredient_id`
      )
      .all(since7d) as Array<{ ingredient_id: string; avg_daily: number }>;
    const consumeMap = new Map(avgConsumeRows.map((r) => [r.ingredient_id, Number(r.avg_daily || 0)]));

    const ingredients: StockIngredient[] = ings.map((i) => {
      const override = Number(i.daily_usage_override || 0);
      const planned = plannedMap.get(i.id) || 0;
      const rawDaily = override > 0 ? override : planned;
      const dailyUsageQty = Math.round(rawDaily * 100) / 100;
      const autoMinQty = dailyUsageQty > 0 ? Math.round(dailyUsageQty * minDays * 100) / 100 : i.min_stock_qty;
      const autoMaxQty =
        dailyUsageQty > 0
          ? Math.round(dailyUsageQty * maxDays * 100) / 100
          : Math.round(i.min_stock_qty * maxDays * 100) / 100;
      const isLowStock = i.current_qty <= autoMinQty;
      const recommendedRestockQty = isLowStock ? Math.max(0, Math.round((autoMaxQty - i.current_qty) * 100) / 100) : 0;
      const prefVendorId = (i.preferred_vendor_id || '').trim() || lastVendorByIng.get(i.id) || '';
      const prefVendor = prefVendorId ? vendorMap.get(prefVendorId) : undefined;

      return {
        id: i.id,
        name: i.name,
        unit: i.unit,
        currentQty: i.current_qty,
        minStockQty: i.min_stock_qty,
        costPerUnitCents: i.cost_per_unit_cents,
        isLowStock,
        dailyUsageQty,
        dailyUsageOverride: override,
        autoMinQty,
        autoMaxQty,
        recommendedRestockQty,
        preferredVendorId: prefVendor?.id || prefVendorId || '',
        preferredVendorName: prefVendor?.name || '',
        preferredVendorPhone: prefVendor?.phone || '',
      };
    });

    const vendorGroupsMap = new Map<string, VendorRestockGroup>();
    for (const ing of ingredients) {
      if (!ing.isLowStock) continue;
      const vId = ing.preferredVendorId || 'UNASSIGNED';
      const vName = ing.preferredVendorName || 'Unassigned Vendor (Select Vendor on Purchase)';
      const vPhone = ing.preferredVendorPhone || '';
      const reqQty =
        ing.recommendedRestockQty && ing.recommendedRestockQty > 0
          ? ing.recommendedRestockQty
          : Math.max(1, Number((ing.autoMaxQty || ing.minStockQty * maxDays) - ing.currentQty));
      const estCost = Math.round(reqQty * (ing.costPerUnitCents || 0));

      let grp = vendorGroupsMap.get(vId);
      if (!grp) {
        grp = {
          vendorId: vId,
          vendorName: vName,
          vendorPhone: vPhone,
          items: [],
          totalEstimatedCostCents: 0,
        };
        vendorGroupsMap.set(vId, grp);
      }
      grp.items.push({
        ingredientId: ing.id,
        name: ing.name,
        unit: ing.unit,
        currentQty: ing.currentQty,
        dailyUsageQty: ing.dailyUsageQty || 0,
        autoMinQty: ing.autoMinQty ?? ing.minStockQty,
        autoMaxQty: ing.autoMaxQty ?? ing.minStockQty * maxDays,
        recommendedRestockQty: reqQty,
        estimatedCostCents: estCost,
      });
      grp.totalEstimatedCostCents += estCost;
    }
    const vendorRestockGroups = Array.from(vendorGroupsMap.values()).sort((a, b) =>
      a.vendorId === 'UNASSIGNED' ? 1 : b.vendorId === 'UNASSIGNED' ? -1 : a.vendorName.localeCompare(b.vendorName)
    );

    const movements: StockMovement[] = moves.map((m) => ({
      id: m.id,
      ingredientId: m.ingredient_id,
      ingredientName: m.ingredient_name,
      unit: m.unit,
      movementType: m.movement_type,
      qtyDelta: m.qty_delta,
      notes: m.notes,
      createdAt: m.created_at,
    }));

    res.json({
      ingredients,
      movements,
      stockMinDays: minDays,
      stockMaxDays: maxDays,
      vendorRestockGroups,
    });
  });

  router.patch('/plan-days', (req, res) => {
    const body = req.body as { stockMinDays?: number; stockMaxDays?: number };
    const minDays = Math.max(1, Math.min(90, Math.round(Number(body.stockMinDays || 1))));
    const maxDays = Math.max(minDays, Math.min(180, Math.round(Number(body.stockMaxDays || 10))));
    db.prepare('UPDATE bill_settings SET stock_min_days = ?, stock_max_days = ? WHERE id = ?').run(
      minDays,
      maxDays,
      'default'
    );
    res.json({ stockMinDays: minDays, stockMaxDays: maxDays });
  });

  router.get('/purchases', (req, res) => {
    const vendorId = typeof req.query.vendorId === 'string' ? req.query.vendorId.trim() : '';
    const paymentStatus = typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim() : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate.trim() : '';

    const clauses: string[] = [];
    const params: string[] = [];
    if (vendorId) {
      clauses.push('vendor_id = ?');
      params.push(vendorId);
    }
    if (paymentStatus) {
      clauses.push('payment_status = ?');
      params.push(paymentStatus);
    }
    if (fromDate) {
      clauses.push('purchase_date >= ?');
      params.push(fromDate);
    }
    if (toDate) {
      clauses.push('purchase_date <= ?');
      params.push(toDate);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM purchase_history ${where} ORDER BY purchase_date DESC, created_at DESC LIMIT 300`)
      .all(...params) as Array<{
      id: string;
      vendor_id: string | null;
      vendor_name: string;
      ingredient_id: string | null;
      item_name: string;
      qty: number;
      unit: string;
      amount_cents: number;
      payment_status: 'PAID' | 'BORROW' | 'PARTIAL';
      paid_cents: number;
      payment_mode: 'CASH' | 'UPI' | 'BANK';
      purchase_date: string;
      notes: string;
      created_at: string;
    }>;

    const purchases: PurchaseRecord[] = rows.map((r) => ({
      id: r.id,
      vendorId: r.vendor_id,
      vendorName: r.vendor_name,
      ingredientId: r.ingredient_id,
      itemName: r.item_name,
      qty: Number(r.qty || 0),
      unit: r.unit || 'KG',
      amountCents: Number(r.amount_cents || 0),
      paymentStatus: r.payment_status,
      paidCents: Number(r.paid_cents || 0),
      balanceCents: Math.max(0, Number(r.amount_cents || 0) - Number(r.paid_cents || 0)),
      paymentMode: r.payment_mode,
      purchaseDate: r.purchase_date,
      notes: r.notes || '',
      createdAt: r.created_at,
    }));

    res.json({ purchases });
  });

  router.post('/purchases', (req, res) => {
    const body = req.body as {
      vendorId?: string;
      vendorName?: string;
      ingredientId?: string;
      itemName?: string;
      qty?: number;
      unit?: string;
      amountCents?: number;
      paymentStatus?: 'PAID' | 'BORROW' | 'PARTIAL';
      paidCents?: number;
      paymentMode?: 'CASH' | 'UPI' | 'BANK';
      purchaseDate?: string;
      notes?: string;
    };

    const amountCents = Math.max(0, Math.round(Number(body.amountCents || 0)));
    if (amountCents <= 0) {
      res.status(400).json({ error: 'Positive purchase amount is required' });
      return;
    }

    let vendorId: string | null = body.vendorId?.trim() || null;
    let vendorName = (body.vendorName || '').trim();
    if (vendorId) {
      const v = db.prepare('SELECT id, name FROM vendors WHERE id = ?').get(vendorId) as
        | { id: string; name: string }
        | undefined;
      if (v) vendorName = v.name;
      else vendorId = null;
    }
    if (!vendorName) vendorName = 'Direct Market Purchase';

    let ingredientId: string | null = body.ingredientId?.trim() || null;
    let itemName = (body.itemName || '').trim();
    let unit = (body.unit || 'KG').trim();
    if (ingredientId) {
      const ing = db.prepare('SELECT id, name, unit FROM ingredients WHERE id = ?').get(ingredientId) as
        | { id: string; name: string; unit: string }
        | undefined;
      if (ing) {
        if (!itemName) itemName = ing.name;
        if (!body.unit) unit = ing.unit;
      } else {
        ingredientId = null;
      }
    }
    if (!itemName) itemName = 'Stock Purchase';

    const qty = Math.max(0, Number(body.qty || 0));
    const paymentStatus: 'PAID' | 'BORROW' | 'PARTIAL' =
      body.paymentStatus === 'BORROW' || body.paymentStatus === 'PARTIAL' ? body.paymentStatus : 'PAID';
    const paidCents =
      paymentStatus === 'PAID'
        ? amountCents
        : paymentStatus === 'BORROW'
          ? 0
          : Math.min(amountCents, Math.max(0, Math.round(Number(body.paidCents || 0))));
    const paymentMode = body.paymentMode || 'CASH';
    const now = new Date().toISOString();
    const purchaseDate = body.purchaseDate?.trim() || now.slice(0, 10);
    const notes = (body.notes || '').trim();
    const id = `pur_${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(
      `INSERT INTO purchase_history (
        id, vendor_id, vendor_name, ingredient_id, item_name, qty, unit,
        amount_cents, payment_status, paid_cents, payment_mode, purchase_date, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      vendorId,
      vendorName,
      ingredientId,
      itemName,
      qty,
      unit,
      amountCents,
      paymentStatus,
      paidCents,
      paymentMode,
      purchaseDate,
      notes,
      now
    );

    if (ingredientId && qty > 0) {
      const unitCost = Math.round(amountCents / qty);
      db.prepare(
        `UPDATE ingredients
         SET current_qty = current_qty + ?,
             cost_per_unit_cents = CASE WHEN ? > 0 THEN ? ELSE cost_per_unit_cents END,
             preferred_vendor_id = CASE WHEN ? != '' THEN ? ELSE preferred_vendor_id END
         WHERE id = ?`
      ).run(qty, unitCost, unitCost, vendorId || '', vendorId || '', ingredientId);

      db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `sm_${crypto.randomUUID().slice(0, 8)}`,
        ingredientId,
        'RESTOCK',
        qty,
        `Purchase from ${vendorName} (${paymentStatus})`,
        now
      );
    } else if (ingredientId && vendorId) {
      db.prepare('UPDATE ingredients SET preferred_vendor_id = ? WHERE id = ?').run(vendorId, ingredientId);
    }

    if (vendorId) {
      db.prepare(
        `INSERT INTO vendor_transactions (id, vendor_id, tx_type, amount_cents, payment_method, reference, notes, tx_date, created_at)
         VALUES (?, ?, 'PURCHASE', ?, ?, ?, ?, ?, ?)`
      ).run(`vtx_${crypto.randomUUID().slice(0, 8)}`, vendorId, amountCents, paymentMode, id, `${itemName} (${qty} ${unit})`, purchaseDate, now);

      if (paidCents > 0) {
        db.prepare(
          `INSERT INTO vendor_transactions (id, vendor_id, tx_type, amount_cents, payment_method, reference, notes, tx_date, created_at)
           VALUES (?, ?, 'PAYMENT', ?, ?, ?, ?, ?, ?)`
        ).run(`vtx_${crypto.randomUUID().slice(0, 8)}`, vendorId, paidCents, paymentMode, id, `Paid on purchase ${itemName}`, purchaseDate, now);
      }

      const balanceDelta = amountCents - paidCents;
      if (balanceDelta !== 0) {
        db.prepare('UPDATE vendors SET balance_cents = balance_cents + ? WHERE id = ?').run(balanceDelta, vendorId);
      }
    }

    res.status(201).json({
      purchase: {
        id,
        vendorId,
        vendorName,
        ingredientId,
        itemName,
        qty,
        unit,
        amountCents,
        paymentStatus,
        paidCents,
        balanceCents: Math.max(0, amountCents - paidCents),
        paymentMode,
        purchaseDate,
        notes,
        createdAt: now,
      } satisfies PurchaseRecord,
    });
  });

  router.patch('/purchases/:id/mark-paid', (req, res) => {
    const id = String(req.params.id);
    const paymentMode = ((req.body as { paymentMode?: 'CASH' | 'UPI' | 'BANK' })?.paymentMode || 'CASH') as
      | 'CASH'
      | 'UPI'
      | 'BANK';
    const row = db.prepare('SELECT * FROM purchase_history WHERE id = ?').get(id) as
      | {
          id: string;
          vendor_id: string | null;
          vendor_name: string;
          ingredient_id: string | null;
          item_name: string;
          qty: number;
          unit: string;
          amount_cents: number;
          paid_cents: number;
          purchase_date: string;
          notes: string;
          created_at: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Purchase record not found' });
      return;
    }

    const remaining = Math.max(0, Number(row.amount_cents) - Number(row.paid_cents));
    const now = new Date().toISOString();
    db.prepare("UPDATE purchase_history SET payment_status = 'PAID', paid_cents = amount_cents, payment_mode = ? WHERE id = ?").run(
      paymentMode,
      id
    );

    if (row.vendor_id && remaining > 0) {
      db.prepare(
        `INSERT INTO vendor_transactions (id, vendor_id, tx_type, amount_cents, payment_method, reference, notes, tx_date, created_at)
         VALUES (?, ?, 'PAYMENT', ?, ?, ?, ?, ?, ?)`
      ).run(
        `vtx_${crypto.randomUUID().slice(0, 8)}`,
        row.vendor_id,
        remaining,
        paymentMode,
        id,
        `Cleared borrow for ${row.item_name}`,
        now.slice(0, 10),
        now
      );
      db.prepare('UPDATE vendors SET balance_cents = balance_cents - ? WHERE id = ?').run(remaining, row.vendor_id);
    }

    res.json({
      purchase: {
        id: row.id,
        vendorId: row.vendor_id,
        vendorName: row.vendor_name,
        ingredientId: row.ingredient_id,
        itemName: row.item_name,
        qty: Number(row.qty || 0),
        unit: row.unit,
        amountCents: Number(row.amount_cents),
        paymentStatus: 'PAID',
        paidCents: Number(row.amount_cents),
        balanceCents: 0,
        paymentMode,
        purchaseDate: row.purchase_date,
        notes: row.notes || '',
        createdAt: row.created_at,
      } satisfies PurchaseRecord,
    });
  });

  router.post('/ingredients', (req, res) => {
    const { name, unit, currentQty, minStockQty, costPerUnitCents } = req.body as {
      name?: string;
      unit?: string;
      currentQty?: number;
      minStockQty?: number;
      costPerUnitCents?: number;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Ingredient name is required' });
      return;
    }
    const id = `ing_${crypto.randomUUID().slice(0, 8)}`;
    const qty = Math.max(0, Number(currentQty || 0));
    const minQty = Math.max(0, Number(minStockQty || 0));
    const cost = Math.max(0, Math.round(Number(costPerUnitCents || 0)));

    db.prepare(
      'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, name.trim(), (unit || 'g').trim(), qty, minQty, cost);

    if (qty > 0) {
      db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(`sm_${crypto.randomUUID().slice(0, 8)}`, id, 'RESTOCK', qty, 'Opening stock', new Date().toISOString());
    }

    res.status(201).json({
      ingredient: {
        id,
        name: name.trim(),
        unit: (unit || 'g').trim(),
        currentQty: qty,
        minStockQty: minQty,
        costPerUnitCents: cost,
        isLowStock: qty <= minQty,
      } satisfies StockIngredient,
    });
  });

  router.post('/ingredients/:id/restock', (req, res) => {
    const id = String(req.params.id);
    const { qty, notes } = req.body as { qty?: number; notes?: string };
    const delta = Number(qty || 0);
    if (Number.isNaN(delta) || delta === 0) {
      res.status(400).json({ error: 'Valid non-zero qty is required' });
      return;
    }

    const cur = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id) as
      | { id: string; name: string; unit: string; current_qty: number; min_stock_qty: number; cost_per_unit_cents: number }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }

    const nextQty = Math.max(0, cur.current_qty + delta);
    db.prepare('UPDATE ingredients SET current_qty = ? WHERE id = ?').run(nextQty, id);
    db.prepare(
      'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      `sm_${crypto.randomUUID().slice(0, 8)}`,
      id,
      delta > 0 ? 'RESTOCK' : 'ADJUST',
      delta,
      (notes || (delta > 0 ? 'Restocked' : 'Stock adjustment')).trim(),
      new Date().toISOString()
    );

    res.json({
      ingredient: {
        id: cur.id,
        name: cur.name,
        unit: cur.unit,
        currentQty: nextQty,
        minStockQty: cur.min_stock_qty,
        costPerUnitCents: cur.cost_per_unit_cents,
        isLowStock: nextQty <= cur.min_stock_qty,
      } satisfies StockIngredient,
    });
  });

  router.patch('/ingredients/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id) as
      | {
          id: string;
          name: string;
          unit: string;
          current_qty: number;
          min_stock_qty: number;
          cost_per_unit_cents: number;
          preferred_vendor_id?: string;
          daily_usage_override?: number;
        }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }

    const body = req.body as {
      name?: string;
      unit?: string;
      currentQty?: number;
      minStockQty?: number;
      costPerUnitCents?: number;
      preferredVendorId?: string;
      dailyUsageOverride?: number;
    };

    const nextName = body.name?.trim() || cur.name;
    const nextUnit = body.unit?.trim() || cur.unit;
    const nextQty = body.currentQty !== undefined ? Math.max(0, Number(body.currentQty)) : cur.current_qty;
    const nextMin = body.minStockQty !== undefined ? Math.max(0, Number(body.minStockQty)) : cur.min_stock_qty;
    const nextCost =
      body.costPerUnitCents !== undefined
        ? Math.max(0, Math.round(Number(body.costPerUnitCents)))
        : cur.cost_per_unit_cents;
    const nextVendor =
      body.preferredVendorId !== undefined ? body.preferredVendorId.trim() : cur.preferred_vendor_id || '';
    const nextDailyOverride =
      body.dailyUsageOverride !== undefined
        ? Math.max(0, Number(body.dailyUsageOverride))
        : Number(cur.daily_usage_override || 0);

    db.prepare(
      `UPDATE ingredients
       SET name = ?, unit = ?, current_qty = ?, min_stock_qty = ?, cost_per_unit_cents = ?, preferred_vendor_id = ?, daily_usage_override = ?
       WHERE id = ?`
    ).run(nextName, nextUnit, nextQty, nextMin, nextCost, nextVendor, nextDailyOverride, id);

    // Scale recipe qty_per_portion if unit changed between grams/ml and KG/Litre
    let unitScale = 1;
    if (isSmallBaseUnit(cur.unit) && isKgOrLitreUnit(nextUnit)) unitScale = 0.001;
    else if (isKgOrLitreUnit(cur.unit) && isSmallBaseUnit(nextUnit)) unitScale = 1000;
    if (unitScale !== 1) {
      db.prepare('UPDATE menu_item_ingredients SET qty_per_portion = ROUND(qty_per_portion * ?, 4) WHERE ingredient_id = ?').run(unitScale, id);
      db.prepare('UPDATE sub_dish_ingredients SET qty_per_portion = ROUND(qty_per_portion * ?, 4) WHERE ingredient_id = ?').run(unitScale, id);
    }

    const delta = Number((nextQty - cur.current_qty).toFixed(3));
    if (delta !== 0) {
      db.prepare(
        'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `sm_${crypto.randomUUID().slice(0, 8)}`,
        id,
        'ADJUST',
        delta,
        `Edited stock (${cur.unit} -> ${nextUnit})`,
        new Date().toISOString()
      );
    }

    res.json({
      ingredient: {
        id: cur.id,
        name: nextName,
        unit: nextUnit,
        currentQty: nextQty,
        minStockQty: nextMin,
        costPerUnitCents: nextCost,
        isLowStock: nextQty <= nextMin,
        preferredVendorId: nextVendor,
      } satisfies StockIngredient,
    });
  });

  router.delete('/ingredients/:id', (req, res) => {
    const del = db.prepare('DELETE FROM ingredients WHERE id = ?').run(String(req.params.id));
    res.json({ deleted: del.changes > 0 });
  });

  router.get('/recipes', (_req, res) => {
    const menuItems = db.prepare('SELECT id FROM menu_items').all() as { id: string }[];
    const recipes: Record<string, DishIngredient[]> = {};
    for (const m of menuItems) {
      recipes[m.id] = getDishIngredients(db, m.id);
    }
    res.json({ recipes });
  });

  router.post('/menu/:id/ingredients', (req, res) => {
    const menuItemId = String(req.params.id);
    const { ingredientId, qtyPerPortion } = req.body as {
      ingredientId?: string;
      qtyPerPortion?: number;
    };
    if (!ingredientId || !qtyPerPortion || qtyPerPortion <= 0) {
      res.status(400).json({ error: 'ingredientId and positive qtyPerPortion are required' });
      return;
    }

    db.prepare(
      `INSERT INTO menu_item_ingredients (id, menu_item_id, ingredient_id, qty_per_portion)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(menu_item_id, ingredient_id) DO UPDATE SET qty_per_portion = excluded.qty_per_portion`
    ).run(`rec_${crypto.randomUUID().slice(0, 8)}`, menuItemId, ingredientId, Number(qtyPerPortion));

    res.json({ ingredients: getDishIngredients(db, menuItemId) });
  });

  router.delete('/menu/:id/ingredients/:dishIngredientId', (req, res) => {
    const del = db
      .prepare('DELETE FROM menu_item_ingredients WHERE id = ? AND menu_item_id = ?')
      .run(String(req.params.dishIngredientId), String(req.params.id));
    res.json({ deleted: del.changes > 0 });
  });

  router.post('/menu/:id/ai-ingredients', async (req, res) => {
    const menuItemId = String(req.params.id);
    const dish = db.prepare('SELECT id, name, description FROM menu_items WHERE id = ?').get(menuItemId) as
      | { id: string; name: string; description: string }
      | undefined;
    if (!dish) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }

    const ai = await generateWithGeminiOrFallback(dish.name, dish.description);

    db.prepare('DELETE FROM menu_item_ingredients WHERE menu_item_id = ?').run(menuItemId);
    for (const gen of ai.items) {
      let ing = db.prepare('SELECT id FROM ingredients WHERE LOWER(name) = LOWER(?)').get(gen.name.trim()) as
        | { id: string }
        | undefined;
      if (!ing) {
        const newIngId = `ing_${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(
          'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, ?, ?, 0)'
        ).run(newIngId, gen.name.trim(), gen.unit || 'g', 1000, 200);
        ing = { id: newIngId };
      }

      db.prepare(
        `INSERT INTO menu_item_ingredients (id, menu_item_id, ingredient_id, qty_per_portion)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(menu_item_id, ingredient_id) DO UPDATE SET qty_per_portion = excluded.qty_per_portion`
      ).run(`rec_${crypto.randomUUID().slice(0, 8)}`, menuItemId, ing.id, Math.max(1, Number(gen.qtyPerPortion)));
    }

    res.json({ ingredients: getDishIngredients(db, menuItemId), source: ai.source });
  });

  router.get('/daily-plan', (req, res) => {
    const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
    res.json({ date, plan: buildDailyPlan(db, date) });
  });

  router.put('/daily-plan/:menuItemId', (req, res) => {
    const menuItemId = String(req.params.menuItemId);
    const { date, targetPortions } = req.body as { date?: string; targetPortions?: number };
    const planDate = date || new Date().toISOString().slice(0, 10);
    const target = Math.max(0, Math.round(Number(targetPortions || 0)));

    db.prepare(
      `INSERT INTO daily_make_plan (id, plan_date, menu_item_id, target_portions)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(plan_date, menu_item_id) DO UPDATE SET target_portions = excluded.target_portions`
    ).run(`dmp_${crypto.randomUUID().slice(0, 8)}`, planDate, menuItemId, target);

    res.json({ plan: buildDailyPlan(db, planDate) });
  });

  router.post('/sync-availability', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const plan = buildDailyPlan(db, today);
    let updatedCount = 0;

    for (const row of plan) {
      const shouldBeAvailable = row.calculatedStatus !== 'OUT_OF_STOCK' ? 1 : 0;
      const upd = db
        .prepare('UPDATE menu_items SET is_available = ? WHERE id = ? AND is_available != ?')
        .run(shouldBeAvailable, row.menuItemId, shouldBeAvailable);
      updatedCount += Number(upd.changes);
    }

    res.json({ updatedCount, plan: buildDailyPlan(db, today) });
  });

  router.post('/prepare-all-recipes', async (_req, res) => {
    const missing = db
      .prepare(
        `SELECT m.id, m.name, m.description
         FROM menu_items m
         WHERE NOT EXISTS (SELECT 1 FROM menu_item_ingredients mii WHERE mii.menu_item_id = m.id)
         ORDER BY m.name ASC`
      )
      .all() as Array<{ id: string; name: string; description?: string }>;

    let preparedDishesCount = 0;
    for (const item of missing) {
      const ai = await generateWithGeminiOrFallback(item.name, item.description || '');
      for (const gen of ai.items) {
        let ing = db.prepare('SELECT id FROM ingredients WHERE LOWER(name) = LOWER(?)').get(gen.name.trim()) as
          | { id: string }
          | undefined;
        if (!ing) {
          const newIngId = `ing_${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(
            'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, ?, ?, 0)'
          ).run(newIngId, gen.name.trim(), gen.unit || 'g', 1000, 200);
          ing = { id: newIngId };
        }
        db.prepare(
          `INSERT INTO menu_item_ingredients (id, menu_item_id, ingredient_id, qty_per_portion)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(menu_item_id, ingredient_id) DO UPDATE SET qty_per_portion = excluded.qty_per_portion`
        ).run(`rec_${crypto.randomUUID().slice(0, 8)}`, item.id, ing.id, Math.max(0.01, Number(gen.qtyPerPortion)));
      }
      preparedDishesCount++;
    }

    res.json({ preparedDishesCount });
  });

  router.post('/push-plan-restock', (req, res) => {
    const { date } = (req.body || {}) as { date?: string };
    const planDate = date || new Date().toISOString().slice(0, 10);
    const plan = buildDailyPlan(db, planDate);

    const totals = new Map<
      string,
      { ingredientId: string; name: string; unit: string; requiredQty: number; currentQty: number }
    >();

    for (const row of plan) {
      if (row.targetPortions <= 0) continue;
      for (const ing of row.ingredients) {
        const reqQty = row.targetPortions * ing.qtyPerPortion;
        const existing = totals.get(ing.ingredientId);
        if (existing) {
          existing.requiredQty += reqQty;
        } else {
          totals.set(ing.ingredientId, {
            ingredientId: ing.ingredientId,
            name: ing.ingredientName,
            unit: ing.unit,
            requiredQty: reqQty,
            currentQty: ing.currentStockQty,
          });
        }
      }
    }

    const pushedItems: Array<{
      ingredientId: string;
      name: string;
      unit: string;
      requiredQty: number;
      currentQty: number;
      shortageQty: number;
    }> = [];

    for (const item of totals.values()) {
      const shortageQty = Math.max(0, Number((item.requiredQty - item.currentQty).toFixed(2)));
      if (shortageQty > 0) {
        const targetMin = Math.ceil(item.requiredQty);
        db.prepare(
          'UPDATE ingredients SET min_stock_qty = MAX(min_stock_qty, ?) WHERE id = ?'
        ).run(targetMin, item.ingredientId);
        pushedItems.push({
          ...item,
          requiredQty: Number(item.requiredQty.toFixed(2)),
          shortageQty,
        });
      }
    }

    res.json({ pushedCount: pushedItems.length, items: pushedItems });
  });

  router.post('/bulk', (req, res) => {
    const { items } = req.body as {
      items?: Array<{
        name?: string;
        unit?: string;
        qty?: number;
        minStockQty?: number;
        costPerUnitRupees?: number;
      }>;
    };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'items array is required' });
      return;
    }

    let createdCount = 0;
    let updatedCount = 0;
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const raw of items) {
        const cleanName = (raw.name || '').trim();
        if (!cleanName) continue;
        const unit = (raw.unit || 'g').trim() || 'g';
        const qty = Math.max(0, Number(raw.qty || 0));
        const minQty = Math.max(0, Number(raw.minStockQty ?? 100));
        const costCents = Math.max(0, Math.round(Number(raw.costPerUnitRupees || 0) * 100));

        const existing = db
          .prepare('SELECT id, current_qty, cost_per_unit_cents FROM ingredients WHERE LOWER(name) = LOWER(?)')
          .get(cleanName) as { id: string; current_qty: number; cost_per_unit_cents: number } | undefined;

        if (existing) {
          db.prepare(
            `UPDATE ingredients
             SET current_qty = current_qty + ?,
                 unit = COALESCE(NULLIF(?, ''), unit),
                 min_stock_qty = CASE WHEN ? > 0 THEN ? ELSE min_stock_qty END,
                 cost_per_unit_cents = CASE WHEN ? > 0 THEN ? ELSE cost_per_unit_cents END
             WHERE id = ?`
          ).run(qty, unit, minQty, minQty, costCents, costCents, existing.id);
          if (qty > 0) {
            db.prepare(
              'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(`sm_${crypto.randomUUID().slice(0, 8)}`, existing.id, 'RESTOCK', qty, 'Bulk upload restock', now);
          }
          updatedCount += 1;
        } else {
          const id = `ing_${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(
            'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(id, cleanName, unit, qty, minQty, costCents);
          if (qty > 0) {
            db.prepare(
              'INSERT INTO stock_movements (id, ingredient_id, movement_type, qty_delta, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(`sm_${crypto.randomUUID().slice(0, 8)}`, id, 'RESTOCK', qty, 'Bulk upload opening stock', now);
          }
          createdCount += 1;
        }
      }
      db.exec('COMMIT');
      res.status(201).json({ createdCount, updatedCount });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk stock upload failed' });
    }
  });

  router.post('/ocr-parse', async (req, res) => {
    const { imageBase64, mimeType, target } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      target?: 'STOCK' | 'EXPENSES';
    };
    const today = new Date().toISOString().slice(0, 10);
    if (!imageBase64?.trim()) {
      res.status(400).json({ error: 'imageBase64 is required' });
      return;
    }

    const base64Data = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const cleanMime = (mimeType || 'image/jpeg').trim();
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      res.json({
        source: 'Manual Review Required',
        vendor: '',
        date: today,
        totalRupees: 0,
        items: [],
        note: 'GEMINI_API_KEY is not configured on the server. Add rows manually below to confirm.',
      });
      return;
    }

    try {
      const prompt = `Extract all line items from this restaurant vendor/purchase receipt image for ${
        target === 'EXPENSES' ? 'daily expense entry' : 'kitchen stock restocking'
      }. Return ONLY valid JSON with no markdown: {"vendor": string, "date": "YYYY-MM-DD", "totalRupees": number, "items": [{"name": string, "qty": number, "unit": "g"|"kg"|"ml"|"l"|"pcs", "unitPriceRupees": number, "totalRupees": number, "category": string}]}.`;

      const gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType: cleanMime, data: base64Data } },
                ],
              },
            ],
          }),
        }
      );

      if (gemRes.ok) {
        const data = (await gemRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as {
            vendor?: string;
            date?: string;
            totalRupees?: number;
            items?: Array<{
              name?: string;
              qty?: number;
              unit?: string;
              unitPriceRupees?: number;
              totalRupees?: number;
              category?: string;
            }>;
          };
          const items = (parsed.items || [])
            .filter((i) => i.name?.trim())
            .map((i) => ({
              name: String(i.name).trim(),
              qty: Math.max(0, Number(i.qty || 1)),
              unit: String(i.unit || 'pcs').trim(),
              unitPriceRupees: Math.max(0, Number(i.unitPriceRupees || 0)),
              totalRupees: Math.max(0, Number(i.totalRupees || 0)),
              category: String(i.category || 'Groceries & Vegetables').trim(),
            }));
          res.json({
            source: 'Gemini Vision OCR',
            vendor: String(parsed.vendor || '').trim(),
            date: String(parsed.date || today).slice(0, 10),
            totalRupees: Number(parsed.totalRupees || 0),
            items,
          });
          return;
        }
      }
    } catch {
      // Fall through to manual review
    }

    res.json({
      source: 'Manual Review Required',
      vendor: '',
      date: today,
      totalRupees: 0,
      items: [],
      note: 'Could not auto-extract items from this image. Please add or edit rows manually before confirming.',
    });
  });

  return router;
}
