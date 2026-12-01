'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { KotStatus, OrderItem, RestaurantOrder } from '@amazon-model/shared';
import { playPortalTone } from '@/lib/audio';
import { usePosStore } from '@/lib/store';

const DEFAULT_STATIONS = [
  'All Kitchens',
  'Main Kitchen',
  'Tandoor & Grill',
  'Beverage Bar',
  'Dessert Counter',
];

function formatMinSec(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export default function KdsPage() {
  const { api } = usePosStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [stations, setStations] = useState<string[]>(DEFAULT_STATIONS);
  const [station, setStation] = useState<string>('All Kitchens');
  const [serviceMode, setServiceMode] = useState<'WAITER_COLLECT' | 'SERVER_ASSISTANCE'>('WAITER_COLLECT');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [kitchenAlert, setKitchenAlert] = useState<string | null>(null);
  const [blinkingOrderIds, setBlinkingOrderIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seenKotIdsRef = useRef<Set<string>>(new Set());
  const prevItemStatusRef = useRef<Map<string, string>>(new Map());
  const initializedRef = useRef(false);
  const toneEnabledRef = useRef(true);

  const loadOrders = useCallback(async () => {
    const [res, cfg] = await Promise.all([api.getOrders(), api.getConfig().catch(() => null)]);
    if (cfg) {
      toneEnabledRef.current = cfg.billSettings.enableStaffAlertTone ?? true;
      setServiceMode(cfg.billSettings.serviceMode || 'WAITER_COLLECT');
      if (cfg.kitchens && cfg.kitchens.length > 0) {
        setStations(['All Kitchens', ...cfg.kitchens.filter((k) => k.isActive).map((k) => k.name)]);
      }
    }
    const kitchenList = res.orders.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        !o.deliveredAt &&
        (o.status !== 'PAID' || o.orderType === 'TAKEAWAY') &&
        o.items.some((i) => i.kotSent)
    );

    const nextIds = new Set<string>();
    const newlyArrivedLabels: string[] = [];
    const changedOrderIds = new Set<string>();
    for (const o of kitchenList) {
      for (const item of o.items) {
        if (item.kotSent) {
          nextIds.add(item.id);
          const prevSt = prevItemStatusRef.current.get(item.id);
          if (initializedRef.current && prevSt !== item.kotStatus) {
            changedOrderIds.add(o.id);
          }
          prevItemStatusRef.current.set(item.id, item.kotStatus);
          if (initializedRef.current && !seenKotIdsRef.current.has(item.id) && item.kotStatus === 'NEW') {
            newlyArrivedLabels.push(
              `${o.tableNumber || o.tokenNumber || o.billNumber}: ${item.quantity}× ${item.itemName}`
            );
          }
        }
      }
    }
    seenKotIdsRef.current = nextIds;
    initializedRef.current = true;

    if (changedOrderIds.size > 0) {
      const ids = Array.from(changedOrderIds);
      setBlinkingOrderIds((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          next[id] = true;
        });
        return next;
      });
      setTimeout(() => {
        setBlinkingOrderIds((prev) => {
          const next = { ...prev };
          ids.forEach((id) => {
            delete next[id];
          });
          return next;
        });
      }, 1700);
    }

    if (newlyArrivedLabels.length > 0) {
      if (toneEnabledRef.current) playPortalTone('kitchen');
      setKitchenAlert(`🔔 NEW KITCHEN ORDER: ${newlyArrivedLabels.slice(0, 3).join(' · ')}`);
    }

    setOrders(kitchenList);
  }, [api]);

  useEffect(() => {
    void loadOrders();
    const fetchTimer = setInterval(() => void loadOrders(), 4000);
    const tickTimer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(fetchTimer);
      clearInterval(tickTimer);
    };
  }, [loadOrders]);

  const advanceDish = async (orderId: string, itemId: string, nextStatus: KotStatus) => {
    setErrorMsg(null);
    try {
      await api.updateItemKotStatus(orderId, itemId, nextStatus);
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update dish status');
    }
  };

  const stationItemsFor = (order: RestaurantOrder): OrderItem[] =>
    order.items.filter(
      (i) =>
        i.kotSent &&
        (station === 'All Kitchens' || (i.kitchenStation || 'Main Kitchen') === station)
    );

  const activeOrders = orders.filter((o) => {
    const items = stationItemsFor(o);
    return items.length > 0 && items.some((i) => i.kotStatus !== 'SERVED');
  });

  const completedOrders = orders.filter((o) => {
    const items = stationItemsFor(o);
    return items.length > 0 && items.every((i) => i.kotStatus === 'SERVED');
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>🍳 Kitchen Display System (KDS)</h1>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
            Orders route to their respective kitchen station. Each dish tracks its own{' '}
            <strong>Prepare → Ready → Served</strong> timer independently.
          </div>
        </div>
        <button onClick={() => void loadOrders()} className="btn btn-secondary">
          🔄 Refresh
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {stations.map((s) => (
          <button
            key={s}
            onClick={() => setStation(s)}
            className={`btn ${station === s ? 'btn-primary' : 'btn-secondary'}`}
          >
            {s}
          </button>
        ))}
      </div>

      {kitchenAlert && (
        <div
          className="card"
          style={{
            background: '#fff3cd',
            border: '2px solid #f08804',
            color: '#9a3412',
            fontWeight: 800,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{kitchenAlert}</span>
          <button onClick={() => setKitchenAlert(null)} className="btn btn-secondary" style={{ fontSize: 12 }}>
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="card" style={{ background: '#fce8e6', color: '#b12704', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      {activeOrders.length === 0 ? (
        <div className="card">No active dishes pending in {station}.</div>
      ) : (
        <div className="product-grid">
          {activeOrders.map((order) => {
            const items = stationItemsFor(order);
            return (
              <div
                key={order.id}
                className={blinkingOrderIds[order.id] ? 'card blink-3' : 'card'}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  border: '2px solid #f08804',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span>
                    {order.tableNumber || order.tokenNumber || order.orderType} · {order.billNumber}
                  </span>
                  <span style={{ fontSize: 12, color: order.orderType === 'TAKEAWAY' && !order.paidAt ? '#b12704' : '#007185' }}>
                    {order.orderType === 'TAKEAWAY'
                      ? order.paidAt
                        ? '💳 PAID'
                        : '⏳ UNPAID'
                      : order.status}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {items.map((item) => {
                    const startMs = item.preparingAt
                      ? new Date(item.preparingAt).getTime()
                      : order.kotSentAt
                        ? new Date(order.kotSentAt).getTime()
                        : new Date(order.createdAt).getTime();
                    const endMs = item.servedAt ? new Date(item.servedAt).getTime() : nowMs;
                    const elapsed = endMs - startMs;

                    return (
                      <div
                        key={item.id}
                        style={{
                          padding: 8,
                          borderRadius: 6,
                          background: item.kotStatus === 'SERVED' ? '#f7fafa' : '#fff',
                          border: '1px solid var(--amz-border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          opacity: item.kotStatus === 'SERVED' ? 0.65 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {item.quantity}× {item.itemName}
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#565959' }}>
                            {item.kitchenStation}
                          </span>
                        </div>

                        {item.notes ? (
                          <div style={{ fontSize: 12, color: '#b12704' }}>Note: {item.notes}</div>
                        ) : null}

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                          <span style={{ fontWeight: 700, color: item.kotStatus === 'SERVED' ? '#007600' : '#b76e00' }}>
                            {item.kotStatus === 'NEW'
                              ? `🕒 Queue: ${formatMinSec(elapsed)}`
                              : item.kotStatus === 'SERVED'
                                ? `✅ Served (${formatMinSec(elapsed)})`
                                : `⏱️ Prep: ${formatMinSec(elapsed)}`}
                          </span>
                          <span style={{ fontWeight: 700 }}>[{item.kotStatus}]</span>
                        </div>

                        {item.kotStatus === 'NEW' && (
                          <button
                            onClick={() => advanceDish(order.id, item.id, 'PREPARING')}
                            className="btn btn-primary"
                            style={{ padding: '6px 10px', fontSize: 12 }}
                          >
                            🍳 Prepare
                          </button>
                        )}
                        {item.kotStatus === 'PREPARING' && (
                          <button
                            onClick={() => advanceDish(order.id, item.id, 'READY')}
                            className="btn btn-buy"
                            style={{ padding: '6px 10px', fontSize: 12 }}
                          >
                            🔔 Ready
                          </button>
                        )}
                        {item.kotStatus === 'READY' && (
                          <div
                            style={{
                              padding: '6px 10px',
                              fontSize: 12,
                              fontWeight: 700,
                              borderRadius: 6,
                              textAlign: 'center',
                              background: '#e6f4ea',
                              border: '1px solid #007600',
                              color: '#007600',
                            }}
                          >
                            {serviceMode === 'SERVER_ASSISTANCE'
                              ? '🛎️ Ready — In Server Assistance Queue'
                              : '🔔 Ready — Waiting for Waiter Collect & Serve'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {completedOrders.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>✅ Completed in {station} (Locked)</h2>
          <div className="product-grid">
            {completedOrders.map((order) => {
              const items = stationItemsFor(order);
              return (
                <div key={order.id} className="card" style={{ background: '#f7fafa', opacity: 0.9, gap: 8, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                    <span>
                      {order.tableNumber || order.tokenNumber || order.orderType} · {order.billNumber}
                    </span>
                    <span style={{ color: '#007600' }}>SERVED</span>
                  </div>
                  {items.map((item) => {
                    const prepMs =
                      item.preparingAt && item.servedAt
                        ? new Date(item.servedAt).getTime() - new Date(item.preparingAt).getTime()
                        : 0;
                    return (
                      <div key={item.id} style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
                        <span>
                          {item.quantity}× {item.itemName}
                        </span>
                        <strong>{prepMs > 0 ? formatMinSec(prepMs) : 'Done'}</strong>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
