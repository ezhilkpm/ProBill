'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  DailyMakePlanRow,
  DishIngredient,
  MenuItem,
  StockIngredient,
  StockMovement,
} from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';
import { BulkAndOcrPanel } from '@/components/BulkAndOcrPanel';

type StockTab = 'stock' | 'recipes' | 'plan';

const INDIAN_MARKET_UNITS = [
  'KG',
  'Grams',
  'Bag',
  'Packet',
  'Litre',
  'ml',
  'Box',
  'Piece',
];

export default function StockPage() {
  const { api } = usePosStore();
  const [tab, setTab] = useState<StockTab>('stock');
  const [printMode, setPrintMode] = useState<'stock' | 'restock'>('stock');
  const [ingredients, setIngredients] = useState<StockIngredient[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [recipes, setRecipes] = useState<Record<string, DishIngredient[]>>({});
  const [plan, setPlan] = useState<DailyMakePlanRow[]>([]);
  const [planDate, setPlanDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [msg, setMsg] = useState<string | null>(null);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [pushingRestock, setPushingRestock] = useState(false);

  // Add Ingredient form (Indian market sale types)
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('KG');
  const [newQty, setNewQty] = useState('10');
  const [newMinQty, setNewMinQty] = useState('2');

  // Recipe editor
  const [selectedDishId, setSelectedDishId] = useState('mi_1');
  const [addIngId, setAddIngId] = useState('');
  const [addIngQty, setAddIngQty] = useState('100');

  const loadAll = useCallback(async () => {
    const [sRes, mRes, rRes, pRes] = await Promise.all([
      api.getStock(),
      api.getMenu({ includeUnavailable: true }),
      api.getMenuRecipes(),
      api.getDailyMakePlan(planDate),
    ]);
    setIngredients(sRes.ingredients);
    setMovements(sRes.movements);
    setMenuItems(mRes.items);
    setRecipes(rRes.recipes);
    setPlan(pRes.plan);
    if (!addIngId && sRes.ingredients.length > 0) {
      setAddIngId(sRes.ingredients[0].id);
    }
  }, [api, planDate, addIngId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const notify = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 3500);
  };

  const tabBtn = (id: StockTab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`btn ${tab === id ? 'btn-primary' : 'btn-secondary'}`}
    >
      {label}
    </button>
  );

  const currentDish = menuItems.find((m) => m.id === selectedDishId) || menuItems[0];
  const currentDishIngs = currentDish ? recipes[currentDish.id] || [] : [];
  const lowStockItems = ingredients.filter((i) => i.isLowStock);
  const restockHistory = movements.filter((m) => m.movementType === 'RESTOCK');

  const triggerPrint = (mode: 'stock' | 'restock') => {
    setPrintMode(mode);
    setTimeout(() => {
      if (typeof window !== 'undefined') window.print();
    }, 80);
  };

  return (
    <>
      {/* Print-Only Sheet (Separate Available Stock vs Restock List) */}
      <div className="printable-stock-report">
        <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: 8, marginBottom: 14 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>
            {printMode === 'stock'
              ? 'BistroPOS — Available Stock Sheet'
              : 'BistroPOS — Market Restock & Purchase List'}
          </h1>
          <div style={{ fontSize: 12 }}>Generated: {new Date().toLocaleString('en-IN')}</div>
        </div>

        {printMode === 'stock' ? (
          <>
            <h2 style={{ fontSize: 15, margin: '10px 0 6px' }}>
              Available Stock Inventory ({ingredients.length} Items)
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                  <th style={{ padding: 5 }}>Ingredient</th>
                  <th style={{ padding: 5 }}>Market Unit</th>
                  <th style={{ padding: 5 }}>Available Qty</th>
                  <th style={{ padding: 5 }}>Min Alert</th>
                  <th style={{ padding: 5 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {ingredients.map((ing) => (
                  <tr key={ing.id} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: 5 }}>{ing.name}</td>
                    <td style={{ padding: 5 }}>{ing.unit}</td>
                    <td style={{ padding: 5, fontWeight: 700 }}>{ing.currentQty} {ing.unit}</td>
                    <td style={{ padding: 5 }}>{ing.minStockQty} {ing.unit}</td>
                    <td style={{ padding: 5, fontWeight: 700 }}>
                      {ing.currentQty <= 0 ? 'OUT OF STOCK' : ing.isLowStock ? 'LOW STOCK' : 'AVAILABLE'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: 15, margin: '10px 0 6px' }}>
              Items to Restock / Buy ({lowStockItems.length} Items)
            </h2>
            {lowStockItems.length === 0 ? (
              <div style={{ marginBottom: 14 }}>All ingredients are sufficiently stocked.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                    <th style={{ padding: 5 }}>Item to Buy</th>
                    <th style={{ padding: 5 }}>Current</th>
                    <th style={{ padding: 5 }}>Daily Usage</th>
                    <th style={{ padding: 5 }}>Min → Max</th>
                    <th style={{ padding: 5 }}>Restock Qty Needed</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockItems.map((ing) => {
                    const suggested =
                      ing.recommendedRestockQty && ing.recommendedRestockQty > 0
                        ? ing.recommendedRestockQty
                        : Math.max(ing.minStockQty * 2 - ing.currentQty, ing.minStockQty);
                    return (
                      <tr key={ing.id} style={{ borderBottom: '1px solid #ddd' }}>
                        <td style={{ padding: 5, fontWeight: 700 }}>{ing.name}</td>
                        <td style={{ padding: 5 }}>{ing.currentQty} {ing.unit}</td>
                        <td style={{ padding: 5 }}>{ing.dailyUsageQty ?? 0} {ing.unit}/day</td>
                        <td style={{ padding: 5 }}>{ing.autoMinQty ?? ing.minStockQty} → {ing.autoMaxQty ?? ing.minStockQty * 10} {ing.unit}</td>
                        <td style={{ padding: 5, fontWeight: 700 }}>{suggested} {ing.unit}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <h2 style={{ fontSize: 15, margin: '10px 0 6px' }}>Recent Restock Log</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                  <th style={{ padding: 5 }}>Date</th>
                  <th style={{ padding: 5 }}>Ingredient</th>
                  <th style={{ padding: 5 }}>Qty Added</th>
                  <th style={{ padding: 5 }}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {restockHistory.slice(0, 20).map((m) => (
                  <tr key={m.id} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: 5 }}>{new Date(m.createdAt).toLocaleString('en-IN')}</td>
                    <td style={{ padding: 5 }}>{m.ingredientName}</td>
                    <td style={{ padding: 5, fontWeight: 700 }}>+{m.qtyDelta} {m.unit}</td>
                    <td style={{ padding: 5 }}>{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Interactive Screen UI */}
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 style={{ margin: 0 }}>📦 Stock, Ingredients (Gemini AI) &amp; Daily Make Plan</h1>
            <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
              Indian market sale units (KG, Grams, Bag, Packet, Litre, Box, Piece), restock tracking &amp; printable stock list.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {msg && (
              <div style={{ background: '#e6f4ea', color: '#007600', padding: '6px 12px', borderRadius: 6, fontWeight: 700 }}>
                {msg}
              </div>
            )}
            <button onClick={() => triggerPrint('stock')} className="btn btn-secondary">
              🖨️ Print Available Stock
            </button>
            <button onClick={() => triggerPrint('restock')} className="btn btn-primary">
              🖨️ Print Restock List
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {tabBtn('stock', '📦 Stock & Restock')}
          {tabBtn('recipes', '🥗 Dish Ingredients (Gemini AI)')}
          {tabBtn('plan', '📋 Daily Make Plan & Portions')}
        </div>

        {tab === 'stock' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <BulkAndOcrPanel mode="STOCK" onUploaded={loadAll} />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                await api.createStockIngredient({
                  name: newName,
                  unit: newUnit,
                  currentQty: Number(newQty || 0),
                  minStockQty: Number(newMinQty || 0),
                });
                setNewName('');
                await loadAll();
                notify('Ingredient added to Stock!');
              }}
              className="card"
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
            >
              <strong style={{ width: '100%' }}>+ Add Ingredient (Indian Market Sale Type)</strong>
              <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Ingredient name (e.g. Basmati Rice, Oil Tin, Masala)" value={newName} onChange={(e) => setNewName(e.target.value)} required />
              <select className="input" style={{ width: 120 }} value={newUnit} onChange={(e) => setNewUnit(e.target.value)}>
                {INDIAN_MARKET_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              <input className="input" style={{ width: 120 }} type="number" step="0.1" placeholder="Opening Qty" value={newQty} onChange={(e) => setNewQty(e.target.value)} />
              <input className="input" style={{ width: 120 }} type="number" step="0.1" placeholder="Min Alert Qty" value={newMinQty} onChange={(e) => setNewMinQty(e.target.value)} />
              <button type="submit" className="btn btn-primary">Add Stock</button>
            </form>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>
                  Available Stock ({ingredients.length}) · Low/Restock Needed ({lowStockItems.length})
                </h2>
              </div>
              {ingredients.map((ing) => (
                <div
                  key={ing.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid #eee',
                    paddingBottom: 8,
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {ing.name}{' '}
                      <span style={{ fontSize: 11, color: '#007185', background: '#f0f7f8', padding: '2px 6px', borderRadius: 4 }}>
                        {ing.unit}
                      </span>{' '}
                      {ing.currentQty <= 0 ? (
                        <span style={{ color: '#b12704', fontSize: 12 }}>🚫 OUT OF STOCK</span>
                      ) : ing.isLowStock ? (
                        <span style={{ color: '#b76e00', fontSize: 12 }}>⚠️ LOW STOCK</span>
                      ) : (
                        <span style={{ color: '#007600', fontSize: 12 }}>✅ AVAILABLE</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Available: <strong>{ing.currentQty} {ing.unit}</strong> · Min Alert: {ing.minStockQty} {ing.unit}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={async () => {
                        const q = prompt(`Restock quantity (${ing.unit}) for ${ing.name}:`, '10');
                        if (q !== null && Number(q) !== 0) {
                          const note = prompt('Supplier / Restock Note (optional):', 'Market purchase') || 'Market purchase';
                          await api.restockIngredient(ing.id, { qty: Number(q), notes: note });
                          await loadAll();
                          notify(`Restocked ${ing.name}`);
                        }
                      }}
                      className="btn btn-primary"
                      style={{ fontSize: 12, padding: '5px 12px' }}
                    >
                      + Restock
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteStockIngredient(ing.id);
                        await loadAll();
                        notify(`Deleted ${ing.name}`);
                      }}
                      className="btn btn-secondary"
                      style={{ fontSize: 12, color: '#b12704' }}
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>📜 Restock &amp; Usage Details</h2>
              {movements.length === 0 ? (
                <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No stock movements yet.</div>
              ) : (
                movements.map((m) => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid #f0f0f0', paddingBottom: 5 }}>
                    <span>
                      <strong>{m.ingredientName}</strong> ({m.movementType}) — {m.notes} ·{' '}
                      <span style={{ color: 'var(--amz-muted)', fontSize: 11 }}>
                        {new Date(m.createdAt).toLocaleString('en-IN')}
                      </span>
                    </span>
                    <strong style={{ color: m.qtyDelta >= 0 ? '#007600' : '#b12704' }}>
                      {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta} {m.unit}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'recipes' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 16, alignItems: 'start' }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>Select Dish</h2>
              {menuItems.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedDishId(m.id)}
                  style={{
                    textAlign: 'left',
                    padding: 10,
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: currentDish?.id === m.id ? '#fff4e5' : '#fff',
                    border: currentDish?.id === m.id ? '2px solid #f08804' : '1px solid var(--amz-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{m.name}</span>
                  <span style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    {(recipes[m.id] || []).length} ing
                  </span>
                </button>
              ))}
            </div>

            {currentDish && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>🥗 {currentDish.name} — Ingredients / Portion</h2>
                  <button
                    onClick={async () => {
                      const res = await api.generateAiIngredients(currentDish.id);
                      await loadAll();
                      notify(`Generated ${res.ingredients.length} ingredients via ${res.source}!`);
                    }}
                    className="btn btn-primary"
                  >
                    ✨ Generate with Gemini AI
                  </button>
                </div>

                {currentDishIngs.length === 0 ? (
                  <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>
                    No ingredients mapped yet. Click <strong>✨ Generate with Gemini AI</strong> or add manually below.
                  </div>
                ) : (
                  currentDishIngs.map((ing) => (
                    <div key={ing.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #eee', paddingBottom: 8 }}>
                      <div>
                        <strong>{ing.ingredientName}</strong>
                        <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                          Per Portion: <strong>{ing.qtyPerPortion} {ing.unit}</strong> · In Stock: {ing.currentStockQty} {ing.unit}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={async () => {
                            const q = prompt(`New qty (${ing.unit}) per portion:`, String(ing.qtyPerPortion));
                            if (q !== null && Number(q) > 0) {
                              await api.upsertDishIngredient(currentDish.id, {
                                ingredientId: ing.ingredientId,
                                qtyPerPortion: Number(q),
                              });
                              await loadAll();
                            }
                          }}
                          className="btn btn-secondary"
                          style={{ fontSize: 12 }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={async () => {
                            await api.deleteDishIngredient(currentDish.id, ing.id);
                            await loadAll();
                          }}
                          className="btn btn-secondary"
                          style={{ fontSize: 12, color: '#b12704' }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!addIngId) return;
                    await api.upsertDishIngredient(currentDish.id, {
                      ingredientId: addIngId,
                      qtyPerPortion: Number(addIngQty || 100),
                    });
                    await loadAll();
                    notify('Ingredient added to recipe!');
                  }}
                  style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--amz-border)', flexWrap: 'wrap' }}
                >
                  <select className="input" style={{ flex: 2 }} value={addIngId} onChange={(e) => setAddIngId(e.target.value)}>
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                  <input className="input" style={{ width: 110 }} type="number" step="0.1" placeholder="Qty/portion" value={addIngQty} onChange={(e) => setAddIngQty(e.target.value)} />
                  <button type="submit" className="btn btn-secondary">+ Add Ingredient</button>
                </form>
              </div>
            )}
          </div>
        )}

        {tab === 'plan' && (() => {
          const consolidatedMap = new Map<
            string,
            {
              ingredientId: string;
              name: string;
              unit: string;
              requiredQty: number;
              currentQty: number;
              dishes: string[];
            }
          >();
          for (const row of plan) {
            if (row.targetPortions <= 0) continue;
            for (const ing of row.ingredients) {
              const reqQty = row.targetPortions * ing.qtyPerPortion;
              const existing = consolidatedMap.get(ing.ingredientId);
              const dishLabel = `${row.menuItemName} (${row.targetPortions})`;
              if (existing) {
                existing.requiredQty += reqQty;
                if (!existing.dishes.includes(dishLabel)) existing.dishes.push(dishLabel);
              } else {
                consolidatedMap.set(ing.ingredientId, {
                  ingredientId: ing.ingredientId,
                  name: ing.ingredientName,
                  unit: ing.unit,
                  requiredQty: reqQty,
                  currentQty: ing.currentStockQty,
                  dishes: [dishLabel],
                });
              }
            }
          }
          const consolidated = Array.from(consolidatedMap.values())
            .map((item) => ({
              ...item,
              requiredQty: Number(item.requiredQty.toFixed(2)),
              shortageQty: Math.max(0, Number((item.requiredQty - item.currentQty).toFixed(2))),
            }))
            .sort((a, b) => b.shortageQty - a.shortageQty || a.name.localeCompare(b.name));
          const plannedDishCount = plan.filter((r) => r.targetPortions > 0).length;
          const shortageCount = consolidated.filter((c) => c.shortageQty > 0).length;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>Plan Date:</strong>
                  <input type="date" className="input" style={{ width: 'auto' }} value={planDate} onChange={(e) => setPlanDate(e.target.value)} />
                </div>
                <button
                  onClick={async () => {
                    const res = await api.syncStockAvailability();
                    await loadAll();
                    notify(`Synced menu availability (${res.updatedCount} item(s) updated from Stock)!`);
                  }}
                  className="btn btn-primary"
                >
                  🔄 Sync Available / Out-of-Stock to Menu
                </button>
              </div>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 15 }}>📋 Planned Dishes & Target Portions</strong>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Enter target portions (e.g. 65 Briyani) to calculate whole ingredient requirements and validate against stock.
                    </div>
                  </div>
                </div>

                {plan.map((row) => (
                  <div
                    key={row.menuItemId}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      borderBottom: '1px solid #eee',
                      paddingBottom: 12,
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ fontWeight: 800, fontSize: 15 }}>
                          {row.menuItemName}{' '}
                          <span
                            style={{
                              fontSize: 12,
                              color:
                                row.calculatedStatus === 'OUT_OF_STOCK'
                                  ? '#b12704'
                                  : row.calculatedStatus === 'LOW_STOCK'
                                    ? '#b76e00'
                                    : '#007600',
                            }}
                          >
                            [{row.calculatedStatus}]
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                          Max Makeable from Stock: <strong>{row.maxMakeablePortions} portions</strong> · Menu Status:{' '}
                          <strong>{row.isAvailable ? 'AVAILABLE' : 'OUT OF STOCK'}</strong>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={aiBusyId === row.menuItemId}
                          className="btn btn-secondary"
                          style={{ fontSize: 12 }}
                          onClick={async () => {
                            setAiBusyId(row.menuItemId);
                            try {
                              const res = await api.generateAiIngredients(row.menuItemId);
                              await loadAll();
                              notify(`✨ Prepared ${res.ingredients.length} ingredients for ${row.menuItemName} (${res.source})`);
                            } finally {
                              setAiBusyId(null);
                            }
                          }}
                        >
                          {aiBusyId === row.menuItemId ? '🤖 Preparing...' : '🤖 AI Prepare Ingredients'}
                        </button>
                        <span style={{ fontSize: 13 }}>Target Portions:</span>
                        <input
                          key={`${row.menuItemId}-${row.targetPortions}`}
                          type="number"
                          min="0"
                          className="input"
                          style={{ width: 85, padding: '4px 8px' }}
                          defaultValue={row.targetPortions}
                          onBlur={async (e) => {
                            const val = Number(e.target.value || 0);
                            if (val !== row.targetPortions) {
                              await api.updateDailyMakeTarget(row.menuItemId, { date: planDate, targetPortions: val });
                              await loadAll();
                            }
                          }}
                        />
                      </div>
                    </div>

                    {row.ingredients.length === 0 ? (
                      <div style={{ fontSize: 12, color: '#b76e00' }}>
                        ⚠️ No ingredients linked yet — click <strong>🤖 AI Prepare Ingredients</strong> or add in Dish Ingredients tab.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {row.ingredients.map((ing) => {
                          const reqQty = row.targetPortions * ing.qtyPerPortion;
                          const isShortage = row.targetPortions > 0 && reqQty > ing.currentStockQty;
                          return (
                            <div
                              key={ing.ingredientId}
                              style={{
                                fontSize: 12,
                                padding: '4px 8px',
                                borderRadius: 6,
                                border: `1px solid ${isShortage ? '#f5c2c7' : '#d5d9d9'}`,
                                background: isShortage ? '#fff5f5' : '#f7fafa',
                                color: isShortage ? '#b12704' : '#0f1111',
                              }}
                            >
                              <strong>{ing.ingredientName}</strong>: {ing.qtyPerPortion} {ing.unit}/portion
                              {row.targetPortions > 0 && (
                                <>
                                  {' '}
                                  × {row.targetPortions} = <strong>{Number(reqQty.toFixed(2))} {ing.unit}</strong>{' '}
                                  <span style={{ color: 'var(--amz-muted)' }}>(Stock: {ing.currentStockQty})</span>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16 }}>🧮 Overall Required Ingredients ({consolidated.length})</h3>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Planned Dishes: <strong>{plannedDishCount}</strong> · Shortages vs Current Stock:{' '}
                      <strong style={{ color: shortageCount > 0 ? '#b12704' : '#007600' }}>{shortageCount}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={pushingRestock || shortageCount === 0}
                      className="btn btn-primary"
                      onClick={async () => {
                        setPushingRestock(true);
                        try {
                          const res = await api.pushDailyPlanToRestock(planDate);
                          await loadAll();
                          notify(`📥 Pushed ${res.pushedCount} required ingredient(s) to Restock List!`);
                        } finally {
                          setPushingRestock(false);
                        }
                      }}
                    >
                      {pushingRestock ? 'Pushing...' : `📥 Push Shortages to Restock List (${shortageCount})`}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => triggerPrint('restock')}>
                      🖨️ Print Restock List
                    </button>
                  </div>
                </div>

                {consolidated.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                    Set Target Portions (&gt; 0) on any dish above to calculate overall required ingredients.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                          <th style={{ padding: '8px 6px' }}>Ingredient</th>
                          <th style={{ padding: '8px 6px' }}>Planned Dishes</th>
                          <th style={{ padding: '8px 6px' }}>Total Required</th>
                          <th style={{ padding: '8px 6px' }}>Current Stock</th>
                          <th style={{ padding: '8px 6px' }}>Shortage</th>
                          <th style={{ padding: '8px 6px' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {consolidated.map((item) => (
                          <tr key={item.ingredientId} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ padding: '8px 6px', fontWeight: 700 }}>{item.name}</td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: 'var(--amz-muted)' }}>
                              {item.dishes.join(', ')}
                            </td>
                            <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                              {item.requiredQty} {item.unit}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              {item.currentQty} {item.unit}
                            </td>
                            <td style={{ padding: '8px 6px', fontWeight: 700, color: item.shortageQty > 0 ? '#b12704' : '#007600' }}>
                              {item.shortageQty > 0 ? `${item.shortageQty} ${item.unit}` : '0'}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: item.shortageQty > 0 ? '#fff5f5' : '#e6f4ea',
                                  color: item.shortageQty > 0 ? '#b12704' : '#007600',
                                }}
                              >
                                {item.shortageQty > 0 ? 'NEED RESTOCK' : 'SUFFICIENT'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </>
  );
}
