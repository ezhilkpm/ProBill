'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatCurrency,
  type BillSettings,
  type MenuItem,
  type MenuItemSubDishLink,
  type PaymentMethod,
  type PreOrder,
  type PreOrderSubDishSelection,
  type SubDish,
} from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

interface DraftPreOrderLine {
  key: string;
  menuItemId: string;
  itemName: string;
  unitPriceCents: number;
  taxRateBps: number;
  quantity: number;
  subDishes: Array<PreOrderSubDishSelection & { enabled: boolean }>;
}

function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function printPreOrderSheet(po: PreOrder, billSettings: BillSettings | null) {
  const win = window.open('', '_blank', 'width=900,height=760');
  if (!win) {
    window.print();
    return;
  }
  const restName = billSettings?.restaurantName || 'Restaurant';
  const restAddr = billSettings?.addressLine || '';
  const restGstin = billSettings?.gstin || '';
  const itemsHtml = po.items
    .map((it) => {
      const subText = it.subDishes.length
        ? `<div style="font-size:11px;color:#444;margin-top:3px">Sub-Dishes: ${it.subDishes
            .map((s) => `${escapeHtml(s.name)} × ${s.quantity}`)
            .join(', ')}</div>`
        : '';
      return `<tr>
        <td><strong>${escapeHtml(it.itemName)}</strong>${subText}</td>
        <td style="text-align:right">${it.quantity}</td>
        <td style="text-align:right">${formatCurrency(it.unitPriceCents)}</td>
        <td style="text-align:right">${formatCurrency(it.unitPriceCents * it.quantity)}</td>
      </tr>`;
    })
    .join('');

  win.document.write(`<!doctype html><html><head><title>${escapeHtml(po.preorderNumber)} - Pre-Order</title>
  <style>
    body{font-family:Arial,sans-serif;padding:22px;color:#111}
    .hdr{text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:14px}
    .name{font-size:20px;font-weight:800}
    .addr{font-size:12px;color:#333;margin-top:3px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;font-size:12px;border:1px solid #d1d5db;padding:10px;border-radius:6px}
    table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px}
    th,td{border:1px solid #d1d5db;padding:6px 8px;text-align:left;vertical-align:top}
    th{background:#f3f4f6}
    .totals{margin-left:auto;width:300px;font-size:13px}
    .totals div{display:flex;justify-content:space-between;padding:3px 0}
    .grand{font-weight:800;font-size:15px;border-top:2px solid #111;padding-top:6px;margin-top:4px}
  </style></head><body>
  <div class="hdr">
    <div class="name">${escapeHtml(restName)}</div>
    ${restAddr ? `<div class="addr">${escapeHtml(restAddr)}</div>` : ''}
    ${restGstin ? `<div class="addr">GSTIN: ${escapeHtml(restGstin)}</div>` : ''}
    <div style="margin-top:6px;font-weight:700;font-size:14px">PRE-ORDER / CATERING PREPARATION &amp; BILL SUMMARY</div>
  </div>
  <div class="grid">
    <div>
      <div><strong>Pre-Order #:</strong> ${escapeHtml(po.preorderNumber)} (${escapeHtml(po.status)})</div>
      <div><strong>Customer:</strong> ${escapeHtml(po.customerName)}</div>
      <div><strong>Primary Phone:</strong> ${escapeHtml(po.primaryPhone)}</div>
      ${po.secondaryPhone ? `<div><strong>Second Phone:</strong> ${escapeHtml(po.secondaryPhone)}</div>` : ''}
    </div>
    <div>
      <div><strong>Delivery Date:</strong> ${escapeHtml(po.deliveryDate)}</div>
      <div><strong>Delivery Time:</strong> ${escapeHtml(po.deliveryTime)}</div>
      <div><strong>Delivery Address:</strong> ${escapeHtml(po.deliveryAddress)}</div>
      ${po.notes ? `<div><strong>Notes:</strong> ${escapeHtml(po.notes)}</div>` : ''}
    </div>
  </div>
  <table>
    <thead><tr><th>Dish &amp; Sub-Dishes</th><th style="text-align:right">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${itemsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal:</span><span>${formatCurrency(po.subtotalCents)}</span></div>
    <div><span>GST Tax:</span><span>${formatCurrency(po.taxCents)}</span></div>
    <div class="grand"><span>Total Amount:</span><span>${formatCurrency(po.totalCents)}</span></div>
    <div><span>Advance Paid (${escapeHtml(po.advanceMethod)}):</span><span>-${formatCurrency(po.advancePaidCents)}</span></div>
    ${po.balancePaidCents > 0 ? `<div><span>Balance Paid (${escapeHtml(po.balanceMethod)}):</span><span>-${formatCurrency(po.balancePaidCents)}</span></div>` : ''}
    <div class="grand"><span>Balance Due:</span><span>${formatCurrency(po.balanceDueCents)}</span></div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},200);};</script>
  </body></html>`);
  win.document.close();
}

export default function PreOrderPage() {
  const { api } = usePosStore();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [subDishes, setSubDishes] = useState<SubDish[]>([]);
  const [menuLinks, setMenuLinks] = useState<MenuItemSubDishLink[]>([]);
  const [preOrders, setPreOrders] = useState<PreOrder[]>([]);
  const [billSettings, setBillSettings] = useState<BillSettings | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deliveryTime, setDeliveryTime] = useState('12:30');
  const [notes, setNotes] = useState('');
  const [advanceRupees, setAdvanceRupees] = useState('');
  const [advanceMethod, setAdvanceMethod] = useState<PaymentMethod>('CASH');

  const [dishSearch, setDishSearch] = useState('');
  const [selectedDishId, setSelectedDishId] = useState('');
  const [selectedDishQty, setSelectedDishQty] = useState(50);
  const [draftLines, setDraftLines] = useState<DraftPreOrderLine[]>([]);
  const [extraSubDishPick, setExtraSubDishPick] = useState<Record<string, string>>({});
  const [supplyChecks, setSupplyChecks] = useState<Record<string, { enabled: boolean; customQty?: number }>>({
    sd_banana_leaf: { enabled: true },
    sd_water_bottle: { enabled: true },
    sd_table_paper: { enabled: true },
  });

  const [filterTab, setFilterTab] = useState<'ACTIVE' | 'DELIVERED' | 'ALL'>('ACTIVE');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [menuRes, sdRes, poRes, cfgRes] = await Promise.all([
        api.getMenu(),
        api.getSubDishes(),
        api.getPreOrders(),
        api.getConfig().catch(() => null),
      ]);
      setMenuItems(menuRes.items);
      if (!selectedDishId && menuRes.items.length > 0) setSelectedDishId(menuRes.items[0].id);
      setSubDishes(sdRes.subDishes);
      setMenuLinks(sdRes.menuLinks);
      setPreOrders(poRes.preOrders);
      if (cfgRes?.billSettings) setBillSettings(cfgRes.billSettings);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load pre-order data');
    }
  }, [api, selectedDishId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredMenu = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return q ? menuItems.filter((m) => m.name.toLowerCase().includes(q)) : menuItems;
  }, [menuItems, dishSearch]);

  const addDishToDraft = () => {
    const item = menuItems.find((m) => m.id === selectedDishId) || filteredMenu[0];
    if (!item) return;
    const qty = Math.max(1, Math.round(Number(selectedDishQty || 1)));
    const linked = menuLinks.filter((l) => l.menuItemId === item.id);
    const subDishSelections = linked.map((l) => ({
      subDishId: l.subDishId,
      name: l.subDishName,
      quantity: Math.max(1, Math.round(qty * l.qtyPerMain)),
      enabled: true,
    }));

    setDraftLines((prev) => [
      ...prev,
      {
        key: `${item.id}_${Date.now()}`,
        menuItemId: item.id,
        itemName: item.name,
        unitPriceCents: item.priceCents,
        taxRateBps: item.taxRateBps,
        quantity: qty,
        subDishes: subDishSelections,
      },
    ]);
  };

  const updateLineQty = (key: string, nextQty: number) => {
    const qty = Math.max(1, Math.round(nextQty || 1));
    setDraftLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        return {
          ...line,
          quantity: qty,
          subDishes: line.subDishes.map((sd) => {
            const link = menuLinks.find((l) => l.menuItemId === line.menuItemId && l.subDishId === sd.subDishId);
            const ratio = link ? link.qtyPerMain : 1;
            return { ...sd, quantity: Math.max(1, Math.round(qty * ratio)) };
          }),
        };
      })
    );
  };

  const addExtraSubDishToLine = (lineKey: string) => {
    const sdId = extraSubDishPick[lineKey];
    if (!sdId) return;
    const sd = subDishes.find((s) => s.id === sdId);
    if (!sd) return;
    setDraftLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;
        if (line.subDishes.some((s) => s.subDishId === sd.id)) return line;
        return {
          ...line,
          subDishes: [...line.subDishes, { subDishId: sd.id, name: sd.name, quantity: line.quantity, enabled: true }],
        };
      })
    );
  };

  const defaultSupplies = useMemo(() => {
    const targetIds = ['sd_banana_leaf', 'sd_water_bottle', 'sd_table_paper'];
    return targetIds
      .map((id) => subDishes.find((s) => s.id === id))
      .filter((s): s is SubDish => Boolean(s));
  }, [subDishes]);

  const totalMainDishesCount = useMemo(
    () => draftLines.reduce((sum, l) => sum + l.quantity, 0),
    [draftLines]
  );

  const draftTotals = useMemo(() => {
    let subtotalCents = 0;
    let taxCents = 0;
    let totalDishes = 0;
    for (const line of draftLines) {
      totalDishes += line.quantity;
      const lineSub = line.unitPriceCents * line.quantity;
      const lineTax = Math.round((lineSub * line.taxRateBps) / 10000);
      subtotalCents += lineSub;
      taxCents += lineTax;
    }
    for (const sup of defaultSupplies) {
      const cfg = supplyChecks[sup.id] || { enabled: true };
      if (!cfg.enabled) continue;
      const qty = cfg.customQty !== undefined ? cfg.customQty : totalMainDishesCount;
      if (qty <= 0) continue;
      subtotalCents += (sup.defaultPriceCents || 0) * qty;
    }
    const totalCents = subtotalCents + taxCents;
    const advCents = Math.max(0, Math.round(Number(advanceRupees || 0) * 100));
    const balanceCents = Math.max(0, totalCents - advCents);
    return { subtotalCents, taxCents, totalCents, totalDishes, advCents, balanceCents };
  }, [draftLines, advanceRupees, defaultSupplies, supplyChecks, totalMainDishesCount]);

  const handleSubmitPreOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (draftLines.length === 0) {
      setErrorMsg('Please add at least one dish to the pre-order.');
      return;
    }
    setSaving(true);
    try {
      const supplyItems = defaultSupplies
        .map((sup) => {
          const cfg = supplyChecks[sup.id] || { enabled: true };
          const qty = cfg.customQty !== undefined ? cfg.customQty : totalMainDishesCount;
          if (!cfg.enabled || qty <= 0) return null;
          return {
            menuItemId: null,
            itemName: `${sup.name} (${sup.unitLabel})`,
            unitPriceCents: sup.defaultPriceCents || 0,
            taxRateBps: 0,
            quantity: qty,
            subDishes: [{ subDishId: sup.id, name: sup.name, quantity: qty }],
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const res = await api.createPreOrder({
        customerName,
        primaryPhone,
        secondaryPhone,
        deliveryAddress,
        deliveryDate,
        deliveryTime,
        notes,
        advancePaidCents: draftTotals.advCents,
        advanceMethod,
        items: [
          ...draftLines.map((l) => ({
            menuItemId: l.menuItemId,
            itemName: l.itemName,
            unitPriceCents: l.unitPriceCents,
            taxRateBps: l.taxRateBps,
            quantity: l.quantity,
            subDishes: l.subDishes.filter((s) => s.enabled && s.quantity > 0).map(({ subDishId, name, quantity }) => ({
              subDishId,
              name,
              quantity,
            })),
          })),
          ...supplyItems,
        ],
      });
      setStatusMsg(`✅ Pre-Order ${res.preOrder.preorderNumber} booked! Admin notified for pre-purchase & preparation.`);
      setCustomerName('');
      setPrimaryPhone('');
      setSecondaryPhone('');
      setDeliveryAddress('');
      setNotes('');
      setAdvanceRupees('');
      setDraftLines([]);
      setSupplyChecks({
        sd_banana_leaf: { enabled: true },
        sd_water_bottle: { enabled: true },
        sd_table_paper: { enabled: true },
      });
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create pre-order');
    } finally {
      setSaving(false);
    }
  };

  const visiblePreOrders = useMemo(() => {
    if (filterTab === 'ACTIVE') return preOrders.filter((p) => p.status !== 'DELIVERED' && p.status !== 'CANCELLED');
    if (filterTab === 'DELIVERED') return preOrders.filter((p) => p.status === 'DELIVERED');
    return preOrders;
  }, [preOrders, filterTab]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {statusMsg && (
        <div className="card" style={{ background: '#dcfce7', borderColor: '#16a34a', color: '#14532d', fontWeight: 700, padding: '10px 14px' }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="card" style={{ background: '#fef2f2', borderColor: '#dc2626', color: '#991b1b', fontWeight: 700, padding: '10px 14px' }}>
          ⚠️ {errorMsg}
        </div>
      )}

      <div className="split-pane-layout split-pane-pos">
        {/* LEFT PANE: New Pre-Order Form */}
        <form onSubmit={(e) => void handleSubmitPreOrder(e)} className="card pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>📅 Book New Pre-Order (Bulk / Catering / Scheduled)</h1>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Customer Name *
              <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required placeholder="e.g. Karthik Wedding" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Primary Contact No *
              <input className="input" value={primaryPhone} onChange={(e) => setPrimaryPhone(e.target.value)} required placeholder="9876543210" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Second Contact No
              <input className="input" value={secondaryPhone} onChange={(e) => setSecondaryPhone(e.target.value)} placeholder="Alternate phone" />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 120px', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Delivery / Event Address *
              <input className="input" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} required placeholder="Full address & landmark" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Delivery Date *
              <input type="date" className="input" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} required />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Delivery Time *
              <input type="time" className="input" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} required />
            </label>
          </div>

          <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>🍛 Add Main Dishes &amp; Sub-Dishes to Prepare</strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                style={{ width: 150 }}
                placeholder="Search dish..."
                value={dishSearch}
                onChange={(e) => setDishSearch(e.target.value)}
              />
              <select className="input" style={{ flex: 1, minWidth: 160 }} value={selectedDishId} onChange={(e) => setSelectedDishId(e.target.value)}>
                {filteredMenu.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({formatCurrency(m.priceCents)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                className="input"
                style={{ width: 85 }}
                value={selectedDishQty}
                onChange={(e) => setSelectedDishQty(Number(e.target.value))}
                title="Quantity to prepare"
              />
              <button type="button" onClick={addDishToDraft} className="btn btn-primary" style={{ padding: '8px 14px' }}>
                ➕ Add Dish
              </button>
            </div>

            {draftLines.map((line) => (
              <div key={line.key} style={{ background: '#fff', border: '1px solid #d5d9d9', borderRadius: 8, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{line.itemName}</strong> · {formatCurrency(line.unitPriceCents)} ×{' '}
                    <input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => updateLineQty(line.key, Number(e.target.value))}
                      style={{ width: 65, padding: '2px 6px', border: '1px solid #999', borderRadius: 4 }}
                    />{' '}
                    = <strong>{formatCurrency(line.unitPriceCents * line.quantity)}</strong>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => setDraftLines((prev) => prev.filter((l) => l.key !== line.key))}
                  >
                    Remove
                  </button>
                </div>

                <div style={{ fontSize: 12, color: '#334155', fontWeight: 700 }}>
                  Included Sub-Dishes (Sambar, Rasam, Raitha, Leaf, etc.):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {line.subDishes.map((sd, idx) => (
                    <label
                      key={sd.subDishId}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontSize: 11,
                        background: sd.enabled ? '#fef3c7' : '#f1f5f9',
                        border: '1px solid #d1d5db',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={sd.enabled}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.key !== line.key
                                ? l
                                : {
                                    ...l,
                                    subDishes: l.subDishes.map((s, i) => (i === idx ? { ...s, enabled: e.target.checked } : s)),
                                  }
                            )
                          )
                        }
                      />
                      <span>{sd.name}</span>
                      <input
                        type="number"
                        min={1}
                        value={sd.quantity}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.key !== line.key
                                ? l
                                : {
                                    ...l,
                                    subDishes: l.subDishes.map((s, i) =>
                                      i === idx ? { ...s, quantity: Math.max(1, Number(e.target.value || 1)) } : s
                                    ),
                                  }
                            )
                          )
                        }
                        style={{ width: 48, padding: '1px 4px', fontSize: 11 }}
                      />
                    </label>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select
                    className="input"
                    style={{ maxWidth: 200, padding: '4px 8px', fontSize: 12 }}
                    value={extraSubDishPick[line.key] || ''}
                    onChange={(e) => setExtraSubDishPick((p) => ({ ...p, [line.key]: e.target.value }))}
                  >
                    <option value="">+ Add extra sub-dish...</option>
                    {subDishes.map((sd) => (
                      <option key={sd.id} value={sd.id}>
                        {sd.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                    onClick={() => addExtraSubDishToLine(line.key)}
                  >
                    Add Sub-Dish
                  </button>
                </div>
              </div>
            ))}
          </div>

          {defaultSupplies.length > 0 && (
            <div style={{ padding: 10, borderRadius: 8, background: '#f0fdf4', border: '1px solid #86efac', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 12, color: '#14532d' }}>
                🍃 Default Pre-Order Supplies (Checked by Default — Uncheck if Customer Arranges Their Own)
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {defaultSupplies.map((sup) => {
                  const cfg = supplyChecks[sup.id] || { enabled: true };
                  const qty = cfg.customQty !== undefined ? cfg.customQty : totalMainDishesCount;
                  const lineTotal = cfg.enabled ? (sup.defaultPriceCents || 0) * qty : 0;
                  return (
                    <div key={sup.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', background: '#fff', padding: '6px 8px', borderRadius: 6, border: '1px solid #bbf7d0', fontSize: 12 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            setSupplyChecks((prev) => ({
                              ...prev,
                              [sup.id]: { ...prev[sup.id], enabled: e.target.checked },
                            }))
                          }
                        />
                        <span>
                          {sup.name} ({formatCurrency(sup.defaultPriceCents || 0)} / {sup.unitLabel})
                        </span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>Qty:</span>
                        <input
                          type="number"
                          min={0}
                          disabled={!cfg.enabled}
                          value={qty}
                          onChange={(e) =>
                            setSupplyChecks((prev) => ({
                              ...prev,
                              [sup.id]: { enabled: true, customQty: Math.max(0, Number(e.target.value || 0)) },
                            }))
                          }
                          style={{ width: 64, padding: '2px 6px', border: '1px solid #999', borderRadius: 4, fontSize: 12 }}
                        />
                        <strong style={{ minWidth: 70, textAlign: 'right', color: cfg.enabled ? '#15803d' : '#9ca3af' }}>
                          {formatCurrency(lineTotal)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Advance Paid (₹)
              <input type="number" min="0" step="1" className="input" value={advanceRupees} onChange={(e) => setAdvanceRupees(e.target.value)} placeholder="0" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Advance Mode
              <select className="input" value={advanceMethod} onChange={(e) => setAdvanceMethod(e.target.value as PaymentMethod)}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="ONLINE">Online</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Notes / Event Info
              <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional instructions" />
            </label>
          </div>

          <div style={{ padding: 10, borderRadius: 8, background: '#fffbeb', border: '1px solid #f59e0b', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, fontSize: 13 }}>
            <div>
              <strong>Total Dishes:</strong> {draftTotals.totalDishes} · <strong>Subtotal:</strong> {formatCurrency(draftTotals.subtotalCents)} · <strong>Tax:</strong> {formatCurrency(draftTotals.taxCents)}
            </div>
            <div>
              <strong>Grand Total: {formatCurrency(draftTotals.totalCents)}</strong> · <strong>Balance Due: {formatCurrency(draftTotals.balanceCents)}</strong>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Booking Pre-Order...' : '✅ Confirm & Book Pre-Order'}
          </button>
        </form>

        {/* RIGHT PANE: Active & Completed Pre-Orders */}
        <section className="card pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📋 Pre-Orders &amp; Preparation Plan ({visiblePreOrders.length})</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['ACTIVE', 'DELIVERED', 'ALL'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTab(t)}
                  className={`btn ${filterTab === t ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {visiblePreOrders.length === 0 ? (
            <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No pre-orders in this view.</div>
          ) : (
            visiblePreOrders.map((po) => {
              const shortages = (po.ingredientRequirements || []).filter((r) => r.shortageQty > 0);
              return (
                <div key={po.id} style={{ border: '1px solid var(--amz-border)', borderRadius: 8, padding: 12, background: po.status === 'DELIVERED' ? '#f0fdf4' : '#fff', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>
                        {po.preorderNumber} · {po.customerName}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                        📞 {po.primaryPhone}{po.secondaryPhone ? ` / ${po.secondaryPhone}` : ''} · 📍 {po.deliveryAddress}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#0369a1' }}>
                        🕒 Delivery: {po.deliveryDate} at {po.deliveryTime}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 999, background: po.status === 'DELIVERED' ? '#dcfce7' : '#fef3c7', color: po.status === 'DELIVERED' ? '#15803d' : '#92400e' }}>
                        {po.status}
                      </span>
                      <div style={{ fontWeight: 800, fontSize: 14, marginTop: 4 }}>{formatCurrency(po.totalCents)}</div>
                      <div style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700 }}>
                        Adv: {formatCurrency(po.advancePaidCents)} · Bal: {formatCurrency(po.balanceDueCents)}
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: 12, background: '#f8fafc', padding: 8, borderRadius: 6 }}>
                    {po.items.map((it) => (
                      <div key={it.id} style={{ marginBottom: 4 }}>
                        <strong>{it.quantity}× {it.itemName}</strong> ({formatCurrency(it.unitPriceCents * it.quantity)})
                        {it.subDishes.length > 0 && (
                          <div style={{ fontSize: 11, color: '#475569' }}>
                            ↳ Sub-Dishes: {it.subDishes.map((s) => `${s.name} × ${s.quantity}`).join(', ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {shortages.length > 0 && po.status !== 'DELIVERED' && (
                    <div style={{ fontSize: 11, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: 6, color: '#991b1b' }}>
                      <strong>⚠️ Pre-Purchase Needed:</strong>{' '}
                      {shortages.map((s) => `${s.ingredientName}: need ${s.requiredQty} ${s.unit} (short ${s.shortageQty})`).join(' · ')}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary" style={{ fontSize: 11, padding: '4px 10px' }} onClick={() => printPreOrderSheet(po, billSettings)}>
                      🖨️ Print Summary
                    </button>
                    {po.status !== 'DELIVERED' && (
                      <>
                        {shortages.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: 11, padding: '4px 10px' }}
                            onClick={async () => {
                              const r = await api.pushPreOrderShortagesToRestock(po.id);
                              setStatusMsg(r.message);
                            }}
                          >
                            🛒 Push Shortages to Restock
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 11, padding: '4px 10px' }}
                          onClick={async () => {
                            await api.updatePreOrderStatus(po.id, { status: 'PURCHASE_READY', prePurchaseDone: true });
                            await loadData();
                          }}
                        >
                          {po.prePurchaseDone ? '✅ Pre-Purchase Done' : '🛒 Mark Pre-Purchase Done'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 11, padding: '4px 10px' }}
                          onClick={async () => {
                            await api.updatePreOrderStatus(po.id, { status: 'PREPARING', prepDone: true });
                            await loadData();
                          }}
                        >
                          🍳 Start / Mark Prep
                        </button>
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
                            setStatusMsg(`✅ Pre-Order ${po.preorderNumber} marked DELIVERED & notification cleared!`);
                            await loadData();
                          }}
                        >
                          🚚 Mark Delivered &amp; Complete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
