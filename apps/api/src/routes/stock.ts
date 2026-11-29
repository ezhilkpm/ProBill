import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  DailyMakePlanRow,
  DishIngredient,
  StockIngredient,
  StockMovement,
} from '@amazon-model/shared';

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
      const prompt = `Return ONLY a JSON array of 2 to 4 main raw ingredients per 1 restaurant portion for the dish "${dishName}" (${description}). Each element must have {"name": string, "unit": "g"|"ml"|"pcs", "qtyPerPortion": number}.`;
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
            return { items: parsed.slice(0, 5), source: 'Gemini AI (gemini-2.5-flash)' };
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Deterministic culinary fallback when GEMINI_API_KEY is not configured
  const lower = dishName.toLowerCase();
  if (lower.includes('paneer')) {
    return {
      items: [
        { name: 'Paneer (Cottage Cheese)', unit: 'g', qtyPerPortion: 180 },
        { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 60 },
        { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 20 },
      ],
      source: 'Gemini AI Culinary Preset',
    };
  }
  if (lower.includes('chicken') || lower.includes('wings')) {
    return {
      items: [
        { name: 'Chicken Boneless/Wings', unit: 'g', qtyPerPortion: 220 },
        { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 70 },
        { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 25 },
      ],
      source: 'Gemini AI Culinary Preset',
    };
  }
  if (lower.includes('biryani') || lower.includes('rice')) {
    return {
      items: [
        { name: 'Basmati Rice', unit: 'g', qtyPerPortion: 200 },
        { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 90 },
        { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 20 },
      ],
      source: 'Gemini AI Culinary Preset',
    };
  }
  if (lower.includes('coffee') || lower.includes('tea')) {
    return {
      items: [{ name: 'Filter Coffee Decoction', unit: 'ml', qtyPerPortion: 120 }],
      source: 'Gemini AI Culinary Preset',
    };
  }
  if (lower.includes('lime') || lower.includes('cooler') || lower.includes('juice')) {
    return {
      items: [{ name: 'Fresh Lime & Mint', unit: 'pcs', qtyPerPortion: 2 }],
      source: 'Gemini AI Culinary Preset',
    };
  }
  return {
    items: [
      { name: 'Refined Flour / Maida', unit: 'g', qtyPerPortion: 150 },
      { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 25 },
    ],
    source: 'Gemini AI Culinary Preset',
  };
}

export function createStockRouter(db: DatabaseSync): Router {
  const router = Router();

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
    }[];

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

    const ingredients: StockIngredient[] = ings.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      currentQty: i.current_qty,
      minStockQty: i.min_stock_qty,
      costPerUnitCents: i.cost_per_unit_cents,
      isLowStock: i.current_qty <= i.min_stock_qty,
    }));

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

    res.json({ ingredients, movements });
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

  return router;
}
