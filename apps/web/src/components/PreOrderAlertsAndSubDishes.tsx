'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  formatCurrency,
  type MenuItem,
  type MenuItemSubDishLink,
  type PreOrder,
  type StockIngredient,
  type SubDish,
} from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function PreOrderAdminAlerts({ onStatus }: { onStatus?: (msg: string) => void }) {
  const { api } = usePosStore();
  const [alerts, setAlerts] = useState<PreOrder[]>([]);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await api.getPreOrders();
      setAlerts(res.preOrders.filter((p) => p.status !== 'DELIVERED' && p.status !== 'CANCELLED'));
    } catch {
      // ignore background poll error
    }
  }, [api]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  if (alerts.length === 0) return null;

  return (
    <div className="card" style={{ borderLeft: '4px solid #f59e0b', background: '#fffbeb', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ fontSize: 16, color: '#92400e' }}>
          🔔 Pre-Order Preparation, Pre-Purchase &amp; Delivery Notifications ({alerts.length} Active)
        </strong>
        <a href="/preorder" className="btn btn-secondary" style={{ fontSize: 12, padding: '4px 10px' }}>
          Open Pre-Orders Page →
        </a>
      </div>

      {alerts.map((po) => {
        const shortages = (po.ingredientRequirements || []).filter((r) => r.shortageQty > 0);
        return (
          <div key={po.id} style={{ background: '#fff', border: '1px solid #fcd34d', borderRadius: 8, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <strong>{po.preorderNumber}</strong> · {po.customerName} ({po.primaryPhone}{po.secondaryPhone ? ` / ${po.secondaryPhone}` : ''})
                <div style={{ fontSize: 12, color: '#0369a1', fontWeight: 700 }}>
                  🕒 Deliver: {po.deliveryDate} {po.deliveryTime} · 📍 {po.deliveryAddress}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 12 }}>
                <span style={{ fontWeight: 800, background: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: 999 }}>
                  {po.status}
                </span>
                <div style={{ marginTop: 2 }}>
                  Total: <strong>{formatCurrency(po.totalCents)}</strong> · Bal: <strong style={{ color: '#b91c1c' }}>{formatCurrency(po.balanceDueCents)}</strong>
                </div>
              </div>
            </div>

            <div style={{ fontSize: 12, color: '#334155' }}>
              <strong>Prep Plan:</strong>{' '}
              {po.items
                .map((it) => `${it.quantity}× ${it.itemName}${it.subDishes.length ? ` (+ ${it.subDishes.map((s) => `${s.name}×${s.quantity}`).join(', ')})` : ''}`)
                .join(' | ')}
            </div>

            {shortages.length > 0 && (
              <div style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700 }}>
                ⚠️ Pre-Purchase Shortages: {shortages.map((s) => `${s.ingredientName} (short ${s.shortageQty} ${s.unit})`).join(', ')}
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {shortages.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={async () => {
                    const r = await api.pushPreOrderShortagesToRestock(po.id);
                    onStatus?.(r.message);
                  }}
                >
                  🛒 Push Shortages to Purchase List
                </button>
              )}
              {!po.prePurchaseDone && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={async () => {
                    await api.updatePreOrderStatus(po.id, { status: 'PURCHASE_READY', prePurchaseDone: true });
                    await loadAlerts();
                  }}
                >
                  ✅ Mark Pre-Purchase Done
                </button>
              )}
              {!po.prepDone && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={async () => {
                    await api.updatePreOrderStatus(po.id, { status: 'PREPARING', prepDone: true });
                    await loadAlerts();
                  }}
                >
                  🍳 Start Kitchen Prep
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: 11, padding: '4px 10px' }}
                onClick={async () => {
                  await api.updatePreOrderStatus(po.id, {
                    status: 'DELIVERED',
                    balancePaidCents: po.balancePaidCents + po.balanceDueCents,
                    balanceMethod: 'CASH',
                  });
                  onStatus?.(`Pre-order ${po.preorderNumber} delivered & notification completed.`);
                  await loadAlerts();
                }}
              >
                🚚 Mark Delivered (Complete Notification)
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MenuSubDishesManager({ menuItems }: { menuItems: MenuItem[] }) {
  const { api } = usePosStore();
  const [subDishes, setSubDishes] = useState<SubDish[]>([]);
  const [menuLinks, setMenuLinks] = useState<MenuItemSubDishLink[]>([]);
  const [ingredients, setIngredients] = useState<StockIngredient[]>([]);
  const [newSdName, setNewSdName] = useState('');
  const [newSdUnit, setNewSdUnit] = useState('1 cup');
  const [selectedMenuId, setSelectedMenuId] = useState(menuItems[0]?.id || '');
  const [linkSubDishId, setLinkSubDishId] = useState('');
  const [linkQtyPerMain, setLinkQtyPerMain] = useState(1);
  const [selectedSdId, setSelectedSdId] = useState('');
  const [ingId, setIngId] = useState('');
  const [ingQty, setIngQty] = useState('50');
  const [supplyPriceEdits, setSupplyPriceEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const [sdRes, stRes] = await Promise.all([api.getSubDishes(), api.getStock()]);
      setSubDishes(sdRes.subDishes);
      setMenuLinks(sdRes.menuLinks);
      setIngredients(stRes.ingredients);
      const priceMap: Record<string, string> = {};
      for (const s of sdRes.subDishes) {
        priceMap[s.id] = ((s.defaultPriceCents || 0) / 100).toFixed(2);
      }
      setSupplyPriceEdits(priceMap);
      if (!linkSubDishId && sdRes.subDishes.length > 0) setLinkSubDishId(sdRes.subDishes[0].id);
      if (!selectedSdId && sdRes.subDishes.length > 0) setSelectedSdId(sdRes.subDishes[0].id);
      if (!ingId && stRes.ingredients.length > 0) setIngId(stRes.ingredients[0].id);
    } catch {
      // ignore
    }
  }, [api, linkSubDishId, selectedSdId, ingId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedMenuId && menuItems.length > 0) setSelectedMenuId(menuItems[0].id);
  }, [menuItems, selectedMenuId]);

  const currentLinks = menuLinks.filter((l) => l.menuItemId === selectedMenuId);
  const activeSubDish = subDishes.find((s) => s.id === selectedSdId);
  const supplySubDishes = subDishes.filter((s) =>
    ['sd_banana_leaf', 'sd_water_bottle', 'sd_table_paper'].includes(s.id) ||
    ['banana leaf', 'water bottle', 'table paper'].includes(s.name.toLowerCase())
  );

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>🥗 Sub-Dishes &amp; Accompaniment Ingredients (Meals, Biryani, Idli/Dosa)</h2>
      {msg && <div style={{ fontSize: 12, color: '#047857', fontWeight: 700 }}>{msg}</div>}

      {supplySubDishes.length > 0 && (
        <div style={{ padding: 10, borderRadius: 8, background: '#f0fdf4', border: '1px solid #86efac', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13, color: '#14532d' }}>
            🍃 Pre-Order Default Supply Costs (Banana Leaf, Water Bottle, Table Paper — Checked by Default on Pre-Orders)
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
            {supplySubDishes.map((s) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fff', padding: '6px 8px', borderRadius: 6, border: '1px solid #bbf7d0' }}>
                <span style={{ fontSize: 12, fontWeight: 700, flex: 1 }}>
                  {s.name} ({s.unitLabel})
                </span>
                <span style={{ fontSize: 12 }}>₹</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  className="input"
                  style={{ width: 70, padding: '4px 6px', fontSize: 12 }}
                  value={supplyPriceEdits[s.id] ?? ((s.defaultPriceCents || 0) / 100).toFixed(2)}
                  onChange={(e) => setSupplyPriceEdits((prev) => ({ ...prev, [s.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={async () => {
                    const rupees = Number(supplyPriceEdits[s.id] ?? 0);
                    await api.updateSubDish(s.id, { defaultPriceCents: Math.max(0, Math.round(rupees * 100)) });
                    setMsg(`Updated ${s.name} cost to ₹${rupees.toFixed(2)} / ${s.unitLabel}.`);
                    await load();
                  }}
                >
                  Save
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        {/* Link sub-dishes to main menu item */}
        <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>1. Link Sub-Dishes to Main Menu Item</strong>
          <select className="input" value={selectedMenuId} onChange={(e) => setSelectedMenuId(e.target.value)}>
            {menuItems.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {currentLinks.length === 0 ? (
              <span style={{ fontSize: 12, color: 'var(--amz-muted)' }}>No sub-dishes linked yet.</span>
            ) : (
              currentLinks.map((l) => (
                <span key={l.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fef3c7', padding: '3px 8px', borderRadius: 6, fontSize: 12 }}>
                  {l.subDishName} (×{l.qtyPerMain})
                  <button
                    type="button"
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 800, color: '#b91c1c' }}
                    onClick={async () => {
                      await api.unlinkMenuItemSubDish(selectedMenuId, l.subDishId);
                      await load();
                    }}
                  >
                    ✕
                  </button>
                </span>
              ))
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <select className="input" value={linkSubDishId} onChange={(e) => setLinkSubDishId(e.target.value)}>
              {subDishes.map((sd) => (
                <option key={sd.id} value={sd.id}>
                  {sd.name} ({sd.unitLabel})
                </option>
              ))}
            </select>
            <input type="number" min={0.5} step={0.5} className="input" style={{ width: 70 }} value={linkQtyPerMain} onChange={(e) => setLinkQtyPerMain(Number(e.target.value))} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!selectedMenuId || !linkSubDishId) return;
                await api.linkMenuItemSubDish(selectedMenuId, { subDishId: linkSubDishId, qtyPerMain: linkQtyPerMain });
                setMsg('Linked sub-dish to menu item.');
                await load();
              }}
            >
              Link
            </button>
          </div>
        </div>

        {/* Create sub-dish & map ingredients */}
        <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>2. Sub-Dish Ingredients (Calculated in Stock &amp; Purchase List)</strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" placeholder="New sub-dish (e.g. Curd, Banana Leaf)" value={newSdName} onChange={(e) => setNewSdName(e.target.value)} />
            <input className="input" style={{ width: 100 }} placeholder="1 cup" value={newSdUnit} onChange={(e) => setNewSdUnit(e.target.value)} />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                if (!newSdName.trim()) return;
                const r = await api.createSubDish({ name: newSdName.trim(), unitLabel: newSdUnit.trim() || '1 portion' });
                setNewSdName('');
                setSelectedSdId(r.subDish.id);
                setMsg(`Created sub-dish "${r.subDish.name}".`);
                await load();
              }}
            >
              + Add
            </button>
          </div>

          <select className="input" value={selectedSdId} onChange={(e) => setSelectedSdId(e.target.value)}>
            {subDishes.map((sd) => (
              <option key={sd.id} value={sd.id}>
                {sd.name} ({sd.ingredients.length} ingredients)
              </option>
            ))}
          </select>

          {activeSubDish && (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {activeSubDish.ingredients.map((si) => (
                  <span key={si.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#e0f2fe', padding: '3px 8px', borderRadius: 6, fontSize: 12 }}>
                    {si.ingredientName}: {si.qtyPerPortion} {si.unit}
                    <button
                      type="button"
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 800, color: '#b91c1c' }}
                      onClick={async () => {
                        await api.deleteSubDishIngredient(activeSubDish.id, si.id);
                        await load();
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <select className="input" value={ingId} onChange={(e) => setIngId(e.target.value)}>
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
                <input type="number" min="0.1" step="0.1" className="input" style={{ width: 90 }} value={ingQty} onChange={(e) => setIngQty(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    if (!ingId) return;
                    await api.saveSubDishIngredient(activeSubDish.id, { ingredientId: ingId, qtyPerPortion: Number(ingQty || 1) });
                    setMsg(`Saved ingredient for ${activeSubDish.name}.`);
                    await load();
                  }}
                >
                  Save
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
