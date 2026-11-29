'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency, type RestaurantOrder } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export default function DeliveryCounterPage() {
  const { api } = usePosStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const res = await api.getOrders();
    setOrders(
      res.orders.filter((o) => o.orderType === 'TAKEAWAY' && o.status !== 'CANCELLED')
    );
  }, [api]);

  useEffect(() => {
    void loadOrders();
    const timer = setInterval(() => void loadOrders(), 4000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const handleDeliver = async (orderId: string) => {
    setErrorMsg(null);
    try {
      await api.markDelivered(orderId);
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to mark delivered');
    }
  };

  const isAllServed = (o: RestaurantOrder) =>
    o.items.length > 0 && o.items.every((i) => i.kotStatus === 'SERVED');

  const readyForPickup = orders.filter(
    (o) => !o.deliveredAt && Boolean(o.paidAt) && isAllServed(o)
  );
  const inProgress = orders.filter(
    (o) => !o.deliveredAt && (!o.paidAt || !isAllServed(o))
  );
  const completedPickups = orders.filter((o) => Boolean(o.deliveredAt));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>🛍️ Takeaway Delivery Counter</h1>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
            Collect and hand over takeaway orders once <strong>Paid at Biller</strong> and{' '}
            <strong>Served by Kitchen</strong>.
          </div>
        </div>
        <button onClick={() => void loadOrders()} className="btn btn-secondary">
          🔄 Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="card" style={{ background: '#fce8e6', color: '#b12704', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>
          ✅ Ready for Customer Pickup ({readyForPickup.length})
        </h2>
        {readyForPickup.length === 0 ? (
          <div className="card">No takeaway tokens ready for pickup right now.</div>
        ) : (
          <div className="product-grid">
            {readyForPickup.map((o) => (
              <div
                key={o.id}
                className="card"
                style={{
                  border: '2px solid #007600',
                  background: '#e6f4ea',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 24, fontWeight: 800 }}>{o.tokenNumber || 'TAKEAWAY'}</span>
                  <span style={{ fontWeight: 700, color: '#007600' }}>PAID &amp; SERVED</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  {o.billNumber} · {formatCurrency(o.totalCents)}
                  {o.customerName ? ` · ${o.customerName}` : ''}
                </div>
                <div style={{ fontSize: 13 }}>
                  {o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}
                </div>
                <button
                  onClick={() => handleDeliver(o.id)}
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 'auto' }}
                >
                  🛍️ Handed Over — Complete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>⏳ Preparing / Awaiting Payment ({inProgress.length})</h2>
        {inProgress.length === 0 ? (
          <div className="card">No takeaway orders currently in progress.</div>
        ) : (
          <div className="product-grid">
            {inProgress.map((o) => (
              <div key={o.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                  <span style={{ fontSize: 20 }}>{o.tokenNumber || 'TAKEAWAY'}</span>
                  <span>{o.billNumber}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, fontSize: 12, fontWeight: 700 }}>
                  <span style={{ color: o.paidAt ? '#007600' : '#b12704' }}>
                    {o.paidAt ? '💳 PAID' : '⏳ UNPAID (Biller)'}
                  </span>
                  <span>·</span>
                  <span style={{ color: isAllServed(o) ? '#007600' : '#b76e00' }}>
                    {isAllServed(o) ? '🍳 SERVED' : `🍳 ${o.status}`}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  {o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ') || 'No items yet'}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {completedPickups.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>📦 Completed Pickups ({completedPickups.length})</h2>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {completedPickups.map((o) => (
              <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span>
                  <strong>{o.tokenNumber}</strong> · {o.billNumber} ({o.items.length} items)
                </span>
                <span style={{ color: '#007600', fontWeight: 700 }}>
                  ✅ Collected {o.deliveredAt ? new Date(o.deliveredAt).toLocaleTimeString('en-IN') : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
