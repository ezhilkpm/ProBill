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
  bankAccount?: string;
  isActive?: boolean;
  pinCode?: string;
  patternCode?: string;
  createdAt: string;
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
}

export interface KitchenStation {
  id: string;
  name: string;
  printerName: string;
  prepTargetMinutes: number;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminConfig {
  paymentOptions: PaymentOption[];
  coupons: Coupon[];
  billSettings: BillSettings;
  kitchens: KitchenStation[];
}

export interface Payment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amountCents: number;
  reference: string;
  createdAt: string;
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

export interface DailyReport {
  date: string;
  fromDate: string;
  toDate: string;
  rangeLabel: string;
  paidBillsCount: number;
  openOrdersCount: number;
  grossSalesCents: number;
  taxCollectedCents: number;
  discountGivenCents: number;
  netRevenueCents: number;
  byPaymentMethod: Record<PaymentMethod, number>;
  topItems: Array<{ itemName: string; quantity: number; revenueCents: number }>;
}

export interface StockIngredient {
  id: string;
  name: string;
  unit: string;
  currentQty: number;
  minStockQty: number;
  costPerUnitCents: number;
  isLowStock: boolean;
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
