export type StaffRole = 'WAITER' | 'CASHIER' | 'CHEF' | 'MANAGER';

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  phone?: string;
  aadharNumber?: string;
  address?: string;
  emergencyContact?: string;
  joiningDate?: string;
  baseSalaryCents?: number;
  salaryType?: 'MONTHLY' | 'DAILY';
  dailySalaryCents?: number;
  bankAccount?: string;
  isActive?: boolean;
  pinCode?: string;
  patternCode?: string;
  createdAt: string;
}

export interface StaffAdvanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  amountCents: number;
  paymentMode: 'BANK' | 'UPI' | 'CASH';
  notes: string;
  givenAt: string;
  createdAt: string;
}

export interface StaffAccountSummary {
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  salaryType: 'MONTHLY' | 'DAILY';
  baseSalaryCents: number;
  dailySalaryCents: number;
  totalEarnedCents: number;
  totalAdvanceCents: number;
  totalPaidCents: number;
  pendingPayCents: number;
  netBalanceDueCents: number;
}

export interface GitSyncStatus {
  branch: string;
  commitHash: string;
  commitMessage: string;
  commitDate: string;
  remoteUrl: string;
  behindCount: number;
  canCheckRemote: boolean;
  message?: string;
}

export interface StaffPayrollRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  aadharNumber: string;
  payMonth: string;
  daysWorked: number;
  baseSalaryCents: number;
  bonusCents: number;
  deductionsCents: number;
  netPayCents: number;
  paymentMode: 'BANK' | 'UPI' | 'CASH';
  status: 'PENDING' | 'PAID';
  paidAt: string | null;
  notes: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: StaffUser;
}

export interface StaffActivityLog {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  action: 'LOGIN' | 'LOGOUT' | 'MOBILE_UNLOCK' | 'ORDER_CREATED' | 'KOT_SENT' | 'PAYMENT_SETTLED';
  source: 'WEB' | 'MOBILE';
  details: string;
  createdAt: string;
}

export interface StaffEfficiencyMetric {
  staffId: string;
  name: string;
  username: string;
  role: StaffRole;
  isActive: boolean;
  isOnline: boolean;
  lastLoginAt: string | null;
  lastLogoutAt: string | null;
  ordersToday: number;
  customersToday: number;
  revenueTodayCents: number;
  ordersTotal: number;
  revenueTotalCents: number;
  avgOrderValueCents: number;
  efficiencyScore: number;
}

export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'BILLED';

export interface DiningTable {
  id: string;
  tableNumber: string;
  zone: string;
  capacity: number;
  status: TableStatus;
  isActive: boolean;
  activeOrderId: string | null;
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName?: string;
  categorySlug?: string;
  name: string;
  nameTa?: string;
  kitchenStation?: string;
  description: string;
  imageUrl: string;
  priceCents: number;
  taxRateBps: number;
  isVeg: boolean;
  isAvailable: boolean;
  modifiers: string[];
}

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
export type BillStatus =
  | 'OPEN'
  | 'KOT_SENT'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'BILLED'
  | 'PAID'
  | 'CANCELLED';
export type KotStatus = 'NEW' | 'PREPARING' | 'READY' | 'SERVED';

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  itemName: string;
  itemNameTa?: string;
  kitchenStation?: string;
  unitPriceCents: number;
  taxRateBps: number;
  quantity: number;
  notes: string;
  kotSent: boolean;
  kotStatus: KotStatus;
  preparingAt?: string | null;
  servedAt?: string | null;
}

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'ONLINE';

export interface PaymentOption {
  id: string;
  method: PaymentMethod;
  label: string;
  icon: string;
  hint: string;
  isEnabled: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'PERCENT' | 'FLAT';
  value: number;
  isEnabled: boolean;
}

export type PrintLanguage = 'en' | 'ta' | 'bilingual';

export type PrinterMode = 'OS_BROWSER' | 'RAW_TCP' | 'WIFI_TCP' | 'OS_SPOOLER' | 'CLOUD_BRIDGE';

export interface PrintJobRecord {
  id: string;
  targetType: 'BILL' | 'KOT';
  orderId: string;
  printerMode: PrinterMode;
  printerIp: string;
  printerPort: number;
  printerName: string;
  payloadText: string;
  status: 'PENDING' | 'PRINTED' | 'FAILED';
  error: string;
  createdAt: string;
}

export interface BillSettings {
  restaurantName: string;
  invoiceTitle: string;
  addressLine: string;
  gstin: string;
  footerText: string;
  enableBillPrint: boolean;
  enableCoupons: boolean;
  enableCustomDiscount: boolean;
  serviceChargeBps: number;
  takeawayPackagingCents: number;
  defaultTaxRateBps: number;
  printLanguage: PrintLanguage;
  upiVpa: string;
  upiMerchantName: string;
  upiRequireRef: boolean;
  cardTerminalMode: 'STANDALONE' | 'INTEGRATED';
  cardRequireRef: boolean;
  phone: string;
  mapLocation: string;
  webLogoUrl: string;
  appLogoUrl: string;
  backgroundLogoUrl: string;
  setupCompleted: boolean;
  enableStaffAlertTone: boolean;
  enableStaffVibration: boolean;
  serviceMode: 'WAITER_COLLECT' | 'SERVER_ASSISTANCE';
  printerMode?: PrinterMode;
  printerIp?: string;
  printerPort?: number;
  printerName?: string;
  printerAutoCut?: boolean;
  printerCashDrawer?: boolean;
  printerPaperWidthMm?: 80 | 58;
  stockMinDays?: number;
  stockMaxDays?: number;
}

export interface KitchenStation {
  id: string;
  name: string;
  printerName: string;
  printerIp?: string;
  printerPort?: number;
  prepTargetMinutes: number;
  isActive: boolean;
  sortOrder: number;
}

export interface PrinterProfile {
  id: string;
  name: string;
  mode: PrinterMode;
  ip: string;
  port: number;
  osPrinterName: string;
  paperWidthMm: 80 | 58;
  autoCut: boolean;
  cashDrawer: boolean;
  assignedRoles: string[];
  assignedUserIds: string[];
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface AdminConfig {
  paymentOptions: PaymentOption[];
  coupons: Coupon[];
  billSettings: BillSettings;
  kitchens: KitchenStation[];
  printers?: PrinterProfile[];
}

export interface Payment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amountCents: number;
  reference: string;
  createdAt: string;
}

export interface SeatAllocation {
  tableId: string;
  tableNumber: string;
  seats: number;
}

export interface RestaurantOrder {
  id: string;
  billNumber: string;
  tokenNumber: string | null;
  tableId: string | null;
  tableNumber: string | null;
  orderType: OrderType;
  status: BillStatus;
  subtotalCents: number;
  taxCents: number;
  serviceChargeCents: number;
  packagingChargeCents: number;
  discountCents: number;
  couponCode: string | null;
  totalCents: number;
  customerName: string | null;
  guestCount?: number;
  seatAllocations?: SeatAllocation[];
  customerPhone: string | null;
  customerGstin: string | null;
  cancelReason: string | null;
  staffId: string | null;
  staffName: string | null;
  idempotencyKey: string | null;
  createdAt: string;
  kotSentAt: string | null;
  preparingAt: string | null;
  servedAt: string | null;
  billedAt: string | null;
  paidAt: string | null;
  deliveredAt?: string | null;
  upiAlertAt?: string | null;
  items: OrderItem[];
  payments: Payment[];
}

export interface DishSaleSummary {
  itemName: string;
  quantity: number;
  revenueCents: number;
  sharePercent: number;
}

export interface StaffPerformanceSummary {
  staffId: string;
  staffName: string;
  staffRole: StaffRole | 'COUNTER';
  billsCount: number;
  dishesCount: number;
  revenueCents: number;
  avgBillCents: number;
}

export interface DailyExpenseRecord {
  id: string;
  title: string;
  category: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  notes: string;
  expenseDate: string;
  createdBy: string;
  createdAt: string;
}

export interface DailyTrendPoint {
  date: string;
  billsCount: number;
  dishesCount: number;
  incomeCents: number;
  spendCents: number;
  netCents: number;
}

export interface DailyReport {
  date: string;
  fromDate: string;
  toDate: string;
  rangeLabel: string;
  paidBillsCount: number;
  openOrdersCount: number;
  totalDishesSold: number;
  grossSalesCents: number;
  taxCollectedCents: number;
  discountGivenCents: number;
  netRevenueCents: number;
  stockSpendCents: number;
  payrollSpendCents: number;
  loggedExpensesCents: number;
  totalSpendCents: number;
  netProfitCents: number;
  byPaymentMethod: Record<PaymentMethod, number>;
  byOrderType: Record<OrderType, { billsCount: number; revenueCents: number }>;
  topSellingDish: DishSaleSummary | null;
  topItems: Array<{ itemName: string; quantity: number; revenueCents: number }>;
  dishSales: DishSaleSummary[];
  topStaff: StaffPerformanceSummary | null;
  staffPerformance: StaffPerformanceSummary[];
  expenses: DailyExpenseRecord[];
  dailyTrend: DailyTrendPoint[];
}

export interface StockIngredient {
  id: string;
  name: string;
  unit: string;
  currentQty: number;
  minStockQty: number;
  costPerUnitCents: number;
  isLowStock: boolean;
  dailyUsageQty?: number;
  dailyUsageOverride?: number;
  autoMinQty?: number;
  autoMaxQty?: number;
  recommendedRestockQty?: number;
  preferredVendorId?: string;
  preferredVendorName?: string;
  preferredVendorPhone?: string;
}

export interface VendorRestockGroup {
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  items: Array<{
    ingredientId: string;
    name: string;
    unit: string;
    currentQty: number;
    dailyUsageQty: number;
    autoMinQty: number;
    autoMaxQty: number;
    recommendedRestockQty: number;
    estimatedCostCents: number;
  }>;
  totalEstimatedCostCents: number;
}

export interface PurchaseRecord {
  id: string;
  vendorId: string | null;
  vendorName: string;
  ingredientId: string | null;
  itemName: string;
  qty: number;
  unit: string;
  amountCents: number;
  paymentStatus: 'PAID' | 'BORROW' | 'PARTIAL';
  paidCents: number;
  balanceCents: number;
  paymentMode: 'CASH' | 'UPI' | 'BANK';
  purchaseDate: string;
  notes: string;
  createdAt: string;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  workDate: string;
  punchInAt: string;
  punchOutAt: string | null;
  markedByAdmin: boolean;
  notes: string;
  createdAt: string;
}

export type ClientPlatform = 'ANDROID' | 'WINDOWS' | 'UBUNTU' | 'MACOS' | 'WEB';

export interface ClientDeviceRecord {
  id: string;
  deviceName: string;
  platform: ClientPlatform;
  appVersion: string;
  versionCode: number;
  staffName: string;
  staffRole: string;
  ipAddress: string;
  lastError: string;
  isOutdated: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface ClientErrorLog {
  id: string;
  source: 'SERVER' | 'WEB' | 'MOBILE' | 'DESKTOP';
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  message: string;
  details: string;
  platform: string;
  appVersion: string;
  createdAt: string;
}

export interface DeveloperTelemetryReport {
  generatedAt: string;
  restaurantName: string;
  restaurantPhone: string;
  git: GitSyncStatus | null;
  latestMobileVersion: { version: string; versionCode: number };
  summary: {
    totalClients: number;
    androidClients: number;
    desktopClients: number;
    outdatedClients: number;
    criticalErrorsCount: number;
    totalOrders: number;
    activeStaff: number;
    lowStockCount: number;
    backupsCount: number;
  };
  devices: ClientDeviceRecord[];
  errors: ClientErrorLog[];
  diagnosis: DiagnosisReport;
}

export interface StockMovement {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  movementType: 'RESTOCK' | 'CONSUME' | 'ADJUST';
  qtyDelta: number;
  notes: string;
  createdAt: string;
}

export interface DishIngredient {
  id: string;
  menuItemId: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qtyPerPortion: number;
  currentStockQty: number;
}

export interface DailyMakePlanRow {
  menuItemId: string;
  menuItemName: string;
  categoryName: string;
  targetPortions: number;
  maxMakeablePortions: number;
  isAvailable: boolean;
  calculatedStatus: 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  ingredients: DishIngredient[];
}

export function formatCurrency(paise: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export type TableQueueStage =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'QUEUED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'BILLED';

export interface TableQueueDisplay {
  stage: TableQueueStage;
  label: string;
  breakdown?: string;
  bg: string;
  border: string;
  badgeBg: string;
  text: string;
}

export function getTableQueueDisplay(
  tableStatus: TableStatus,
  order?: RestaurantOrder | null
): TableQueueDisplay {
  if (tableStatus === 'AVAILABLE' && !order) {
    return {
      stage: 'AVAILABLE',
      label: 'AVAILABLE',
      bg: '#f0fdf4',
      border: '#86efac',
      badgeBg: '#dcfce7',
      text: '#15803d',
    };
  }
  if (tableStatus === 'BILLED' || order?.status === 'BILLED') {
    return {
      stage: 'BILLED',
      label: '🧾 AT BILLER',
      bg: '#f5f3ff',
      border: '#7c3aed',
      badgeBg: '#ede9fe',
      text: '#5b21b6',
    };
  }
  const kotItems = (order?.items || []).filter((i) => i.kotSent);
  if (kotItems.length === 0) {
    return {
      stage: 'OCCUPIED',
      label: '🪑 OCCUPIED · Ordering',
      bg: '#fefce8',
      border: '#eab308',
      badgeBg: '#fef08a',
      text: '#a16207',
    };
  }

  const newCount = kotItems.filter((i) => i.kotStatus === 'NEW').length;
  const prepCount = kotItems.filter((i) => i.kotStatus === 'PREPARING').length;
  const readyCount = kotItems.filter((i) => i.kotStatus === 'READY').length;
  const servedCount = kotItems.filter((i) => i.kotStatus === 'SERVED').length;
  const activeBuckets = [newCount, prepCount, readyCount, servedCount].filter((n) => n > 0).length;
  const breakdownParts: string[] = [];
  if (newCount > 0) breakdownParts.push(`⏳ ${newCount} Queue`);
  if (prepCount > 0) breakdownParts.push(`🔥 ${prepCount} Prep`);
  if (readyCount > 0) breakdownParts.push(`✅ ${readyCount} Ready`);
  if (servedCount > 0) breakdownParts.push(`🍽️ ${servedCount} Served`);
  const breakdown = activeBuckets > 1 ? breakdownParts.join(' · ') : undefined;

  if (prepCount > 0) {
    return {
      stage: 'PREPARING',
      label: '🔥 PREPARING',
      breakdown,
      bg: '#fff7ed',
      border: '#ea580c',
      badgeBg: '#ffedd5',
      text: '#c2410c',
    };
  }
  if (newCount > 0) {
    return {
      stage: 'QUEUED',
      label: '⏳ IN KITCHEN QUEUE',
      breakdown,
      bg: '#eff6ff',
      border: '#2563eb',
      badgeBg: '#dbeafe',
      text: '#1d4ed8',
    };
  }
  if (readyCount > 0) {
    return {
      stage: 'READY',
      label: '✅ READY TO SERVE',
      breakdown,
      bg: '#ecfdf5',
      border: '#10b981',
      badgeBg: '#d1fae5',
      text: '#047857',
    };
  }
  return {
    stage: 'SERVED',
    label: '🍽️ SERVED',
    breakdown,
    bg: '#f0fdfa',
    border: '#0d9488',
    badgeBg: '#ccfbf1',
    text: '#0f766e',
  };
}

export type BackupType = 'FULL' | 'DB';

export interface BackupRecord {
  id: string;
  type: BackupType;
  trigger: 'AUTO' | 'MANUAL' | 'PRE_RESTORE';
  fileName: string;
  sizeBytes: number;
  status: 'READY' | 'FAILED';
  integrityOk: boolean;
  summary: string;
  createdAt: string;
}

export interface BackupSettings {
  autoBackupEnabled: boolean;
  fullBackupIntervalHours: number;
  dbBackupIntervalHours: number;
  retentionCount: number;
  lastFullBackupAt: string | null;
  lastDbBackupAt: string | null;
}

export interface DiagnosisCheck {
  id: string;
  name: string;
  status: 'OK' | 'FIXED' | 'ERROR';
  details: string;
  autoFixed: boolean;
}

export interface DiagnosisReport {
  overallStatus: 'HEALTHY' | 'FIXED' | 'ERROR';
  checkedAt: string;
  checks: DiagnosisCheck[];
  summary: string;
}

export interface ApkBuildStatus {
  runId: number;
  status: string;
  conclusion: string | null;
  headSha: string;
  updatedAt: string;
  htmlUrl: string;
  apkUrl: string;
}

export type TvResolution = '2K' | '4K' | '8K';
export type TvMediaType = 'IMAGE' | 'VIDEO';

export interface TvDevice {
  id: string;
  name: string;
  ipAddress: string;
  resolution: TvResolution;
  slideIntervalSec: number;
  isActive: boolean;
  createdAt: string;
}

export interface TvAdItem {
  id: string;
  title: string;
  mediaType: TvMediaType;
  resolution: TvResolution;
  mediaUrl: string;
  prompt: string;
  source: 'UPLOAD' | 'GEMINI_AI';
  durationSec: number;
  deviceId: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface IdCardTemplate {
  id: string;
  name: string;
  bgGradient: string;
  accentColor: string;
  textColor: string;
  badgeLabel: string;
  layout: 'VERTICAL' | 'HORIZONTAL';
  isDefault: boolean;
}

export type VendorTxType = 'PURCHASE' | 'PAYMENT' | 'ADVANCE' | 'BORROW';

export interface VendorRecord {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  altPhone: string;
  email: string;
  address: string;
  gstin: string;
  category: string;
  paymentTerms: string;
  upiOrBank: string;
  notes: string;
  isActive: boolean;
  totalPurchasedCents: number;
  totalPaidCents: number;
  totalAdvanceCents: number;
  totalBorrowedCents: number;
  netBalanceCents: number; // positive = we owe vendor; negative = vendor holds our advance
  createdAt: string;
}

export interface VendorTransaction {
  id: string;
  vendorId: string;
  txType: VendorTxType;
  amountCents: number;
  paymentMethod: PaymentMethod;
  reference: string;
  notes: string;
  txDate: string;
  createdBy: string;
  createdAt: string;
}

export interface SubDishIngredient {
  id: string;
  subDishId: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  currentQty: number;
  qtyPerPortion: number;
}

export interface SubDish {
  id: string;
  name: string;
  unitLabel: string;
  defaultPriceCents: number;
  isActive: boolean;
  ingredients: SubDishIngredient[];
}

export interface MenuItemSubDishLink {
  id: string;
  menuItemId: string;
  subDishId: string;
  subDishName: string;
  unitLabel: string;
  qtyPerMain: number;
}

export interface PreOrderSubDishSelection {
  subDishId: string;
  name: string;
  quantity: number;
}

export interface PreOrderItem {
  id: string;
  preOrderId: string;
  menuItemId: string | null;
  itemName: string;
  unitPriceCents: number;
  taxRateBps: number;
  quantity: number;
  subDishes: PreOrderSubDishSelection[];
}

export type PreOrderStatus = 'BOOKED' | 'PURCHASE_READY' | 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED';

export interface PreOrderIngredientRequirement {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
}

export interface PreOrder {
  id: string;
  preorderNumber: string;
  customerName: string;
  primaryPhone: string;
  secondaryPhone: string;
  deliveryAddress: string;
  deliveryDate: string;
  deliveryTime: string;
  notes: string;
  status: PreOrderStatus;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  advancePaidCents: number;
  advanceMethod: PaymentMethod;
  balancePaidCents: number;
  balanceMethod: string;
  balanceDueCents: number;
  prePurchaseDone: boolean;
  prepDone: boolean;
  deliveredAt: string | null;
  createdBy: string;
  createdAt: string;
  items: PreOrderItem[];
  ingredientRequirements?: PreOrderIngredientRequirement[];
}
