'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  formatCurrency,
  type DailyMakePlanRow,
  type DishIngredient,
  type MenuItem,
  type PurchaseRecord,
  type StockIngredient,
  type StockMovement,
  type VendorRecord,
  type VendorRestockGroup,
} from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';
import { BulkAndOcrPanel } from '@/components/BulkAndOcrPanel';

type StockTab = 'stock' | 'recipes' | 'plan' | 'purchases';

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
  const [printMode, setPrintMode] = useState<'stock' | 'restock' | 'purchases'>('stock');
  const [printVendorId, setPrintVendorId] = useState<string | null>(null);
  const [restaurantInfo, setRestaurantInfo] = useState<{ name: string; address: string; phone: string }>({
    name: 'Classic Restaurant',
    address: '',
    phone: '',
  });
  const [ingredients, setIngredients] = useState<StockIngredient[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [stockMinDays, setStockMinDays] = useState('1');
  const [stockMaxDays, setStockMaxDays] = useState('10');
  const [vendorRestockGroups, setVendorRestockGroups] = useState<VendorRestockGroup[]>([]);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [purVendorId, setPurVendorId] = useState('');
  const [purIngId, setPurIngId] = useState('');
  const [purItemName, setPurItemName] = useState('');
  const [purQty, setPurQty] = useState('10');
  const [purUnit, setPurUnit] = useState('KG');
  const [purAmount, setPurAmount] = useState('');
  const [purStatus, setPurStatus] = useState<'PAID' | 'BORROW' | 'PARTIAL'>('PAID');
  const [purPaid, setPurPaid] = useState('');
  const [purMode, setPurMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [purDate, setPurDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [purNotes, setPurNotes] = useState('');
  const [filterVendorId, setFilterVendorId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [editingIng, setEditingIng] = useState<{
    id: string;
    name: string;
    unit: string;
    currentQty: string;
    minStockQty: string;
    costRupees: string;
    preferredVendorId: string;
    dailyUsageOverride: string;
  } | null>(null);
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
    const [sRes, mRes, rRes, pRes, vRes, purRes, cfgRes] = await Promise.all([
      api.getStock(),
      api.getMenu({ includeUnavailable: true }),
      api.getMenuRecipes(),
      api.getDailyMakePlan(planDate),
      api.getVendors().catch(() => ({ vendors: [] as VendorRecord[] })),
      api
        .getPurchases({
          vendorId: filterVendorId || undefined,
          paymentStatus: filterStatus || undefined,
          fromDate: filterFrom || undefined,
          toDate: filterTo || undefined,
        })
        .catch(() => ({ purchases: [] as PurchaseRecord[] })),
      api.getConfig().catch(() => null),
    ]);
    if (cfgRes?.billSettings) {
      setRestaurantInfo({
        name: cfgRes.billSettings.restaurantName || 'Restaurant',
        address: cfgRes.billSettings.addressLine || '',
        phone: cfgRes.billSettings.phone || '',
      });
    }
    setIngredients(sRes.ingredients);
    setMovements(sRes.movements);
    if (sRes.stockMinDays) setStockMinDays(String(sRes.stockMinDays));
    if (sRes.stockMaxDays) setStockMaxDays(String(sRes.stockMaxDays));
    setVendorRestockGroups(sRes.vendorRestockGroups || []);
    setMenuItems(mRes.items);
    setRecipes(rRes.recipes);
    setPlan(pRes.plan);
    setVendors(vRes.vendors || []);
    setPurchases(purRes.purchases || []);
    if (!addIngId && sRes.ingredients.length > 0) {
      setAddIngId(sRes.ingredients[0].id);
    }
    if (!purIngId && sRes.ingredients.length > 0) {
      setPurIngId(sRes.ingredients[0].id);
      setPurUnit(sRes.ingredients[0].unit);
    }
  }, [api, planDate, addIngId, purIngId, filterVendorId, filterStatus, filterFrom, filterTo]);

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

  const triggerPrint = (mode: 'stock' | 'restock' | 'purchases', vendorId: string | null = null) => {
    setPrintMode(mode);
    setPrintVendorId(vendorId);
    setTimeout(() => {
      if (typeof window !== 'undefined') window.print();
    }, 80);
  };

  const buildWhatsAppOrderText = (groups: VendorRestockGroup[]) => {
    const dateStr = new Date().toLocaleDateString('en-IN');
    const lines: string[] = [`*${restaurantInfo.name} — Daily Purchase Order (${dateStr})*`, ''];
    for (const vg of groups) {
      lines.push(`*${vg.vendorName}:*`);
      for (const it of vg.items) {
        lines.push(`• ${it.name}: ${it.recommendedRestockQty} ${it.unit}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  };

  const sharePurchaseOrderWhatsApp = (groups: VendorRestockGroup[]) => {
    const text = buildWhatsAppOrderText(groups);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (typeof window !== 'undefined') {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
    notify('💬 Copied & opened WhatsApp Purchase Order!');
  };

  const downloadPurchaseOrderImage = (groups: VendorRestockGroup[], label = 'All-Vendors') => {
    if (typeof document === 'undefined') return;
    const totalLines = groups.reduce((s, g) => s + 2 + g.items.length, 0);
    const width = 900;
    const lineHeight = 32;
    const height = Math.max(320, 160 + totalLines * lineHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#131921';
    ctx.fillRect(0, 0, width, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${restaurantInfo.name} — Purchase Order`, 28, 42);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#febd69';
    ctx.fillText(
      `Generated: ${new Date().toLocaleString('en-IN')}${restaurantInfo.phone ? `  |  Ph: ${restaurantInfo.phone}` : ''}`,
      28,
      72
    );

    let y = 132;
    for (const vg of groups) {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(24, y - 24, width - 48, 34);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(`${vg.vendorName}${vg.vendorPhone ? ` (${vg.vendorPhone})` : ''}`, 36, y);
      y += 34;

      ctx.font = '16px sans-serif';
      for (const it of vg.items) {
        ctx.fillStyle = '#1e293b';
        ctx.fillText(`•  ${it.name}`, 46, y);
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = '#b12704';
        ctx.fillText(`${it.recommendedRestockQty} ${it.unit}`, width - 220, y);
        ctx.font = '16px sans-serif';
        y += lineHeight;
      }
      y += 14;
    }

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurantInfo.name.replace(/\s+/g, '-')}-Purchase-Order-${label}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    notify('🖼️ Downloaded Purchase Order PNG image (ready for WhatsApp)!');
  };

  const exportPurchasesCsv = () => {
    const header = ['Date', 'Vendor', 'Item', 'Qty', 'Unit', 'Total Amount (INR)', 'Paid (INR)', 'Balance/Borrow (INR)', 'Status', 'Mode', 'Notes'];
    const rows = purchases.map((p) => [
      p.purchaseDate,
      `"${p.vendorName.replace(/"/g, '""')}"`,
      `"${p.itemName.replace(/"/g, '""')}"`,
      p.qty,
      p.unit,
      (p.amountCents / 100).toFixed(2),
      (p.paidCents / 100).toFixed(2),
      (p.balanceCents / 100).toFixed(2),
      p.paymentStatus,
      p.paymentMode,
      `"${(p.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `purchase-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {/* Print-Only Sheet (Separate Available Stock vs Restock List) */}
      <div className="printable-stock-report">
        <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: 8, marginBottom: 14 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>
            {printMode === 'stock'
              ? `${restaurantInfo.name} — Available Stock Sheet`
              : printMode === 'purchases'
                ? `${restaurantInfo.name} — Purchase History (Vendor, Paid & Borrow)`
                : `${restaurantInfo.name} — Vendor-Wise Purchase Order`}
          </h1>
          {(restaurantInfo.address || restaurantInfo.phone) && (
            <div style={{ fontSize: 12 }}>
              {[restaurantInfo.address, restaurantInfo.phone ? `Ph: ${restaurantInfo.phone}` : ''].filter(Boolean).join(' · ')}
            </div>
          )}
          <div style={{ fontSize: 12 }}>Generated: {new Date().toLocaleString('en-IN')}</div>
        </div>

        {printMode === 'purchases' ? (
          <>
            <h2 style={{ fontSize: 15, margin: '10px 0 6px' }}>
              Purchase History ({purchases.length} Records)
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                  <th style={{ padding: 5 }}>Date</th>
                  <th style={{ padding: 5 }}>Vendor</th>
                  <th style={{ padding: 5 }}>Item</th>
                  <th style={{ padding: 5 }}>Qty</th>
                  <th style={{ padding: 5 }}>Amount</th>
                  <th style={{ padding: 5 }}>Paid</th>
                  <th style={{ padding: 5 }}>Borrow/Due</th>
                  <th style={{ padding: 5 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: 5 }}>{p.purchaseDate}</td>
                    <td style={{ padding: 5 }}>{p.vendorName}</td>
                    <td style={{ padding: 5 }}>{p.itemName}</td>
                    <td style={{ padding: 5 }}>{p.qty} {p.unit}</td>
                    <td style={{ padding: 5, fontWeight: 700 }}>{formatCurrency(p.amountCents)}</td>
                    <td style={{ padding: 5 }}>{formatCurrency(p.paidCents)}</td>
                    <td style={{ padding: 5 }}>{formatCurrency(p.balanceCents)}</td>
                    <td style={{ padding: 5, fontWeight: 700 }}>{p.paymentStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : printMode === 'stock' ? (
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
          (() => {
            const targetGroups = printVendorId
              ? vendorRestockGroups.filter((g) => g.vendorId === printVendorId)
              : vendorRestockGroups;
            return targetGroups.length === 0 ? (
              <div style={{ marginBottom: 14 }}>All ingredients are sufficiently stocked.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {targetGroups.map((vg) => (
                  <div
                    key={vg.vendorId}
                    style={{
                      border: '1px solid #000',
                      borderRadius: 6,
                      padding: 10,
                      breakInside: 'avoid',
                    }}
                  >
                    <div style={{ fontSize: 15, fontWeight: 800, borderBottom: '1px solid #000', paddingBottom: 4, marginBottom: 8 }}>
                      {vg.vendorName} {vg.vendorPhone ? `· Ph: ${vg.vendorPhone}` : ''}
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #999', textAlign: 'left' }}>
                          <th style={{ padding: 5 }}>Item</th>
                          <th style={{ padding: 5, textAlign: 'right' }}>Order Qty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vg.items.map((it) => {
                          const qtyDisplay =
                            it.recommendedRestockQty >= 1
                              ? Math.round(it.recommendedRestockQty)
                              : it.recommendedRestockQty;
                          return (
                            <tr key={it.ingredientId} style={{ borderBottom: '1px solid #eee' }}>
                              <td style={{ padding: 5, fontWeight: 700 }}>{it.name}</td>
                              <td style={{ padding: 5, fontWeight: 800, textAlign: 'right' }}>
                                {qtyDisplay} {it.unit}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            );
          })()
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
          {tabBtn('purchases', '🧾 Purchase History & Vendor Orders')}
        </div>

        {tab === 'stock' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderLeft: '4px solid var(--amz-orange)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 15 }}>📐 Stock Plan Setup (Minimum Days → Maximum Days Auto-Restock)</strong>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    Example: Daily usage 50 KG × Min 1 day = triggers restock at 50 KG → calculates Max 10 days = 500 KG needed.
                  </div>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.updateStockPlanDays({
                      stockMinDays: Math.max(1, Number(stockMinDays || 1)),
                      stockMaxDays: Math.max(1, Number(stockMaxDays || 10)),
                    });
                    await loadAll();
                    notify(`✅ Updated Stock Plan: Min ${stockMinDays} day(s) → Max ${stockMaxDays} day(s)`);
                  }}
                  style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700 }}>
                    Min Stock (Days)
                    <input className="input" type="number" min="1" max="90" style={{ width: 95 }} value={stockMinDays} onChange={(e) => setStockMinDays(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700 }}>
                    Max / Restock (Days)
                    <input className="input" type="number" min="1" max="180" style={{ width: 105 }} value={stockMaxDays} onChange={(e) => setStockMaxDays(e.target.value)} />
                  </label>
                  <button type="submit" className="btn btn-primary">
                    Save Plan Days
                  </button>
                </form>
              </div>
            </div>

            {vendorRestockGroups.length > 0 && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 15 }}>🚚 Vendor-Wise Purchase Order ({vendorRestockGroups.length} Vendor Group(s))</strong>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Separated by vendor ({restaurantInfo.name}) for {stockMaxDays} day(s) max stock — print/PDF, download PNG, or share on WhatsApp.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => triggerPrint('restock', null)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                      🖨️ Print / PDF All
                    </button>
                    <button type="button" onClick={() => downloadPurchaseOrderImage(vendorRestockGroups, 'All')} className="btn btn-secondary" style={{ fontSize: 12 }}>
                      🖼️ Save PNG Image
                    </button>
                    <button type="button" onClick={() => sharePurchaseOrderWhatsApp(vendorRestockGroups)} className="btn btn-primary" style={{ fontSize: 12 }}>
                      💬 Share WhatsApp
                    </button>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10 }}>
                  {vendorRestockGroups.map((vg) => (
                    <div key={vg.vendorId} style={{ border: '1px solid var(--amz-border)', borderRadius: 8, padding: 10, background: '#fafafa', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <div>
                          <strong>{vg.vendorName}</strong>
                          <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>{vg.vendorPhone || 'No phone'}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="btn btn-secondary" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => triggerPrint('restock', vg.vendorId)}>
                            🖨️ PDF
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => downloadPurchaseOrderImage([vg], vg.vendorName.replace(/\s+/g, '-'))}>
                            🖼️ PNG
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => sharePurchaseOrderWhatsApp([vg])}>
                            💬 WA
                          </button>
                        </div>
                      </div>
                      {vg.items.map((it) => (
                        <div key={it.ingredientId} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #eee', paddingTop: 4 }}>
                          <span>
                            <strong>{it.name}</strong> (Now: {it.currentQty} {it.unit} · {it.dailyUsageQty}/day)
                          </span>
                          <span style={{ fontWeight: 800, color: '#b12704' }}>
                            Order {it.recommendedRestockQty} {it.unit}
                          </span>
                        </div>
                      ))}
                      {vg.totalEstimatedCostCents > 0 && (
                        <div style={{ fontSize: 12, fontWeight: 700, borderTop: '1px solid #ddd', paddingTop: 4, textAlign: 'right', color: '#007600' }}>
                          Est. Total: {formatCurrency(vg.totalEstimatedCostCents)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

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
                      Available: <strong>{ing.currentQty} {ing.unit}</strong> · Min Alert: {ing.autoMinQty ?? ing.minStockQty} {ing.unit} · Daily Need:{' '}
                      <strong>{ing.dailyUsageQty ?? 0} {ing.unit}/day</strong> · Max ({stockMaxDays}d): {ing.autoMaxQty ?? ing.minStockQty * Number(stockMaxDays || 10)} {ing.unit}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingIng({
                          id: ing.id,
                          name: ing.name,
                          unit: ing.unit,
                          currentQty: String(ing.currentQty),
                          minStockQty: String(ing.minStockQty),
                          costRupees: String((ing.costPerUnitCents || 0) / 100),
                          preferredVendorId: ing.preferredVendorId || '',
                          dailyUsageOverride: String(ing.dailyUsageOverride || 0),
                        })
                      }
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 12px' }}
                    >
                      ✏️ Edit
                    </button>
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
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={aiBusyId === '__ALL__'}
                    onClick={async () => {
                      setAiBusyId('__ALL__');
                      try {
                        const res = await api.prepareAllMissingRecipes();
                        await loadAll();
                        notify(`🤖 AI prepared ingredients for ${res.preparedDishesCount} dish(es)!`);
                      } finally {
                        setAiBusyId(null);
                      }
                    }}
                    className="btn btn-secondary"
                  >
                    {aiBusyId === '__ALL__' ? '🤖 Preparing All...' : '🤖 AI Prepare All Missing Dishes'}
                  </button>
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

        {tab === 'purchases' && (() => {
          const totalPurCents = purchases.reduce((s, p) => s + p.amountCents, 0);
          const totalPaidCents = purchases.reduce((s, p) => s + p.paidCents, 0);
          const totalBorrowCents = purchases.reduce((s, p) => s + p.balanceCents, 0);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const amt = Math.round(Number(purAmount || 0) * 100);
                  if (amt <= 0) return;
                  await api.createPurchase({
                    vendorId: purVendorId || undefined,
                    ingredientId: purIngId || undefined,
                    itemName: purItemName.trim() || undefined,
                    qty: Number(purQty || 0),
                    unit: purUnit,
                    amountCents: amt,
                    paymentStatus: purStatus,
                    paidCents: purStatus === 'PARTIAL' ? Math.round(Number(purPaid || 0) * 100) : undefined,
                    paymentMode: purMode,
                    purchaseDate: purDate,
                    notes: purNotes,
                  });
                  setPurAmount('');
                  setPurPaid('');
                  setPurNotes('');
                  setPurItemName('');
                  await loadAll();
                  notify('✅ Purchase saved, stock restocked, and vendor ledger updated!');
                }}
                className="card"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <h2 style={{ margin: 0, fontSize: 18 }}>➕ Record Stock Purchase (Paid / Borrow)</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Vendor / Supplier
                    <select className="input" value={purVendorId} onChange={(e) => setPurVendorId(e.target.value)}>
                      <option value="">Direct Market Purchase</option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>{v.name}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Ingredient (Auto-Restock)
                    <select
                      className="input"
                      value={purIngId}
                      onChange={(e) => {
                        setPurIngId(e.target.value);
                        const found = ingredients.find((i) => i.id === e.target.value);
                        if (found) setPurUnit(found.unit);
                      }}
                    >
                      <option value="">Custom / Non-Stock Item</option>
                      {ingredients.map((i) => (
                        <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                      ))}
                    </select>
                  </label>
                  {!purIngId && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                      Custom Item Name
                      <input className="input" placeholder="Item Name" value={purItemName} onChange={(e) => setPurItemName(e.target.value)} />
                    </label>
                  )}
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Quantity ({purUnit})
                    <input className="input" type="number" min="0" step="0.1" value={purQty} onChange={(e) => setPurQty(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Total Amount (₹) *
                    <input className="input" type="number" min="1" placeholder="e.g. 5000" value={purAmount} onChange={(e) => setPurAmount(e.target.value)} required />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Payment Status
                    <select className="input" value={purStatus} onChange={(e) => setPurStatus(e.target.value as 'PAID' | 'BORROW' | 'PARTIAL')}>
                      <option value="PAID">PAID (Full Paid)</option>
                      <option value="BORROW">BORROW (Credit / Pay Later)</option>
                      <option value="PARTIAL">PARTIAL (Part Paid)</option>
                    </select>
                  </label>
                  {purStatus === 'PARTIAL' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                      Paid Now (₹)
                      <input className="input" type="number" min="0" value={purPaid} onChange={(e) => setPurPaid(e.target.value)} />
                    </label>
                  )}
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Payment Mode
                    <select className="input" value={purMode} onChange={(e) => setPurMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}>
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="BANK">Bank Transfer</option>
                    </select>
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Purchase Date
                    <input className="input" type="date" value={purDate} onChange={(e) => setPurDate(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Notes / Bill No
                    <input className="input" placeholder="Invoice / Notes" value={purNotes} onChange={(e) => setPurNotes(e.target.value)} />
                  </label>
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>
                  💾 Save Purchase &amp; Restock
                </button>
              </form>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>🧾 Purchase History ({purchases.length})</h2>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Total: <strong>{formatCurrency(totalPurCents)}</strong> · Paid:{' '}
                      <strong style={{ color: '#007600' }}>{formatCurrency(totalPaidCents)}</strong> · Borrow / Pending:{' '}
                      <strong style={{ color: '#b12704' }}>{formatCurrency(totalBorrowCents)}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary" onClick={exportPurchasesCsv}>
                      ⬇️ Export CSV
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => triggerPrint('purchases')}>
                      🖨️ Print Purchase History
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="input" style={{ width: 180 }} value={filterVendorId} onChange={(e) => setFilterVendorId(e.target.value)}>
                    <option value="">All Vendors</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                  <select className="input" style={{ width: 150 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                    <option value="">All Status</option>
                    <option value="PAID">PAID</option>
                    <option value="BORROW">BORROW</option>
                    <option value="PARTIAL">PARTIAL</option>
                  </select>
                  <input type="date" className="input" style={{ width: 'auto' }} value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} />
                  <input type="date" className="input" style={{ width: 'auto' }} value={filterTo} onChange={(e) => setFilterTo(e.target.value)} />
                </div>

                {purchases.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No purchases recorded yet.</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                          <th style={{ padding: '8px 6px' }}>Date</th>
                          <th style={{ padding: '8px 6px' }}>Vendor</th>
                          <th style={{ padding: '8px 6px' }}>Item &amp; Qty</th>
                          <th style={{ padding: '8px 6px' }}>Amount</th>
                          <th style={{ padding: '8px 6px' }}>Paid</th>
                          <th style={{ padding: '8px 6px' }}>Borrow / Due</th>
                          <th style={{ padding: '8px 6px' }}>Status</th>
                          <th style={{ padding: '8px 6px' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {purchases.map((p) => (
                          <tr key={p.id} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ padding: '8px 6px' }}>{p.purchaseDate}</td>
                            <td style={{ padding: '8px 6px', fontWeight: 700 }}>{p.vendorName}</td>
                            <td style={{ padding: '8px 6px' }}>{p.itemName} ({p.qty} {p.unit})</td>
                            <td style={{ padding: '8px 6px', fontWeight: 700 }}>{formatCurrency(p.amountCents)}</td>
                            <td style={{ padding: '8px 6px', color: '#007600' }}>{formatCurrency(p.paidCents)}</td>
                            <td style={{ padding: '8px 6px', color: p.balanceCents > 0 ? '#b12704' : '#007600', fontWeight: 700 }}>
                              {formatCurrency(p.balanceCents)}
                            </td>
                            <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                              {p.paymentStatus === 'PAID' ? '✅ PAID' : p.paymentStatus === 'BORROW' ? '⏳ BORROW' : '🌗 PARTIAL'}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              {p.paymentStatus !== 'PAID' && (
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  style={{ fontSize: 11, padding: '3px 9px' }}
                                  onClick={async () => {
                                    await api.markPurchasePaid(p.id, 'CASH');
                                    await loadAll();
                                    notify(`✅ Marked ${p.itemName} purchase as PAID`);
                                  }}
                                >
                                  Mark Paid
                                </button>
                              )}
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

      {editingIng && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 60,
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.updateStockIngredient(editingIng.id, {
                name: editingIng.name.trim(),
                unit: editingIng.unit.trim() || 'KG',
                currentQty: Number(editingIng.currentQty || 0),
                minStockQty: Number(editingIng.minStockQty || 0),
                costPerUnitCents: Math.round(Number(editingIng.costRupees || 0) * 100),
                preferredVendorId: editingIng.preferredVendorId,
                dailyUsageOverride: Math.max(0, Number(editingIng.dailyUsageOverride || 0)),
              });
              setEditingIng(null);
              await loadAll();
              notify(`✅ Updated ${editingIng.name}`);
            }}
            className="card"
            style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>✏️ Edit Stock Item &amp; Unit</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Ingredient Name
                <input className="input" value={editingIng.name} onChange={(e) => setEditingIng({ ...editingIng, name: e.target.value })} required />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Unit (Bag / Packet / KG / Grams / etc.)
                <select
                  className="input"
                  value={INDIAN_MARKET_UNITS.includes(editingIng.unit) ? editingIng.unit : '__CUSTOM__'}
                  onChange={(e) => {
                    if (e.target.value !== '__CUSTOM__') {
                      setEditingIng({ ...editingIng, unit: e.target.value });
                    }
                  }}
                >
                  {INDIAN_MARKET_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                  {!INDIAN_MARKET_UNITS.includes(editingIng.unit) && (
                    <option value="__CUSTOM__">{editingIng.unit} (Current)</option>
                  )}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Custom Unit Text
                <input className="input" value={editingIng.unit} onChange={(e) => setEditingIng({ ...editingIng, unit: e.target.value })} placeholder="e.g. KG, g, Bag, Packet" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Available Qty ({editingIng.unit})
                <input className="input" type="number" step="0.01" min="0" value={editingIng.currentQty} onChange={(e) => setEditingIng({ ...editingIng, currentQty: e.target.value })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Min Alert Qty ({editingIng.unit})
                <input className="input" type="number" step="0.01" min="0" value={editingIng.minStockQty} onChange={(e) => setEditingIng({ ...editingIng, minStockQty: e.target.value })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Cost / Unit (₹)
                <input className="input" type="number" step="0.01" min="0" value={editingIng.costRupees} onChange={(e) => setEditingIng({ ...editingIng, costRupees: e.target.value })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Preferred Vendor
                <select className="input" value={editingIng.preferredVendorId} onChange={(e) => setEditingIng({ ...editingIng, preferredVendorId: e.target.value })}>
                  <option value="">Auto / None</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Daily Usage Override ({editingIng.unit}/day · 0 = Auto from Daily Make Plan)
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editingIng.dailyUsageOverride}
                  onChange={(e) => setEditingIng({ ...editingIng, dailyUsageOverride: e.target.value })}
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingIng(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
