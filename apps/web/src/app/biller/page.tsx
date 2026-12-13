'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatCurrency,
  type AdminConfig,
  type PaymentMethod,
  type RestaurantOrder,
} from '@amazon-model/shared';
import { PrintableReceipt } from '@/components/PrintableReceipt';
import { playPortalTone } from '@/lib/audio';
import { usePosStore } from '@/lib/store';

type MonitorState = 'IDLE' | 'MONITORING' | 'RECEIVED';

export default function BillerPage() {
  const { api } = usePosStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<RestaurantOrder | null>(null);
  const [billSearch, setBillSearch] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [activeMode, setActiveMode] = useState<PaymentMethod>('UPI');
  const [upiAmt, setUpiAmt] = useState('');
  const [cashAmt, setCashAmt] = useState('');
  const [cardAmt, setCardAmt] = useState('');
  const [onlineAmt, setOnlineAmt] = useState('');

  const [monitorState, setMonitorState] = useState<MonitorState>('IDLE');
  const [splitWays, setSplitWays] = useState('1');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custGstin, setCustGstin] = useState('');
  const [lastCashTendered, setLastCashTendered] = useState<number | undefined>(undefined);
  const [lastChangeReturned, setLastChangeReturned] = useState<number | undefined>(undefined);
  const [upiRef, setUpiRef] = useState('');
  const [cardRef, setCardRef] = useState('');
  const [cashNotes, setCashNotes] = useState<Record<number, number>>({
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
  });
  const [cashOthers, setCashOthers] = useState('');
  const [newBillBanner, setNewBillBanner] = useState<string | null>(null);
  const [showClosedBills, setShowClosedBills] = useState(true);
  const [screenFlash, setScreenFlash] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seenBilledIdsRef = useRef<Set<string>>(new Set());
  const seenUpiAlertsRef = useRef<Set<string>>(new Set());
  const billerInitRef = useRef(false);

  const loadOrders = useCallback(async () => {
    const [res, cfg] = await Promise.all([api.getOrders(), api.getConfig()]);
    setOrders(res.orders);
    setConfig(cfg);

    const toneEnabled = cfg.billSettings.enableStaffAlertTone ?? true;
    const nextBilled = new Set<string>();
    const nextUpi = new Set<string>();
    let shouldBeep = false;

    for (const o of res.orders) {
      if (o.status === 'BILLED') {
        nextBilled.add(o.id);
        if (billerInitRef.current && !seenBilledIdsRef.current.has(o.id)) {
          shouldBeep = true;
          const msg = `🔔 New bill received at Biller Desk: ${o.billNumber} (${o.tableNumber || o.tokenNumber || o.orderType})`;
          setStatusMsg(msg);
          setNewBillBanner(msg);
          setScreenFlash(true);
          setTimeout(() => setScreenFlash(false), 900);
        }
      }
      if (o.upiAlertAt && o.status !== 'PAID' && o.status !== 'CANCELLED') {
        const key = `${o.id}:${o.upiAlertAt}`;
        nextUpi.add(key);
        if (billerInitRef.current && !seenUpiAlertsRef.current.has(key)) {
          shouldBeep = true;
        }
      }
    }
    seenBilledIdsRef.current = nextBilled;
    seenUpiAlertsRef.current = nextUpi;
    billerInitRef.current = true;
    if (shouldBeep && toneEnabled) {
      playPortalTone('biller');
    }
    if (selectedOrder) {
      const updated = res.orders.find((o) => o.id === selectedOrder.id);
      if (updated) setSelectedOrder(updated);
    } else {
      const firstBilled = res.orders.find((o) => o.status === 'BILLED') || res.orders[0] || null;
      if (firstBilled) {
        setSelectedOrder(firstBilled);
        setCouponInput(firstBilled.couponCode || '');
        setDiscountInput(firstBilled.discountCents > 0 ? String(firstBilled.discountCents / 100) : '');
      }
    }
  }, [api, selectedOrder]);

  useEffect(() => {
    void loadOrders();
    const timer = setInterval(() => {
      void loadOrders();
    }, 4000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectOrder = (order: RestaurantOrder) => {
    setSelectedOrder(order);
    setCouponInput(order.couponCode || '');
    setDiscountInput(order.discountCents > 0 ? String(order.discountCents / 100) : '');
    setUpiAmt('');
    setCashAmt('');
    setCardAmt('');
    setOnlineAmt('');
    setCashNotes({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
    setCashOthers('');
    setMonitorState(order.status === 'PAID' ? 'RECEIVED' : 'IDLE');
    setCustName(order.customerName || '');
    setCustPhone(order.customerPhone || '');
    setCustGstin(order.customerGstin || '');
    setSplitWays('1');
    setLastCashTendered(undefined);
    setLastChangeReturned(undefined);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const applyCoupon = async (codeOverride?: string) => {
    if (!selectedOrder) return;
    setErrorMsg(null);
    const code = codeOverride !== undefined ? codeOverride : couponInput;
    setCouponInput(code);
    try {
      const { order } = await api.applyDiscount(selectedOrder.id, { couponCode: code });
      setSelectedOrder(order);
      setDiscountInput(order.discountCents > 0 ? String(order.discountCents / 100) : '');
      setStatusMsg(order.couponCode ? `Coupon ${order.couponCode} applied!` : 'Coupon removed.');
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const saveCustomerInfo = async () => {
    if (!selectedOrder) return;
    const { order } = await api.updateCustomerInfo(selectedOrder.id, {
      customerName: custName,
      customerPhone: custPhone,
      customerGstin: custGstin,
    });
    setSelectedOrder(order);
    setStatusMsg('Customer details saved on bill.');
    await loadOrders();
  };

  const applyCustomDiscount = async () => {
    if (!selectedOrder) return;
    setErrorMsg(null);
    const cents = Math.max(0, Math.round(Number(discountInput || 0) * 100));
    const { order } = await api.applyDiscount(selectedOrder.id, { discountCents: cents });
    setSelectedOrder(order);
    setCouponInput('');
    setStatusMsg('Discount updated.');
    await loadOrders();
  };

  const choosePaymentMode = (method: PaymentMethod) => {
    if (!selectedOrder) return;
    setActiveMode(method);
    setErrorMsg(null);
    const full = (selectedOrder.totalCents / 100).toFixed(2);
    setUpiAmt(method === 'UPI' ? full : '');
    setCashAmt(method === 'CASH' ? full : '');
    setCardAmt(method === 'CARD' ? full : '');
    setOnlineAmt(method === 'ONLINE' ? full : '');
    setMonitorState('MONITORING');
  };

  const upiPaise = Math.round(Number(upiAmt || 0) * 100);
  const cashPaise = Math.round(Number(cashAmt || 0) * 100);
  const cardPaise = Math.round(Number(cardAmt || 0) * 100);
  const onlinePaise = Math.round(Number(onlineAmt || 0) * 100);
  const enteredTotalPaise = upiPaise + cashPaise + cardPaise + onlinePaise;
  const duePaise = selectedOrder?.totalCents ?? 0;
  const changeReturnPaise = cashPaise > 0 && enteredTotalPaise > duePaise ? enteredTotalPaise - duePaise : 0;

  const confirmAndAutoPrint = async () => {
    if (!selectedOrder || selectedOrder.items.length === 0) return;
    setErrorMsg(null);

    if (enteredTotalPaise < selectedOrder.totalCents) {
      setErrorMsg(
        `Entered amount (${formatCurrency(enteredTotalPaise)}) is less than Grand Total (${formatCurrency(selectedOrder.totalCents)}).`
      );
      return;
    }

    if (upiPaise > 0 && config?.billSettings.upiRequireRef && !upiRef.trim()) {
      setErrorMsg('Admin requires UPI UTR / Reference No. before confirming UPI payment.');
      return;
    }
    if (cardPaise > 0 && config?.billSettings.cardRequireRef && !cardRef.trim()) {
      setErrorMsg('Admin requires Card Approval Code / RRN / Last 4 Digits before confirming Card payment.');
      return;
    }

    const nonCashPaise = upiPaise + cardPaise + onlinePaise;
    const netCashPaise = Math.max(0, selectedOrder.totalCents - nonCashPaise);

    const payments: Array<{ method: PaymentMethod; amountCents: number; reference?: string }> = [];
    if (upiPaise > 0) payments.push({ method: 'UPI', amountCents: upiPaise, reference: upiRef.trim() || undefined });
    if (cardPaise > 0) payments.push({ method: 'CARD', amountCents: cardPaise, reference: cardRef.trim() || undefined });
    if (onlinePaise > 0) payments.push({ method: 'ONLINE', amountCents: onlinePaise });
    if (netCashPaise > 0) payments.push({ method: 'CASH', amountCents: netCashPaise });
    if (payments.length === 0) {
      payments.push({ method: activeMode, amountCents: selectedOrder.totalCents });
    }

    try {
      const { order } = await api.settleOrder(selectedOrder.id, {
        idempotencyKey: `biller_${selectedOrder.id}_${selectedOrder.totalCents}`,
        payments,
      });
      setLastCashTendered(cashPaise > 0 ? cashPaise : undefined);
      setLastChangeReturned(changeReturnPaise > 0 ? changeReturnPaise : undefined);
      setMonitorState('RECEIVED');
      setSelectedOrder(order);
      setStatusMsg(
        `Payment received in account! Bill ${order.billNumber} closed.`
      );
      await loadOrders();
      if (config?.billSettings.enableBillPrint ?? true) {
        const mode = config?.billSettings.printerMode || 'OS_BROWSER';
        if (mode === 'OS_BROWSER') {
          if (typeof window !== 'undefined') setTimeout(() => window.print(), 250);
        } else {
          void api.printOrderNetwork(order.id, 'BILL').then((r) => {
            if (!r.ok) setErrorMsg(r.message);
          });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment settlement failed');
    }
  };

  const q = billSearch.trim().toLowerCase();
  const filteredOrders = q
    ? orders.filter(
        (o) =>
          o.billNumber.toLowerCase().includes(q) ||
          (o.tokenNumber || '').toLowerCase().includes(q) ||
          (o.tableNumber || o.orderType).toLowerCase().includes(q) ||
          o.status.toLowerCase().includes(q)
      )
    : orders;

  const billedQueue = filteredOrders.filter(
    (o) => !o.paidAt && o.status === 'BILLED'
  );
  const otherOpen = filteredOrders.filter(
    (o) => o.status !== 'BILLED' && o.status !== 'PAID' && o.status !== 'CANCELLED'
  );
  const recentPaid = filteredOrders.filter((o) => o.status === 'PAID');
  const upiAlertOrders = orders.filter(
    (o) => Boolean(o.upiAlertAt) && o.status !== 'PAID' && o.status !== 'CANCELLED'
  );

  const enabledPayments = config?.paymentOptions.filter((p) => p.isEnabled) || [];
  const enabledCoupons = config?.coupons.filter((c) => c.isEnabled) || [];
  const printEnabled = config ? config.billSettings.enableBillPrint : true;
  const couponsEnabled = Boolean(config && config.billSettings.enableCoupons && enabledCoupons.length > 0);
  const customDiscountEnabled = Boolean(config && config.billSettings.enableCustomDiscount);

  return (
    <>
      <PrintableReceipt
        order={selectedOrder}
        billSettings={config?.billSettings}
        cashTenderedCents={lastCashTendered}
        changeReturnedCents={lastChangeReturned}
      />

      <div
        className={screenFlash ? 'no-print screen-flash-1' : 'no-print'}
        style={{ display: 'flex', flexDirection: 'column', gap: 14, borderRadius: 10 }}
      >
        {newBillBanner && (
          <div
            style={{
              background: '#fef08a',
              border: '2px solid #eab308',
              color: '#854d0e',
              borderRadius: 10,
              padding: '10px 14px',
              fontWeight: 800,
              fontSize: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span>{newBillBanner}</span>
            <button
              onClick={() => setNewBillBanner(null)}
              className="btn btn-secondary"
              style={{ fontSize: 12, padding: '4px 10px' }}
            >
              Dismiss
            </button>
          </div>
        )}
        {upiAlertOrders.length > 0 && (
          <div
            style={{
              background: '#fff3cd',
              border: '2px solid #f08804',
              borderRadius: 10,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <strong style={{ color: '#9a3412', fontSize: 14 }}>
              📲 UPI Payment Alert ({upiAlertOrders.length}) — Check Bank / Soundbox &amp; Confirm!
            </strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {upiAlertOrders.map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    selectOrder(o);
                    choosePaymentMode('UPI');
                  }}
                  className="btn btn-primary"
                  style={{ fontSize: 12 }}
                >
                  🔔 {o.billNumber} · {o.tableNumber || o.tokenNumber || o.orderType} ({formatCurrency(o.totalCents)}) — Verify UPI
                </button>
              ))}
            </div>
          </div>
        )}

      <div className="split-pane-layout split-pane-biller">
        <div className="pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>🔍 Search &amp; Bill Queue</h2>
              <button onClick={() => void loadOrders()} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                🔄 Refresh
              </button>
            </div>
            <input
              className="input"
              placeholder="Search Bill # (INV-1001), Table (T1), or PAID..."
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
            />
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>🧾 Ready for Biller ({billedQueue.length})</h3>
            {billedQueue.length === 0 ? (
              <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No bills waiting for collection.</div>
            ) : (
              billedQueue.map((o) => (
                <button
                  key={o.id}
                  onClick={() => selectOrder(o)}
                  style={{
                    textAlign: 'left',
                    padding: 12,
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: selectedOrder?.id === o.id ? '#e8f0fe' : '#f7fafa',
                    border: selectedOrder?.id === o.id ? '2px solid #1a73e8' : '1px solid var(--amz-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800 }}>
                      {o.billNumber} · {o.tableNumber || `${o.tokenNumber || o.orderType}`}
                      {o.customerName ? ` · ${o.customerName}` : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{o.items.length} item(s)</div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{formatCurrency(o.totalCents)}</div>
                </button>
              ))
            )}
          </section>

          {otherOpen.length > 0 && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>🍽️ Active Dining / Kitchen ({otherOpen.length})</h3>
              {otherOpen.map((o) => (
                <button
                  key={o.id}
                  onClick={() => selectOrder(o)}
                  style={{
                    textAlign: 'left',
                    padding: 10,
                    borderRadius: 6,
                    cursor: 'pointer',
                    background: selectedOrder?.id === o.id ? '#fff4e5' : '#fff',
                    border: '1px solid var(--amz-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>
                    <strong>{o.billNumber}</strong> · {o.tableNumber || o.tokenNumber || o.orderType}
                    {o.customerName ? ` · ${o.customerName}` : ''} ({o.status})
                  </span>
                  <strong>{formatCurrency(o.totalCents)}</strong>
                </button>
              ))}
            </section>
          )}

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>🖨️ Closed / Paid Bills — Reprint ({recentPaid.length})</h3>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 11, padding: '3px 8px' }}
                onClick={() => setShowClosedBills((v) => !v)}
              >
                {showClosedBills ? '➖ Minimize' : '➕ Expand'}
              </button>
            </div>
            {showClosedBills && (recentPaid.length === 0 ? (
              <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No closed bills match your search.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 230, overflowY: 'auto' }}>
                {recentPaid.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => selectOrder(o)}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderRadius: 6,
                      cursor: 'pointer',
                      background: selectedOrder?.id === o.id ? '#e6f4ea' : '#fff',
                      border: '1px solid var(--amz-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <strong>{o.billNumber}</strong> · {o.tableNumber || o.orderType}
                      {o.customerName ? ` · ${o.customerName}` : ''}
                      <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                        {o.payments.map((p) => p.method).join(' + ')}
                      </div>
                    </div>
                    <strong style={{ color: '#007600' }}>{formatCurrency(o.totalCents)} PAID</strong>
                  </button>
                ))}
              </div>
            ))}
          </section>
        </div>

        <section className="card pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!selectedOrder ? (
            <div style={{ color: 'var(--amz-muted)' }}>Select or search a bill from the left to collect payment or reprint.</div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--amz-border)', paddingBottom: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 20 }}>
                    {selectedOrder.billNumber} ({selectedOrder.tableNumber || selectedOrder.orderType}
                    {selectedOrder.customerName ? ` · ${selectedOrder.customerName}` : ''})
                  </h2>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>Status: {selectedOrder.status}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {printEnabled && (
                    <button onClick={() => window.print()} className="btn btn-secondary">
                      🖨️ Reprint Bill
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setStatusMsg(`🛡️ Admin Verified Manual Print triggered for ${selectedOrder.billNumber}.`);
                      if (typeof window !== 'undefined') window.print();
                    }}
                    className="btn btn-secondary"
                    style={{ borderColor: '#f08804', fontWeight: 700 }}
                  >
                    🛡️ Admin Verified — Manual Print
                  </button>
                </div>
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

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                {selectedOrder.items.map((item) => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, borderBottom: '1px solid #f0f0f0', paddingBottom: 5 }}>
                    <span>
                      {item.quantity}× {item.itemName}
                    </span>
                    <strong>{formatCurrency(item.unitPriceCents * item.quantity)}</strong>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal</span>
                  <span>{formatCurrency(selectedOrder.subtotalCents)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>GST Tax</span>
                  <span>{formatCurrency(selectedOrder.taxCents)}</span>
                </div>
                {selectedOrder.serviceChargeCents > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Service Charge</span>
                    <span>{formatCurrency(selectedOrder.serviceChargeCents)}</span>
                  </div>
                )}
                {selectedOrder.packagingChargeCents > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Packaging Charge</span>
                    <span>{formatCurrency(selectedOrder.packagingChargeCents)}</span>
                  </div>
                )}
                {selectedOrder.discountCents > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007600', fontWeight: 600 }}>
                    <span>Discount {selectedOrder.couponCode ? `(${selectedOrder.couponCode})` : ''}</span>
                    <span>-{formatCurrency(selectedOrder.discountCents)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, fontWeight: 800, marginTop: 4 }}>
                  <span>Grand Total</span>
                  <span>{formatCurrency(selectedOrder.totalCents)}</span>
                </div>
              </div>

              {selectedOrder.status !== 'PAID' ? (
                <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 6 }}>
                    <input className="input" placeholder="Customer Name" value={custName} onChange={(e) => setCustName(e.target.value)} />
                    <input className="input" placeholder="Phone" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} />
                    <input className="input" placeholder="GSTIN (opt.)" value={custGstin} onChange={(e) => setCustGstin(e.target.value)} />
                    <button onClick={saveCustomerInfo} className="btn btn-secondary" style={{ fontSize: 12 }}>
                      Save
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f7fafa', padding: '6px 10px', borderRadius: 6, fontSize: 13 }}>
                    <span>👥 Equal Split Bill:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        className="input"
                        type="number"
                        min="1"
                        style={{ width: 64, padding: '4px 6px' }}
                        value={splitWays}
                        onChange={(e) => setSplitWays(e.target.value)}
                      />
                      <strong>
                        {formatCurrency(Math.ceil(selectedOrder.totalCents / Math.max(1, Number(splitWays || 1))))} / person
                      </strong>
                    </div>
                  </div>

                  {(couponsEnabled || customDiscountEnabled) && (
                    <div style={{ fontWeight: 700, fontSize: 14 }}>🏷️ Coupons &amp; Discounts</div>
                  )}

                  {couponsEnabled && (
                    <>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {enabledCoupons.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => applyCoupon(c.code)}
                            className="btn btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                          >
                            🏷️ {c.code}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          className="input"
                          placeholder="Coupon code"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                        />
                        <button onClick={() => applyCoupon()} className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }}>
                          🏷️ Apply
                        </button>
                      </div>
                    </>
                  )}

                  {customDiscountEnabled && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        placeholder="Custom ₹ Off"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                      />
                      <button onClick={applyCustomDiscount} className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }}>
                        💸 Set ₹ Off
                      </button>
                    </div>
                  )}

                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>💳 Choose Payment Mode (Single or Split)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 8 }}>
                    {enabledPayments.map((pm) => {
                      const selected = activeMode === pm.method;
                      return (
                        <button
                          key={pm.id}
                          onClick={() => choosePaymentMode(pm.method)}
                          style={{
                            padding: '10px 6px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: selected ? '#fef8f2' : '#fff',
                            border: selected ? '2px solid var(--amz-orange)' : '1px solid var(--amz-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span style={{ fontSize: 22 }}>{pm.icon}</span>
                          <span style={{ fontWeight: 700, fontSize: 12 }}>{pm.label}</span>
                          <span style={{ fontSize: 10, color: 'var(--amz-muted)', textAlign: 'center' }}>{pm.hint}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {enabledPayments.some((p) => p.method === 'UPI') && (
                      <input className="input" placeholder="📱 UPI (₹)" value={upiAmt} onChange={(e) => { setUpiAmt(e.target.value); setMonitorState('MONITORING'); }} />
                    )}
                    {enabledPayments.some((p) => p.method === 'CASH') && (
                      <input className="input" placeholder="💵 Cash Given (₹)" value={cashAmt} onChange={(e) => { setCashAmt(e.target.value); setMonitorState('MONITORING'); }} />
                    )}
                    {enabledPayments.some((p) => p.method === 'CARD') && (
                      <input className="input" placeholder="💳 Card (₹)" value={cardAmt} onChange={(e) => { setCardAmt(e.target.value); setMonitorState('MONITORING'); }} />
                    )}
                    {enabledPayments.some((p) => p.method === 'ONLINE') && (
                      <input className="input" placeholder="🌐 Online (₹)" value={onlineAmt} onChange={(e) => { setOnlineAmt(e.target.value); setMonitorState('MONITORING'); }} />
                    )}
                  </div>

                  {upiPaise > 0 && (
                    <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#0369a1' }}>
                        📱 UPI Verification ({formatCurrency(upiPaise)})
                        {config?.billSettings.upiVpa ? ` · VPA: ${config.billSettings.upiVpa}` : ''}
                      </div>
                      {config?.billSettings.upiVpa && (
                        <img
                          alt="Dynamic UPI QR"
                          width={140}
                          height={140}
                          style={{ borderRadius: 6, border: '1px solid #ddd', background: '#fff' }}
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                            `upi://pay?pa=${config.billSettings.upiVpa}&pn=${config.billSettings.upiMerchantName || config.billSettings.restaurantName}&am=${(upiPaise / 100).toFixed(2)}&cu=INR&tn=${selectedOrder.billNumber}`
                          )}`}
                        />
                      )}
                      <input
                        className="input"
                        placeholder={
                          config?.billSettings.upiRequireRef
                            ? 'UPI UTR / Reference No. (Required)'
                            : 'UPI UTR / Reference No. (Optional)'
                        }
                        value={upiRef}
                        onChange={(e) => setUpiRef(e.target.value)}
                      />
                    </div>
                  )}

                  {cardPaise > 0 && (
                    <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                        💳 Card Verification ({formatCurrency(cardPaise)}) ·{' '}
                        {config?.billSettings.cardTerminalMode === 'INTEGRATED' ? 'Integrated EDC' : 'Standalone EDC'}
                      </div>
                      <input
                        className="input"
                        placeholder={
                          config?.billSettings.cardRequireRef
                            ? 'Card Approval Code / RRN / Last 4 Digits (Required)'
                            : 'Card Approval Code / RRN / Last 4 Digits (Optional)'
                        }
                        value={cardRef}
                        onChange={(e) => setCardRef(e.target.value)}
                      />
                    </div>
                  )}

                  {activeMode === 'CASH' && enabledPayments.some((p) => p.method === 'CASH') && (() => {
                    const DENOMS = [500, 200, 100, 50, 20, 10];
                    const applyDenom = (nextNotes: Record<number, number>, nextOthers: string) => {
                      const notesSum = DENOMS.reduce((s, d) => s + d * (nextNotes[d] || 0), 0);
                      const otherVal = Math.max(0, Number(nextOthers || 0) || 0);
                      const totalRupees = notesSum + otherVal;
                      setCashAmt(totalRupees > 0 ? String(totalRupees) : '');
                      setMonitorState('MONITORING');
                    };
                    const parts = [
                      ...DENOMS.filter((d) => (cashNotes[d] || 0) > 0).map((d) => `${d} × ${cashNotes[d]}`),
                      ...(Number(cashOthers || 0) > 0 ? [`Others ₹${Number(cashOthers)}`] : []),
                    ];
                    const denomTotal =
                      DENOMS.reduce((s, d) => s + d * (cashNotes[d] || 0), 0) +
                      Math.max(0, Number(cashOthers || 0) || 0);

                    return (
                      <div
                        style={{
                          background: '#f7fafa',
                          border: '1px solid var(--amz-border)',
                          borderRadius: 8,
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 12, fontWeight: 800, color: '#0f1111' }}>
                            💵 Quick Cash Count (Denomination Calculator)
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() => {
                              const empty = { 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 };
                              setCashNotes(empty);
                              setCashOthers('');
                              setCashAmt('');
                            }}
                          >
                            Reset
                          </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6 }}>
                          {DENOMS.map((note) => {
                            const qty = cashNotes[note] || 0;
                            return (
                              <div
                                key={note}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  background: qty > 0 ? '#fef8f2' : '#fff',
                                  border: qty > 0 ? '1px solid #f08804' : '1px solid var(--amz-border)',
                                  borderRadius: 6,
                                  padding: '4px 6px',
                                  fontSize: 12,
                                }}
                              >
                                <span style={{ fontWeight: 800 }}>₹{note}</span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    style={{ padding: '1px 6px', fontSize: 11 }}
                                    onClick={() => {
                                      const next = { ...cashNotes, [note]: Math.max(0, qty - 1) };
                                      setCashNotes(next);
                                      applyDenom(next, cashOthers);
                                    }}
                                  >
                                    −
                                  </button>
                                  <strong style={{ minWidth: 16, textAlign: 'center' }}>{qty}</strong>
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    style={{ padding: '1px 6px', fontSize: 11 }}
                                    onClick={() => {
                                      const next = { ...cashNotes, [note]: qty + 1 };
                                      setCashNotes(next);
                                      applyDenom(next, cashOthers);
                                    }}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>Others (₹):</span>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            placeholder="e.g. 30"
                            style={{ maxWidth: 120, padding: '4px 8px' }}
                            value={cashOthers}
                            onChange={(e) => {
                              setCashOthers(e.target.value);
                              applyDenom(cashNotes, e.target.value);
                            }}
                          />
                        </div>

                        {parts.length > 0 && (
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#007185', background: '#e0f2fe', padding: '6px 8px', borderRadius: 6 }}>
                            {parts.join(' + ')} = Total ₹{denomTotal.toFixed(2)}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div
                    style={{
                      background: monitorState === 'MONITORING' ? '#fff8e1' : '#f7fafa',
                      border: '1px solid #f0c14b',
                      borderRadius: 8,
                      padding: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                      <span>
                        {monitorState === 'MONITORING'
                          ? `📡 Monitoring ${activeMode} Payment in Account...`
                          : '💡 Select a payment mode above to monitor'}
                      </span>
                      <span>
                        {formatCurrency(enteredTotalPaise)} / {formatCurrency(duePaise)}
                      </span>
                    </div>

                    {changeReturnPaise > 0 && (
                      <div
                        style={{
                          marginTop: 4,
                          padding: '6px 8px',
                          background: '#e6f4ea',
                          color: '#007600',
                          borderRadius: 6,
                          fontWeight: 800,
                          fontSize: 15,
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>💵 Return Balance to Customer:</span>
                        <span>{formatCurrency(changeReturnPaise)}</span>
                      </div>
                    )}
                    {enteredTotalPaise < duePaise && (
                      <div
                        style={{
                          marginTop: 4,
                          padding: '6px 8px',
                          background: '#fce8e6',
                          color: '#b12704',
                          borderRadius: 6,
                          fontWeight: 800,
                          fontSize: 14,
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>⏳ Pending to Collect from Customer:</span>
                        <span>{formatCurrency(duePaise - enteredTotalPaise)}</span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={confirmAndAutoPrint}
                    disabled={selectedOrder.items.length === 0 || enteredTotalPaise < duePaise}
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                  >
                    {printEnabled
                      ? '✅ Payment Received in Account — Auto-Print Bill & Close'
                      : '✅ Payment Received in Account — Close Bill'}
                  </button>
                </div>
              ) : (
                <div style={{ background: '#e6f4ea', padding: 12, borderRadius: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div>
                    <strong>✅ Payment Received &amp; Bill Closed:</strong>{' '}
                    {selectedOrder.payments.map((p) => `${p.method} (${formatCurrency(p.amountCents)})`).join(' + ')}
                  </div>
                  {lastChangeReturned !== undefined && lastChangeReturned > 0 && (
                    <div>
                      <strong>💵 Cash Tendered:</strong> {formatCurrency(lastCashTendered || 0)} ·{' '}
                      <strong>Return Balance:</strong> {formatCurrency(lastChangeReturned)}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
      </div>
    </>
  );
}
