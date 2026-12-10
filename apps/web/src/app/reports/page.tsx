'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency, type BillSettings, type DailyReport, type PaymentMethod, type RestaurantOrder } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';
import { BulkAndOcrPanel } from '@/components/BulkAndOcrPanel';

type RangeKey = 'today' | '7d' | '30d' | '3m' | '6m' | 'custom';

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, rows: Array<Array<unknown>>) {
  const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function printSectionTable(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<unknown>>,
  billSettings?: BillSettings | null
) {
  const win = window.open('', '_blank', 'width=1024,height=760');
  if (!win) {
    window.print();
    return;
  }
  const restName = billSettings?.restaurantName || 'Restaurant';
  const restAddr = billSettings?.addressLine || '';
  const restGstin = billSettings?.gstin || '';
  const headHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyHtml = rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
    )
    .join('');
  win.document.write(`<!doctype html><html><head><title>${escapeHtml(restName)} - ${escapeHtml(title)}</title>
  <style>
    body{font-family:Arial,sans-serif;padding:20px;color:#111}
    .rest-hdr{text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px}
    .rest-name{margin:0;font-size:20px;font-weight:800}
    .rest-addr{font-size:12px;color:#333;margin-top:3px}
    h2{margin:0 0 4px;font-size:16px}
    .sub{color:#555;font-size:12px;margin-bottom:12px}
    table{width:100%;border-collapse:collapse;font-size:11px}
    th,td{border:1px solid #d1d5db;padding:5px 7px;text-align:left;vertical-align:top}
    th{background:#f3f4f6;font-weight:700}
    @media print{body{padding:0}}
  </style></head><body>
  <div class="rest-hdr">
    <div class="rest-name">${escapeHtml(restName)}</div>
    ${restAddr ? `<div class="rest-addr">${escapeHtml(restAddr)}</div>` : ''}
    ${restGstin ? `<div class="rest-addr">GSTIN: ${escapeHtml(restGstin)}</div>` : ''}
  </div>
  <h2>${escapeHtml(title)}</h2>
  <div class="sub">${escapeHtml(subtitle)} · Printed ${new Date().toLocaleString('en-IN')}</div>
  <table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>
  <script>window.onload=function(){setTimeout(function(){window.print();},200);};</script>
  </body></html>`);
  win.document.close();
}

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
  const [billSettings, setBillSettings] = useState<BillSettings | null>(null);
  const [auditBills, setAuditBills] = useState<RestaurantOrder[]>([]);
  const [error, setError] = useState('');

  // Section collapse/expand toggles
  const [showSpendSection, setShowSpendSection] = useState(true);
  const [showDaySummarySection, setShowDaySummarySection] = useState(true);
  const [showAuditRegisterSection, setShowAuditRegisterSection] = useState(true);

  // Dedicated Audit Register date filter & pagination
  const [auditRange, setAuditRange] = useState<'today' | '7d' | '30d' | 'custom'>('today');
  const [auditFromDate, setAuditFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [auditToDate, setAuditToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [auditRegisterBills, setAuditRegisterBills] = useState<RestaurantOrder[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditShowLimit, setAuditShowLimit] = useState(100);

  // New daily expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmountRupees, setExpAmountRupees] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('CASH');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const fetchAuditBills = useCallback(
    async (
      queryParams: { range?: string; from?: string; to?: string },
      fallbackFrom?: string,
      fallbackTo?: string
    ): Promise<RestaurantOrder[]> => {
      try {
        const auditRes = await api.getAuditBills(queryParams);
        return auditRes.bills ?? [];
      } catch {
        // Fallback to /orders?status=PAID & CANCELLED (no LIMIT 50) when API is still rolling out /reports/audit-bills
        const [paidRes, cancelRes] = await Promise.all([
          api.getOrders('PAID'),
          api.getOrders('CANCELLED'),
        ]);
        const orders = [...(paidRes.orders ?? []), ...(cancelRes.orders ?? [])];
        const f = fallbackFrom || fromDate;
        const t = fallbackTo || toDate;
        return orders
          .filter((o) => {
            const ymd = (o.paidAt || o.createdAt).slice(0, 10);
            return ymd >= f && ymd <= t;
          })
          .sort((a, b) => (b.paidAt || b.createdAt).localeCompare(a.paidAt || a.createdAt));
      }
    },
    [api, fromDate, toDate]
  );

  const csvHeaderRows = (reportTitle: string, subtitle: string): Array<Array<unknown>> => {
    const out: Array<Array<unknown>> = [[billSettings?.restaurantName || 'Restaurant']];
    if (billSettings?.addressLine) out.push([billSettings.addressLine]);
    if (billSettings?.gstin) out.push([`GSTIN: ${billSettings.gstin}`]);
    out.push([reportTitle, subtitle, `Generated: ${new Date().toLocaleString('en-IN')}`]);
    out.push([]);
    return out;
  };

  const fileSlug = (billSettings?.restaurantName || 'Restaurant').replace(/[^a-zA-Z0-9_-]+/g, '_');

  const loadReport = useCallback(async () => {
    setError('');
    const queryParams = range === 'custom' ? { range: 'custom', from: fromDate, to: toDate } : { range };
    try {
      const [repRes, cfgRes] = await Promise.all([
        api.getDailyReport(queryParams),
        api.getConfig().catch(() => null),
      ]);
      setReport(repRes.report);
      if (cfgRes?.billSettings) setBillSettings(cfgRes.billSettings);
      const bills = await fetchAuditBills(queryParams, repRes.report.fromDate, repRes.report.toDate);
      setAuditBills(bills);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    }
  }, [api, range, fromDate, toDate, fetchAuditBills]);

  const handleExportBillsCsv = async () => {
    if (!report) return;
    let billsToExport = auditBills;
    if (billsToExport.length === 0 && (report.paidBillsCount ?? 0) > 0) {
      const queryParams = range === 'custom' ? { range: 'custom', from: fromDate, to: toDate } : { range };
      billsToExport = await fetchAuditBills(queryParams, report.fromDate, report.toDate);
      setAuditBills(billsToExport);
    }
    const rows: Array<Array<unknown>> = [
      ...csvHeaderRows('Auditor Bill Register', `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`),
      [
        'Summary',
        `Paid Bills: ${report.paidBillsCount ?? 0}`,
        `Total Dishes: ${report.totalDishesSold ?? 0}`,
        `Net Income: ${(Number(report.netRevenueCents ?? 0) / 100).toFixed(2)}`,
        `GST Tax: ${(Number(report.taxCollectedCents ?? 0) / 100).toFixed(2)}`,
        `Discounts: ${(Number(report.discountGivenCents ?? 0) / 100).toFixed(2)}`,
        `Total Spend: ${(Number(report.totalSpendCents ?? 0) / 100).toFixed(2)}`,
        `Net Balance: ${(Number(report.netProfitCents ?? 0) / 100).toFixed(2)}`,
      ],
      [],
      [
        'Bill No',
        'Token',
        'Date & Time',
        'Order Type',
        'Table',
        'Status',
        'Staff',
        'Customer Name',
        'Customer Phone',
        'Customer GSTIN',
        'Menu Items (Qty x Dish @ Price)',
        'Subtotal (INR)',
        'GST Tax (INR)',
        'Service Charge (INR)',
        'Packaging (INR)',
        'Discount (INR)',
        'Coupon Code',
        'Grand Total (INR)',
        'Payment Modes & References',
        'Cancel Reason',
      ],
    ];

    for (const bill of billsToExport) {
      const menuSummary = (bill.items ?? [])
        .map(
          (i) =>
            `${i.quantity}x ${i.itemName} @ ${(i.unitPriceCents / 100).toFixed(2)}${i.notes ? ` [${i.notes}]` : ''}`
        )
        .join('; ');
      const paySummary = (bill.payments ?? [])
        .map((p) => `${p.method}: ${(p.amountCents / 100).toFixed(2)} (${p.reference})`)
        .join('; ');
      rows.push([
        bill.billNumber,
        bill.tokenNumber || '',
        new Date(bill.paidAt || bill.createdAt).toLocaleString('en-IN'),
        bill.orderType,
        bill.tableNumber || '',
        bill.status,
        bill.staffName || 'Counter',
        bill.customerName || '',
        bill.customerPhone || '',
        bill.customerGstin || '',
        menuSummary,
        (bill.subtotalCents / 100).toFixed(2),
        (bill.taxCents / 100).toFixed(2),
        (bill.serviceChargeCents / 100).toFixed(2),
        (bill.packagingChargeCents / 100).toFixed(2),
        (bill.discountCents / 100).toFixed(2),
        bill.couponCode || '',
        (bill.totalCents / 100).toFixed(2),
        paySummary,
        bill.cancelReason || '',
      ]);
    }

    if ((report.expenses ?? []).length > 0) {
      rows.push([]);
      rows.push(['Daily Logged Expenses', 'Date', 'Title', 'Category', 'Payment Mode', 'Amount (INR)', 'By', 'Notes']);
      for (const exp of report.expenses ?? []) {
        rows.push([
          'EXPENSE',
          exp.expenseDate,
          exp.title,
          exp.category,
          exp.paymentMethod,
          (exp.amountCents / 100).toFixed(2),
          exp.createdBy,
          exp.notes || '',
        ]);
      }
    }

    downloadCsv(`${fileSlug}-Audit-Bills_${report.fromDate}_to_${report.toDate}.csv`, rows);
  };

  const handleExportItemizedCsv = async () => {
    if (!report) return;
    let billsToExport = auditBills;
    if (billsToExport.length === 0 && (report.paidBillsCount ?? 0) > 0) {
      const queryParams = range === 'custom' ? { range: 'custom', from: fromDate, to: toDate } : { range };
      billsToExport = await fetchAuditBills(queryParams, report.fromDate, report.toDate);
      setAuditBills(billsToExport);
    }
    const rows: Array<Array<unknown>> = [
      ...csvHeaderRows('Itemized Dishes Report', `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`),
      [
        'Bill No',
        'Date & Time',
        'Order Type',
        'Table',
        'Status',
        'Staff',
        'Dish Name',
        'Quantity',
        'Unit Price (INR)',
        'Tax Rate (%)',
        'Line Total (INR)',
        'Notes',
        'Payment Modes',
      ],
    ];
    for (const bill of billsToExport) {
      const payModes = (bill.payments ?? []).map((p) => p.method).join('+');
      for (const item of bill.items ?? []) {
        rows.push([
          bill.billNumber,
          new Date(bill.paidAt || bill.createdAt).toLocaleString('en-IN'),
          bill.orderType,
          bill.tableNumber || '',
          bill.status,
          bill.staffName || 'Counter',
          item.itemName,
          item.quantity,
          (item.unitPriceCents / 100).toFixed(2),
          (item.taxRateBps / 100).toFixed(2),
          ((item.unitPriceCents * item.quantity) / 100).toFixed(2),
          item.notes || '',
          payModes,
        ]);
      }
    }
    downloadCsv(`${fileSlug}-Audit-Itemized-Menu_${report.fromDate}_to_${report.toDate}.csv`, rows);
  };

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const loadAuditRegister = useCallback(async () => {
    setAuditLoading(true);
    try {
      const params =
        auditRange === 'custom'
          ? { range: 'custom', from: auditFromDate, to: auditToDate }
          : { range: auditRange };
      const bills = await fetchAuditBills(params, auditFromDate, auditToDate);
      setAuditRegisterBills(bills);
      setAuditShowLimit(100);
    } catch {
      // ignore fallback error; main error banner handles API failures
    } finally {
      setAuditLoading(false);
    }
  }, [auditRange, auditFromDate, auditToDate, fetchAuditBills]);

  useEffect(() => {
    void loadAuditRegister();
  }, [loadAuditRegister]);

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
      {billSettings && (
        <div className="print-only" style={{ textAlign: 'center', borderBottom: '2px solid #111', paddingBottom: 8, marginBottom: 8 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{billSettings.restaurantName}</div>
          {billSettings.addressLine && <div style={{ fontSize: 12 }}>{billSettings.addressLine}</div>}
          {billSettings.gstin && <div style={{ fontSize: 12 }}>GSTIN: {billSettings.gstin}</div>}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>📊 Sales, Dish, Staff &amp; Income/Spend Reports</h1>
          {report && (
            <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
              Showing: <strong>{report.rangeLabel}</strong> ({report.fromDate} → {report.toDate})
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => void handleExportBillsCsv()}
            className="btn btn-primary"
            disabled={!report}
            title="Download full bill-by-bill register with menu items for auditors (Excel/CSV)"
          >
            📥 Export Bills + Menu (CSV)
          </button>
          <button
            type="button"
            onClick={() => void handleExportItemizedCsv()}
            className="btn btn-secondary"
            disabled={!report}
            title="Download itemized dish-by-dish rows for GST & pivot-table audit"
          >
            📥 Itemized Dishes (CSV)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-secondary"
            disabled={!report}
          >
            🖨️ Print / Save PDF
          </button>
          <button onClick={() => void loadReport()} className="btn btn-secondary">
            🔄 Refresh
          </button>
        </div>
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
          const paidBills = auditBills.filter((b) => b.status === 'PAID');
          const derivedDishMap = new Map<string, { itemName: string; quantity: number; revenueCents: number }>();
          const derivedStaffMap = new Map<
            string,
            { staffId: string; staffName: string; staffRole: string; billsCount: number; dishesCount: number; revenueCents: number }
          >();
          const derivedType = {
            DINE_IN: { billsCount: 0, revenueCents: 0 },
            TAKEAWAY: { billsCount: 0, revenueCents: 0 },
            DELIVERY: { billsCount: 0, revenueCents: 0 },
          };
          const derivedDayMap = new Map<string, { billsCount: number; dishesCount: number; incomeCents: number }>();

          for (const b of paidBills) {
            if (derivedType[b.orderType]) {
              derivedType[b.orderType].billsCount += 1;
              derivedType[b.orderType].revenueCents += b.totalCents;
            }
            const day = (b.paidAt || b.createdAt).slice(0, 10);
            const dayEntry = derivedDayMap.get(day) || { billsCount: 0, dishesCount: 0, incomeCents: 0 };
            dayEntry.billsCount += 1;
            dayEntry.incomeCents += b.totalCents;

            let billDishes = 0;
            for (const i of b.items ?? []) {
              billDishes += i.quantity;
              const prev = derivedDishMap.get(i.itemName) || { itemName: i.itemName, quantity: 0, revenueCents: 0 };
              prev.quantity += i.quantity;
              prev.revenueCents += i.unitPriceCents * i.quantity;
              derivedDishMap.set(i.itemName, prev);
            }
            dayEntry.dishesCount += billDishes;
            derivedDayMap.set(day, dayEntry);

            const sid = b.staffId || 'counter';
            const sEntry = derivedStaffMap.get(sid) || {
              staffId: sid,
              staffName: b.staffName || 'Counter / Unassigned',
              staffRole: b.staffId ? 'STAFF' : 'COUNTER',
              billsCount: 0,
              dishesCount: 0,
              revenueCents: 0,
            };
            sEntry.billsCount += 1;
            sEntry.dishesCount += billDishes;
            sEntry.revenueCents += b.totalCents;
            derivedStaffMap.set(sid, sEntry);
          }

          const derivedTotalDishes = Array.from(derivedDishMap.values()).reduce((s, d) => s + d.quantity, 0);
          const derivedDishSales = Array.from(derivedDishMap.values())
            .sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents)
            .map((d) => ({
              ...d,
              sharePercent: derivedTotalDishes > 0 ? Math.round((d.quantity / derivedTotalDishes) * 1000) / 10 : 0,
            }));
          const derivedStaff = Array.from(derivedStaffMap.values())
            .sort((a, b) => b.billsCount - a.billsCount || b.revenueCents - a.revenueCents)
            .map((s) => ({
              ...s,
              avgBillCents: s.billsCount > 0 ? Math.round(s.revenueCents / s.billsCount) : 0,
            }));
          const derivedTrend = Array.from(derivedDayMap.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([date, v]) => ({
              date,
              billsCount: v.billsCount,
              dishesCount: v.dishesCount,
              incomeCents: v.incomeCents,
              spendCents: 0,
              netCents: v.incomeCents,
            }));

          const dishSales = report.dishSales ?? derivedDishSales;
          const totalDishesSold = report.totalDishesSold ?? derivedTotalDishes;
          const topSellingDish = report.topSellingDish ?? dishSales[0] ?? null;
          const staffPerformance = report.staffPerformance ?? derivedStaff;
          const topStaff = report.topStaff ?? staffPerformance[0] ?? null;
          const expenses = report.expenses ?? [];
          const dailyTrend = report.dailyTrend ?? derivedTrend;
          const byPay = report.byPaymentMethod ?? { UPI: 0, CASH: 0, CARD: 0, ONLINE: 0 };
          const byType = report.byOrderType ?? derivedType;
          const netProfitCents = report.netProfitCents ?? (report.netRevenueCents ?? 0) - (report.totalSpendCents ?? 0);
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
                  <div style={{ fontSize: 28, fontWeight: 800 }}>{totalDishesSold}</div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    {topSellingDish
                      ? `🏆 Most Sold: ${topSellingDish.itemName} (${topSellingDish.quantity}×)`
                      : 'No dishes sold yet'}
                  </div>
                </div>

                <div className="card">
                  <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>Hardest Working Staff</div>
                  <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                    {topStaff ? `⭐ ${topStaff.staffName}` : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 4 }}>
                    {topStaff
                      ? `${topStaff.billsCount} bills · ${topStaff.dishesCount} dishes · ${formatCurrency(topStaff.revenueCents)}`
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
                      🍛 Dish Sales Breakdown ({totalDishesSold} sold)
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
              <BulkAndOcrPanel mode="EXPENSES" onUploaded={loadReport} />
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: showSpendSection ? 12 : 0 }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>🧾 Daily Spend &amp; Expense Entry ({expenses.length})</h2>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => {
                        const rows: Array<Array<unknown>> = [
                          ...csvHeaderRows('Daily Spend & Expense Entry', `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`),
                          ['Date', 'Title', 'Category', 'Mode', 'By', 'Amount (INR)', 'Notes'],
                          ...expenses.map((exp) => [
                            exp.expenseDate,
                            exp.title,
                            exp.category,
                            exp.paymentMethod,
                            exp.createdBy,
                            (exp.amountCents / 100).toFixed(2),
                            exp.notes || '',
                          ]),
                        ];
                        downloadCsv(`${fileSlug}-Daily-Spend-Expenses_${report.fromDate}_to_${report.toDate}.csv`, rows);
                      }}
                    >
                      📥 Export CSV
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() =>
                        printSectionTable(
                          'Daily Spend & Expense Entry',
                          `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`,
                          ['Date', 'Title', 'Category', 'Mode', 'By', 'Amount', 'Notes'],
                          expenses.map((exp) => [
                            exp.expenseDate,
                            exp.title,
                            exp.category,
                            exp.paymentMethod,
                            exp.createdBy,
                            formatCurrency(exp.amountCents),
                            exp.notes || '',
                          ]),
                          billSettings
                        )
                      }
                    >
                      🖨️ Print
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => setShowSpendSection((v) => !v)}
                    >
                      {showSpendSection ? '➖ Minimize' : '➕ Expand'}
                    </button>
                  </div>
                </div>
                {showSpendSection && (
                  <>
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
                  </>
                )}
              </div>

              {/* Day-by-Day Income & Spend Trend */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: showDaySummarySection ? 12 : 0 }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>📅 Day-by-Day Income vs Spend Summary ({dailyTrend.length} days)</h2>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => {
                        const rows: Array<Array<unknown>> = [
                          ...csvHeaderRows('Day-by-Day Income vs Spend Summary', `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`),
                          ['Date', 'Bills', 'Dishes', 'Income (INR)', 'Spend (INR)', 'Net (INR)'],
                          ...dailyTrend.map((d) => [
                            d.date,
                            d.billsCount,
                            d.dishesCount,
                            (d.incomeCents / 100).toFixed(2),
                            (d.spendCents / 100).toFixed(2),
                            (d.netCents / 100).toFixed(2),
                          ]),
                        ];
                        downloadCsv(`${fileSlug}-Day-by-Day-Income-vs-Spend_${report.fromDate}_to_${report.toDate}.csv`, rows);
                      }}
                    >
                      📥 Export CSV
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() =>
                        printSectionTable(
                          'Day-by-Day Income vs Spend Summary',
                          `${report.rangeLabel} (${report.fromDate} to ${report.toDate})`,
                          ['Date', 'Bills', 'Dishes', 'Income', 'Spend', 'Net'],
                          dailyTrend.map((d) => [
                            d.date,
                            d.billsCount,
                            d.dishesCount,
                            formatCurrency(d.incomeCents),
                            formatCurrency(d.spendCents),
                            formatCurrency(d.netCents),
                          ]),
                          billSettings
                        )
                      }
                    >
                      🖨️ Print
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => setShowDaySummarySection((v) => !v)}
                    >
                      {showDaySummarySection ? '➖ Minimize' : '➕ Expand'}
                    </button>
                  </div>
                </div>
                {showDaySummarySection && (dailyTrend.length === 0 ? (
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
                ))}
              </div>

              {/* Full Bill-by-Bill Auditor Register with Menu Items */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: showAuditRegisterSection ? 10 : 0 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                      📚 Full Bill-by-Bill Audit Register ({auditRegisterBills.length} bills)
                    </h2>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Includes menu items, GST, discounts, payment references &amp; cancelled bills for auditors
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => {
                        const rows: Array<Array<unknown>> = [
                          ...csvHeaderRows(
                            `Full Bill-by-Bill Audit Register (${auditRegisterBills.length} bills)`,
                            auditRange === 'custom' ? `${auditFromDate} to ${auditToDate}` : `Range: ${auditRange}`
                          ),
                          ['Bill No', 'Date & Time', 'Type', 'Table/Token', 'Customer', 'Staff', 'Menu Items', 'Subtotal (INR)', 'GST (INR)', 'Discount (INR)', 'Total (INR)', 'Status', 'Payments'],
                          ...auditRegisterBills.map((bill) => [
                            bill.billNumber,
                            new Date(bill.paidAt || bill.createdAt).toLocaleString('en-IN'),
                            bill.orderType,
                            bill.tableNumber || bill.tokenNumber || '',
                            bill.customerName || '',
                            bill.staffName || 'Counter',
                            (bill.items ?? []).map((i) => `${i.quantity}x ${i.itemName}`).join(' | '),
                            (bill.subtotalCents / 100).toFixed(2),
                            (bill.taxCents / 100).toFixed(2),
                            (bill.discountCents / 100).toFixed(2),
                            (bill.totalCents / 100).toFixed(2),
                            bill.status,
                            (bill.payments ?? []).map((p) => `${p.method}:${(p.amountCents / 100).toFixed(2)}`).join(' + '),
                          ]),
                        ];
                        downloadCsv(`${fileSlug}-Audit-Register_${auditRange}_${auditRegisterBills.length}bills.csv`, rows);
                      }}
                    >
                      📥 Export CSV
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() =>
                        printSectionTable(
                          `Full Bill-by-Bill Audit Register (${auditRegisterBills.length} bills)`,
                          auditRange === 'custom' ? `${auditFromDate} to ${auditToDate}` : `Range: ${auditRange}`,
                          ['Bill No', 'Time', 'Type / Staff', 'Menu Items', 'Subtotal', 'GST', 'Disc', 'Total', 'Status / Pay'],
                          auditRegisterBills.map((bill) => [
                            bill.billNumber,
                            new Date(bill.paidAt || bill.createdAt).toLocaleString('en-IN'),
                            `${bill.orderType}${bill.tableNumber ? ` (${bill.tableNumber})` : ''} · ${bill.staffName || 'Counter'}`,
                            (bill.items ?? []).map((i) => `${i.quantity}× ${i.itemName}`).join(', '),
                            formatCurrency(bill.subtotalCents),
                            formatCurrency(bill.taxCents),
                            formatCurrency(bill.discountCents),
                            formatCurrency(bill.totalCents),
                            `${bill.status} ${(bill.payments ?? []).map((p) => `${p.method}:${formatCurrency(p.amountCents)}`).join(' + ')}`,
                          ]),
                          billSettings
                        )
                      }
                    >
                      🖨️ Print
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => setShowAuditRegisterSection((v) => !v)}
                    >
                      {showAuditRegisterSection ? '➖ Minimize' : '➕ Expand'}
                    </button>
                  </div>
                </div>

                {showAuditRegisterSection && (
                  <>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12, padding: '8px 10px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>Filter Bills:</span>
                      {(
                        [
                          ['today', '1 Day'],
                          ['7d', '7 Days'],
                          ['30d', '1 Month'],
                          ['custom', 'Custom Date'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setAuditRange(key)}
                          className={`btn ${auditRange === key ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ fontSize: 12, padding: '4px 10px' }}
                        >
                          {label}
                        </button>
                      ))}
                      {auditRange === 'custom' && (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginLeft: 4 }}>
                          <input
                            type="date"
                            className="input"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                            value={auditFromDate}
                            onChange={(e) => setAuditFromDate(e.target.value)}
                          />
                          <span style={{ fontSize: 12 }}>to</span>
                          <input
                            type="date"
                            className="input"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                            value={auditToDate}
                            onChange={(e) => setAuditToDate(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => void loadAuditRegister()}
                            className="btn btn-primary"
                            style={{ fontSize: 12, padding: '4px 10px' }}
                          >
                            Apply
                          </button>
                        </div>
                      )}
                      {auditLoading && (
                        <span style={{ fontSize: 12, color: '#0369a1', fontWeight: 600, marginLeft: 'auto' }}>
                          Loading bills...
                        </span>
                      )}
                    </div>

                    {auditRegisterBills.length === 0 ? (
                      <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>
                        No settled or cancelled bills found in this date range.
                      </div>
                    ) : (
                      <>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
                                <th style={{ padding: '6px 4px' }}>Bill / Time</th>
                                <th style={{ padding: '6px 4px' }}>Type / Staff</th>
                                <th style={{ padding: '6px 4px' }}>Menu Items</th>
                                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Subtotal</th>
                                <th style={{ padding: '6px 4px', textAlign: 'right' }}>GST</th>
                                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Disc.</th>
                                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Total</th>
                                <th style={{ padding: '6px 4px' }}>Payment / Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {auditRegisterBills.slice(0, auditShowLimit).map((bill) => (
                                <tr key={bill.id} style={{ borderBottom: '1px solid #f3f4f6', verticalAlign: 'top' }}>
                                  <td style={{ padding: '6px 4px', whiteSpace: 'nowrap' }}>
                                    <div style={{ fontWeight: 700 }}>{bill.billNumber}</div>
                                    <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                                      {new Date(bill.paidAt || bill.createdAt).toLocaleString('en-IN')}
                                    </div>
                                  </td>
                                  <td style={{ padding: '6px 4px' }}>
                                    <div>
                                      {bill.orderType}
                                      {bill.tableNumber ? ` (${bill.tableNumber})` : bill.tokenNumber ? ` (${bill.tokenNumber})` : ''}
                                      {bill.customerName ? ` · ${bill.customerName}` : ''}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                                      {bill.staffName || 'Counter'}
                                    </div>
                                  </td>
                                  <td style={{ padding: '6px 4px', minWidth: 220 }}>
                                    {(bill.items ?? []).map((i) => (
                                      <div key={i.id}>
                                        {i.quantity}× {i.itemName} ({formatCurrency(i.unitPriceCents * i.quantity)})
                                      </div>
                                    ))}
                                  </td>
                                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>
                                    {formatCurrency(bill.subtotalCents)}
                                  </td>
                                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>
                                    {formatCurrency(bill.taxCents)}
                                  </td>
                                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>
                                    {bill.discountCents > 0 ? `-${formatCurrency(bill.discountCents)}` : '₹0.00'}
                                  </td>
                                  <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700 }}>
                                    {formatCurrency(bill.totalCents)}
                                  </td>
                                  <td style={{ padding: '6px 4px' }}>
                                    <span
                                      style={{
                                        fontWeight: 700,
                                        color: bill.status === 'PAID' ? '#047857' : '#b91c1c',
                                      }}
                                    >
                                      {bill.status}
                                    </span>
                                    {(bill.payments ?? []).map((p) => (
                                      <div key={p.id} style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                                        {p.method}: {formatCurrency(p.amountCents)}
                                      </div>
                                    ))}
                                    {bill.cancelReason ? (
                                      <div style={{ fontSize: 11, color: '#b91c1c' }}>{bill.cancelReason}</div>
                                    ) : null}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {auditRegisterBills.length > auditShowLimit && (
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                              Showing {auditShowLimit} of {auditRegisterBills.length} bills
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: 12, padding: '4px 12px' }}
                              onClick={() => setAuditShowLimit((n) => n + 200)}
                            >
                              Load +200 More
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: 12, padding: '4px 12px' }}
                              onClick={() => setAuditShowLimit(auditRegisterBills.length)}
                            >
                              Show All ({auditRegisterBills.length})
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            </>
          );
        })()
      )}
    </div>
  );
}
