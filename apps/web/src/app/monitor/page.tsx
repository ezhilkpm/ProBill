'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency, type RestaurantOrder } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getStageStart(order: RestaurantOrder): number {
  if (order.status === 'BILLED' && order.billedAt) return new Date(order.billedAt).getTime();
  if (order.status === 'SERVED' && order.servedAt) return new Date(order.servedAt).getTime();
  if ((order.status === 'KOT_SENT' || order.status === 'PREPARING' || order.status === 'READY') && order.kotSentAt) {
    return new Date(order.kotSentAt).getTime();
  }
  return new Date(order.createdAt).getTime();
}

export default function MonitorPage() {
  const { api } = usePosStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadOrders = useCallback(async () => {
    const res = await api.getOrders();
    setOrders(res.orders);
  }, [api]);

  useEffect(() => {
    void loadOrders();
    const fetchTimer = setInterval(() => void loadOrders(), 5000);
    const tickTimer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(fetchTimer);
      clearInterval(tickTimer);
    };
  }, [loadOrders]);

  const activeOrders = orders.filter((o) => o.status !== 'PAID' && o.status !== 'CANCELLED');
  const paidOrders = orders.filter((o) => o.status === 'PAID');

  const delayedCount = activeOrders.filter((o) => nowMs - getStageStart(o) > 15 * 60 * 1000).length;

  const prepDurations = orders
    .filter((o) => o.kotSentAt && o.servedAt)
    .map((o) => new Date(o.servedAt!).getTime() - new Date(o.kotSentAt!).getTime());
  const avgPrepMs =
    prepDurations.length > 0 ? prepDurations.reduce((a, b) => a + b, 0) / prepDurations.length : 0;

  const billingDurations = paidOrders
    .filter((o) => o.billedAt && o.paidAt)
    .map((o) => new Date(o.paidAt!).getTime() - new Date(o.billedAt!).getTime());
  const avgBillingMs =
    billingDurations.length > 0 ? billingDurations.reduce((a, b) => a + b, 0) / billingDurations.length : 0;

  // Staff speed stats
  const staffMap = new Map<
    string,
    { name: string; activeCount: number; completedCount: number; totalVisitMs: number }
  >();
  for (const o of orders) {
    if (o.status === 'CANCELLED') continue;
    const name = o.staffName || 'POS Terminal';
    const cur = staffMap.get(name) || { name, activeCount: 0, completedCount: 0, totalVisitMs: 0 };
    if (o.status === 'PAID' && o.paidAt) {
      cur.completedCount += 1;
      cur.totalVisitMs += new Date(o.paidAt).getTime() - new Date(o.createdAt).getTime();
    } else {
      cur.activeCount += 1;
    }
    staffMap.set(name, cur);
  }
  const staffStats = Array.from(staffMap.values());

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>⏱️ Live Customer &amp; Staff Speed Monitor</h1>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
            Real-time tracking of customer waiting times across Orders, Kitchen, Serving &amp; Billing.
          </div>
        </div>
        <button onClick={() => void loadOrders()} className="btn btn-secondary">
          🔄 Refresh Now
        </button>
      </div>

      <div className="product-grid">
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Active Customers / Tables</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>{activeOrders.length}</div>
        </div>
        <div className="card" style={{ borderColor: delayedCount > 0 ? '#b12704' : 'var(--amz-border)' }}>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Delayed Alerts (&gt;15 min)</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: delayedCount > 0 ? '#b12704' : '#007600' }}>
            {delayedCount}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Avg Kitchen Prep (KOT → Served)</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>{avgPrepMs > 0 ? formatDuration(avgPrepMs) : '—'}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Avg Biller Speed (Billed → Paid)</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>
            {avgBillingMs > 0 ? formatDuration(avgBillingMs) : '—'}
          </div>
        </div>
      </div>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>🕒 Active Customer Wait Times</h2>
        {activeOrders.length === 0 ? (
          <div style={{ color: 'var(--amz-muted)', fontSize: 14 }}>No active customers waiting right now.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activeOrders.map((o) => {
              const stageWaitMs = nowMs - getStageStart(o);
              const totalWaitMs = nowMs - new Date(o.createdAt).getTime();
              const isUrgent = stageWaitMs > 20 * 60 * 1000;
              const isWarn = stageWaitMs > 10 * 60 * 1000 && !isUrgent;
              const badgeColor = isUrgent ? '#b12704' : isWarn ? '#b76e00' : '#007600';
              const badgeBg = isUrgent ? '#fce8e6' : isWarn ? '#fff4e5' : '#e6f4ea';

              return (
                <div
                  key={o.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: 12,
                    borderRadius: 8,
                    border: `1px solid ${isUrgent ? '#b12704' : 'var(--amz-border)'}`,
                    background: '#fff',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>
                      {o.tableNumber ? `Table ${o.tableNumber}` : `Takeaway ${o.tokenNumber || ''}`} · {o.billNumber}
                      {o.customerName ? ` (${o.customerName})` : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Server: <strong>{o.staffName || 'POS Terminal'}</strong> · Stage:{' '}
                      <strong>{o.status}</strong> · {o.items.length} item(s) ·{' '}
                      <strong>{formatCurrency(o.totalCents)}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'right', fontSize: 12 }}>
                      <div style={{ color: 'var(--amz-muted)' }}>Total Visit</div>
                      <strong>{formatDuration(totalWaitMs)}</strong>
                    </div>

                    <div
                      style={{
                        background: badgeBg,
                        color: badgeColor,
                        padding: '6px 12px',
                        borderRadius: 16,
                        fontWeight: 800,
                        fontSize: 13,
                      }}
                    >
                      {isUrgent ? '🔴 URGENT' : isWarn ? '🟡 ATTENTION' : '🟢 ON TIME'} ·{' '}
                      {formatDuration(stageWaitMs)}
                    </div>

                    {o.status === 'OPEN' && o.items.length > 0 && (
                      <button
                        onClick={async () => {
                          await api.fireKot(o.id);
                          await loadOrders();
                        }}
                        className="btn btn-primary"
                        style={{ fontSize: 12, padding: '6px 12px' }}
                      >
                        ⚡ Fire KOT
                      </button>
                    )}

                    {(o.status === 'KOT_SENT' || o.status === 'PREPARING' || o.status === 'READY') && (
                      <button
                        onClick={async () => {
                          await api.updateKotStatus(o.id, 'SERVED');
                          await loadOrders();
                        }}
                        className="btn btn-buy"
                        style={{ fontSize: 12, padding: '6px 12px' }}
                      >
                        ✅ Mark Served
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>🚀 Staff &amp; Server Speed Performance</h2>
        {staffStats.length === 0 ? (
          <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No staff activity recorded yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {staffStats.map((s) => (
              <div key={s.name} style={{ border: '1px solid var(--amz-border)', borderRadius: 8, padding: 12 }}>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{s.name}</div>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)', marginTop: 4 }}>
                  Active Tables: <strong>{s.activeCount}</strong> · Closed Bills:{' '}
                  <strong>{s.completedCount}</strong>
                </div>
                <div style={{ fontSize: 13, marginTop: 4 }}>
                  Avg Visit Time:{' '}
                  <strong>
                    {s.completedCount > 0 ? formatDuration(s.totalVisitMs / s.completedCount) : '—'}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
