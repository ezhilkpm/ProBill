'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatCurrency, type RestaurantOrder } from '@amazon-model/shared';
import { playPortalTone } from '@/lib/audio';
import { usePosStore } from '@/lib/store';

export default function DeliveryCounterPage() {
  const { api } = usePosStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [serviceMode, setServiceMode] = useState<'WAITER_COLLECT' | 'SERVER_ASSISTANCE'>('WAITER_COLLECT');
  const [deliveryAlert, setDeliveryAlert] = useState<string | null>(null);
  const [blinkingOrderIds, setBlinkingOrderIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seenReadyIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const toneEnabledRef = useRef(true);

  const loadOrders = useCallback(async () => {
    const [res, cfg] = await Promise.all([api.getOrders(), api.getConfig().catch(() => null)]);
    const mode = cfg?.billSettings.serviceMode || 'WAITER_COLLECT';
    setServiceMode(mode);
    if (cfg) {
      toneEnabledRef.current = cfg.billSettings.enableStaffAlertTone ?? true;
    }
    const list = res.orders.filter(
      (o) => o.status !== 'CANCELLED' && (mode === 'SERVER_ASSISTANCE' || o.orderType === 'TAKEAWAY')
    );
    const readyList = list.filter(
      (o) =>
        !o.deliveredAt &&
        (o.orderType === 'DINE_IN'
          ? mode === 'SERVER_ASSISTANCE' && o.items.some((i) => i.kotStatus === 'READY')
          : Boolean(o.paidAt) &&
            o.items.length > 0 &&
            o.items.every((i) => i.kotStatus === 'READY' || i.kotStatus === 'SERVED'))
    );

    const nextIds = new Set<string>();
    const newlyReady: string[] = [];
    for (const o of readyList) {
      nextIds.add(o.id);
      if (initializedRef.current && !seenReadyIdsRef.current.has(o.id)) {
        newlyReady.push(o.tableNumber ? `Table ${o.tableNumber}` : o.tokenNumber || o.billNumber);
      }
    }
    seenReadyIdsRef.current = nextIds;
    initializedRef.current = true;

    if (newlyReady.length > 0) {
      if (toneEnabledRef.current) playPortalTone('delivery');
      setDeliveryAlert(`🔔 READY TO SERVE / PICKUP: ${newlyReady.join(', ')}`);
      const blinkIds = readyList
        .filter((o) => newlyReady.includes(o.tableNumber ? `Table ${o.tableNumber}` : o.tokenNumber || o.billNumber))
        .map((o) => o.id);
      if (blinkIds.length > 0) {
        setBlinkingOrderIds((prev) => {
          const next = { ...prev };
          blinkIds.forEach((id) => {
            next[id] = true;
          });
          return next;
        });
        setTimeout(() => {
          setBlinkingOrderIds((prev) => {
            const next = { ...prev };
            blinkIds.forEach((id) => {
              delete next[id];
            });
            return next;
          });
        }, 1700);
      }
    }

    setOrders(list);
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

  const playTokenCallout = (tokenLabel: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const spoken = tokenLabel.replace(/-/g, ' ');
      const utter = new SpeechSynthesisUtterance(`Token number ${spoken} is ready for pickup`);
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    }
  };

  const isReadyForPickup = (o: RestaurantOrder) => {
    if (o.orderType === 'DINE_IN' && serviceMode === 'SERVER_ASSISTANCE') {
      return o.items.some((i) => i.kotStatus === 'READY');
    }
    return o.items.length > 0 && o.items.every((i) => i.kotStatus === 'READY' || i.kotStatus === 'SERVED');
  };

  const readyForPickup = orders.filter(
    (o) => !o.deliveredAt && (o.orderType === 'DINE_IN' || Boolean(o.paidAt)) && isReadyForPickup(o)
  );
  const inProgress = orders.filter(
    (o) => !o.deliveredAt && ((o.orderType === 'TAKEAWAY' && !o.paidAt) || !isReadyForPickup(o))
  );
  const completedPickups = orders.filter((o) => Boolean(o.deliveredAt));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>
            {serviceMode === 'SERVER_ASSISTANCE'
              ? '🛎️ Server Assistance & Delivery Queue'
              : '🛍️ Takeaway Delivery Counter'}
          </h1>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
            {serviceMode === 'SERVER_ASSISTANCE'
              ? 'All Kitchen-ready Dine-In & paid Takeaway orders move here for Server Assistance to collect and serve.'
              : (
                <>
                  Collect and hand over takeaway orders once <strong>Paid at Biller</strong> and{' '}
                  <strong>Served by Kitchen</strong>.
                </>
              )}
          </div>
        </div>
        <button onClick={() => void loadOrders()} className="btn btn-secondary">
          🔄 Refresh
        </button>
      </div>

      {deliveryAlert && (
        <div
          className="card"
          style={{
            background: '#dcfce7',
            border: '2px solid #16a34a',
            color: '#166534',
            fontWeight: 800,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{deliveryAlert}</span>
          <button onClick={() => setDeliveryAlert(null)} className="btn btn-secondary" style={{ fontSize: 12 }}>
            Dismiss
          </button>
        </div>
      )}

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
                className={blinkingOrderIds[o.id] ? 'card blink-3' : 'card'}
                style={{
                  border: '2px solid #007600',
                  background: '#e6f4ea',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 24, fontWeight: 800 }}>
                    {o.orderType === 'DINE_IN' ? `🍽️ ${o.tableNumber || 'Table'}` : o.tokenNumber || 'TAKEAWAY'}
                  </span>
                  <span style={{ fontWeight: 700, color: '#007600' }}>
                    {o.orderType === 'DINE_IN' ? 'KITCHEN READY' : 'PAID & READY'}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  {o.billNumber} · {formatCurrency(o.totalCents)}
                  {o.customerName ? ` · ${o.customerName}` : ''}
                </div>
                <div style={{ fontSize: 13 }}>
                  {o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                  <button
                    onClick={() =>
                      playTokenCallout(
                        o.orderType === 'DINE_IN'
                          ? `Table ${o.tableNumber || ''}`
                          : o.tokenNumber || o.billNumber
                      )
                    }
                    className="btn btn-secondary"
                    style={{ flex: 1 }}
                  >
                    🔊 {o.orderType === 'DINE_IN' ? 'Call Server' : 'Play Token #'}
                  </button>
                  <button
                    onClick={() => handleDeliver(o.id)}
                    className="btn btn-primary"
                    style={{ flex: 1.5 }}
                  >
                    🛍️ Handed Over — Complete
                  </button>
                </div>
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
                  <span style={{ color: isReadyForPickup(o) ? '#007600' : '#b76e00' }}>
                    {isReadyForPickup(o) ? '🍳 READY' : `🍳 ${o.status}`}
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
