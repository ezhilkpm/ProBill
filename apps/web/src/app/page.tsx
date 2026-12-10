'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatCurrency,
  getTableQueueDisplay,
  type DiningTable,
  type MenuCategory,
  type MenuItem,
  type RestaurantOrder,
} from '@amazon-model/shared';
import { PrintableReceipt } from '@/components/PrintableReceipt';
import { usePosStore } from '@/lib/store';

export default function PosTerminalPage() {
  const { api, apiBase } = usePosStore();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [tableOrders, setTableOrders] = useState<Record<string, RestaurantOrder>>({});
  const [tableOrdersList, setTableOrdersList] = useState<Record<string, RestaurantOrder[]>>({});
  const [seatModalTable, setSeatModalTable] = useState<DiningTable | null>(null);
  const [seatGuestCount, setSeatGuestCount] = useState<number>(2);
  const [seatCustomerName, setSeatCustomerName] = useState<string>('');
  const [groupMode, setGroupMode] = useState<boolean>(false);
  const [groupExtraSeats, setGroupExtraSeats] = useState<Record<string, number>>({});
  const [takeawayOrders, setTakeawayOrders] = useState<RestaurantOrder[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [activeOrder, setActiveOrder] = useState<RestaurantOrder | null>(null);
  const [kitchenNote, setKitchenNote] = useState('');
  const [transferTarget, setTransferTarget] = useState('');
  const [loadingTables, setLoadingTables] = useState(true);
  const [kotBusy, setKotBusy] = useState(false);
  const [billerBusy, setBillerBusy] = useState(false);
  const [blinkingTableIds, setBlinkingTableIds] = useState<Record<string, boolean>>({});
  const prevTableStagesRef = useRef<Map<string, string>>(new Map());
  const tablesInitRef = useRef(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTables = useCallback(async (attempt = 0) => {
    try {
      const [tRes, oRes] = await Promise.all([api.getTables(), api.getOrders()]);
      setTables(tRes.tables);
      const map: Record<string, RestaurantOrder> = {};
      const listMap: Record<string, RestaurantOrder[]> = {};
      for (const o of oRes.orders) {
        if (o.status !== 'PAID' && o.status !== 'CANCELLED') {
          const tableIds =
            o.seatAllocations && o.seatAllocations.length > 0
              ? Array.from(new Set(o.seatAllocations.map((a) => a.tableId)))
              : o.tableId
              ? [o.tableId]
              : [];
          for (const tid of tableIds) {
            if (!listMap[tid]) listMap[tid] = [];
            listMap[tid].push(o);
            if (!map[tid]) map[tid] = o;
          }
        }
      }
      setTableOrders(map);
      setTableOrdersList(listMap);
      const changedIds: string[] = [];
      for (const t of tRes.tables) {
        const ord = map[t.id] || null;
        const nextStage = getTableQueueDisplay(t.status, ord).stage;
        const prevStage = prevTableStagesRef.current.get(t.id);
        if (tablesInitRef.current && prevStage && prevStage !== nextStage) {
          changedIds.push(t.id);
        }
        prevTableStagesRef.current.set(t.id, nextStage);
      }
      tablesInitRef.current = true;
      if (changedIds.length > 0) {
        setBlinkingTableIds((prev) => {
          const next = { ...prev };
          changedIds.forEach((id) => {
            next[id] = true;
          });
          return next;
        });
        setTimeout(() => {
          setBlinkingTableIds((prev) => {
            const next = { ...prev };
            changedIds.forEach((id) => {
              delete next[id];
            });
            return next;
          });
        }, 1700);
      }
      setTakeawayOrders(
        oRes.orders.filter(
          (o) => o.orderType === 'TAKEAWAY' && o.status !== 'PAID' && o.status !== 'CANCELLED'
        )
      );
      setErrorMsg(null);
      setLoadingTables(false);
    } catch (err) {
      if (attempt < 3) {
        setTimeout(() => {
          void loadTables(attempt + 1);
        }, 3000);
        return;
      }
      setErrorMsg(
        `${err instanceof Error ? err.message : 'Unable to load tables'} (API: ${apiBase})`
      );
      setLoadingTables(false);
    }
  }, [api, apiBase]);

  const loadMenu = useCallback(async () => {
    const mRes = await api.getMenu({
      q: search.trim() || undefined,
      category: selectedCategory || undefined,
    });
    setCategories(mRes.categories);
    setMenuItems(mRes.items);
  }, [api, search, selectedCategory]);

  useEffect(() => {
    void loadTables();
  }, [loadTables]);

  useEffect(() => {
    if (activeOrder) return;
    const timer = setInterval(() => {
      void loadTables(0);
    }, 4000);
    return () => clearInterval(timer);
  }, [activeOrder, loadTables]);

  useEffect(() => {
    if (activeOrder) {
      void loadMenu();
    }
  }, [activeOrder, loadMenu]);

  const getSeatsUsedOnTable = (tableId: string, orders: RestaurantOrder[]) =>
    orders.reduce((sum, o) => {
      if (o.seatAllocations && o.seatAllocations.length > 0) {
        return sum + (o.seatAllocations.find((a) => a.tableId === tableId)?.seats || 0);
      }
      return sum + (o.guestCount || 0);
    }, 0);

  const openTable = async (table: DiningTable) => {
    setStatusMsg(null);
    setErrorMsg(null);
    const existing = tableOrdersList[table.id] || [];
    const usedSeats = getSeatsUsedOnTable(table.id, existing);
    const freeSeats = Math.max(1, table.capacity - usedSeats);
    setSeatGuestCount(Math.min(2, freeSeats));
    setSeatCustomerName(`Customer ${existing.length + 1}`);
    setGroupMode(false);
    setGroupExtraSeats({});
    setSeatModalTable(table);
  };

  const seatAndOpenOrder = async (table: DiningTable, guestCount: number, customerName: string) => {
    setStatusMsg(null);
    setErrorMsg(null);
    const extraAllocations = Object.entries(groupExtraSeats)
      .filter(([tid, seats]) => tid !== table.id && seats > 0)
      .map(([tid, seats]) => ({ tableId: tid, seats }));
    const seatAllocations =
      groupMode && extraAllocations.length > 0
        ? [{ tableId: table.id, seats: guestCount }, ...extraAllocations]
        : undefined;

    const { order } = await api.createOrder({
      tableId: table.id,
      orderType: 'DINE_IN',
      guestCount,
      customerName: customerName.trim() || undefined,
      newSeatGroup: true,
      seatAllocations,
    });
    setSeatModalTable(null);
    setActiveOrder(order);
    await loadTables();
  };

  const openTakeaway = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    const { order } = await api.createOrder({ tableId: null, orderType: 'TAKEAWAY' });
    setActiveOrder(order);
    await loadTables();
  };

  const openExistingTakeaway = (order: RestaurantOrder) => {
    setStatusMsg(null);
    setErrorMsg(null);
    setActiveOrder(order);
  };

  const backToTables = async () => {
    setActiveOrder(null);
    setStatusMsg(null);
    setErrorMsg(null);
    await loadTables();
  };

  const addItem = async (item: MenuItem, modifierNote?: string) => {
    if (!activeOrder) return;
    setErrorMsg(null);
    const notes = modifierNote || kitchenNote.trim() || undefined;
    const { order } = await api.addOrderItem(activeOrder.id, { menuItemId: item.id, quantity: 1, notes });
    setActiveOrder(order);
    if (!modifierNote && kitchenNote) setKitchenNote('');
  };

  const handleTransferTable = async () => {
    if (!activeOrder || !transferTarget) return;
    setErrorMsg(null);
    try {
      const { order } = await api.transferTable(activeOrder.id, transferTarget);
      setActiveOrder(order);
      setTransferTarget('');
      setStatusMsg(`Order transferred to Table ${order.tableNumber}!`);
      await loadTables();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transfer failed');
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) return;
    const reason = prompt('Reason for cancelling/voiding this order:', 'Guest cancelled');
    if (reason === null) return;
    await api.cancelOrder(activeOrder.id, reason);
    await backToTables();
  };

  const updateQty = async (itemId: string, qty: number) => {
    if (!activeOrder) return;
    const { order } = await api.updateOrderItemQty(activeOrder.id, itemId, qty);
    setActiveOrder(order);
  };

  const fireKot = async () => {
    if (!activeOrder || kotBusy) return;
    setErrorMsg(null);
    if (activeOrder.orderType === 'TAKEAWAY' && !activeOrder.paidAt) {
      setErrorMsg('Takeaway orders must be sent to Biller and PAID first. Kitchen receives them automatically after payment!');
      return;
    }
    setKotBusy(true);
    try {
      const { order, firedCount } = await api.fireKot(activeOrder.id);
      setActiveOrder(order);
      setStatusMsg(
        firedCount > 0 ? `Sent ${firedCount} item(s) to Kitchen!` : 'All items are already sent to Kitchen.'
      );
      await loadTables();
    } finally {
      setKotBusy(false);
    }
  };

  const sendToBiller = async () => {
    if (!activeOrder || billerBusy) return;
    setErrorMsg(null);
    setBillerBusy(true);
    try {
      const { order } = await api.sendToBiller(activeOrder.id);
      setActiveOrder(order);
      setStatusMsg(`Order ${order.billNumber} sent to Biller! Open the Biller tab to collect payment & print.`);
      await loadTables();
    } finally {
      setBillerBusy(false);
    }
  };

  // STEP 1: Tables Only View
  if (!activeOrder) {
    return (
      <section className="card no-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 24 }}>Select a Dining Table</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--amz-muted)', fontSize: 14 }}>
              Choose a table to open the menu, send orders to Kitchen, or send the final bill to the Biller menu.
            </p>
          </div>
          <button onClick={openTakeaway} className="btn btn-primary">
            + New Takeaway Order
          </button>
        </div>

        {loadingTables && tables.length === 0 && !errorMsg && (
          <div style={{ padding: 14, borderRadius: 8, background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', fontSize: 13, fontWeight: 600 }}>
            Loading tables from {apiBase}... (If using Render Free tier, first wake-up takes ~20s)
          </div>
        )}

        {errorMsg && (
          <div style={{ padding: 14, borderRadius: 8, background: '#fce8e6', border: '1px solid #f5c2c7', color: '#b12704', fontSize: 13, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>⚠️ {errorMsg}</span>
            <button onClick={() => { setLoadingTables(true); void loadTables(0); }} className="btn btn-secondary" style={{ fontSize: 12 }}>
              🔄 Retry
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11, fontWeight: 700 }}>
          {[
            ['AVAILABLE', '#dcfce7', '#15803d'],
            ['OCCUPIED', '#fef08a', '#a16207'],
            ['IN QUEUE', '#dbeafe', '#1d4ed8'],
            ['PREPARING', '#ffedd5', '#c2410c'],
            ['READY', '#d1fae5', '#047857'],
            ['SERVED', '#ccfbf1', '#0f766e'],
            ['AT BILLER', '#ede9fe', '#5b21b6'],
          ].map(([lbl, bg, fg]) => (
            <span key={lbl} style={{ background: bg, color: fg, padding: '3px 9px', borderRadius: 12 }}>
              ● {lbl}
            </span>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 14 }}>
          {tables.map((t) => {
            const ord = tableOrders[t.id] || null;
            const ordersOnTable = tableOrdersList[t.id] || [];
            const usedSeats = getSeatsUsedOnTable(t.id, ordersOnTable);
            const freeSeats = Math.max(0, t.capacity - usedSeats);
            const totalTableCents = ordersOnTable.reduce((sum, o) => sum + o.totalCents, 0);
            const stage = getTableQueueDisplay(t.status, ord);

            return (
              <div
                key={t.id}
                className={blinkingTableIds[t.id] ? 'blink-3' : undefined}
                onClick={() => openTable(t)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openTable(t);
                  }
                }}
                style={{
                  background: stage.bg,
                  border: `2px solid ${stage.border}`,
                  borderRadius: 10,
                  padding: 16,
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 800, fontSize: 24 }}>{t.tableNumber}</div>
                  {ordersOnTable.length > 1 && (
                    <span style={{ fontSize: 11, fontWeight: 800, background: '#1e293b', color: '#fff', padding: '2px 7px', borderRadius: 999 }}>
                      {ordersOnTable.length} Bills
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  {t.zone} · {t.capacity} Seats {usedSeats > 0 ? `(${freeSeats} Free)` : ''}
                </div>
                {ordersOnTable.length > 0 && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0f1111' }}>
                    {ordersOnTable.length} Customer(s) · {formatCurrency(totalTableCents)}
                  </div>
                )}
                {stage.breakdown && (
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                    {stage.breakdown}
                  </div>
                )}
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: stage.text,
                      background: stage.badgeBg,
                      padding: '3px 8px',
                      borderRadius: 10,
                    }}
                  >
                    {stage.label}
                  </span>
                  {t.status !== 'AVAILABLE' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700 }}
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await api.releaseTable(t.id);
                          await loadTables(0);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Failed to release table');
                        }
                      }}
                    >
                      🔄 Set Available
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>🥡 Takeaway Tables (Active Tokens: {takeawayOrders.length})</h2>
          </div>
          {takeawayOrders.length === 0 ? (
            <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>
              No active takeaway tokens. Click <strong>+ New Takeaway Order</strong> above to issue a token.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 12 }}>
              {takeawayOrders.map((o) => {
                const stage = getTableQueueDisplay(o.status === 'BILLED' ? 'BILLED' : 'OCCUPIED', o);
                return (
                <button
                  key={o.id}
                  onClick={() => openExistingTakeaway(o)}
                  style={{
                    background: stage.bg,
                    border: `2px solid ${stage.border}`,
                    borderRadius: 10,
                    padding: 16,
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 22 }}>{o.tokenNumber || 'TAKEAWAY'}</div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    {o.billNumber} · {o.items.length} item(s)
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 15, marginTop: 4 }}>{formatCurrency(o.totalCents)}</div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: stage.text, background: stage.badgeBg, padding: '3px 8px', borderRadius: 10, alignSelf: 'flex-start' }}>
                    {stage.label}
                  </div>
                </button>
                );
              })}
            </div>
          )}
        </div>

        {seatModalTable && (() => {
          const existing = tableOrdersList[seatModalTable.id] || [];
          const usedSeats = getSeatsUsedOnTable(seatModalTable.id, existing);
          const freeSeats = Math.max(0, seatModalTable.capacity - usedSeats);
          const seatOptions = Array.from({ length: Math.max(1, seatModalTable.capacity) }, (_, i) => i + 1);
          const extraTables = tables.filter((t) => {
            if (t.id === seatModalTable.id) return false;
            const tUsed = getSeatsUsedOnTable(t.id, tableOrdersList[t.id] || []);
            return t.capacity - tUsed > 0;
          });
          const extraSelectedSeats = Object.entries(groupExtraSeats).reduce(
            (sum, [tid, s]) => (tid !== seatModalTable.id && s > 0 ? sum + s : sum),
            0
          );
          const extraSelectedTablesCount = Object.entries(groupExtraSeats).filter(
            ([tid, s]) => tid !== seatModalTable.id && s > 0
          ).length;
          const totalGroupGuests = seatGuestCount + (groupMode ? extraSelectedSeats : 0);

          return (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                zIndex: 80,
              }}
            >
              <div className="card" style={{ maxWidth: 480, width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: 19 }}>
                    🪑 {seatModalTable.tableNumber} ({seatModalTable.capacity} Seats · {freeSeats} Free)
                  </h2>
                  <button type="button" className="btn btn-secondary" onClick={() => setSeatModalTable(null)}>
                    ✕
                  </button>
                </div>

                {existing.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Seated Customers / Active Bills ({existing.length})</strong>
                    {existing.map((o, idx) => (
                      <div
                        key={o.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--amz-border)',
                          background: '#f7fafa',
                          gap: 8,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13 }}>
                            {o.customerName || `Customer ${idx + 1}`} {o.guestCount ? `· ${o.guestCount} Seat(s)` : ''}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                            {o.billNumber} · {o.items.length} item(s) · <strong>{formatCurrency(o.totalCents)}</strong> ({o.status})
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ fontSize: 12, padding: '6px 12px' }}
                          onClick={() => {
                            setSeatModalTable(null);
                            setActiveOrder(o);
                          }}
                        >
                          Open Order →
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ borderTop: existing.length > 0 ? '1px solid #eee' : 'none', paddingTop: existing.length > 0 ? 10 : 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <strong style={{ fontSize: 13 }}>
                    {existing.length === 0
                      ? 'Confirm Customer Seat Count to Start Order'
                      : `➕ Seat Customer ${existing.length + 1} (Separate Bill on Same Table)`}
                  </strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {seatOptions.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSeatGuestCount(n)}
                        className={`btn ${seatGuestCount === n ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ minWidth: 44, padding: '6px 12px' }}
                      >
                        {n} {n === 1 ? 'Seat' : 'Seats'}
                      </button>
                    ))}
                  </div>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                    Customer Label (for Biller)
                    <input
                      className="input"
                      value={seatCustomerName}
                      onChange={(e) => setSeatCustomerName(e.target.value)}
                      placeholder={groupMode && extraSelectedTablesCount > 0 ? 'e.g. Family Group (10 Guests)' : `Customer ${existing.length + 1}`}
                    />
                  </label>

                  <div style={{ borderTop: '1px dashed #d1d5db', paddingTop: 8 }}>
                    <button
                      type="button"
                      className={`btn ${groupMode ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: 12, width: '100%' }}
                      onClick={() => {
                        setGroupMode((v) => !v);
                        if (groupMode) setGroupExtraSeats({});
                      }}
                    >
                      {groupMode ? '🔗 Multi-Table Group Mode ON (1 Combined Bill)' : '🔗 Need More Tables? Combine Multiple Tables into 1 Bill'}
                    </button>

                    {groupMode && (
                      <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto', padding: 8, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                          Add Seats from Other Tables (Total: {totalGroupGuests} Guests across {1 + extraSelectedTablesCount} Table(s) → 1 Bill)
                        </div>
                        {extraTables.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>No other tables have free seats right now.</div>
                        ) : (
                          extraTables.map((et) => {
                            const etUsed = getSeatsUsedOnTable(et.id, tableOrdersList[et.id] || []);
                            const etFree = Math.max(0, et.capacity - etUsed);
                            const picked = groupExtraSeats[et.id] || 0;
                            return (
                              <div key={et.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                <span style={{ fontWeight: 700 }}>
                                  {et.tableNumber} ({etFree} Free)
                                </span>
                                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                  {[0, ...Array.from({ length: etFree }, (_, i) => i + 1)].map((cnt) => (
                                    <button
                                      key={cnt}
                                      type="button"
                                      onClick={() => setGroupExtraSeats((prev) => ({ ...prev, [et.id]: cnt }))}
                                      className={`btn ${picked === cnt ? 'btn-primary' : 'btn-secondary'}`}
                                      style={{ padding: '2px 8px', fontSize: 11, minWidth: 28 }}
                                    >
                                      {cnt === 0 ? '0' : cnt === etFree ? `${cnt} (Full)` : cnt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void seatAndOpenOrder(seatModalTable, seatGuestCount, seatCustomerName)}
                  >
                    ✅ Seat {totalGroupGuests} Guest(s){groupMode && extraSelectedTablesCount > 0 ? ` (${1 + extraSelectedTablesCount} Tables, 1 Bill)` : ''} &amp; Open Menu
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </section>
    );
  }

  // STEP 2: Table Selected -> Menu with Images + Order & Kitchen + Send to Biller
  return (
    <>
      <PrintableReceipt order={activeOrder} />

      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <button onClick={backToTables} className="btn btn-secondary">
            ← Back to Tables
          </button>
          <div style={{ fontSize: 14, fontWeight: 700 }}>
            {activeOrder.seatAllocations && activeOrder.seatAllocations.length > 1
              ? `Tables ${activeOrder.seatAllocations.map((a) => `${a.tableNumber}(${a.seats})`).join(' + ')}`
              : activeOrder.tableNumber
              ? `Table ${activeOrder.tableNumber}`
              : `Takeaway ${activeOrder.tokenNumber || ''}`}{' '}
            · {activeOrder.billNumber} · Status: <span style={{ color: '#007185' }}>{activeOrder.status}</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 18, alignItems: 'start' }}>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Search dishes, biryani, drinks..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <input
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Kitchen note (e.g. Less Spicy, No Onion)"
                value={kitchenNote}
                onChange={(e) => setKitchenNote(e.target.value)}
              />
              <button
                onClick={() => setSelectedCategory('')}
                className={`btn ${!selectedCategory ? 'btn-primary' : 'btn-secondary'}`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.slug)}
                  className={`btn ${selectedCategory === c.slug ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
              {menuItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: '#fff',
                    border: '1px solid var(--amz-border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    opacity: item.isAvailable ? 1 : 0.5,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <button
                    onClick={() => addItem(item)}
                    disabled={!item.isAvailable || activeOrder.status === 'PAID'}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: item.isAvailable && activeOrder.status !== 'PAID' ? 'pointer' : 'not-allowed',
                      display: 'flex',
                      flexDirection: 'column',
                      flex: 1,
                    }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      style={{ width: '100%', height: 130, objectFit: 'cover', background: '#f7f7f7' }}
                    />
                    <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                        <span style={{ fontWeight: 700, color: item.isVeg ? '#007600' : '#b12704' }}>
                          {item.isVeg ? '● VEG' : '▲ NON-VEG'}
                        </span>
                        <span style={{ color: 'var(--amz-muted)' }}>GST {(item.taxRateBps / 100).toFixed(0)}%</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{item.name}</div>
                      <div style={{ fontWeight: 800, fontSize: 16, marginTop: 'auto' }}>
                        {formatCurrency(item.priceCents)}
                      </div>
                    </div>
                  </button>
                  {item.modifiers.length > 0 && activeOrder.status !== 'PAID' && item.isAvailable && (
                    <div style={{ padding: '0 10px 10px', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {item.modifiers.map((mod) => (
                        <button
                          key={mod}
                          onClick={() => addItem(item, mod)}
                          style={{
                            fontSize: 10,
                            padding: '3px 6px',
                            borderRadius: 4,
                            border: '1px solid var(--amz-border)',
                            background: '#f7fafa',
                            cursor: 'pointer',
                          }}
                        >
                          + {mod}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <aside className="card" style={{ position: 'sticky', top: 72, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--amz-border)', paddingBottom: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>
                  {activeOrder.billNumber} ({activeOrder.tableNumber || 'Takeaway'})
                </h2>
                <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                  {activeOrder.status === 'SERVED'
                    ? 'Served — Add/update items or send to Biller'
                    : `Status: ${activeOrder.status}`}
                </div>
              </div>
              <button onClick={() => window.print()} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 12 }}>
                Print Receipt
              </button>
            </div>

            {statusMsg && (
              <div style={{ background: '#e6f4ea', color: '#007600', padding: '8px 10px', borderRadius: 6, fontSize: 13, fontWeight: 600 }}>
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div style={{ background: '#fce8e6', color: '#b12704', padding: '8px 10px', borderRadius: 6, fontSize: 13, fontWeight: 600 }}>
                {errorMsg}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
              {activeOrder.items.length === 0 ? (
                <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>Tap menu items to add to this order.</div>
              ) : (
                activeOrder.items.map((oi) => (
                  <div
                    key={oi.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      borderBottom: '1px solid #f0f0f0',
                      paddingBottom: 6,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {oi.itemName}{' '}
                        <span style={{ fontSize: 11, color: oi.kotSent ? '#007185' : '#b12704' }}>
                          {oi.kotSent ? `[${oi.kotStatus}]` : '[NEW]'}
                        </span>
                      </div>
                      {oi.notes ? (
                        <div style={{ fontSize: 11, color: '#b12704' }}>Note: {oi.notes}</div>
                      ) : null}
                      <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                        {formatCurrency(oi.unitPriceCents)} × {oi.quantity}
                      </div>
                    </div>

                    {activeOrder.status !== 'PAID' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button onClick={() => updateQty(oi.id, oi.quantity - 1)} className="btn btn-secondary" style={{ padding: '2px 8px' }}>
                          -
                        </button>
                        <span style={{ fontWeight: 700, minWidth: 18, textAlign: 'center' }}>{oi.quantity}</span>
                        <button onClick={() => updateQty(oi.id, oi.quantity + 1)} className="btn btn-secondary" style={{ padding: '2px 8px' }}>
                          +
                        </button>
                      </div>
                    )}

                    <div style={{ fontWeight: 700, minWidth: 68, textAlign: 'right' }}>
                      {formatCurrency(oi.unitPriceCents * oi.quantity)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span>
                <span>{formatCurrency(activeOrder.subtotalCents)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>GST Tax</span>
                <span>{formatCurrency(activeOrder.taxCents)}</span>
              </div>
              {activeOrder.serviceChargeCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Service Charge</span>
                  <span>{formatCurrency(activeOrder.serviceChargeCents)}</span>
                </div>
              )}
              {activeOrder.packagingChargeCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Packaging Charge</span>
                  <span>{formatCurrency(activeOrder.packagingChargeCents)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 800, marginTop: 4 }}>
                <span>Total</span>
                <span>{formatCurrency(activeOrder.totalCents)}</span>
              </div>
            </div>

            {activeOrder.status !== 'PAID' && (() => {
              const allKotSent =
                activeOrder.items.length > 0 && activeOrder.items.every((i) => i.kotSent);
              const isBilled = activeOrder.status === 'BILLED';
              return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  onClick={fireKot}
                  disabled={activeOrder.items.length === 0 || kotBusy || allKotSent}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    background: allKotSent ? '#dcfce7' : kotBusy ? '#fef08a' : undefined,
                    borderColor: allKotSent ? '#16a34a' : undefined,
                    color: allKotSent ? '#15803d' : undefined,
                    cursor: allKotSent || kotBusy ? 'default' : 'pointer',
                  }}
                >
                  {kotBusy
                    ? '⏳ Pushing to Kitchen...'
                    : allKotSent
                      ? '✓ Pushed to Kitchen'
                      : 'Send to Kitchen (Fire KOT)'}
                </button>
                <button
                  onClick={sendToBiller}
                  disabled={activeOrder.items.length === 0 || isBilled || billerBusy}
                  className="btn btn-buy"
                  style={{
                    width: '100%',
                    background: isBilled ? '#ede9fe' : billerBusy ? '#fef08a' : undefined,
                    borderColor: isBilled ? '#7c3aed' : undefined,
                    color: isBilled ? '#5b21b6' : undefined,
                    cursor: isBilled || billerBusy ? 'default' : 'pointer',
                  }}
                >
                  {billerBusy
                    ? '⏳ Sending to Biller...'
                    : isBilled
                      ? '✓ Sent to Biller Desk'
                      : 'Send to Biller'}
                </button>
                {activeOrder.status === 'BILLED' && (
                  <Link href="/biller" className="btn btn-secondary" style={{ width: '100%' }}>
                    Go to Biller Menu →
                  </Link>
                )}

                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <select
                    className="input"
                    value={transferTarget}
                    onChange={(e) => setTransferTarget(e.target.value)}
                  >
                    <option value="">Transfer Table...</option>
                    {tables
                      .filter((t) => t.status === 'AVAILABLE' && t.id !== activeOrder.tableId)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tableNumber} ({t.zone})
                        </option>
                      ))}
                  </select>
                  <button
                    onClick={handleTransferTable}
                    disabled={!transferTarget}
                    className="btn btn-secondary"
                    style={{ whiteSpace: 'nowrap', fontSize: 12 }}
                  >
                    Move
                  </button>
                </div>

                <button
                  onClick={handleCancelOrder}
                  className="btn btn-secondary"
                  style={{ width: '100%', color: '#b12704', fontSize: 12 }}
                >
                  Void / Cancel Order
                </button>
              </div>
              );
            })()}
          </aside>
        </div>
      </div>
    </>
  );
}
