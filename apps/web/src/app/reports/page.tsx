'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency, type DailyReport } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

type RangeKey = 'today' | '7d' | '30d' | '3m' | '6m' | 'custom';

export default function ReportsPage() {
  const { api } = usePosStore();
  const [range, setRange] = useState<RangeKey>('today');
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<DailyReport | null>(null);

  const loadReport = useCallback(async () => {
    const res = await api.getDailyReport(
      range === 'custom' ? { range: 'custom', from: fromDate, to: toDate } : { range }
    );
    setReport(res.report);
  }, [api, range, fromDate, toDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const presetBtn = (key: RangeKey, label: string) => (
    <button
      onClick={() => setRange(key)}
      className={`btn ${range === key ? 'btn-primary' : 'btn-secondary'}`}
      style={{ fontSize: 13 }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>📊 Sales &amp; Tax Reports</h1>
          {report && (
            <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
              Showing: <strong>{report.rangeLabel}</strong> ({report.fromDate} → {report.toDate})
            </div>
          )}
        </div>
        <button onClick={() => void loadReport()} className="btn btn-secondary">
          🔄 Refresh
        </button>
      </div>

      <div className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {presetBtn('today', 'Today')}
        {presetBtn('7d', 'Weekly (7 Days)')}
        {presetBtn('30d', 'Monthly (30 Days)')}
        {presetBtn('3m', '3 Months')}
        {presetBtn('6m', '6 Months')}
        {presetBtn('custom', 'Custom Date')}

        {range === 'custom' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span>to</span>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <button onClick={() => void loadReport()} className="btn btn-primary">
              Apply
            </button>
          </div>
        )}
      </div>

      {!report ? (
        <div className="card">Loading report...</div>
      ) : (
        <>
          <div className="product-grid">
            <div className="card">
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Net Revenue Collected</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{formatCurrency(report.netRevenueCents)}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Paid Bills / Open Orders</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                {report.paidBillsCount} / {report.openOrdersCount}
              </div>
            </div>
            <div className="card">
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>GST Tax Collected</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{formatCurrency(report.taxCollectedCents)}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Coupons &amp; Discounts</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{formatCurrency(report.discountGivenCents)}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <div className="card">
              <h2 style={{ marginTop: 0, fontSize: 18 }}>By Payment Mode</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>📱 UPI</span>
                  <strong>{formatCurrency(report.byPaymentMethod.UPI)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>💵 Cash</span>
                  <strong>{formatCurrency(report.byPaymentMethod.CASH)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>💳 Card</span>
                  <strong>{formatCurrency(report.byPaymentMethod.CARD)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>🌐 Online</span>
                  <strong>{formatCurrency(report.byPaymentMethod.ONLINE)}</strong>
                </div>
              </div>
            </div>

            <div className="card">
              <h2 style={{ marginTop: 0, fontSize: 18 }}>Top-Selling Dishes</h2>
              {report.topItems.length === 0 ? (
                <div style={{ color: 'var(--amz-muted)' }}>No settled bills in this date range.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {report.topItems.map((item) => (
                    <div key={item.itemName} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {item.quantity}× {item.itemName}
                      </span>
                      <strong>{formatCurrency(item.revenueCents)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
