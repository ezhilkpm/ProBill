'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency, type DailyReport, type PaymentMethod } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

type RangeKey = 'today' | '7d' | '30d' | '3m' | '6m' | 'custom';

const EXPENSE_CATEGORIES = [
  'Groceries & Vegetables',
  'Meat & Seafood',
  'Milk & Dairy',
  'Gas & Fuel',
  'Electricity & Utilities',
  'Packaging & Supplies',
  'Maintenance & Repairs',
  'Staff Tea / Misc',
];

export default function ReportsPage() {
  const { api } = usePosStore();
  const [range, setRange] = useState<RangeKey>('today');
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<DailyReport | null>(null);
  const [error, setError] = useState('');

  // New daily expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmountRupees, setExpAmountRupees] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('CASH');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const loadReport = useCallback(async () => {
    setError('');
    try {
      const res = await api.getDailyReport(
        range === 'custom' ? { range: 'custom', from: fromDate, to: toDate } : { range }
      );
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    }
  }, [api, range, fromDate, toDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const rupees = Number(expAmountRupees);
    if (!expTitle.trim() || !Number.isFinite(rupees) || rupees <= 0) {
      setError('Enter a valid expense title and amount in ₹');
      return;
    }
    setSavingExp(true);
    setError('');
    try {
      await api.createExpense({
        title: expTitle.trim(),
        category: expCategory,
        amountCents: Math.round(rupees * 100),
        paymentMethod: expMethod,
        expenseDate: expDate,
        notes: expNotes.trim(),
      });
      setExpTitle('');
      setExpAmountRupees('');
      setExpNotes('');
      await loadReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await api.deleteExpense(id);
      await loadReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense');
    }
  };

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
          <h1 style={{ margin: 0 }}>📊 Sales, Dish, Staff &amp; Income/Spend Reports</h1>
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

      {error && (
        <div className="card" style={{ borderColor: '#dc2626', color: '#b91c1c', background: '#fef2f2' }}>
          {error}
        </div>
      )}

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
        (() => {
          const dishSales = report.dishSales ?? [];
          const staffPerformance = report.staffPerformance ?? [];
          const expenses = report.expenses ?? [];
          const dailyTrend = report.dailyTrend ?? [];
          const byPay = report.byPaymentMethod ?? { UPI: 0, CASH: 0, CARD: 0, ONLINE: 0 };
          const byType = report.byOrderType ?? {
            DINE_IN: { billsCount: 0, revenueCents: 0 },
            TAKEAWAY: { billsCount: 0, revenueCents: 0 },
            DELIVERY: { billsCount: 0, revenueCents: 0 },
          };
          const netProfitCents = report.netProfitCents ?? report.netRevenueCents - (report.totalSpendCents ?? 0);
          return (
            <>
              {/* Top KPI Summary */}
              <div className="product-grid">
                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Daily Income (Net Collected)</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#047857' }}>
                    {formatCurrency(report.netRevenueCents ?? 0)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    GST: {formatCurrency(report.taxCollectedCents ?? 0)} · Discounts:{' '}
                    {formatCurrency(report.discountGivenCents ?? 0)}
                  </div>
                </div>

                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Total Spend (Stock + Payroll + Expenses)</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#b91c1c' }}>
                    {formatCurrency(report.totalSpendCents ?? 0)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    Stock {formatCurrency(report.stockSpendCents ?? 0)} · Expenses{' '}
                    {formatCurrency(report.loggedExpensesCents ?? 0)}
                  </div>
                </div>

                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Net Balance (Income − Spend)</div>
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      color: netProfitCents >= 0 ? '#047857' : '#b91c1c',
                    }}
                  >
                    {formatCurrency(netProfitCents)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    Paid Bills: {report.paidBillsCount ?? 0} · Open: {report.openOrdersCount ?? 0}
                  </div>
                </div>

                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Total Dishes Sold</div>
                  <div style={{ fontSize: 28, fontWeight: 800 }}>{report.totalDishesSold ?? 0}</div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    {report.topSellingDish
                      ? `🏆 Most Sold: ${report.topSellingDish.itemName} (${report.topSellingDish.quantity}×)`
                      : 'No dishes sold yet'}
                  </div>
                </div>

                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Hardest Working Staff</div>
                  <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                    {report.topStaff ? `⭐ ${report.topStaff.staffName}` : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    {report.topStaff
                      ? `${report.topStaff.billsCount} bills · ${report.topStaff.dishesCount} dishes · ${formatCurrency(report.topStaff.revenueCents)}`
                      : 'No settled staff orders'}
                  </div>
                </div>
              </div>

              {/* Payment Mode, Order Type & Spend Breakdown */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
                <div className="card">
                  <h2 style={{ marginTop: 0, fontSize: 17 }}>💳 Income by Payment Mode</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>📱 UPI</span>
                      <strong>{formatCurrency(byPay.UPI ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>💵 Cash</span>
                      <strong>{formatCurrency(byPay.CASH ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>💳 Card</span>
                      <strong>{formatCurrency(byPay.CARD ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>🌐 Online</span>
                      <strong>{formatCurrency(byPay.ONLINE ?? 0)}</strong>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h2 style={{ marginTop: 0, fontSize: 17 }}>🍽️ Income by Order Type</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>🪑 Dine-In ({byType.DINE_IN?.billsCount ?? 0} bills)</span>
                      <strong>{formatCurrency(byType.DINE_IN?.revenueCents ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>🥡 Takeaway ({byType.TAKEAWAY?.billsCount ?? 0} bills)</span>
                      <strong>{formatCurrency(byType.TAKEAWAY?.revenueCents ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>🛵 Delivery ({byType.DELIVERY?.billsCount ?? 0} bills)</span>
                      <strong>{formatCurrency(byType.DELIVERY?.revenueCents ?? 0)}</strong>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h2 style={{ marginTop: 0, fontSize: 17 }}>💸 Spend Breakdown</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>📦 Stock Restock Purchases</span>
                      <strong>{formatCurrency(report.stockSpendCents ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>👥 Staff Payroll Paid</span>
                      <strong>{formatCurrency(report.payrollSpendCents ?? 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>🧾 Daily Logged Expenses</span>
                      <strong>{formatCurrency(report.loggedExpensesCents ?? 0)}</strong>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        borderTop: '1px solid #e5e7eb',
                        paddingTop: 6,
                      }}
                    >
                      <strong>Total Spend</strong>
                      <strong style={{ color: '#b91c1c' }}>{formatCurrency(report.totalSpendCents ?? 0)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dish Sales & Staff Performance */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                      🍛 Dish Sales Breakdown ({report.totalDishesSold ?? 0} sold)
                    </h2>
                  </div>
                  {dishSales.length === 0 ? (
                    <div style={{ color: 'var(--amz-muted)' }}>No dishes sold in this date range.</div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
                            <th style={{ padding: '6px 4px' }}>#</th>
                            <th style={{ padding: '6px 4px' }}>Dish Name</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Qty Sold</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Share</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Revenue</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dishSales.map((item, idx) => (
                            <tr key={item.itemName} style={{ borderBottom: '1px solid #f3f4f6' }}>
                              <td style={{ padding: '6px 4px' }}>{idx === 0 ? '🏆' : idx + 1}</td>
                              <td style={{ padding: '6px 4px', fontWeight: idx === 0 ? 700 : 500 }}>{item.itemName}</td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700 }}>
                                {item.quantity}
                              </td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', color: 'var(--amz-muted)' }}>
                                {item.sharePercent}%
                              </td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 600 }}>
                                {formatCurrency(item.revenueCents)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="card">
                  <h2 style={{ marginTop: 0, fontSize: 18 }}>👷 Staff Work &amp; Sales Leaderboard</h2>
                  {staffPerformance.length === 0 ? (
                    <div style={{ color: 'var(--amz-muted)' }}>No settled orders in this date range.</div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
                            <th style={{ padding: '6px 4px' }}>#</th>
                            <th style={{ padding: '6px 4px' }}>Staff</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Bills</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Dishes</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Avg Bill</th>
                            <th style={{ padding: '6px 4px', textAlign: 'right' }}>Sales</th>
                          </tr>
                        </thead>
                        <tbody>
                          {staffPerformance.map((s, idx) => (
                            <tr key={s.staffId} style={{ borderBottom: '1px solid #f3f4f6' }}>
                              <td style={{ padding: '6px 4px' }}>{idx === 0 ? '⭐' : idx + 1}</td>
                              <td style={{ padding: '6px 4px' }}>
                                <div style={{ fontWeight: idx === 0 ? 700 : 600 }}>{s.staffName}</div>
                                <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>{s.staffRole}</div>
                              </td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700 }}>{s.billsCount}</td>
                              <td style={{ padding: '6px 4px', textAlign: 'right' }}>{s.dishesCount}</td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', color: 'var(--amz-muted)' }}>
                                {formatCurrency(s.avgBillCents)}
                              </td>
                              <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700 }}>
                                {formatCurrency(s.revenueCents)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Daily Spend Logger + Expense Ledger */}
              <div className="card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>🧾 Daily Spend &amp; Expense Entry</h2>
                <form
                  onSubmit={(e) => void handleAddExpense(e)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: 10,
                    marginBottom: 16,
                    alignItems: 'end',
                  }}
                >
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Expense Title</label>
                    <input
                      className="input"
                      placeholder="e.g. Fresh Vegetables"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Category</label>
                    <select className="input" value={expCategory} onChange={(e) => setExpCategory(e.target.value)}>
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      className="input"
                      placeholder="500"
                      value={expAmountRupees}
                      onChange={(e) => setExpAmountRupees(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Paid Via</label>
                    <select
                      className="input"
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">Card</option>
                      <option value="ONLINE">Online</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Date</label>
                    <input
                      type="date"
                      className="input"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Notes</label>
                    <input
                      className="input"
                      placeholder="Optional note"
                      value={expNotes}
                      onChange={(e) => setExpNotes(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={savingExp}>
                    {savingExp ? 'Saving...' : '➕ Add Spend'}
                  </button>
                </form>

                {expenses.length === 0 ? (
                  <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>
                    No manual daily expenses logged in this date range.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
                          <th style={{ padding: '6px 4px' }}>Date</th>
                          <th style={{ padding: '6px 4px' }}>Title</th>
                          <th style={{ padding: '6px 4px' }}>Category</th>
                          <th style={{ padding: '6px 4px' }}>Mode</th>
                          <th style={{ padding: '6px 4px' }}>By</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Amount</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expenses.map((exp) => (
                          <tr key={exp.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                            <td style={{ padding: '6px 4px' }}>{exp.expenseDate}</td>
                            <td style={{ padding: '6px 4px', fontWeight: 600 }}>
                              {exp.title}
                              {exp.notes ? (
                                <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>{exp.notes}</div>
                              ) : null}
                            </td>
                            <td style={{ padding: '6px 4px' }}>{exp.category}</td>
                            <td style={{ padding: '6px 4px' }}>{exp.paymentMethod}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--amz-muted)' }}>{exp.createdBy}</td>
                            <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700, color: '#b91c1c' }}>
                              {formatCurrency(exp.amountCents)}
                            </td>
                            <td style={{ padding: '6px 4px', textAlign: 'right' }}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ fontSize: 11, padding: '4px 8px' }}
                                onClick={() => void handleDeleteExpense(exp.id)}
                              >
                                🗑
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Day-by-Day Income & Spend Trend */}
              <div className="card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>📅 Day-by-Day Income vs Spend Summary</h2>
                {dailyTrend.length === 0 ? (
                  <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No daily activity recorded in this range.</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
                          <th style={{ padding: '6px 4px' }}>Date</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Bills</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Dishes</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Income</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Spend</th>
                          <th style={{ padding: '6px 4px', textAlign: 'right' }}>Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dailyTrend.map((d) => (
                          <tr key={d.date} style={{ borderBottom: '1px solid #f3f4f6' }}>
                            <td style={{ padding: '6px 4px', fontWeight: 600 }}>{d.date}</td>
                            <td style={{ padding: '6px 4px', textAlign: 'right' }}>{d.billsCount}</td>
                            <td style={{ padding: '6px 4px', textAlign: 'right' }}>{d.dishesCount}</td>
                            <td style={{ padding: '6px 4px', textAlign: 'right', color: '#047857', fontWeight: 600 }}>
                              {formatCurrency(d.incomeCents)}
                            </td>
                            <td style={{ padding: '6px 4px', textAlign: 'right', color: '#b91c1c', fontWeight: 600 }}>
                              {formatCurrency(d.spendCents)}
                            </td>
                            <td
                              style={{
                                padding: '6px 4px',
                                textAlign: 'right',
                                fontWeight: 700,
                                color: d.netCents >= 0 ? '#047857' : '#b91c1c',
                              }}
                            >
                              {formatCurrency(d.netCents)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          );
        })()
      )}
    </div>
  );
}
