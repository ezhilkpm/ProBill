'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BulkAndOcrPanel } from '@/components/BulkAndOcrPanel';
import { TvAdsManager } from '@/components/TvAdsManager';
import { StaffIdCardStudio } from '@/components/StaffIdCardStudio';
import { LiveSimulationPanel } from '@/components/LiveSimulationPanel';
import { VendorsManager } from '@/components/VendorsManager';
import { MenuSubDishesManager, PreOrderAdminAlerts } from '@/components/PreOrderAlertsAndSubDishes';
import {
  formatCurrency,
  type AdminConfig,
  type ApkBuildStatus,
  type BackupRecord,
  type BackupSettings,
  type BillSettings,
  type Coupon,
  type DeveloperTelemetryReport,
  type DiagnosisReport,
  type DiningTable,
  type DishIngredient,
  type GitSyncStatus,
  type KitchenStation,
  type MenuCategory,
  type MenuItem,
  type PaymentOption,
  type PrinterMode,
  type PrinterProfile,
  type PrintLanguage,
  type RestaurantOrder,
  type StaffAccountSummary,
  type StaffActivityLog,
  type StaffAdvanceRecord,
  type StaffEfficiencyMetric,
  type StaffPayrollRecord,
  type StaffRole,
  type StaffUser,
  type StockIngredient,
} from '@amazon-model/shared';
import { PrintableReceipt } from '@/components/PrintableReceipt';
import { usePosStore } from '@/lib/store';

type AdminTab =
  | 'overview'
  | 'setup'
  | 'menu'
  | 'tables'
  | 'kitchens'
  | 'payments'
  | 'coupons'
  | 'bill'
  | 'staff'
  | 'vendors'
  | 'activity'
  | 'mobile'
  | 'tv'
  | 'simulation'
  | 'backup'
  | 'sync';

function readImageAsDataUrl(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminPage() {
  const { api, apiBase, user } = usePosStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [quickRefillQty, setQuickRefillQty] = useState<Record<string, string>>({});
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [manualPrintOrder, setManualPrintOrder] = useState<RestaurantOrder | null>(null);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // New Menu Item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemNameTa, setNewItemNameTa] = useState('');
  const [newItemStation, setNewItemStation] = useState('Main Kitchen');
  const [newItemCat, setNewItemCat] = useState('mcat_starters');
  const [newItemPrice, setNewItemPrice] = useState('250');
  const [newItemImg, setNewItemImg] = useState('');
  const [newItemVeg, setNewItemVeg] = useState(true);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [detailMenuItem, setDetailMenuItem] = useState<MenuItem | null>(null);
  const [aiModalItem, setAiModalItem] = useState<MenuItem | null>(null);
  const [recipesMap, setRecipesMap] = useState<Record<string, DishIngredient[]>>({});
  const [stockIngredients, setStockIngredients] = useState<StockIngredient[]>([]);
  const [newIngId, setNewIngId] = useState('');
  const [newIngQty, setNewIngQty] = useState('100');
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [mobileShareUrl, setMobileShareUrl] = useState('https://bistropos-mobile.onrender.com');
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupSettings, setBackupSettings] = useState<BackupSettings | null>(null);
  const [diagReport, setDiagReport] = useState<DiagnosisReport | null>(null);
  const [apkBuild, setApkBuild] = useState<ApkBuildStatus | null>(null);
  const [githubPat, setGithubPat] = useState('');
  const [osPrinters, setOsPrinters] = useState<string[]>([]);
  const [printerProfiles, setPrinterProfiles] = useState<PrinterProfile[]>([]);
  const [prtName, setPrtName] = useState('');
  const [prtMode, setPrtMode] = useState<PrinterMode>('RAW_TCP');
  const [prtIp, setPrtIp] = useState('');
  const [prtPort, setPrtPort] = useState('9100');
  const [prtOsName, setPrtOsName] = useState('');
  const [prtWidth, setPrtWidth] = useState<80 | 58>(80);
  const [prtRoles, setPrtRoles] = useState<string[]>(['CASHIER']);
  const [prtUsers, setPrtUsers] = useState<string[]>([]);
  const [prtDefault, setPrtDefault] = useState(false);
  const [systemBusy, setSystemBusy] = useState(false);

  // New Table form
  const [newTableNum, setNewTableNum] = useState('TB-1');
  const [newTableZone, setNewTableZone] = useState('Main Hall');
  const [newTableCap, setNewTableCap] = useState('4');
  const [newTableCount, setNewTableCount] = useState('1');

  // Kitchens form
  const [newKitchenName, setNewKitchenName] = useState('');
  const [newKitchenPrinter, setNewKitchenPrinter] = useState('');
  const [newKitchenTarget, setNewKitchenTarget] = useState('15');
  const [editingKitchen, setEditingKitchen] = useState<KitchenStation | null>(null);

  // New Coupon form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [newCouponVal, setNewCouponVal] = useState('10');

  // Bill Settings form
  const [billForm, setBillForm] = useState<BillSettings | null>(null);

  // Staff / User Database & Payroll
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [payrollList, setPayrollList] = useState<StaffPayrollRecord[]>([]);
  const [stfName, setStfName] = useState('');
  const [stfEmail, setStfEmail] = useState('');
  const [stfPassword, setStfPassword] = useState('Demo1234!');
  const [stfRole, setStfRole] = useState<StaffRole>('WAITER');
  const [stfPhone, setStfPhone] = useState('');
  const [stfAadhar, setStfAadhar] = useState('');
  const [stfAddress, setStfAddress] = useState('');
  const [stfEmergency, setStfEmergency] = useState('');
  const [stfJoiningDate, setStfJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [stfSalary, setStfSalary] = useState('18000');
  const [stfSalaryType, setStfSalaryType] = useState<'MONTHLY' | 'DAILY'>('MONTHLY');
  const [stfDailySalary, setStfDailySalary] = useState('600');
  const [stfBank, setStfBank] = useState('');
  const [stfPin, setStfPin] = useState('1234');
  const [stfPattern, setStfPattern] = useState('1-2-3-6');
  const [stfError, setStfError] = useState<string | null>(null);

  const [staffAdvances, setStaffAdvances] = useState<StaffAdvanceRecord[]>([]);
  const [staffSummaries, setStaffSummaries] = useState<StaffAccountSummary[]>([]);
  const [advStaffId, setAdvStaffId] = useState('');
  const [advAmount, setAdvAmount] = useState('');
  const [advMode, setAdvMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [advDate, setAdvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [advNotes, setAdvNotes] = useState('');

  const [gitStatus, setGitStatus] = useState<GitSyncStatus | null>(null);
  const [gitSyncLogs, setGitSyncLogs] = useState<string[]>([]);
  const [gitSyncBusy, setGitSyncBusy] = useState(false);
  const [devReport, setDevReport] = useState<DeveloperTelemetryReport | null>(null);
  const [desktopOs, setDesktopOs] = useState<'WINDOWS' | 'UBUNTU' | 'MACOS' | 'CONFIG_JSON'>('WINDOWS');
  const [desktopWebUrl, setDesktopWebUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://192.168.1.8:3000'
  );
  const [desktopApiUrl, setDesktopApiUrl] = useState(apiBase);
  const [desktopBuildInfo, setDesktopBuildInfo] = useState('');
  const [attendanceStatuses, setAttendanceStatuses] = useState<
    Array<{
      staffId: string;
      staffName: string;
      staffRole: StaffRole;
      isPunchedIn: boolean;
      activeShift: { punchInAt: string; markedByAdmin: boolean } | null;
      monthDaysWorked: number;
    }>
  >([]);

  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [activityLogs, setActivityLogs] = useState<StaffActivityLog[]>([]);
  const [efficiencyMetrics, setEfficiencyMetrics] = useState<StaffEfficiencyMetric[]>([]);
  const [logStaffFilter, setLogStaffFilter] = useState('');

  const [payStaffId, setPayStaffId] = useState('__ALL__');
  const [payMonth, setPayMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [payFromDate, setPayFromDate] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [payToDate, setPayToDate] = useState(() => {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return `${now.toISOString().slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
  });
  const [payAttendanceOnly, setPayAttendanceOnly] = useState(true);
  const [payDays, setPayDays] = useState('30');
  const [payBonus, setPayBonus] = useState('0');
  const [payDeduct, setPayDeduct] = useState('0');
  const [payMode, setPayMode] = useState<'UPI' | 'BANK' | 'CASH'>('UPI');
  const [payNotes, setPayNotes] = useState('');

  const loadAll = useCallback(async () => {
    const [mRes, tRes, cRes, sRes, pRes, oRes, aRes, rRes, stRes] = await Promise.all([
      api.getMenu({ includeUnavailable: true }),
      api.getTables(true),
      api.getConfig(),
      api.getStaff(),
      api.getPayroll(),
      api.getOrders(),
      api.getStaffAnalytics(logStaffFilter || undefined),
      api.getMenuRecipes(),
      api.getStock(),
    ]);
    setCategories(mRes.categories);
    setMenuItems(mRes.items);
    setTables(tRes.tables);
    setConfig(cRes);
    setBillForm(cRes.billSettings);
    setStaffList(sRes.staff);
    setPayrollList(pRes.payroll);
    setOrders(oRes.orders);
    setActivityLogs(aRes.logs);
    setEfficiencyMetrics(aRes.metrics);
    setRecipesMap(rRes.recipes);
    setStockIngredients(stRes.ingredients);
    if (!newIngId && stRes.ingredients.length > 0) {
      setNewIngId(stRes.ingredients[0].id);
    }
    if (!payStaffId && sRes.staff.length > 0) {
      setPayStaffId(sRes.staff[0].id);
    }
    if (!advStaffId && sRes.staff.length > 0) {
      setAdvStaffId(sRes.staff[0].id);
    }
    Promise.all([
      api.getSystemBackups().catch(() => null),
      api.getApkBuildStatus().catch(() => null),
      api.getPrinterProfiles().catch(() => null),
      api.getStaffAdvances().catch(() => null),
      api.getStaffAccountSummary().catch(() => null),
      api.getGitSyncStatus(false).catch(() => null),
      api.getAdminAttendance().catch(() => null),
      api.getDeveloperReport().catch(() => null),
    ]).then(([bkRes, apkRes, prtRes, advRes, sumRes, gitRes, attRes, devRes]) => {
      if (bkRes) {
        setBackups(bkRes.backups);
        setBackupSettings(bkRes.settings);
      }
      if (apkRes) {
        setApkBuild(apkRes.build);
      }
      if (prtRes) {
        setPrinterProfiles(prtRes.printers);
      }
      if (advRes) {
        setStaffAdvances(advRes.advances);
      }
      if (sumRes) {
        setStaffSummaries(sumRes.summaries);
      }
      if (gitRes) {
        setGitStatus(gitRes.status);
      }
      if (attRes) {
        setAttendanceStatuses(attRes.staffStatuses);
      }
      if (devRes) {
        setDevReport(devRes.report);
      }
    });
  }, [api, payStaffId, advStaffId, logStaffFilter, newIngId]);

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => {
      api
        .getOrders()
        .then((res) => setOrders(res.orders))
        .catch(() => {});
      api
        .getStaffAnalytics(logStaffFilter || undefined)
        .then((res) => {
          setActivityLogs(res.logs);
          setEfficiencyMetrics(res.metrics);
        })
        .catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [api, loadAll, logStaffFilter]);

  const notify = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 3000);
  };

  // Menu actions
  const handleAddMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    await api.createMenuItem({
      categoryId: newItemCat,
      name: newItemName,
      nameTa: newItemNameTa,
      kitchenStation: newItemStation,
      description: '',
      imageUrl: newItemImg,
      priceCents: Math.round(Number(newItemPrice || 0) * 100),
      taxRateBps: 500,
      isVeg: newItemVeg,
    });
    setNewItemName('');
    setNewItemNameTa('');
    setNewItemImg('');
    await loadAll();
    notify('Menu item added!');
  };

  const handleEditMenuPrice = async (item: MenuItem, newRupees: string) => {
    const priceCents = Math.max(0, Math.round(Number(newRupees || 0) * 100));
    await api.updateMenuItem(item.id, { priceCents });
    await loadAll();
    notify(`Updated ${item.name}`);
  };

  const handleToggleMenu = async (item: MenuItem) => {
    await api.updateMenuItem(item.id, { isAvailable: !item.isAvailable });
    await loadAll();
  };

  const handleDeleteMenu = async (id: string) => {
    await api.deleteMenuItem(id);
    await loadAll();
    notify('Menu item removed');
  };

  // Table actions
  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableNum.trim()) return;
    const count = Math.min(50, Math.max(1, Math.round(Number(newTableCount || 1))));
    const res = await api.createTable({
      tableNumber: newTableNum,
      zone: newTableZone,
      capacity: Number(newTableCap || 4),
      count,
    });
    setNewTableNum('');
    setNewTableCount('1');
    await loadAll();
    const createdList = res.tables?.map((t) => t.tableNumber).join(', ') || res.table.tableNumber;
    notify(`Created ${res.tables?.length || 1} table(s): ${createdList}`);
  };

  const handleToggleTable = async (t: DiningTable) => {
    await api.updateTable(t.id, { isActive: !t.isActive });
    await loadAll();
  };

  const handleDeleteTable = async (id: string) => {
    await api.deleteTable(id);
    await loadAll();
    notify('Table deleted');
  };

  // Payment option actions
  const handleTogglePayment = async (po: PaymentOption) => {
    await api.updatePaymentOption(po.id, { isEnabled: !po.isEnabled });
    await loadAll();
    notify(`${po.label} ${!po.isEnabled ? 'enabled' : 'disabled'}`);
  };

  const handleSavePaymentLabel = async (po: PaymentOption, label: string, hint: string) => {
    await api.updatePaymentOption(po.id, { label, hint });
    await loadAll();
    notify(`Saved ${label}`);
  };

  // Coupon actions
  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;
    const rawVal = Number(newCouponVal || 0);
    const value = newCouponType === 'FLAT' ? Math.round(rawVal * 100) : Math.round(rawVal);
    await api.createCoupon({ code: newCouponCode, discountType: newCouponType, value });
    setNewCouponCode('');
    await loadAll();
    notify('Coupon created!');
  };

  const handleToggleCoupon = async (c: Coupon) => {
    await api.updateCoupon(c.id, { isEnabled: !c.isEnabled });
    await loadAll();
  };

  const handleDeleteCoupon = async (id: string) => {
    await api.deleteCoupon(id);
    await loadAll();
    notify('Coupon deleted');
  };

  // Bill Settings
  const handleSaveBillSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billForm) return;
    await api.updateBillSettings(billForm);
    await loadAll();
    notify('Bill print words & settings saved!');
  };

  const sideNavBtn = (id: AdminTab, label: string, badge?: string, badgeTone?: 'danger' | 'success' | 'neutral') => {
    const active = tab === id;
    const badgeBg =
      badgeTone === 'danger'
        ? '#fde8e8'
        : badgeTone === 'success'
          ? '#e6f4ea'
          : '#eef2f6';
    const badgeColor =
      badgeTone === 'danger'
        ? '#b12704'
        : badgeTone === 'success'
          ? '#007600'
          : '#334155';
    return (
      <button
        type="button"
        onClick={() => setTab(id)}
        className={`admin-nav-item ${active ? 'active' : ''}`}
      >
        <span>{label}</span>
        {badge !== undefined && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: 999,
              background: badgeBg,
              color: badgeColor,
              flexShrink: 0,
            }}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  const paidOrders = orders.filter((o) => o.status === 'PAID');
  const openOrders = orders.filter((o) => o.status !== 'PAID' && o.status !== 'CANCELLED');
  const paidRevenueCents = paidOrders.reduce((sum, o) => sum + (o.totalCents || 0), 0);
  const openTotalCents = openOrders.reduce((sum, o) => sum + (o.totalCents || 0), 0);
  const lowStockItems = stockIngredients.filter((i) => i.isLowStock);
  const activeStaffCount = staffList.filter((s) => s.isActive !== false).length;

  if (user && user.role !== 'MANAGER') {
    return (
      <div className="card" style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, color: '#b12704' }}>🔒 Access Restricted</h2>
        <div style={{ fontSize: 14, color: 'var(--amz-muted)' }}>
          Signed in as <strong>{user.name}</strong> ({user.role}). Administrator Control Panel is restricted to <strong>MANAGER</strong> role only.
        </div>
        <a href="/" className="btn btn-primary" style={{ alignSelf: 'center' }}>
          ← Back to Tables (POS)
        </a>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 style={{ margin: 0 }}>⚙️ Administrator Control Panel</h1>
        {msg && (
          <div style={{ background: '#e6f4ea', color: '#007600', padding: '6px 12px', borderRadius: 6, fontWeight: 700 }}>
            {msg}
          </div>
        )}
      </div>

      <PrintableReceipt order={manualPrintOrder} billSettings={config?.billSettings} />

      {orders.some((o) => Boolean(o.upiAlertAt) && o.status !== 'PAID' && o.status !== 'CANCELLED') && (
        <div
          className="card no-print"
          style={{
            background: '#fff3cd',
            border: '2px solid #f08804',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <strong style={{ color: '#9a3412', fontSize: 15 }}>
            📲 Live UPI Payment Alerts — Verify Received Amount &amp; Confirm
          </strong>
          {orders
            .filter((o) => Boolean(o.upiAlertAt) && o.status !== 'PAID' && o.status !== 'CANCELLED')
            .map((o) => (
              <div
                key={o.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  background: '#fff',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid #f0c14b',
                }}
              >
                <div>
                  <strong>{o.billNumber}</strong> · {o.tableNumber || o.tokenNumber || o.orderType} ·{' '}
                  <strong style={{ color: '#007600' }}>{formatCurrency(o.totalCents)}</strong>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-primary"
                    style={{ fontSize: 12 }}
                    onClick={async () => {
                      const { order } = await api.settleOrder(o.id, {
                        idempotencyKey: `admin_upi_${o.id}_${o.totalCents}`,
                        payments: [{ method: 'UPI', amountCents: o.totalCents, reference: 'ADMIN_VERIFIED_UPI' }],
                      });
                      setManualPrintOrder(order);
                      await loadAll();
                      notify(`✅ Admin confirmed UPI for ${order.billNumber}. Printing settlement bill...`);
                      setTimeout(() => {
                        if (typeof window !== 'undefined') window.print();
                      }, 250);
                    }}
                  >
                    ✅ Confirm UPI Received &amp; Auto-Print
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setManualPrintOrder(o);
                      notify(`🛡️ Admin Verified Manual Print for ${o.billNumber}`);
                      setTimeout(() => {
                        if (typeof window !== 'undefined') window.print();
                      }, 250);
                    }}
                  >
                    🛡️ Admin Manual Print
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      <div className="admin-shell">
        <aside className="admin-sidebar no-print">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              COMMAND CENTER
            </div>
            {sideNavBtn(
              'overview',
              '📊 Sales, Stock & Refill',
              lowStockItems.length > 0 ? `${lowStockItems.length} Low` : 'OK',
              lowStockItems.length > 0 ? 'danger' : 'success'
            )}
            {sideNavBtn(
              'setup',
              '🪄 Setup Wizard',
              billForm?.setupCompleted ? 'Done' : 'Pending',
              billForm?.setupCompleted ? 'success' : 'neutral'
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              MENU &amp; FLOOR
            </div>
            {sideNavBtn('menu', '🍽️ Menu Items', String(menuItems.length))}
            {sideNavBtn('tables', '🪑 Dining Tables', String(tables.length))}
            {sideNavBtn('kitchens', '🍳 Kitchens & Settings')}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              BILLING &amp; SALES
            </div>
            {sideNavBtn('payments', '💳 Payment Modes')}
            {sideNavBtn('coupons', '🏷️ Coupons & Discounts')}
            {sideNavBtn('bill', '🖨️ Bill Print & GST')}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              STOCK, REFILL &amp; VENDORS
            </div>
            {sideNavBtn('vendors', '🚚 Vendors & Ledger')}
            <a href="/stock" className="admin-nav-item" style={{ textDecoration: 'none' }}>
              <span>📦 Stock &amp; Daily Plan</span>
              <span style={{ fontSize: 11, color: '#64748b' }}>↗</span>
            </a>
            <a href="/reports" className="admin-nav-item" style={{ textDecoration: 'none' }}>
              <span>📈 Sales &amp; GST Reports</span>
              <span style={{ fontSize: 11, color: '#64748b' }}>↗</span>
            </a>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              USERS &amp; STAFF
            </div>
            {sideNavBtn('staff', '👥 User Database & Payroll', String(staffList.length))}
            {sideNavBtn('activity', '⏱️ Staff Activity & Efficiency')}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#64748b', padding: '0 8px' }}>
              DISPLAYS &amp; SYSTEM
            </div>
            {sideNavBtn('tv', '📺 TV Ads & Displays')}
            {sideNavBtn('mobile', '📱 Mobile App & Export')}
            {sideNavBtn('simulation', '🧪 Live Simulation')}
            {sideNavBtn('backup', '🛡️ Backup & Diagnosis')}
            {sideNavBtn(
              'sync',
              '🔄 Live Developer Sync',
              gitStatus?.behindCount && gitStatus.behindCount > 0 ? `${gitStatus.behindCount} New` : undefined,
              gitStatus?.behindCount && gitStatus.behindCount > 0 ? 'danger' : 'neutral'
            )}
          </div>
        </aside>

        <main style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          {tab === 'overview' && (
            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <PreOrderAdminAlerts onStatus={(m) => setMsg(m)} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div className="card" style={{ borderLeft: '4px solid #007600' }}>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', fontWeight: 700 }}>PAID SALES</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#007600' }}>{formatCurrency(paidRevenueCents)}</div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{paidOrders.length} settled bill(s)</div>
                </div>
                <div className="card" style={{ borderLeft: '4px solid #f08804' }}>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', fontWeight: 700 }}>OPEN / ACTIVE BILLS</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#9a3412' }}>{formatCurrency(openTotalCents)}</div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{openOrders.length} active order(s)</div>
                </div>
                <div className="card" style={{ borderLeft: `4px solid ${lowStockItems.length > 0 ? '#b12704' : '#007600'}` }}>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', fontWeight: 700 }}>STOCK &amp; REFILL ALERTS</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: lowStockItems.length > 0 ? '#b12704' : '#007600' }}>
                    {lowStockItems.length} Low
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{stockIngredients.length} total ingredients</div>
                </div>
                <div className="card" style={{ borderLeft: '4px solid #007185' }}>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)', fontWeight: 700 }}>USERS &amp; STAFF</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#007185' }}>
                    {activeStaffCount} / {staffList.length}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>Active staff accounts</div>
                </div>
              </div>

              <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 15 }}>⚡ Quick Restaurant Operations</strong>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    Jump directly to Sales, Billing, Kitchen, Stock Refill, or User Management.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a href="/" className="btn btn-secondary" style={{ textDecoration: 'none' }}>🍽️ Tables POS</a>
                  <a href="/biller" className="btn btn-secondary" style={{ textDecoration: 'none' }}>🧾 Biller</a>
                  <a href="/kds" className="btn btn-secondary" style={{ textDecoration: 'none' }}>🍳 Kitchen KDS</a>
                  <a href="/stock" className="btn btn-primary" style={{ textDecoration: 'none' }}>📦 Stock &amp; Daily Make Plan</a>
                  <a href="/reports" className="btn btn-secondary" style={{ textDecoration: 'none' }}>📈 Reports</a>
                  <button type="button" className="btn btn-secondary" onClick={() => setTab('vendors')}>🚚 Vendors</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setTab('staff')}>👥 Users</button>
                </div>
              </div>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                      🚨 Stock Refill Queue ({lowStockItems.length} Low / Out of Stock)
                    </h2>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      Quickly refill ingredients below minimum stock level, or open Stock &amp; Daily Make Plan for full restock sheets.
                    </div>
                  </div>
                  <a href="/stock" className="btn btn-secondary" style={{ textDecoration: 'none', fontSize: 12 }}>
                    📋 Open Full Stock &amp; Restock List ↗
                  </a>
                </div>

                {lowStockItems.length === 0 ? (
                  <div style={{ padding: 12, borderRadius: 8, background: '#e6f4ea', color: '#007600', fontWeight: 700, fontSize: 13 }}>
                    ✅ All {stockIngredients.length} ingredients are sufficiently stocked above their minimum alert levels.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {lowStockItems.map((ing) => {
                      const suggested = Math.max(1, Math.ceil((ing.recommendedRestockQty || ing.minStockQty * 2 || 10) - ing.currentQty));
                      const val = quickRefillQty[ing.id] ?? String(suggested);
                      return (
                        <div
                          key={ing.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: '1px solid #f5c2c7',
                            background: '#fff5f5',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800, color: '#b12704' }}>
                              {ing.name} ({ing.unit})
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                              Current: <strong>{ing.currentQty} {ing.unit}</strong> · Min Alert: <strong>{ing.minStockQty} {ing.unit}</strong>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="number"
                              min="0.1"
                              step="0.1"
                              className="input"
                              style={{ width: 90, padding: '4px 8px' }}
                              value={val}
                              onChange={(e) => setQuickRefillQty({ ...quickRefillQty, [ing.id]: e.target.value })}
                            />
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: 12 }}
                              onClick={async () => {
                                const qty = Number(val || 0);
                                if (qty <= 0) return;
                                await api.restockIngredient(ing.id, {
                                  qty,
                                  notes: 'Quick refill from Admin Panel',
                                });
                                await loadAll();
                                notify(`✅ Refilled ${ing.name} (+${qty} ${ing.unit})`);
                              }}
                            >
                              ➕ Refill Stock
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

      {tab === 'sync' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>🔄 Live Sync with Developer (Git Update &amp; Server Restart)</h2>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  Pull latest developer code from Git (`origin/main`), take an automatic DB safety backup, rebuild, and restart the live web &amp; API services.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={gitSyncBusy}
                  className="btn btn-secondary"
                  onClick={async () => {
                    setGitSyncBusy(true);
                    try {
                      const res = await api.getGitSyncStatus(true);
                      setGitStatus(res.status);
                      notify(res.status.message || 'Checked developer Git status');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Unable to check remote Git');
                    } finally {
                      setGitSyncBusy(false);
                    }
                  }}
                >
                  {gitSyncBusy ? 'Checking...' : '🔍 Check Developer Updates'}
                </button>
                <button
                  type="button"
                  disabled={gitSyncBusy}
                  className="btn btn-primary"
                  onClick={async () => {
                    setGitSyncBusy(true);
                    try {
                      const res = await api.triggerGitSync();
                      setGitSyncLogs(res.logs);
                      const statusRes = await api.getGitSyncStatus(false).catch(() => null);
                      if (statusRes) setGitStatus(statusRes.status);
                      notify('🔄 Pull complete — streaming live rebuild & restart log...');

                      let attempts = 0;
                      const pollTimer = setInterval(async () => {
                        attempts++;
                        try {
                          const logRes = await api.getGitSyncLog();
                          if (logRes.log) {
                            setGitSyncLogs([...res.logs, `--- Live Server Rebuild & Restart Log ---\n${logRes.log}`]);
                          }
                          if (logRes.completed || attempts >= 48) {
                            clearInterval(pollTimer);
                            setGitSyncBusy(false);
                            if (logRes.completed) {
                              notify('✅ Server rebuilt, restarted & ready for new updates!');
                              const freshStatus = await api.getGitSyncStatus(false).catch(() => null);
                              if (freshStatus) setGitStatus(freshStatus.status);
                            }
                          }
                        } catch {
                          // Brief reconnect expected while systemd restarts API/Web
                          if (attempts >= 48) {
                            clearInterval(pollTimer);
                            setGitSyncBusy(false);
                          }
                        }
                      }, 2500);
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Git sync failed');
                      setGitSyncBusy(false);
                    }
                  }}
                >
                  {gitSyncBusy ? '⏳ Syncing & Rebuilding...' : '🚀 Pull Update & Restart Live Server'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const logRes = await api.getGitSyncLog();
                    setGitSyncLogs([logRes.log || 'No sync log recorded yet.']);
                  }}
                >
                  📜 View Last Sync Log
                </button>
              </div>
            </div>

            {gitStatus && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, padding: 12, borderRadius: 8, background: '#f7fafa', border: '1px solid var(--amz-border)' }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>BRANCH &amp; COMMIT</div>
                  <div style={{ fontWeight: 800 }}>{gitStatus.branch} · <code>{gitStatus.commitHash}</code></div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{gitStatus.commitMessage}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>REMOTE GIT</div>
                  <div style={{ fontSize: 12, wordBreak: 'break-all' }}>{gitStatus.remoteUrl || 'Not configured'}</div>
                  <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>Last Commit: {gitStatus.commitDate}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>SYNC STATUS</div>
                  <div style={{ fontWeight: 800, color: gitStatus.behindCount > 0 ? '#b12704' : '#007600' }}>
                    {gitStatus.behindCount > 0
                      ? `⬇️ ${gitStatus.behindCount} update(s) waiting`
                      : '✅ Up to date'}
                  </div>
                  {gitStatus.message && <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{gitStatus.message}</div>}
                </div>
              </div>
            )}

            {gitSyncLogs.length > 0 && (
              <pre style={{ margin: 0, padding: 12, borderRadius: 8, background: '#131921', color: '#e2e8f0', fontSize: 12, overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                {gitSyncLogs.join('\n\n')}
              </pre>
            )}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>📡 Developer Telemetry, Client Versions &amp; Error Report</h2>
                <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                  Track server version, installed Android/Desktop clients, outdated devices, self-diagnosis &amp; critical errors.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const res = await api.getDeveloperReport();
                    setDevReport(res.report);
                    notify('📡 Refreshed developer telemetry');
                  }}
                >
                  🔄 Refresh Telemetry
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (!devReport) return;
                    const blob = new Blob([JSON.stringify(devReport, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `BistroPOS-Developer-Report-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  ⬇️ Download Developer Report (JSON)
                </button>
              </div>
            </div>

            {devReport && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                  <div style={{ padding: 10, borderRadius: 8, background: '#f7fafa', border: '1px solid var(--amz-border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>MOBILE APPS</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{devReport.summary.androidClients}</div>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>Latest: v{devReport.latestMobileVersion.version}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: '#f7fafa', border: '1px solid var(--amz-border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>DESKTOP CLIENTS</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{devReport.summary.desktopClients}</div>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>Win / Ubuntu / Mac</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: devReport.summary.outdatedClients > 0 ? '#fff3cd' : '#e6f4ea', border: '1px solid var(--amz-border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>OUTDATED CLIENTS</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: devReport.summary.outdatedClients > 0 ? '#9a3412' : '#007600' }}>
                      {devReport.summary.outdatedClients}
                    </div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: devReport.summary.criticalErrorsCount > 0 ? '#fff5f5' : '#e6f4ea', border: '1px solid var(--amz-border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 700 }}>ERRORS / CRITICAL</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: devReport.summary.criticalErrorsCount > 0 ? '#b12704' : '#007600' }}>
                      {devReport.summary.criticalErrorsCount}
                    </div>
                  </div>
                </div>

                {devReport.devices.length > 0 && (
                  <div style={{ overflowX: 'auto' }}>
                    <strong style={{ fontSize: 13 }}>Connected Mobile &amp; Desktop Clients ({devReport.devices.length})</strong>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginTop: 6 }}>
                      <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                          <th style={{ padding: '6px' }}>Device</th>
                          <th style={{ padding: '6px' }}>OS / Platform</th>
                          <th style={{ padding: '6px' }}>Version</th>
                          <th style={{ padding: '6px' }}>Staff</th>
                          <th style={{ padding: '6px' }}>IP</th>
                          <th style={{ padding: '6px' }}>Status</th>
                          <th style={{ padding: '6px' }}>Last Seen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {devReport.devices.map((d) => (
                          <tr key={d.id} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ padding: '6px', fontWeight: 700 }}>{d.deviceName}</td>
                            <td style={{ padding: '6px' }}>{d.platform}</td>
                            <td style={{ padding: '6px' }}>v{d.appVersion} (#{d.versionCode})</td>
                            <td style={{ padding: '6px' }}>{d.staffName ? `${d.staffName} (${d.staffRole})` : '—'}</td>
                            <td style={{ padding: '6px' }}>{d.ipAddress || '—'}</td>
                            <td style={{ padding: '6px', fontWeight: 700, color: d.isOutdated ? '#b12704' : '#007600' }}>
                              {d.isOutdated ? '⚠️ OLD VERSION' : '✅ CURRENT'}
                            </td>
                            <td style={{ padding: '6px' }}>{new Date(d.lastSeenAt).toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {devReport.errors.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <strong style={{ fontSize: 13, color: '#b12704' }}>Recent Server / Client Errors ({devReport.errors.length})</strong>
                    {devReport.errors.slice(0, 10).map((e) => (
                      <div key={e.id} style={{ fontSize: 12, padding: '6px 8px', borderRadius: 6, background: '#fff5f5', border: '1px solid #f5c2c7' }}>
                        <strong>[{e.severity}] {e.source}</strong> ({e.platform || 'Server'} {e.appVersion}) — {e.message}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'setup' && billForm && (
        <div className="card no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>🪄 Complete Restaurant Setup Wizard</h2>
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                Step {wizardStep} of 5 · Configure your restaurant profile, logos, taxes, and payment verification in one place.
              </div>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 12, background: billForm.setupCompleted ? '#e6f4ea' : '#fff3cd', color: billForm.setupCompleted ? '#007600' : '#9a3412' }}>
              {billForm.setupCompleted ? '✅ Setup Completed' : '⏳ Setup Pending'}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {[
              { step: 1 as const, label: '1. Restaurant & Map' },
              { step: 2 as const, label: '2. Logos & BG' },
              { step: 3 as const, label: '3. Tax & Bill' },
              { step: 4 as const, label: '4. UPI & Card' },
              { step: 5 as const, label: '5. Review & Save' },
            ].map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setWizardStep(s.step)}
                style={{
                  padding: '8px 6px',
                  borderRadius: 8,
                  border: wizardStep === s.step ? '2px solid var(--amz-orange)' : '1px solid var(--amz-border)',
                  background: wizardStep === s.step ? '#fef8f2' : wizardStep > s.step ? '#e6f4ea' : '#fff',
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          {wizardStep === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Restaurant Name *
                <input className="input" value={billForm.restaurantName} onChange={(e) => setBillForm({ ...billForm, restaurantName: e.target.value })} placeholder="e.g. BistroPOS Kitchen" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Invoice Title / Tagline
                <input className="input" value={billForm.invoiceTitle} onChange={(e) => setBillForm({ ...billForm, invoiceTitle: e.target.value })} placeholder="e.g. TAX INVOICE" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Restaurant Phone Number *
                <input className="input" value={billForm.phone} onChange={(e) => setBillForm({ ...billForm, phone: e.target.value })} placeholder="e.g. +91 98765 43210" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Full Address *
                <input className="input" value={billForm.addressLine} onChange={(e) => setBillForm({ ...billForm, addressLine: e.target.value })} placeholder="Door No, Street, Area, City, Pincode" />
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / -1' }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Google Maps Location Link / Coordinates</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    value={billForm.mapLocation}
                    onChange={(e) => setBillForm({ ...billForm, mapLocation: e.target.value })}
                    placeholder="https://maps.google.com/?q=13.0827,80.2707"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.geolocation) {
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            const url = `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
                            setBillForm({ ...billForm, mapLocation: url });
                            notify('📍 GPS location captured!');
                          },
                          () => notify('Unable to fetch GPS. Paste Google Maps URL manually.')
                        );
                      }
                    }}
                  >
                    📍 Use Current GPS
                  </button>
                </div>
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
              {(
                [
                  { key: 'webLogoUrl', title: '🌐 Web & Login Page Logo', hint: 'Shown in Web header & Login card' },
                  { key: 'appLogoUrl', title: '📱 Mobile App Logo', hint: 'Shown on Mobile App & Lock screen' },
                  { key: 'backgroundLogoUrl', title: '🖼️ Hotel Login BG & Watermark', hint: 'Full-screen BG on Web Login & watermark' },
                ] as const
              ).map((slot) => {
                const value = billForm[slot.key];
                return (
                  <div
                    key={slot.key}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      border: '1px solid var(--amz-border)',
                      borderRadius: 10,
                      padding: 12,
                      background: '#fafafa',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 13 }}>{slot.title}</strong>
                      <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>{slot.hint}</div>
                    </div>

                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: '#fff',
                        border: '1px dashed var(--amz-orange)',
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#131921',
                      }}
                    >
                      📁 Browse &amp; Upload (PC / Mobile)
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await readImageAsDataUrl(file, 512);
                          setBillForm({ ...billForm, [slot.key]: dataUrl });
                          notify(`${slot.title} uploaded! Click Save Draft or Complete Setup.`);
                        }}
                      />
                    </label>

                    <input
                      className="input"
                      value={value.startsWith('data:') ? '' : value}
                      onChange={(e) => setBillForm({ ...billForm, [slot.key]: e.target.value })}
                      placeholder="Or paste https://... image URL"
                    />

                    {value ? (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: '#fff', padding: 8, borderRadius: 8, border: '1px solid #eee' }}>
                        <img
                          src={value}
                          alt={slot.title}
                          style={{ height: 64, maxWidth: 160, objectFit: 'contain', borderRadius: 6 }}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 11, color: '#b12704' }}
                          onClick={() => setBillForm({ ...billForm, [slot.key]: '' })}
                        >
                          🗑️ Clear
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>No image selected yet.</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {wizardStep === 3 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                GSTIN
                <input className="input" value={billForm.gstin} onChange={(e) => setBillForm({ ...billForm, gstin: e.target.value })} placeholder="e.g. 29ABCDE1234F1Z5" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Default GST %
                <select className="input" value={billForm.defaultTaxRateBps} onChange={(e) => setBillForm({ ...billForm, defaultTaxRateBps: Number(e.target.value) })}>
                  <option value={0}>0% (No GST)</option>
                  <option value={500}>5% (Standard Restaurant)</option>
                  <option value={1200}>12%</option>
                  <option value={1800}>18%</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Service Charge (%)
                <input className="input" type="number" step="0.5" value={(billForm.serviceChargeBps / 100).toString()} onChange={(e) => setBillForm({ ...billForm, serviceChargeBps: Math.round(Number(e.target.value || 0) * 100) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Takeaway Packaging (₹)
                <input className="input" type="number" value={(billForm.takeawayPackagingCents / 100).toString()} onChange={(e) => setBillForm({ ...billForm, takeawayPackagingCents: Math.round(Number(e.target.value || 0) * 100) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Bill Print Language
                <select className="input" value={billForm.printLanguage} onChange={(e) => setBillForm({ ...billForm, printLanguage: e.target.value as PrintLanguage })}>
                  <option value="en">English</option>
                  <option value="ta">தமிழ் (Tamil)</option>
                  <option value="bilingual">Bilingual (English + தமிழ்)</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Bill Footer Message
                <input className="input" value={billForm.footerText} onChange={(e) => setBillForm({ ...billForm, footerText: e.target.value })} />
              </label>
            </div>
          )}

          {wizardStep === 4 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Merchant UPI ID (VPA)
                <input className="input" value={billForm.upiVpa} onChange={(e) => setBillForm({ ...billForm, upiVpa: e.target.value })} placeholder="e.g. bistropos@okicici" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                UPI Merchant Display Name
                <input className="input" value={billForm.upiMerchantName} onChange={(e) => setBillForm({ ...billForm, upiMerchantName: e.target.value })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Card Terminal Mode
                <select className="input" value={billForm.cardTerminalMode} onChange={(e) => setBillForm({ ...billForm, cardTerminalMode: e.target.value as 'STANDALONE' | 'INTEGRATED' })}>
                  <option value="STANDALONE">Standalone EDC / Swipe Machine</option>
                  <option value="INTEGRATED">Integrated EDC Terminal</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Server &amp; Delivery Mode
                <select
                  className="input"
                  value={billForm.serviceMode || 'WAITER_COLLECT'}
                  onChange={(e) =>
                    setBillForm({
                      ...billForm,
                      serviceMode: e.target.value as 'WAITER_COLLECT' | 'SERVER_ASSISTANCE',
                    })
                  }
                >
                  <option value="WAITER_COLLECT">Waiter Collect &amp; Serve</option>
                  <option value="SERVER_ASSISTANCE">Server Assistance Collect &amp; Serve (All Ready → Delivery Queue)</option>
                </select>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, gridColumn: '1 / -1' }}>
                <input type="checkbox" checked={billForm.upiRequireRef} onChange={(e) => setBillForm({ ...billForm, upiRequireRef: e.target.checked })} />
                Require UPI UTR / Reference No. before Biller confirms
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, gridColumn: '1 / -1' }}>
                <input type="checkbox" checked={billForm.cardRequireRef} onChange={(e) => setBillForm({ ...billForm, cardRequireRef: e.target.checked })} />
                Require Card Approval Code / RRN / Last 4 Digits before Biller confirms
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, gridColumn: '1 / -1' }}>
                <input type="checkbox" checked={billForm.enableStaffAlertTone} onChange={(e) => setBillForm({ ...billForm, enableStaffAlertTone: e.target.checked })} />
                🔔 Enable Staff Alert Tone (Web &amp; Mobile)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, gridColumn: '1 / -1' }}>
                <input type="checkbox" checked={billForm.enableStaffVibration} onChange={(e) => setBillForm({ ...billForm, enableStaffVibration: e.target.checked })} />
                📳 Enable Staff Vibration Alerts (Mobile)
              </label>
            </div>
          )}

          {wizardStep === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#f7fafa', padding: 14, borderRadius: 10, border: '1px solid var(--amz-border)' }}>
              <strong>📋 Setup Readiness Checklist</strong>
              <div style={{ fontSize: 13 }}>
                {billForm.restaurantName && billForm.phone && billForm.addressLine ? '✅' : '⚠️'} Restaurant Info: <strong>{billForm.restaurantName || 'Missing'}</strong> · {billForm.phone || 'No Phone'} · {billForm.mapLocation ? 'Map Linked' : 'No Map Link'}
              </div>
              <div style={{ fontSize: 13 }}>
                {billForm.webLogoUrl || billForm.appLogoUrl ? '✅' : 'ℹ️'} Logos: Web {billForm.webLogoUrl ? 'Set' : 'Not set'} · App {billForm.appLogoUrl ? 'Set' : 'Not set'} · BG {billForm.backgroundLogoUrl ? 'Set' : 'Not set'}
              </div>
              <div style={{ fontSize: 13 }}>
                {billForm.upiVpa ? '✅' : '⚠️'} UPI Payment QR: <strong>{billForm.upiVpa || 'Not configured'}</strong> · Card: {billForm.cardTerminalMode}
              </div>
              <div style={{ fontSize: 13 }}>
                {tables.length > 0 ? '✅' : '⚠️'} Dining Tables: <strong>{tables.length}</strong> · Menu Items: <strong>{menuItems.length}</strong> · Staff Users: <strong>{staffList.length}</strong>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid #eee' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
            >
              ← Back
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  await api.updateBillSettings(billForm);
                  await loadAll();
                  notify('Setup draft saved!');
                }}
              >
                Save Draft
              </button>
              {wizardStep < 5 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setWizardStep((s) => (s < 5 ? ((s + 1) as 1 | 2 | 3 | 4 | 5) : s))}
                >
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    const completed = { ...billForm, setupCompleted: true };
                    setBillForm(completed);
                    await api.updateBillSettings(completed);
                    await loadAll();
                    notify('🎉 All restaurant setup completed and saved!');
                  }}
                >
                  ✅ Save &amp; Complete All Setup
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <MenuSubDishesManager menuItems={menuItems} />
          <BulkAndOcrPanel mode="MENU" onUploaded={loadAll} />
          <form onSubmit={handleAddMenu} className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong style={{ width: '100%' }}>+ Add New Dish</strong>
            <input className="input" style={{ flex: 2, minWidth: 150 }} placeholder="Dish name (English)" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} required />
            <input className="input" style={{ flex: 2, minWidth: 150 }} placeholder="தமிழ் பெயர் (Tamil name)" value={newItemNameTa} onChange={(e) => setNewItemNameTa(e.target.value)} />
            <select className="input" style={{ width: 160 }} value={newItemStation} onChange={(e) => setNewItemStation(e.target.value)}>
              {(config?.kitchens?.length
                ? config.kitchens
                : [
                    { id: '1', name: 'Main Kitchen', printerName: '', prepTargetMinutes: 15, isActive: true, sortOrder: 1 },
                    { id: '2', name: 'Tandoor & Grill', printerName: '', prepTargetMinutes: 15, isActive: true, sortOrder: 2 },
                    { id: '3', name: 'Beverage Bar', printerName: '', prepTargetMinutes: 8, isActive: true, sortOrder: 3 },
                    { id: '4', name: 'Dessert Counter', printerName: '', prepTargetMinutes: 10, isActive: true, sortOrder: 4 },
                  ]
              ).map((k) => (
                <option key={k.id} value={k.name}>{k.name}</option>
              ))}
            </select>
            <select className="input" style={{ width: 150 }} value={newItemCat} onChange={(e) => setNewItemCat(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input className="input" style={{ width: 100 }} placeholder="Price (₹)" value={newItemPrice} onChange={(e) => setNewItemPrice(e.target.value)} />
            <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Image URL (optional)" value={newItemImg} onChange={(e) => setNewItemImg(e.target.value)} />
            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" checked={newItemVeg} onChange={(e) => setNewItemVeg(e.target.checked)} /> Veg
            </label>
            <button type="submit" className="btn btn-primary">Add Dish</button>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>🍽️ Menu Items ({menuItems.length})</h2>
              <button
                type="button"
                disabled={aiBusyId === 'ALL'}
                className="btn btn-secondary"
                style={{ fontSize: 12, fontWeight: 700 }}
                onClick={async () => {
                  setAiBusyId('ALL');
                  try {
                    for (const m of menuItems) {
                      await api.aiValidateMenuItem(m.id, 'all');
                    }
                    await loadAll();
                    notify(`🤖 Gemini AI validated all ${menuItems.length} dishes (Name, Tamil, Image & Ingredients)!`);
                  } finally {
                    setAiBusyId(null);
                  }
                }}
              >
                {aiBusyId === 'ALL' ? '🤖 Validating All...' : '🤖 Gemini AI Validate All Items'}
              </button>
            </div>
            {menuItems.map((item) => {
              const dishIngs = recipesMap[item.id] || [];
              return (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid #eee', paddingBottom: 10, flexWrap: 'wrap' }}>
                  <div
                    onClick={() => setDetailMenuItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetailMenuItem(item);
                      }
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 220, cursor: 'pointer' }}
                    title="Click to view full dish details & ingredients"
                  >
                    <img src={item.imageUrl} alt={item.name} style={{ width: 52, height: 52, borderRadius: 6, objectFit: 'cover' }} />
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <div style={{ fontWeight: 700, color: '#007185' }}>
                        {item.name} {item.nameTa ? `· ${item.nameTa}` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                        {item.categoryName} · {item.kitchenStation || 'Main Kitchen'} · {formatCurrency(item.priceCents)} · GST {(item.taxRateBps / 100).toFixed(0)}%
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => setAiModalItem(item)}
                      className="btn btn-secondary"
                      style={{ fontSize: 12, fontWeight: 700 }}
                    >
                      🤖 Gemini AI
                    </button>
                    <button
                      onClick={() => setEditingMenuItem(item)}
                      className="btn btn-primary"
                      style={{ fontSize: 12 }}
                    >
                      ✏️ Edit
                    </button>
                    <button onClick={() => handleToggleMenu(item)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                      {item.isAvailable ? '✅ Enabled' : '🚫 Disabled'}
                    </button>
                    <button onClick={() => handleDeleteMenu(item.id)} className="btn btn-secondary" style={{ fontSize: 12, color: '#b12704' }}>
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {detailMenuItem && (() => {
            const detailIngs = recipesMap[detailMenuItem.id] || [];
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
                  zIndex: 60,
                }}
                onClick={() => setDetailMenuItem(null)}
              >
                <div
                  className="card"
                  style={{ width: '100%', maxWidth: 620, maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 19 }}>
                      🍽️ {detailMenuItem.name} {detailMenuItem.nameTa ? `· ${detailMenuItem.nameTa}` : ''}
                    </h2>
                    <button onClick={() => setDetailMenuItem(null)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                      ✕ Close
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    {detailMenuItem.imageUrl ? (
                      <img
                        src={detailMenuItem.imageUrl}
                        alt={detailMenuItem.name}
                        style={{ width: 120, height: 120, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--amz-border)' }}
                      />
                    ) : null}
                    <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                      <div>
                        <strong>Type:</strong>{' '}
                        <span style={{ color: detailMenuItem.isVeg ? '#007600' : '#b12704', fontWeight: 700 }}>
                          {detailMenuItem.isVeg ? '● VEG' : '▲ NON-VEG'}
                        </span>{' '}
                        · <strong>Status:</strong> {detailMenuItem.isAvailable ? '✅ Enabled' : '🚫 Disabled'}
                      </div>
                      <div><strong>Category:</strong> {detailMenuItem.categoryName}</div>
                      <div><strong>Kitchen Station:</strong> {detailMenuItem.kitchenStation || 'Main Kitchen'}</div>
                      <div><strong>Price:</strong> {formatCurrency(detailMenuItem.priceCents)} · <strong>GST:</strong> {(detailMenuItem.taxRateBps / 100).toFixed(0)}%</div>
                      {detailMenuItem.description ? (
                        <div><strong>Description:</strong> {detailMenuItem.description}</div>
                      ) : null}
                      {detailMenuItem.modifiers && detailMenuItem.modifiers.length > 0 ? (
                        <div><strong>Modifiers:</strong> {detailMenuItem.modifiers.join(', ')}</div>
                      ) : null}
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 10, fontSize: 12, color: 'var(--amz-muted)' }}>
                    🥗 Ingredients & portions are managed in <strong>Stock → 📋 Daily Make Plan & Portions</strong>.
                  </div>

                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', borderTop: '1px solid var(--amz-border)', paddingTop: 10 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        const target = detailMenuItem;
                        setDetailMenuItem(null);
                        setAiModalItem(target);
                      }}
                    >
                      🤖 Gemini AI Options
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        const target = detailMenuItem;
                        setDetailMenuItem(null);
                        setEditingMenuItem(target);
                      }}
                    >
                      ✏️ Edit Dish &amp; Ingredients
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {aiModalItem && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                zIndex: 60,
              }}
            >
              <div className="card" style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>🤖 Gemini AI Validation — {aiModalItem.name}</h2>
                <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                  Choose what Gemini AI should validate or prepare for this dish:
                </div>
                {(
                  [
                    { mode: 'name' as const, label: '✨ Validate Dish Name & Tamil Name' },
                    { mode: 'image' as const, label: '🖼️ Validate / Fix Dish Image' },
                    { mode: 'ingredients' as const, label: '🧂 Prepare Raw Ingredients & Recipe' },
                    { mode: 'all' as const, label: '🤖 Validate All (Name + Tamil + Image + Ingredients)' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    disabled={aiBusyId === aiModalItem.id}
                    className={opt.mode === 'all' ? 'btn btn-primary' : 'btn btn-secondary'}
                    style={{ textAlign: 'left' }}
                    onClick={async () => {
                      setAiBusyId(aiModalItem.id);
                      try {
                        const res = await api.aiValidateMenuItem(aiModalItem.id, opt.mode);
                        setAiModalItem(res.item);
                        await loadAll();
                        notify(`${res.source}: ${res.report.join(' | ')}`);
                      } finally {
                        setAiBusyId(null);
                      }
                    }}
                  >
                    {aiBusyId === aiModalItem.id ? '⏳ Running Gemini AI...' : opt.label}
                  </button>
                ))}
                <button type="button" className="btn btn-secondary" onClick={() => setAiModalItem(null)}>
                  Close
                </button>
              </div>
            </div>
          )}

          {editingMenuItem && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                zIndex: 60,
              }}
            >
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const updated = await api.updateMenuItem(editingMenuItem.id, {
                      categoryId: editingMenuItem.categoryId,
                      name: editingMenuItem.name,
                      nameTa: editingMenuItem.nameTa || '',
                      kitchenStation: editingMenuItem.kitchenStation || 'Main Kitchen',
                      description: editingMenuItem.description,
                      imageUrl: editingMenuItem.imageUrl,
                      priceCents: editingMenuItem.priceCents,
                      taxRateBps: editingMenuItem.taxRateBps,
                      isVeg: editingMenuItem.isVeg,
                      isAvailable: editingMenuItem.isAvailable,
                    });
                    setMenuItems((prev) =>
                      prev.map((m) => (m.id === updated.item.id ? updated.item : m))
                    );
                    setEditingMenuItem(null);
                    await loadAll();
                    notify(`Updated dish "${updated.item.name}"`);
                  } catch (err) {
                    notify(err instanceof Error ? `Save failed: ${err.message}` : 'Failed to save dish');
                  }
                }}
                className="card"
                style={{ width: '100%', maxWidth: 620, maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <h2 style={{ margin: 0, fontSize: 18 }}>✏️ Edit Menu Item — {editingMenuItem.name}</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Dish Name (English) *
                    <input className="input" value={editingMenuItem.name} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, name: e.target.value })} required />
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Tamil Name (தமிழ் பெயர்)
                    <input className="input" value={editingMenuItem.nameTa || ''} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, nameTa: e.target.value })} />
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Category
                    <select className="input" value={editingMenuItem.categoryId} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, categoryId: e.target.value })}>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Kitchen Station
                    <select className="input" value={editingMenuItem.kitchenStation || 'Main Kitchen'} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, kitchenStation: e.target.value })}>
                      {(config?.kitchens?.length
                        ? config.kitchens
                        : [{ id: '1', name: 'Main Kitchen' }]
                      ).map((k) => (
                        <option key={k.id} value={k.name}>{k.name}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Price (₹)
                    <input
                      className="input"
                      type="number"
                      step="1"
                      value={String(editingMenuItem.priceCents / 100)}
                      onChange={(e) => setEditingMenuItem({ ...editingMenuItem, priceCents: Math.max(0, Math.round(Number(e.target.value || 0) * 100)) })}
                    />
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    GST (%)
                    <input
                      className="input"
                      type="number"
                      step="0.5"
                      value={String(editingMenuItem.taxRateBps / 100)}
                      onChange={(e) => setEditingMenuItem({ ...editingMenuItem, taxRateBps: Math.max(0, Math.round(Number(e.target.value || 0) * 100)) })}
                    />
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                    Description
                    <input className="input" value={editingMenuItem.description} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, description: e.target.value })} />
                  </label>
                  <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <strong style={{ fontSize: 12 }}>Dish Image (URL or Upload from PC/Mobile)</strong>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 200 }}
                        value={editingMenuItem.imageUrl.startsWith('data:') ? '' : editingMenuItem.imageUrl}
                        placeholder="https://... or upload below"
                        onChange={(e) => setEditingMenuItem({ ...editingMenuItem, imageUrl: e.target.value })}
                      />
                      <label className="btn btn-secondary" style={{ fontSize: 12, cursor: 'pointer' }}>
                        📁 Browse Image
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await readImageAsDataUrl(f, 512);
                            setEditingMenuItem((prev) => (prev ? { ...prev, imageUrl: url } : prev));
                            notify('Image selected — click Save Changes to apply');
                          }}
                        />
                      </label>
                      {editingMenuItem.imageUrl && (
                        <img src={editingMenuItem.imageUrl} alt="Preview" style={{ width: 48, height: 48, borderRadius: 6, objectFit: 'cover' }} />
                      )}
                    </div>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                    <input type="checkbox" checked={editingMenuItem.isVeg} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, isVeg: e.target.checked })} />
                    Vegetarian
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                    <input type="checkbox" checked={editingMenuItem.isAvailable} onChange={(e) => setEditingMenuItem({ ...editingMenuItem, isAvailable: e.target.checked })} />
                    Available
                  </label>
                </div>

                <div style={{ borderTop: '1px solid #eee', paddingTop: 10, fontSize: 12, color: 'var(--amz-muted)' }}>
                  🧂 Ingredients & portions are managed in <strong>Stock → 📋 Daily Make Plan & Portions</strong>.
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      const res = await api.aiValidateMenuItem(editingMenuItem.id, 'all');
                      setEditingMenuItem(res.item);
                      await loadAll();
                      notify(`${res.source}: ${res.report.join(' | ')}`);
                    }}
                  >
                    🤖 Gemini AI Validate All
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setEditingMenuItem(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save Dish Changes
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'tables' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleAddTable} className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <strong style={{ width: '100%' }}>+ Add Dining Table (Single or Bulk Incremental)</strong>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Table Name / Display Name *
              <input
                className="input"
                style={{ width: 170 }}
                placeholder="e.g. TB-1 or Table-1"
                value={newTableNum}
                onChange={(e) => setNewTableNum(e.target.value)}
                required
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Zone / Area
              <input
                className="input"
                style={{ width: 160 }}
                placeholder="Main Hall"
                value={newTableZone}
                onChange={(e) => setNewTableZone(e.target.value)}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Seats per Table
              <input
                className="input"
                style={{ width: 110 }}
                type="number"
                min="1"
                value={newTableCap}
                onChange={(e) => setNewTableCap(e.target.value)}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Table Count to Create
              <input
                className="input"
                style={{ width: 130 }}
                type="number"
                min="1"
                max="50"
                value={newTableCount}
                onChange={(e) => setNewTableCount(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              + Create {Math.max(1, Math.round(Number(newTableCount || 1))) > 1 ? `${Math.round(Number(newTableCount || 1))} Tables` : 'Table'}
            </button>
            <div style={{ width: '100%', fontSize: 12, color: 'var(--amz-muted)' }}>
              Tip: If <strong>TB-1</strong> already exists and you enter <strong>TB-1</strong> with Count <strong>3</strong>, it automatically creates <strong>TB-2, TB-3, TB-4</strong> in one click.
            </div>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {tables.map((t) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 8, gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <strong>{t.tableNumber}</strong> · {t.zone} ({t.capacity} seats) — <span style={{ fontSize: 12 }}>{t.status}</span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleToggleTable(t)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                    {t.isActive ? '✅ Enabled' : '🚫 Disabled'}
                  </button>
                  <button onClick={() => handleDeleteTable(t.id)} className="btn btn-secondary" style={{ fontSize: 12, color: '#b12704' }}>
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'kitchens' && config && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {billForm && (
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: '#f7fafa' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>🍽️ Kitchen-to-Table Server Mode</div>
                <div style={{ fontSize: 12, color: 'var(--amz-muted)', marginTop: 2 }}>
                  Choose whether Waiters collect food directly or Server Assistance handles all ready orders in the Delivery Queue.
                </div>
              </div>
              <select
                className="input"
                style={{ width: 320, fontWeight: 700 }}
                value={billForm.serviceMode || 'WAITER_COLLECT'}
                onChange={async (e) => {
                  const serviceMode = e.target.value as 'WAITER_COLLECT' | 'SERVER_ASSISTANCE';
                  setBillForm({ ...billForm, serviceMode });
                  await api.updateBillSettings({ serviceMode });
                  await loadAll();
                  notify(`Server mode updated to ${serviceMode === 'SERVER_ASSISTANCE' ? 'Server Assistance Collect & Serve' : 'Waiter Collect & Serve'}`);
                }}
              >
                <option value="WAITER_COLLECT">Waiter Collect &amp; Serve (Default)</option>
                <option value="SERVER_ASSISTANCE">Server Assistance Collect &amp; Serve (Delivery Queue)</option>
              </select>
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newKitchenName.trim()) return;
              await api.createKitchen({
                name: newKitchenName.trim(),
                printerName: newKitchenPrinter.trim() || undefined,
                prepTargetMinutes: Number(newKitchenTarget || 15),
              });
              setNewKitchenName('');
              setNewKitchenPrinter('');
              setNewKitchenTarget('15');
              await loadAll();
              notify('Kitchen station added!');
            }}
            className="card"
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <strong style={{ width: '100%' }}>+ Add New Kitchen Station</strong>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Kitchen Name *
              <input
                className="input"
                style={{ width: 200 }}
                placeholder="e.g. South Indian Counter"
                value={newKitchenName}
                onChange={(e) => setNewKitchenName(e.target.value)}
                required
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              KOT Printer / Display Tag
              <input
                className="input"
                style={{ width: 180 }}
                placeholder="e.g. KOT-SOUTH"
                value={newKitchenPrinter}
                onChange={(e) => setNewKitchenPrinter(e.target.value)}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
              Prep Target (Minutes)
              <input
                className="input"
                style={{ width: 130 }}
                type="number"
                min="1"
                value={newKitchenTarget}
                onChange={(e) => setNewKitchenTarget(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              + Add Kitchen
            </button>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>🍳 Kitchen Stations ({config.kitchens.length})</h2>
            {config.kitchens.map((k) => (
              <div
                key={k.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid #eee',
                  paddingBottom: 10,
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800 }}>
                    {k.name} {k.isActive ? '' : '🚫 DISABLED'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    🖨️ Printer Tag: <strong>{k.printerName || '—'}</strong> · ⏱️ Prep Target: <strong>{k.prepTargetMinutes} min</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => setEditingKitchen(k)}
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={async () => {
                      await api.updateKitchen(k.id, { isActive: !k.isActive });
                      await loadAll();
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                  >
                    {k.isActive ? '✅ Enabled' : '🚫 Disabled'}
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteKitchen(k.id);
                      await loadAll();
                      notify(`Removed kitchen "${k.name}"`);
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: 12, color: '#b12704' }}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {billForm && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>🔔 Kitchen Alert &amp; Notification Settings</h2>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={billForm.enableStaffAlertTone}
                  onChange={async (e) => {
                    const next = { ...billForm, enableStaffAlertTone: e.target.checked };
                    setBillForm(next);
                    await api.updateBillSettings({ enableStaffAlertTone: e.target.checked });
                    await loadAll();
                    notify(`Kitchen & Staff alert tone ${e.target.checked ? 'enabled' : 'disabled'}`);
                  }}
                />
                Enable Kitchen &amp; Staff New-Order Alert Tone (Web &amp; Mobile)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={billForm.enableStaffVibration}
                  onChange={async (e) => {
                    const next = { ...billForm, enableStaffVibration: e.target.checked };
                    setBillForm(next);
                    await api.updateBillSettings({ enableStaffVibration: e.target.checked });
                    await loadAll();
                    notify(`Mobile vibration alerts ${e.target.checked ? 'enabled' : 'disabled'}`);
                  }}
                />
                Enable Mobile Vibration Alerts for Kitchen &amp; Staff
              </label>
            </div>
          )}

          {editingKitchen && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                zIndex: 60,
              }}
            >
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.updateKitchen(editingKitchen.id, {
                    name: editingKitchen.name,
                    printerName: editingKitchen.printerName,
                    prepTargetMinutes: editingKitchen.prepTargetMinutes,
                  });
                  setEditingKitchen(null);
                  await loadAll();
                  notify('Kitchen updated!');
                }}
                className="card"
                style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <h2 style={{ margin: 0, fontSize: 18 }}>✏️ Edit Kitchen Station</h2>
                <label style={{ fontSize: 12, fontWeight: 700 }}>
                  Kitchen Name
                  <input
                    className="input"
                    value={editingKitchen.name}
                    onChange={(e) => setEditingKitchen({ ...editingKitchen, name: e.target.value })}
                    required
                  />
                </label>
                <label style={{ fontSize: 12, fontWeight: 700 }}>
                  KOT Printer / Display Tag
                  <input
                    className="input"
                    value={editingKitchen.printerName}
                    onChange={(e) => setEditingKitchen({ ...editingKitchen, printerName: e.target.value })}
                  />
                </label>
                <label style={{ fontSize: 12, fontWeight: 700 }}>
                  Prep Target (Minutes)
                  <input
                    className="input"
                    type="number"
                    min="1"
                    value={String(editingKitchen.prepTargetMinutes)}
                    onChange={(e) =>
                      setEditingKitchen({ ...editingKitchen, prepTargetMinutes: Number(e.target.value || 15) })
                    }
                  />
                </label>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setEditingKitchen(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save Kitchen
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && config && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Enable, Disable &amp; Edit Payment Modes</h2>
            {config.paymentOptions.map((po) => (
              <div key={po.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 10, gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>{po.icon}</span>
                  <div>
                    <div style={{ fontWeight: 700 }}>{po.label} ({po.method})</div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>{po.hint}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => {
                      const label = prompt('Payment label:', po.label);
                      const hint = prompt('Payment hint:', po.hint);
                      if (label !== null && hint !== null) void handleSavePaymentLabel(po, label, hint);
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                  >
                    ✏️ Edit
                  </button>
                  <button onClick={() => handleTogglePayment(po)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                    {po.isEnabled ? '✅ Enabled' : '🚫 Disabled'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {billForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.updateBillSettings({
                  upiVpa: billForm.upiVpa,
                  upiMerchantName: billForm.upiMerchantName,
                  upiRequireRef: billForm.upiRequireRef,
                  cardTerminalMode: billForm.cardTerminalMode,
                  cardRequireRef: billForm.cardRequireRef,
                  enableStaffAlertTone: billForm.enableStaffAlertTone,
                  enableStaffVibration: billForm.enableStaffVibration,
                });
                await loadAll();
                notify('UPI & Card verification settings saved!');
              }}
              className="card"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <h2 style={{ margin: 0, fontSize: 18 }}>📱 UPI &amp; 💳 Card Confirmation Settings</h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--amz-muted)' }}>
                Configure how the Biller verifies UPI QR and Card swipe payments before closing a bill.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Merchant UPI ID (VPA)
                  <input
                    className="input"
                    placeholder="e.g. bistropos@okicici"
                    value={billForm.upiVpa}
                    onChange={(e) => setBillForm({ ...billForm, upiVpa: e.target.value })}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  UPI Merchant Display Name
                  <input
                    className="input"
                    placeholder="e.g. BistroPOS Restaurant"
                    value={billForm.upiMerchantName}
                    onChange={(e) => setBillForm({ ...billForm, upiMerchantName: e.target.value })}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Card EDC Terminal Mode
                  <select
                    className="input"
                    value={billForm.cardTerminalMode}
                    onChange={(e) =>
                      setBillForm({
                        ...billForm,
                        cardTerminalMode: e.target.value as 'STANDALONE' | 'INTEGRATED',
                      })
                    }
                  >
                    <option value="STANDALONE">Standalone EDC / Swipe Machine</option>
                    <option value="INTEGRATED">Integrated EDC Terminal</option>
                  </select>
                </label>
              </div>

              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', paddingTop: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={billForm.upiRequireRef}
                    onChange={(e) => setBillForm({ ...billForm, upiRequireRef: e.target.checked })}
                  />
                  Require UPI UTR / Reference No. before Biller confirms
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={billForm.cardRequireRef}
                    onChange={(e) => setBillForm({ ...billForm, cardRequireRef: e.target.checked })}
                  />
                  Require Card Approval Code / RRN / Last 4 Digits before Biller confirms
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={billForm.enableStaffAlertTone}
                    onChange={(e) => setBillForm({ ...billForm, enableStaffAlertTone: e.target.checked })}
                  />
                  🔔 Staff Alert Tone ON
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={billForm.enableStaffVibration}
                    onChange={(e) => setBillForm({ ...billForm, enableStaffVibration: e.target.checked })}
                  />
                  📳 Staff Vibration ON
                </label>
              </div>

              <div>
                <button type="submit" className="btn btn-primary">
                  Save UPI &amp; Card Settings
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'coupons' && config && billForm && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={billForm.enableCoupons}
                onChange={async (e) => {
                  const next = { ...billForm, enableCoupons: e.target.checked };
                  setBillForm(next);
                  await api.updateBillSettings({ enableCoupons: e.target.checked });
                  await loadAll();
                  notify(`Coupons ${e.target.checked ? 'enabled' : 'disabled'} in Biller`);
                }}
              />
              Enable Coupons in Biller
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={billForm.enableCustomDiscount}
                onChange={async (e) => {
                  const next = { ...billForm, enableCustomDiscount: e.target.checked };
                  setBillForm(next);
                  await api.updateBillSettings({ enableCustomDiscount: e.target.checked });
                  await loadAll();
                  notify(`Custom ₹ Discount ${e.target.checked ? 'enabled' : 'disabled'} in Biller`);
                }}
              />
              Enable Custom ₹ Discount in Biller
            </label>
          </div>

          <form onSubmit={handleAddCoupon} className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong style={{ width: '100%' }}>+ Create Coupon</strong>
            <input className="input" style={{ width: 160 }} placeholder="Code (e.g. SAVE20)" value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} required />
            <select className="input" style={{ width: 140 }} value={newCouponType} onChange={(e) => setNewCouponType(e.target.value as 'PERCENT' | 'FLAT')}>
              <option value="PERCENT">% Off</option>
              <option value="FLAT">Flat ₹ Off</option>
            </select>
            <input className="input" style={{ width: 110 }} placeholder="Value" value={newCouponVal} onChange={(e) => setNewCouponVal(e.target.value)} />
            <button type="submit" className="btn btn-primary">Add Coupon</button>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {config.coupons.map((c) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 8 }}>
                <div>
                  <strong>🏷️ {c.code}</strong> —{' '}
                  {c.discountType === 'PERCENT' ? `${c.value}% Off` : `${formatCurrency(c.value)} Flat Off`}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleToggleCoupon(c)} className="btn btn-secondary" style={{ fontSize: 12 }}>
                    {c.isEnabled ? '✅ Enabled' : '🚫 Disabled'}
                  </button>
                  <button onClick={() => handleDeleteCoupon(c.id)} className="btn btn-secondary" style={{ fontSize: 12, color: '#b12704' }}>
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'bill' && billForm && (
        <>
        <form onSubmit={handleSaveBillSettings} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 680 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Bill Print Language, GST %, Words &amp; Details</h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Bill Print Language (English / தமிழ்)
              <select
                className="input"
                value={billForm.printLanguage}
                onChange={(e) => setBillForm({ ...billForm, printLanguage: e.target.value as PrintLanguage })}
              >
                <option value="en">English Only</option>
                <option value="ta">தமிழ் (Tamil Only)</option>
                <option value="bilingual">Bilingual (English + தமிழ்)</option>
              </select>
            </label>

            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Default GST % (Apply to Menu)
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <select
                  className="input"
                  value={billForm.defaultTaxRateBps}
                  onChange={(e) => setBillForm({ ...billForm, defaultTaxRateBps: Number(e.target.value) })}
                >
                  <option value={0}>0% (No GST)</option>
                  <option value={500}>5% GST (Restaurant Standard)</option>
                  <option value={1200}>12% GST</option>
                  <option value={1800}>18% GST</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.applyGstToAllMenu(billForm.defaultTaxRateBps);
                    await loadAll();
                    notify(`Applied ${res.taxRateBps / 100}% GST to all ${res.updatedCount} dishes!`);
                  }}
                  className="btn btn-secondary"
                  style={{ whiteSpace: 'nowrap', fontSize: 12 }}
                >
                  Apply to All
                </button>
              </div>
            </div>
          </div>

          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Restaurant Name
            <input className="input" value={billForm.restaurantName} onChange={(e) => setBillForm({ ...billForm, restaurantName: e.target.value })} />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Invoice Header Title
            <input className="input" value={billForm.invoiceTitle} onChange={(e) => setBillForm({ ...billForm, invoiceTitle: e.target.value })} />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Address &amp; Phone Line
            <input className="input" value={billForm.addressLine} onChange={(e) => setBillForm({ ...billForm, addressLine: e.target.value })} />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            GSTIN / Tax Registration Text
            <input className="input" value={billForm.gstin} onChange={(e) => setBillForm({ ...billForm, gstin: e.target.value })} />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Receipt Footer Words
            <input className="input" value={billForm.footerText} onChange={(e) => setBillForm({ ...billForm, footerText: e.target.value })} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Dine-In Service Charge (%)
              <input
                className="input"
                type="number"
                min="0"
                step="0.5"
                value={billForm.serviceChargeBps / 100}
                onChange={(e) => setBillForm({ ...billForm, serviceChargeBps: Math.round(Number(e.target.value || 0) * 100) })}
              />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Takeaway Packaging Charge (₹)
              <input
                className="input"
                type="number"
                min="0"
                value={billForm.takeawayPackagingCents / 100}
                onChange={(e) => setBillForm({ ...billForm, takeawayPackagingCents: Math.round(Number(e.target.value || 0) * 100) })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Min Stock Alert (Days)</span>
              <input
                className="input"
                type="number"
                min="1"
                value={billForm.stockMinDays ?? 1}
                onChange={(e) => setBillForm({ ...billForm, stockMinDays: Math.max(1, Number(e.target.value || 1)) })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Restock Target / Max (Days)</span>
              <input
                className="input"
                type="number"
                min="1"
                value={billForm.stockMaxDays ?? 10}
                onChange={(e) => setBillForm({ ...billForm, stockMaxDays: Math.max(1, Number(e.target.value || 10)) })}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <input type="checkbox" checked={billForm.enableBillPrint} onChange={(e) => setBillForm({ ...billForm, enableBillPrint: e.target.checked })} />
              Enable Bill Printing
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <input type="checkbox" checked={billForm.enableCoupons} onChange={(e) => setBillForm({ ...billForm, enableCoupons: e.target.checked })} />
              Enable Coupons in Biller
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <input type="checkbox" checked={billForm.enableCustomDiscount} onChange={(e) => setBillForm({ ...billForm, enableCustomDiscount: e.target.checked })} />
              Enable Custom ₹ Discount in Biller
            </label>
          </div>

          <div style={{ borderTop: '1px solid var(--amz-border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 15 }}>🖨️ Printer Hardware Setup (Direct OS / Raw TCP IP:9100 / Wi-Fi / Cloud Bridge)</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Printer Connection Mode
                <select
                  className="input"
                  value={billForm.printerMode || 'OS_BROWSER'}
                  onChange={(e) => setBillForm({ ...billForm, printerMode: e.target.value as PrinterMode })}
                >
                  <option value="OS_BROWSER">Browser / Kiosk Print (USB / OS Default)</option>
                  <option value="RAW_TCP">Direct Raw TCP (Ethernet LAN IP:9100 ESC/POS)</option>
                  <option value="WIFI_TCP">Wi-Fi Thermal Printer (Wi-Fi IP:9100 ESC/POS)</option>
                  <option value="OS_SPOOLER">Direct OS Installed Printer (Windows / CUPS)</option>
                  <option value="CLOUD_BRIDGE">Cloud Print Bridge (Render → Local Shop PC)</option>
                </select>
              </label>

              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Paper Width
                <select
                  className="input"
                  value={billForm.printerPaperWidthMm || 80}
                  onChange={(e) =>
                    setBillForm({ ...billForm, printerPaperWidthMm: Number(e.target.value) === 58 ? 58 : 80 })
                  }
                >
                  <option value={80}>80mm (3-inch Thermal Roll)</option>
                  <option value={58}>58mm (2-inch Thermal Roll)</option>
                </select>
              </label>

              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Network / Wi-Fi Printer IP
                <input
                  className="input"
                  placeholder="e.g. 192.168.1.200"
                  value={billForm.printerIp || ''}
                  onChange={(e) => setBillForm({ ...billForm, printerIp: e.target.value })}
                />
              </label>

              <label style={{ fontSize: 12, fontWeight: 700 }}>
                TCP Port (Default 9100)
                <input
                  className="input"
                  type="number"
                  value={billForm.printerPort || 9100}
                  onChange={(e) => setBillForm({ ...billForm, printerPort: Number(e.target.value || 9100) })}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <label style={{ flex: 1, minWidth: 220, fontSize: 12, fontWeight: 700 }}>
                OS Installed Printer Name (Windows / Ubuntu CUPS)
                <input
                  className="input"
                  placeholder="e.g. EPSON TM-T82 or Bistro80mm"
                  value={billForm.printerName || ''}
                  onChange={(e) => setBillForm({ ...billForm, printerName: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 12 }}
                onClick={async () => {
                  try {
                    const res = await api.getOsPrinters();
                    setOsPrinters(res.printers);
                    notify(res.printers.length > 0 ? `Found ${res.printers.length} OS printer(s)` : 'No local OS printers detected on API host');
                  } catch {
                    notify('Could not query OS printers');
                  }
                }}
              >
                🔍 Detect OS Printers
              </button>
            </div>

            {osPrinters.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {osPrinters.map((pn) => (
                  <button
                    key={pn}
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    onClick={() => setBillForm({ ...billForm, printerName: pn })}
                  >
                    🖨️ {pn}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={billForm.printerAutoCut !== false}
                  onChange={(e) => setBillForm({ ...billForm, printerAutoCut: e.target.checked })}
                />
                ✂️ Auto-Cut Paper (ESC/POS)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={Boolean(billForm.printerCashDrawer)}
                  onChange={(e) => setBillForm({ ...billForm, printerCashDrawer: e.target.checked })}
                />
                💵 Open Cash Drawer on Bill
              </label>
            </div>

            <div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 12 }}
                onClick={async () => {
                  try {
                    const r = await api.testPrint({
                      printerMode: billForm.printerMode || 'OS_BROWSER',
                      printerIp: billForm.printerIp,
                      printerPort: billForm.printerPort,
                      printerName: billForm.printerName,
                      paperWidthMm: billForm.printerPaperWidthMm || 80,
                      autoCut: billForm.printerAutoCut !== false,
                      cashDrawer: Boolean(billForm.printerCashDrawer),
                    });
                    notify(r.message);
                    if (billForm.printerMode === 'OS_BROWSER') window.print();
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Test print failed');
                  }
                }}
              >
                🧪 Test Print Now
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>
            Save Bill Settings
          </button>
        </form>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 860, marginTop: 14 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>🖨️ Multiple Printers &amp; User / Role Assignment ({printerProfiles.length})</h2>
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
            Install multiple printers (LAN `IP:9100`, Wi-Fi, OS Spooler, Cloud Bridge) and assign each printer to Biller, Admin, Waiter, Kitchen, Delivery, or specific staff users.
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Printer Label *
              <input className="input" placeholder="e.g. Biller Counter 80mm" value={prtName} onChange={(e) => setPrtName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Mode
              <select className="input" value={prtMode} onChange={(e) => setPrtMode(e.target.value as PrinterMode)}>
                <option value="RAW_TCP">Raw TCP (LAN IP:9100)</option>
                <option value="WIFI_TCP">Wi-Fi (IP:9100)</option>
                <option value="OS_SPOOLER">OS Installed Printer</option>
                <option value="OS_BROWSER">Browser / Kiosk Default</option>
                <option value="CLOUD_BRIDGE">Cloud Print Bridge</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Printer IP
              <input className="input" placeholder="e.g. 192.168.1.200" value={prtIp} onChange={(e) => setPrtIp(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Port
              <input className="input" type="number" value={prtPort} onChange={(e) => setPrtPort(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              OS Printer Name (Spooler)
              <input className="input" placeholder="e.g. EPSON TM-T82" value={prtOsName} onChange={(e) => setPrtOsName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Paper Roll
              <select className="input" value={prtWidth} onChange={(e) => setPrtWidth(Number(e.target.value) === 58 ? 58 : 80)}>
                <option value={80}>80mm (3-inch)</option>
                <option value={58}>58mm (2-inch)</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: 12 }}>Assign to Roles:</strong>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
              {[
                ['CASHIER', '🧾 Biller (CASHIER)'],
                ['MANAGER', '⚙️ Admin (MANAGER)'],
                ['WAITER', '🍽️ Waiter'],
                ['CHEF', '👨‍🍳 Kitchen (CHEF)'],
                ['DELIVERY', '🛍️ Delivery Counter'],
              ].map(([roleKey, roleLabel]) => {
                const checked = prtRoles.includes(roleKey);
                return (
                  <label key={roleKey} style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setPrtRoles((prev) =>
                          e.target.checked ? [...prev, roleKey] : prev.filter((r) => r !== roleKey)
                        )
                      }
                    />
                    {roleLabel}
                  </label>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: 12 }}>Assign to Specific Users (Optional):</strong>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
              {staffList.map((s) => {
                const checked = prtUsers.includes(s.id);
                return (
                  <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setPrtUsers((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((u) => u !== s.id)
                        )
                      }
                    />
                    {s.name} ({s.role})
                  </label>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={prtDefault} onChange={(e) => setPrtDefault(e.target.checked)} />
              Set as Default Fallback Printer
            </label>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!prtName.trim()) {
                  notify('Enter a Printer Label');
                  return;
                }
                await api.createPrinterProfile({
                  name: prtName.trim(),
                  mode: prtMode,
                  ip: prtIp.trim(),
                  port: Number(prtPort || 9100),
                  osPrinterName: prtOsName.trim(),
                  paperWidthMm: prtWidth,
                  autoCut: true,
                  cashDrawer: prtRoles.includes('CASHIER'),
                  assignedRoles: prtRoles,
                  assignedUserIds: prtUsers,
                  isDefault: prtDefault,
                  isActive: true,
                });
                setPrtName('');
                setPrtIp('');
                setPrtOsName('');
                await loadAll();
                notify('Printer installed & assigned!');
              }}
            >
              + Install &amp; Assign Printer
            </button>
          </div>

          {printerProfiles.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--amz-border)', paddingTop: 10 }}>
              {printerProfiles.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: p.isDefault ? '2px solid #007185' : '1px solid var(--amz-border)',
                    background: '#f7fafa',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>
                      🖨️ {p.name} {p.isDefault ? '⭐ DEFAULT' : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      {p.mode} · {p.ip ? `${p.ip}:${p.port}` : p.osPrinterName || 'OS Default'} · {p.paperWidthMm}mm
                    </div>
                    <div style={{ fontSize: 11, color: '#007185', fontWeight: 700 }}>
                      Roles: {p.assignedRoles.length > 0 ? p.assignedRoles.join(', ') : 'None'}
                      {p.assignedUserIds.length > 0
                        ? ` · Users: ${p.assignedUserIds
                            .map((uid) => staffList.find((s) => s.id === uid)?.name || uid)
                            .join(', ')}`
                        : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 11 }}
                      onClick={async () => {
                        const r = await api.testPrint({
                          printerMode: p.mode,
                          printerIp: p.ip,
                          printerPort: p.port,
                          printerName: p.osPrinterName,
                          paperWidthMm: p.paperWidthMm,
                          autoCut: p.autoCut,
                          cashDrawer: p.cashDrawer,
                        });
                        notify(r.message);
                      }}
                    >
                      🧪 Test
                    </button>
                    {!p.isDefault && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: 11 }}
                        onClick={async () => {
                          await api.updatePrinterProfile(p.id, { isDefault: true });
                          await loadAll();
                        }}
                      >
                        ⭐ Default
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 11, color: '#b12704' }}
                      onClick={async () => {
                        await api.deletePrinterProfile(p.id);
                        await loadAll();
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </>
      )}

      {tab === 'staff' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <StaffIdCardStudio
            staffList={staffList}
            restaurantName={config?.billSettings?.restaurantName || 'BistroPOS Restaurant'}
          />
          <BulkAndOcrPanel mode="STAFF" onUploaded={loadAll} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setStfError(null);
              try {
                await api.createStaff({
                  name: stfName,
                  email: stfEmail,
                  password: stfPassword,
                  role: stfRole,
                  phone: stfPhone,
                  aadharNumber: stfAadhar,
                  address: stfAddress,
                  emergencyContact: stfEmergency,
                  joiningDate: stfJoiningDate,
                  baseSalaryCents: Math.round(Number(stfSalary || 0) * 100),
                  salaryType: stfSalaryType,
                  dailySalaryCents: Math.round(Number(stfDailySalary || 0) * 100),
                  bankAccount: stfBank,
                  pinCode: stfPin,
                  patternCode: stfPattern,
                });
                setStfName('');
                setStfEmail('');
                setStfPhone('');
                setStfAadhar('');
                setStfAddress('');
                setStfEmergency('');
                setStfBank('');
                await loadAll();
                notify('Staff user saved to User Database!');
              } catch (err) {
                setStfError(err instanceof Error ? err.message : 'Failed to save staff');
              }
            }}
            className="card"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>🪪 Add Staff to User Database (with Aadhar &amp; Joining Details)</h2>
            {stfError && <div style={{ color: '#b12704', fontSize: 13, fontWeight: 600 }}>{stfError}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Name: *
                <input className="input" placeholder="Full Name" value={stfName} onChange={(e) => setStfName(e.target.value)} required />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                User Name: *
                <input className="input" type="text" placeholder="Username (e.g. ravi) or Email" value={stfEmail} onChange={(e) => setStfEmail(e.target.value)} required />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Password: *
                <input className="input" placeholder="Password" value={stfPassword} onChange={(e) => setStfPassword(e.target.value)} required />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Role:
                <select className="input" value={stfRole} onChange={(e) => setStfRole(e.target.value as StaffRole)}>
                  <option value="WAITER">WAITER</option>
                  <option value="CASHIER">CASHIER</option>
                  <option value="CHEF">CHEF</option>
                  <option value="MANAGER">MANAGER</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Address:
                <input className="input" placeholder="Residential Address" value={stfAddress} onChange={(e) => setStfAddress(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Phone:
                <input className="input" placeholder="Phone Number" value={stfPhone} onChange={(e) => setStfPhone(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Aadhar No (optional):
                <input className="input" placeholder="12 digits (optional)" value={stfAadhar} onChange={(e) => setStfAadhar(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Joining Date:
                <input className="input" type="date" value={stfJoiningDate} onChange={(e) => setStfJoiningDate(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Salary Type:
                <select className="input" value={stfSalaryType} onChange={(e) => setStfSalaryType(e.target.value as 'MONTHLY' | 'DAILY')}>
                  <option value="MONTHLY">Monthly Salary</option>
                  <option value="DAILY">Daily Wage (Per Day)</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Monthly Salary (₹):
                <input className="input" type="number" value={stfSalary} onChange={(e) => setStfSalary(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Daily Salary Rate (₹/day):
                <input className="input" type="number" value={stfDailySalary} onChange={(e) => setStfDailySalary(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Bank A/C or UPI:
                <input className="input" placeholder="Bank A/C or UPI ID" value={stfBank} onChange={(e) => setStfBank(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Emergency Contact:
                <input className="input" placeholder="Emergency Contact" value={stfEmergency} onChange={(e) => setStfEmergency(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Mobile PIN (4 digits):
                <input className="input" placeholder="1234" value={stfPin} onChange={(e) => setStfPin(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Mobile Pattern:
                <input className="input" placeholder="1-2-3-6" value={stfPattern} onChange={(e) => setStfPattern(e.target.value)} />
              </label>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>
              Save Staff to User Database
            </button>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>👥 User Database ({staffList.length} Staff)</h2>
            {staffList.map((s) => (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #eee',
                  paddingBottom: 10,
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800 }}>
                    {s.name} ({s.role}) {s.isActive === false ? '🚫 DISABLED' : ''}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    📧 {s.email} · 📱 {s.phone || '—'} · 🪪 Aadhar: <strong>{s.aadharNumber || '—'}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                    📅 Joined: {s.joiningDate || '—'} · 💰 Base Salary: <strong>{formatCurrency(s.baseSalaryCents || 0)}</strong> · 🏦 {s.bankAccount || '—'}
                  </div>
                  {s.address ? <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>🏠 {s.address}</div> : null}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      setEditingStaff(s);
                      setEditStaffPassword('');
                    }}
                    className="btn btn-primary"
                    style={{ fontSize: 12 }}
                  >
                    ✏️ Edit Profile / Password / Role
                  </button>
                  <button
                    onClick={async () => {
                      await api.updateStaff(s.id, { isActive: !(s.isActive ?? true) });
                      await loadAll();
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                  >
                    {s.isActive ?? true ? '✅ Active' : '🚫 Disabled'}
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteStaff(s.id);
                      await loadAll();
                      notify(`Removed ${s.name}`);
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: 12, color: '#b12704' }}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>⏱️ Daily Staff Attendance &amp; Manual Punch In / Out</h2>
            <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
              Staff must punch in before accessing POS/KDS/Biller. Admin can also manually punch in or out for staff who do not log in themselves.
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                    <th style={{ padding: '8px 6px' }}>Staff Name &amp; Role</th>
                    <th style={{ padding: '8px 6px' }}>Shift Status</th>
                    <th style={{ padding: '8px 6px' }}>Days Worked (Month)</th>
                    <th style={{ padding: '8px 6px' }}>Admin Manual Action</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceStatuses.map((st) => (
                    <tr key={st.staffId} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                        {st.staffName} <span style={{ color: 'var(--amz-muted)', fontWeight: 400 }}>({st.staffRole})</span>
                      </td>
                      <td style={{ padding: '8px 6px' }}>
                        {st.isPunchedIn && st.activeShift ? (
                          <span style={{ color: '#007600', fontWeight: 700 }}>
                            🟢 Punched In ({new Date(st.activeShift.punchInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})
                            {st.activeShift.markedByAdmin ? ' · By Admin' : ''}
                          </span>
                        ) : (
                          <span style={{ color: '#64748b' }}>⚪ Not Punched In</span>
                        )}
                      </td>
                      <td style={{ padding: '8px 6px', fontWeight: 700 }}>{st.monthDaysWorked} day(s)</td>
                      <td style={{ padding: '8px 6px' }}>
                        {st.isPunchedIn ? (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: 12, padding: '4px 10px', color: '#b12704' }}
                            onClick={async () => {
                              await api.manualStaffPunch({ staffId: st.staffId, action: 'OUT', notes: 'Manual punch-out by Admin' });
                              await loadAll();
                              notify(`🔴 Punched out ${st.staffName}`);
                            }}
                          >
                            🔴 Manual Punch Out
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ fontSize: 12, padding: '4px 10px' }}
                            onClick={async () => {
                              await api.manualStaffPunch({ staffId: st.staffId, action: 'IN', notes: 'Manual punch-in by Admin' });
                              await loadAll();
                              notify(`🟢 Punched in ${st.staffName}`);
                            }}
                          >
                            🟢 Manual Punch In
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📊 Staff Salary, Advance &amp; Pending Accounts Summary</h2>
            {staffSummaries.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No staff summary available yet.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                      <th style={{ padding: '8px 6px' }}>Staff Name &amp; Role</th>
                      <th style={{ padding: '8px 6px' }}>Salary Plan</th>
                      <th style={{ padding: '8px 6px' }}>Total Earned</th>
                      <th style={{ padding: '8px 6px' }}>Advances Taken</th>
                      <th style={{ padding: '8px 6px' }}>Paid Slips</th>
                      <th style={{ padding: '8px 6px' }}>Pending Slips</th>
                      <th style={{ padding: '8px 6px' }}>Net Balance Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffSummaries.map((sum) => (
                      <tr key={sum.staffId} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                          {sum.staffName} <span style={{ color: 'var(--amz-muted)', fontWeight: 500 }}>({sum.staffRole})</span>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          {sum.salaryType === 'DAILY'
                            ? `${formatCurrency(sum.dailySalaryCents)} / day`
                            : `${formatCurrency(sum.baseSalaryCents)} / mo`}
                        </td>
                        <td style={{ padding: '8px 6px' }}>{formatCurrency(sum.totalEarnedCents)}</td>
                        <td style={{ padding: '8px 6px', color: '#9a3412', fontWeight: 700 }}>
                          {formatCurrency(sum.totalAdvanceCents)}
                        </td>
                        <td style={{ padding: '8px 6px', color: '#007600' }}>{formatCurrency(sum.totalPaidCents)}</td>
                        <td style={{ padding: '8px 6px' }}>{formatCurrency(sum.pendingPayCents)}</td>
                        <td style={{ padding: '8px 6px', fontWeight: 800, color: sum.netBalanceDueCents > 0 ? '#b12704' : '#007600' }}>
                          {formatCurrency(sum.netBalanceDueCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = Math.round(Number(advAmount || 0) * 100);
              if (!advStaffId || amt <= 0) return;
              await api.createStaffAdvance({
                staffId: advStaffId,
                amountCents: amt,
                paymentMode: advMode,
                givenAt: advDate,
                notes: advNotes,
              });
              setAdvAmount('');
              setAdvNotes('');
              await loadAll();
              notify('Staff advance payment recorded!');
            }}
            className="card"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>💵 Record Staff Advance Payment</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Staff Member
                <select className="input" value={advStaffId} onChange={(e) => setAdvStaffId(e.target.value)}>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Advance Amount (₹)
                <input className="input" type="number" min="1" placeholder="e.g. 1000" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} required />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Payment Mode
                <select className="input" value={advMode} onChange={(e) => setAdvMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank Transfer</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Date Given
                <input className="input" type="date" value={advDate} onChange={(e) => setAdvDate(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Notes / Reason
                <input className="input" placeholder="e.g. Mid-month advance" value={advNotes} onChange={(e) => setAdvNotes(e.target.value)} />
              </label>
            </div>
            <button type="submit" className="btn btn-secondary" style={{ width: 'fit-content' }}>
              + Save Advance Payment
            </button>
            {staffAdvances.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                <strong style={{ fontSize: 13 }}>Recent Advances ({staffAdvances.length})</strong>
                {staffAdvances.slice(0, 8).map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '5px 8px', background: '#f7fafa', borderRadius: 6 }}>
                    <span>
                      <strong>{a.staffName}</strong> · {a.givenAt} · {formatCurrency(a.amountCents)} ({a.paymentMode}) {a.notes ? `· ${a.notes}` : ''}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 11, color: '#b12704', padding: '2px 8px' }}
                      onClick={async () => {
                        await api.deleteStaffAdvance(a.id);
                        await loadAll();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!payStaffId) return;
              try {
                const res = await api.createPayroll({
                  staffId: payStaffId,
                  payMonth,
                  fromDate: payFromDate,
                  toDate: payToDate,
                  attendanceOnly: payAttendanceOnly,
                  daysWorked: payAttendanceOnly ? undefined : Number(payDays || 30),
                  bonusCents: Math.round(Number(payBonus || 0) * 100),
                  deductionsCents: Math.round(Number(payDeduct || 0) * 100),
                  paymentMode: payMode,
                  notes: payNotes,
                });
                setPayBonus('0');
                setPayDeduct('0');
                setPayNotes('');
                await loadAll();
                const cnt = res.generatedCount ?? (res.record ? 1 : 0);
                const skipped = res.skippedZeroPresent?.length || 0;
                notify(
                  `✅ Generated ${cnt} payroll slip(s)!${skipped > 0 ? ` (Skipped ${skipped} staff with 0 present days)` : ''}`
                );
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Unable to generate payroll');
              }
            }}
            className="card"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>💸 Generate Staff Payroll (Present Days &amp; Date Range)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Staff Member
                <select className="input" value={payStaffId} onChange={(e) => setPayStaffId(e.target.value)}>
                  <option value="__ALL__">👥 All Active Staff (Present Only)</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.salaryType === 'DAILY' ? `${formatCurrency(s.dailySalaryCents || 0)}/day` : `${formatCurrency(s.baseSalaryCents || 0)}/mo`})
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Salary Month
                <input
                  className="input"
                  type="month"
                  value={payMonth}
                  onChange={(e) => {
                    const ym = e.target.value;
                    setPayMonth(ym);
                    if (ym && ym.includes('-')) {
                      const [y, m] = ym.split('-').map(Number);
                      const lastDay = new Date(y, m, 0).getDate() || 30;
                      setPayFromDate(`${ym}-01`);
                      setPayToDate(`${ym}-${String(lastDay).padStart(2, '0')}`);
                      setPayDays(String(lastDay));
                    }
                  }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                From Date
                <input className="input" type="date" value={payFromDate} onChange={(e) => setPayFromDate(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                To Date
                <input className="input" type="date" value={payToDate} onChange={(e) => setPayToDate(e.target.value)} />
              </label>
              {!payAttendanceOnly && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Manual Days Worked
                  <input className="input" type="number" min="0" max="31" placeholder="Days Worked" value={payDays} onChange={(e) => setPayDays(e.target.value)} />
                </label>
              )}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Bonus / Overtime (₹)
                <input className="input" type="number" min="0" placeholder="Bonus (₹)" value={payBonus} onChange={(e) => setPayBonus(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Advance / Deductions (₹)
                <input className="input" type="number" min="0" placeholder="Deductions (₹)" value={payDeduct} onChange={(e) => setPayDeduct(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Payment Mode
                <select className="input" value={payMode} onChange={(e) => setPayMode(e.target.value as 'UPI' | 'BANK' | 'CASH')}>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CASH">Cash</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Remarks / Notes
                <input className="input" placeholder="Notes (optional)" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
              </label>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={payAttendanceOnly}
                onChange={(e) => setPayAttendanceOnly(e.target.checked)}
              />
              Generate salary ONLY for Present days in selected From–To date range (skips staff with 0 present days)
            </label>
            <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>
              Generate Salary Record
            </button>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📄 Staff Payroll Ledger ({payrollList.length})</h2>
            {payrollList.length === 0 ? (
              <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No payroll records generated yet.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                      <th style={{ padding: '8px 6px' }}>Staff</th>
                      <th style={{ padding: '8px 6px' }}>Month</th>
                      <th style={{ padding: '8px 6px' }}>Days</th>
                      <th style={{ padding: '8px 6px' }}>Base / Earned</th>
                      <th style={{ padding: '8px 6px' }}>Bonus</th>
                      <th style={{ padding: '8px 6px' }}>Deduct</th>
                      <th style={{ padding: '8px 6px' }}>Net Pay</th>
                      <th style={{ padding: '8px 6px' }}>Mode</th>
                      <th style={{ padding: '8px 6px' }}>Status</th>
                      <th style={{ padding: '8px 6px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollList.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                          {p.staffName} <span style={{ color: 'var(--amz-muted)', fontWeight: 400 }}>({p.staffRole})</span>
                        </td>
                        <td style={{ padding: '8px 6px' }}>{p.payMonth}</td>
                        <td style={{ padding: '8px 6px' }}>{p.daysWorked}</td>
                        <td style={{ padding: '8px 6px' }}>{formatCurrency(p.baseSalaryCents)}</td>
                        <td style={{ padding: '8px 6px', color: '#007600' }}>+{formatCurrency(p.bonusCents)}</td>
                        <td style={{ padding: '8px 6px', color: '#b12704' }}>-{formatCurrency(p.deductionsCents)}</td>
                        <td style={{ padding: '8px 6px', fontWeight: 800 }}>{formatCurrency(p.netPayCents)}</td>
                        <td style={{ padding: '8px 6px' }}>{p.paymentMode}</td>
                        <td style={{ padding: '8px 6px' }}>
                          {p.status === 'PAID' ? (
                            <span style={{ color: '#007600', fontWeight: 700 }}>✅ PAID</span>
                          ) : (
                            <span style={{ color: '#9a3412', fontWeight: 700 }}>⏳ PENDING</span>
                          )}
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          {p.status !== 'PAID' && (
                            <button
                              onClick={async () => {
                                await api.markPayrollPaid(p.id);
                                await loadAll();
                                notify(`Marked ${p.staffName} salary as PAID`);
                              }}
                              className="btn btn-primary"
                              style={{ fontSize: 12, padding: '4px 10px' }}
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'mobile' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📱 Staff Mobile App — Scan QR &amp; Launch</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--amz-muted)' }}>
              Share this QR code or link with waiters and kitchen staff so they can open the Mobile POS on their phone.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 240 }}
                value={mobileShareUrl}
                onChange={(e) => setMobileShareUrl(e.target.value)}
                placeholder="https://bistropos-mobile.onrender.com or APK link"
              />
              <a
                href={mobileShareUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
              >
                🚀 Open Mobile App
              </a>
            </div>
            {mobileShareUrl.trim() && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', paddingTop: 6 }}>
                <img
                  alt="Mobile App QR"
                  width={160}
                  height={160}
                  style={{ borderRadius: 10, border: '1px solid var(--amz-border)', background: '#fff', padding: 6 }}
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(mobileShareUrl.trim())}`}
                />
                <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong>Scan with Phone Camera</strong>
                  <span style={{ color: 'var(--amz-muted)' }}>URL: {mobileShareUrl}</span>
                  <span style={{ color: 'var(--amz-muted)' }}>Default Staff Lock PIN: <strong>1234</strong> · Pattern: <strong>1-2-3-6</strong></span>
                </div>
              </div>
            )}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📦 Direct Android APK Download (`@amazon-model/mobile`)</h2>
            <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
              Download and install the standalone Android APK (<code>com.bistropos.mobile</code>) connected to <code>{apiBase}</code>.
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <a
                href="https://github.com/ezhilkpm/ProBill/releases/latest/download/bistropos.apk"
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
              >
                ⬇️ Download Direct APK (bistropos.apk)
              </a>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  const res = await api.getApkBuildStatus().catch(() => null);
                  if (res) setApkBuild(res.build);
                  notify('🔄 Refreshed APK build status');
                }}
              >
                🔄 Refresh Build Status
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  setMobileShareUrl('https://github.com/ezhilkpm/ProBill/releases/latest/download/bistropos.apk')
                }
              >
                📱 Show APK Download QR Above
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
              Built automatically by GitHub Actions (<code>.github/workflows/build-apk.yml</code>) on every mobile update.
            </div>
            {apkBuild && (
              <div style={{ background: '#f7fafa', border: '1px solid var(--amz-border)', borderRadius: 8, padding: 10, fontSize: 12 }}>
                <strong>Latest APK Build (#{apkBuild.runId} · {apkBuild.headSha}):</strong>{' '}
                <span style={{ fontWeight: 700, color: apkBuild.conclusion === 'success' ? '#007600' : '#b76e00' }}>
                  {apkBuild.status} {apkBuild.conclusion ? `(${apkBuild.conclusion})` : ''}
                </span>{' '}
                · <a href={apkBuild.htmlUrl} target="_blank" rel="noreferrer" style={{ color: '#007185', fontWeight: 700 }}>View Build Log →</a>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                type="password"
                style={{ flex: 1, minWidth: 220 }}
                placeholder="GitHub Token (optional if set on server) to trigger APK build"
                value={githubPat}
                onChange={(e) => setGithubPat(e.target.value)}
              />
              <button
                type="button"
                disabled={systemBusy}
                className="btn btn-primary"
                onClick={async () => {
                  setSystemBusy(true);
                  try {
                    const res = await api.triggerApkBuild(githubPat.trim() || undefined);
                    notify(res.message);
                    const st = await api.getApkBuildStatus().catch(() => null);
                    if (st) setApkBuild(st.build);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Unable to trigger APK build');
                  } finally {
                    setSystemBusy(false);
                  }
                }}
              >
                {systemBusy ? '⏳ Triggering...' : '🔨 Build Update APK Now'}
              </button>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>🖥️ Create &amp; Download Desktop Client App (Windows / Ubuntu / macOS)</h2>
              <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                Build a standalone desktop application pre-synced to this Main Server (opens as its own app window without browser tabs/address bar).
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Target Desktop OS
                <select className="input" value={desktopOs} onChange={(e) => setDesktopOs(e.target.value as 'WINDOWS' | 'UBUNTU' | 'MACOS' | 'CONFIG_JSON')}>
                  <option value="WINDOWS">🪟 Windows Desktop App (.bat Standalone)</option>
                  <option value="UBUNTU">🐧 Ubuntu / Linux Desktop App (.sh Standalone)</option>
                  <option value="MACOS">🍎 macOS Desktop App (.command Standalone)</option>
                  <option value="CONFIG_JSON">⚙️ Electron Builder Config (server-config.json)</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Main Server Web URL (Auto-Synced)
                <input className="input" value={desktopWebUrl} onChange={(e) => setDesktopWebUrl(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                Main Server API URL (Auto-Synced)
                <input className="input" value={desktopApiUrl} onChange={(e) => setDesktopApiUrl(e.target.value)} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await api.buildDesktopSetupBundle({
                    os: desktopOs,
                    webUrl: desktopWebUrl,
                    apiUrl: desktopApiUrl,
                    restaurantName: config?.billSettings?.restaurantName || 'BistroPOS',
                  });
                  const blob = new Blob([res.content], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = res.filename;
                  a.click();
                  URL.revokeObjectURL(url);
                  setDesktopBuildInfo(`✅ Downloaded ${res.filename} — ${res.instructions}`);
                  notify(`✅ Created & downloaded ${res.filename}`);
                }}
              >
                🔨 Create &amp; Download Client Application
              </button>
            </div>
            {desktopBuildInfo && (
              <div style={{ padding: 10, borderRadius: 8, background: '#ecfdf5', color: '#065f46', fontSize: 12, fontWeight: 700 }}>
                {desktopBuildInfo}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tv' && <TvAdsManager />}

      {tab === 'vendors' && <VendorsManager />}

      {tab === 'simulation' && <LiveSimulationPanel onUpdated={loadAll} />}

      {tab === 'backup' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>🩺 System Self-Diagnosis &amp; Auto-Heal</h2>
                <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                  Validates SQLite integrity, schema, workspace scripts, table sync, and backups; auto-fixes safe issues without risking live data.
                </div>
              </div>
              <button
                type="button"
                disabled={systemBusy}
                className="btn btn-primary"
                onClick={async () => {
                  setSystemBusy(true);
                  try {
                    const res = await api.runSystemDiagnosis(true);
                    setDiagReport(res.report);
                    await loadAll();
                    notify(res.report.summary);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Diagnosis failed');
                  } finally {
                    setSystemBusy(false);
                  }
                }}
              >
                {systemBusy ? '⏳ Running Diagnosis...' : '🔍 Run Self-Diagnosis & Auto-Fix'}
              </button>
            </div>

            {diagReport && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    fontWeight: 800,
                    fontSize: 13,
                    background:
                      diagReport.overallStatus === 'HEALTHY'
                        ? '#dcfce7'
                        : diagReport.overallStatus === 'FIXED'
                          ? '#fef9c3'
                          : '#fee2e2',
                    color:
                      diagReport.overallStatus === 'HEALTHY'
                        ? '#166534'
                        : diagReport.overallStatus === 'FIXED'
                          ? '#854d0e'
                          : '#991b1b',
                  }}
                >
                  {diagReport.overallStatus}: {diagReport.summary}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 }}>
                  {diagReport.checks.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        border: '1px solid var(--amz-border)',
                        borderRadius: 8,
                        padding: 10,
                        background: '#f7fafa',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>{c.name}</span>
                        <span
                          style={{
                            color: c.status === 'OK' ? '#166534' : c.status === 'FIXED' ? '#a16207' : '#b12704',
                          }}
                        >
                          {c.status === 'OK' ? '✅ OK' : c.status === 'FIXED' ? '🛠️ AUTO-FIXED' : '❌ ERROR'}
                        </span>
                      </div>
                      <div style={{ color: 'var(--amz-muted)', marginTop: 4 }}>{c.details}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {backupSettings && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>⏰ Auto-Backup Schedule Settings</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={backupSettings.autoBackupEnabled}
                    onChange={(e) =>
                      setBackupSettings({ ...backupSettings, autoBackupEnabled: e.target.checked })
                    }
                  />
                  Enable Automatic Backups
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Full Code + DB Backup Interval (Hours)
                  <input
                    className="input"
                    type="number"
                    min="1"
                    value={backupSettings.fullBackupIntervalHours}
                    onChange={(e) =>
                      setBackupSettings({
                        ...backupSettings,
                        fullBackupIntervalHours: Math.max(1, Number(e.target.value || 12)),
                      })
                    }
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Database Backup Interval (Hours)
                  <input
                    className="input"
                    type="number"
                    min="1"
                    value={backupSettings.dbBackupIntervalHours}
                    onChange={(e) =>
                      setBackupSettings({
                        ...backupSettings,
                        dbBackupIntervalHours: Math.max(1, Number(e.target.value || 4)),
                      })
                    }
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Keep Latest Backups (Count)
                  <input
                    className="input"
                    type="number"
                    min="3"
                    value={backupSettings.retentionCount}
                    onChange={(e) =>
                      setBackupSettings({
                        ...backupSettings,
                        retentionCount: Math.max(3, Number(e.target.value || 15)),
                      })
                    }
                  />
                </label>
              </div>
              <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                Last Full Backup: <strong>{backupSettings.lastFullBackupAt ? new Date(backupSettings.lastFullBackupAt).toLocaleString() : 'Not yet run'}</strong> · Last DB Backup:{' '}
                <strong>{backupSettings.lastDbBackupAt ? new Date(backupSettings.lastDbBackupAt).toLocaleString() : 'Not yet run'}</strong>
              </div>
              <div>
                <button
                  type="button"
                  disabled={systemBusy}
                  className="btn btn-primary"
                  onClick={async () => {
                    setSystemBusy(true);
                    try {
                      const res = await api.updateBackupSettings(backupSettings);
                      setBackupSettings(res.settings);
                      notify('Auto-backup schedule saved!');
                    } finally {
                      setSystemBusy(false);
                    }
                  }}
                >
                  💾 Save Backup Schedule
                </button>
              </div>
            </div>
          )}

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>💾 Backups &amp; Safe Pre-Validated Restore ({backups.length})</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={systemBusy}
                  className="btn btn-primary"
                  onClick={async () => {
                    setSystemBusy(true);
                    try {
                      await api.createBackup('FULL');
                      await loadAll();
                      notify('Full Code + Database + Settings backup created!');
                    } finally {
                      setSystemBusy(false);
                    }
                  }}
                >
                  📦 Create Full Backup Now
                </button>
                <button
                  type="button"
                  disabled={systemBusy}
                  className="btn btn-secondary"
                  onClick={async () => {
                    setSystemBusy(true);
                    try {
                      await api.createBackup('DB');
                      await loadAll();
                      notify('Database snapshot backup created!');
                    } finally {
                      setSystemBusy(false);
                    }
                  }}
                >
                  🗄️ Create DB Backup Now
                </button>
              </div>
            </div>

            {backups.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>
                No backups created yet. Click <strong>Create Full Backup Now</strong> or <strong>Create DB Backup Now</strong> above.
              </div>
            ) : (
              backups.map((b) => (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    borderBottom: '1px solid #eee',
                    paddingBottom: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {b.type === 'FULL' ? '📦 FULL' : '🗄️ DB'} · {b.fileName}{' '}
                      <span style={{ fontSize: 11, color: b.integrityOk ? '#007600' : '#b12704' }}>
                        [{b.trigger} · {b.integrityOk ? 'VERIFIED OK' : 'CHECK'}]
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                      {(b.sizeBytes / 1024).toFixed(1)} KB · {new Date(b.createdAt).toLocaleString()} · {b.summary}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <a
                      href={api.getBackupDownloadUrl(b.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary"
                      style={{ fontSize: 12 }}
                    >
                      ⬇️ Download
                    </a>
                    <button
                      type="button"
                      disabled={systemBusy}
                      className="btn btn-primary"
                      style={{ fontSize: 12 }}
                      onClick={async () => {
                        if (
                          !confirm(
                            `Safely restore from "${b.fileName}"?\n\nThe system will validate SQLite integrity & tables first and take an automatic PRE_RESTORE safety backup of your live database before restoring.`
                          )
                        ) {
                          return;
                        }
                        setSystemBusy(true);
                        try {
                          const res = await api.restoreBackup(b.id);
                          await loadAll();
                          notify(res.summary);
                        } catch (err) {
                          notify(err instanceof Error ? `Restore aborted safely: ${err.message}` : 'Restore failed');
                        } finally {
                          setSystemBusy(false);
                        }
                      }}
                    >
                      ♻️ Safe Restore
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 12, color: '#b12704' }}
                      onClick={async () => {
                        await api.deleteBackup(b.id);
                        await loadAll();
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>📊 Live Staff Work Efficiency &amp; Daily Earnings</h2>
                <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
                  Auto-updates every 4 seconds · Tracks attendance, customers attended, daily earnings, and efficiency.
                </div>
              </div>
              <button onClick={() => void loadAll()} className="btn btn-secondary" style={{ fontSize: 12 }}>
                🔄 Refresh Live
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--amz-border)', textAlign: 'left' }}>
                    <th style={{ padding: 8 }}>Staff</th>
                    <th style={{ padding: 8 }}>Role</th>
                    <th style={{ padding: 8 }}>Status</th>
                    <th style={{ padding: 8 }}>Customers Today</th>
                    <th style={{ padding: 8 }}>Earned Today</th>
                    <th style={{ padding: 8 }}>All-Time Orders</th>
                    <th style={{ padding: 8 }}>All-Time Earned</th>
                    <th style={{ padding: 8 }}>Avg Bill</th>
                    <th style={{ padding: 8 }}>Efficiency</th>
                    <th style={{ padding: 8 }}>Last Login / Logout</th>
                  </tr>
                </thead>
                <tbody>
                  {efficiencyMetrics.map((m) => (
                    <tr key={m.staffId} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: 8, fontWeight: 700 }}>
                        {m.name}
                        <div style={{ fontSize: 11, color: 'var(--amz-muted)', fontWeight: 400 }}>{m.username}</div>
                      </td>
                      <td style={{ padding: 8 }}>{m.role}</td>
                      <td style={{ padding: 8, fontWeight: 700, color: m.isOnline ? '#007600' : '#565959' }}>
                        {m.isOnline ? '🟢 ONLINE' : '⚪ OFFLINE'}
                      </td>
                      <td style={{ padding: 8, fontWeight: 700 }}>{m.customersToday}</td>
                      <td style={{ padding: 8, fontWeight: 800, color: '#007600' }}>{formatCurrency(m.revenueTodayCents)}</td>
                      <td style={{ padding: 8 }}>{m.ordersTotal}</td>
                      <td style={{ padding: 8, fontWeight: 700 }}>{formatCurrency(m.revenueTotalCents)}</td>
                      <td style={{ padding: 8 }}>{formatCurrency(m.avgOrderValueCents)}</td>
                      <td style={{ padding: 8 }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 12,
                            fontWeight: 800,
                            fontSize: 12,
                            background: m.efficiencyScore >= 60 ? '#dcfce7' : m.efficiencyScore >= 25 ? '#fef3c7' : '#f1f5f9',
                            color: m.efficiencyScore >= 60 ? '#166534' : m.efficiencyScore >= 25 ? '#92400e' : '#475569',
                          }}
                        >
                          {m.efficiencyScore}%
                        </span>
                      </td>
                      <td style={{ padding: 8, fontSize: 11, color: 'var(--amz-muted)' }}>
                        <div>In: {m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleString() : '—'}</div>
                        <div>Out: {m.lastLogoutAt ? new Date(m.lastLogoutAt).toLocaleString() : '—'}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>🕒 Permanent Login &amp; Logout Activity Logs ({activityLogs.length})</h2>
              <select
                className="input"
                style={{ width: 220 }}
                value={logStaffFilter}
                onChange={(e) => setLogStaffFilter(e.target.value)}
              >
                <option value="">All Staff Members</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>

            {activityLogs.length === 0 ? (
              <div style={{ color: 'var(--amz-muted)', fontSize: 13 }}>No login/logout activity recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
                {activityLogs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderBottom: '1px solid #eee',
                      paddingBottom: 6,
                      fontSize: 13,
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <strong>{log.staffName}</strong> ({log.staffRole}) ·{' '}
                      <span
                        style={{
                          fontWeight: 800,
                          color: log.action === 'LOGOUT' ? '#b12704' : '#007600',
                        }}
                      >
                        {log.action}
                      </span>{' '}
                      · <span style={{ fontSize: 11, color: 'var(--amz-muted)' }}>{log.source}</span>
                      {log.details ? <span style={{ fontSize: 12, color: 'var(--amz-muted)' }}> — {log.details}</span> : null}
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {editingStaff && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 60,
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.updateStaff(editingStaff.id, {
                name: editingStaff.name,
                email: editingStaff.email,
                role: editingStaff.role,
                phone: editingStaff.phone || '',
                aadharNumber: editingStaff.aadharNumber || '',
                address: editingStaff.address || '',
                emergencyContact: editingStaff.emergencyContact || '',
                joiningDate: editingStaff.joiningDate || '',
                baseSalaryCents: editingStaff.baseSalaryCents || 0,
                salaryType: editingStaff.salaryType || 'MONTHLY',
                dailySalaryCents: editingStaff.dailySalaryCents || 0,
                bankAccount: editingStaff.bankAccount || '',
                pinCode: editingStaff.pinCode || '1234',
                patternCode: editingStaff.patternCode || '1-2-3-6',
                isActive: editingStaff.isActive ?? true,
                ...(editStaffPassword.trim() ? { password: editStaffPassword.trim() } : {}),
              });
              setEditingStaff(null);
              setEditStaffPassword('');
              await loadAll();
              notify(`Updated full profile for ${editingStaff.name}`);
            }}
            className="card"
            style={{ width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>✏️ Edit Staff Profile, Role &amp; Reset Password</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Full Name
                <input className="input" value={editingStaff.name} onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })} required />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Username / Email
                <input className="input" type="text" value={editingStaff.email} onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })} required />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Role (Admin Assigned)
                <select className="input" value={editingStaff.role} onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value as StaffRole })}>
                  <option value="WAITER">WAITER</option>
                  <option value="CASHIER">CASHIER</option>
                  <option value="CHEF">CHEF</option>
                  <option value="MANAGER">MANAGER</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Reset Password (leave blank to keep)
                <input className="input" type="text" placeholder="Enter new password..." value={editStaffPassword} onChange={(e) => setEditStaffPassword(e.target.value)} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Mobile PIN (4 digits)
                <input className="input" value={editingStaff.pinCode || '1234'} onChange={(e) => setEditingStaff({ ...editingStaff, pinCode: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Mobile Pattern (e.g. 1-2-3-6)
                <input className="input" value={editingStaff.patternCode || '1-2-3-6'} onChange={(e) => setEditingStaff({ ...editingStaff, patternCode: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Phone
                <input className="input" value={editingStaff.phone || ''} onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Aadhar Number
                <input className="input" value={editingStaff.aadharNumber || ''} onChange={(e) => setEditingStaff({ ...editingStaff, aadharNumber: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Salary Type
                <select
                  className="input"
                  value={editingStaff.salaryType || 'MONTHLY'}
                  onChange={(e) => setEditingStaff({ ...editingStaff, salaryType: e.target.value as 'MONTHLY' | 'DAILY' })}
                >
                  <option value="MONTHLY">Monthly Salary</option>
                  <option value="DAILY">Daily Wage (Per Day)</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Monthly Salary (₹)
                <input
                  className="input"
                  type="number"
                  value={String((editingStaff.baseSalaryCents || 0) / 100)}
                  onChange={(e) => setEditingStaff({ ...editingStaff, baseSalaryCents: Math.round(Number(e.target.value || 0) * 100) })}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Daily Salary Rate (₹/day)
                <input
                  className="input"
                  type="number"
                  value={String((editingStaff.dailySalaryCents || 0) / 100)}
                  onChange={(e) => setEditingStaff({ ...editingStaff, dailySalaryCents: Math.round(Number(e.target.value || 0) * 100) })}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Joining Date
                <input className="input" type="date" value={editingStaff.joiningDate || ''} onChange={(e) => setEditingStaff({ ...editingStaff, joiningDate: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Bank Account / UPI
                <input className="input" value={editingStaff.bankAccount || ''} onChange={(e) => setEditingStaff({ ...editingStaff, bankAccount: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Emergency Contact
                <input className="input" value={editingStaff.emergencyContact || ''} onChange={(e) => setEditingStaff({ ...editingStaff, emergencyContact: e.target.value })} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700, gridColumn: '1 / -1' }}>
                Address
                <input className="input" value={editingStaff.address || ''} onChange={(e) => setEditingStaff({ ...editingStaff, address: e.target.value })} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingStaff(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
        </main>
      </div>
    </div>
  );
}
