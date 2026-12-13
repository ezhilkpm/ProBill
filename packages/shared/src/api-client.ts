import type {
  AdminConfig,
  ApkBuildStatus,
  AuthResponse,
  BackupRecord,
  BackupSettings,
  BackupType,
  BillSettings,
  ClientPlatform,
  Coupon,
  DailyExpenseRecord,
  DailyMakePlanRow,
  DailyReport,
  DeveloperTelemetryReport,
  DiagnosisReport,
  DiningTable,
  DishIngredient,
  GitSyncStatus,
  IdCardTemplate,
  KitchenStation,
  KotStatus,
  MenuCategory,
  MenuItem,
  MenuItemSubDishLink,
  OrderType,
  PaymentMethod,
  PaymentOption,
  PreOrder,
  PreOrderStatus,
  PreOrderSubDishSelection,
  PrinterMode,
  PrinterProfile,
  PrintJobRecord,
  PurchaseRecord,
  RestaurantOrder,
  StaffAccountSummary,
  StaffActivityLog,
  StaffAdvanceRecord,
  StaffAttendanceRecord,
  StaffEfficiencyMetric,
  StaffPayrollRecord,
  StaffRole,
  StaffUser,
  StockIngredient,
  StockMovement,
  SubDish,
  TvAdItem,
  TvDevice,
  TvMediaType,
  TvResolution,
  VendorRecord,
  VendorRestockGroup,
  VendorTransaction,
  VendorTxType,
} from './types.js';

export interface ApiClientConfig {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class RestaurantApiClient {
  private config: ApiClientConfig;

  constructor(config: ApiClientConfig) {
    this.config = config;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init.headers as Record<string, string>) || {}),
    };

    const token = await this.config.getToken?.();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      let message = `Request failed with status ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) message = body.error;
      } catch {
        // Ignore parse error
      }
      throw new ApiError(res.status, message);
    }

    return (await res.json()) as T;
  }

  login(input: { email: string; password: string }): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  verifyMobileLock(input: { mode: 'PIN' | 'PATTERN'; code: string; userId?: string }): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/verify-lock', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  logoutSession(input?: { source?: 'WEB' | 'MOBILE' }): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(input || { source: 'WEB' }),
    });
  }

  me(): Promise<{ user: StaffUser }> {
    return this.request<{ user: StaffUser }>('/auth/me');
  }

  getConfig(): Promise<AdminConfig> {
    return this.request<AdminConfig>('/admin/config');
  }

  updateBillSettings(settings: Partial<BillSettings>): Promise<{ billSettings: BillSettings }> {
    return this.request<{ billSettings: BillSettings }>('/admin/bill-settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  }

  applyGstToAllMenu(taxRateBps: number): Promise<{ updatedCount: number; taxRateBps: number }> {
    return this.request<{ updatedCount: number; taxRateBps: number }>('/admin/apply-gst', {
      method: 'POST',
      body: JSON.stringify({ taxRateBps }),
    });
  }

  getTables(includeInactive = false): Promise<{ tables: DiningTable[] }> {
    return this.request<{ tables: DiningTable[] }>(
      `/tables${includeInactive ? '?all=1' : ''}`
    );
  }

  releaseTable(tableId: string): Promise<{ table: DiningTable }> {
    return this.request<{ table: DiningTable }>(`/tables/${tableId}/release`, {
      method: 'POST',
    });
  }

  createTable(input: {
    tableNumber: string;
    zone: string;
    capacity: number;
    count?: number;
  }): Promise<{ table: DiningTable; tables?: DiningTable[] }> {
    return this.request<{ table: DiningTable; tables?: DiningTable[] }>('/admin/tables', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateTable(
    id: string,
    input: Partial<{ tableNumber: string; zone: string; capacity: number; isActive: boolean }>
  ): Promise<{ table: DiningTable }> {
    return this.request<{ table: DiningTable }>(`/admin/tables/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteTable(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/tables/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  createKitchen(input: {
    name: string;
    printerName?: string;
    prepTargetMinutes?: number;
  }): Promise<{ kitchen: KitchenStation }> {
    return this.request<{ kitchen: KitchenStation }>('/admin/kitchens', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateKitchen(
    id: string,
    input: Partial<{
      name: string;
      printerName: string;
      prepTargetMinutes: number;
      isActive: boolean;
    }>
  ): Promise<{ kitchen: KitchenStation }> {
    return this.request<{ kitchen: KitchenStation }>(`/admin/kitchens/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteKitchen(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/kitchens/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getMenu(params: { q?: string; category?: string; includeUnavailable?: boolean } = {}): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.includeUnavailable) qs.set('all', '1');
    const query = qs.toString();
    return this.request<{ categories: MenuCategory[]; items: MenuItem[] }>(
      `/menu${query ? `?${query}` : ''}`
    );
  }

  createMenuItem(input: {
    categoryId: string;
    name: string;
    nameTa?: string;
    kitchenStation?: string;
    description: string;
    imageUrl: string;
    priceCents: number;
    taxRateBps: number;
    isVeg: boolean;
  }): Promise<{ item: MenuItem }> {
    return this.request<{ item: MenuItem }>('/admin/menu', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateMenuItem(
    id: string,
    input: Partial<{
      categoryId: string;
      name: string;
      nameTa: string;
      kitchenStation: string;
      description: string;
      imageUrl: string;
      priceCents: number;
      taxRateBps: number;
      isVeg: boolean;
      isAvailable: boolean;
    }>
  ): Promise<{ item: MenuItem }> {
    return this.request<{ item: MenuItem }>(`/admin/menu/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteMenuItem(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/menu/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  aiValidateMenuItem(
    id: string,
    mode: 'all' | 'name' | 'image' | 'ingredients' = 'all'
  ): Promise<{
    item: MenuItem;
    ingredientsCount: number;
    report: string[];
    source: string;
  }> {
    return this.request(`/admin/menu/${encodeURIComponent(id)}/ai-validate`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
  }

  toggleMenuItemAvailability(id: string, isAvailable: boolean): Promise<{ item: MenuItem }> {
    return this.request<{ item: MenuItem }>(`/menu/${encodeURIComponent(id)}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable }),
    });
  }

  updatePaymentOption(
    id: string,
    input: Partial<{ label: string; icon: string; hint: string; isEnabled: boolean }>
  ): Promise<{ paymentOption: PaymentOption }> {
    return this.request<{ paymentOption: PaymentOption }>(
      `/admin/payment-options/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  }

  createCoupon(input: {
    code: string;
    discountType: 'PERCENT' | 'FLAT';
    value: number;
  }): Promise<{ coupon: Coupon }> {
    return this.request<{ coupon: Coupon }>('/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateCoupon(
    id: string,
    input: Partial<{ code: string; discountType: 'PERCENT' | 'FLAT'; value: number; isEnabled: boolean }>
  ): Promise<{ coupon: Coupon }> {
    return this.request<{ coupon: Coupon }>(`/admin/coupons/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteCoupon(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/coupons/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getStaff(): Promise<{ staff: StaffUser[] }> {
    return this.request<{ staff: StaffUser[] }>('/admin/staff');
  }

  createStaff(input: {
    name: string;
    email: string;
    password?: string;
    role: StaffRole;
    phone: string;
    aadharNumber: string;
    address: string;
    emergencyContact?: string;
    joiningDate: string;
    baseSalaryCents: number;
    salaryType?: 'MONTHLY' | 'DAILY';
    dailySalaryCents?: number;
    bankAccount?: string;
    pinCode?: string;
    patternCode?: string;
  }): Promise<{ staff: StaffUser }> {
    return this.request<{ staff: StaffUser }>('/admin/staff', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateStaff(
    id: string,
    input: Partial<{
      name: string;
      role: StaffRole;
      phone: string;
      aadharNumber: string;
      address: string;
      emergencyContact: string;
      joiningDate: string;
      baseSalaryCents: number;
      salaryType: 'MONTHLY' | 'DAILY';
      dailySalaryCents: number;
      bankAccount: string;
      isActive: boolean;
      email: string;
      password: string;
      pinCode: string;
      patternCode: string;
    }>
  ): Promise<{ staff: StaffUser }> {
    return this.request<{ staff: StaffUser }>(`/admin/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  getStaffAnalytics(staffId?: string): Promise<{ logs: StaffActivityLog[]; metrics: StaffEfficiencyMetric[] }> {
    const qs = staffId ? `?staffId=${encodeURIComponent(staffId)}` : '';
    return this.request<{ logs: StaffActivityLog[]; metrics: StaffEfficiencyMetric[] }>(
      `/admin/staff-analytics${qs}`
    );
  }

  deleteStaff(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getPayroll(month?: string): Promise<{ payroll: StaffPayrollRecord[] }> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : '';
    return this.request<{ payroll: StaffPayrollRecord[] }>(`/admin/payroll${qs}`);
  }

  createPayroll(input: {
    staffId: string;
    payMonth: string;
    fromDate?: string;
    toDate?: string;
    attendanceOnly?: boolean;
    daysWorked?: number;
    bonusCents: number;
    deductionsCents: number;
    paymentMode: 'BANK' | 'UPI' | 'CASH';
    notes?: string;
  }): Promise<{
    record?: StaffPayrollRecord;
    records?: StaffPayrollRecord[];
    generatedCount?: number;
    skippedZeroPresent?: string[];
  }> {
    return this.request('/admin/payroll', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  markPayrollPaid(id: string): Promise<{ record: StaffPayrollRecord }> {
    return this.request<{ record: StaffPayrollRecord }>(
      `/admin/payroll/${encodeURIComponent(id)}/pay`,
      { method: 'PATCH' }
    );
  }

  getStock(): Promise<{
    ingredients: StockIngredient[];
    movements: StockMovement[];
    stockMinDays?: number;
    stockMaxDays?: number;
    vendorRestockGroups?: VendorRestockGroup[];
  }> {
    return this.request('/stock');
  }

  updateStockPlanDays(input: { stockMinDays: number; stockMaxDays: number }): Promise<{ stockMinDays: number; stockMaxDays: number }> {
    return this.request('/stock/plan-days', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  createStockIngredient(input: {
    name: string;
    unit: string;
    currentQty: number;
    minStockQty: number;
    costPerUnitCents?: number;
  }): Promise<{ ingredient: StockIngredient }> {
    return this.request<{ ingredient: StockIngredient }>('/stock/ingredients', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  restockIngredient(
    id: string,
    input: { qty: number; notes?: string }
  ): Promise<{ ingredient: StockIngredient }> {
    return this.request<{ ingredient: StockIngredient }>(`/stock/ingredients/${encodeURIComponent(id)}/restock`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateStockIngredient(
    id: string,
    input: Partial<{
      name: string;
      unit: string;
      currentQty: number;
      minStockQty: number;
      costPerUnitCents: number;
      preferredVendorId: string;
      dailyUsageOverride: number;
    }>
  ): Promise<{ ingredient: StockIngredient }> {
    return this.request<{ ingredient: StockIngredient }>(`/stock/ingredients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteStockIngredient(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/stock/ingredients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getMenuRecipes(): Promise<{ recipes: Record<string, DishIngredient[]> }> {
    return this.request<{ recipes: Record<string, DishIngredient[]> }>('/stock/recipes');
  }

  upsertDishIngredient(
    menuItemId: string,
    input: { ingredientId: string; qtyPerPortion: number }
  ): Promise<{ ingredients: DishIngredient[] }> {
    return this.request<{ ingredients: DishIngredient[] }>(
      `/stock/menu/${encodeURIComponent(menuItemId)}/ingredients`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  }

  deleteDishIngredient(menuItemId: string, dishIngredientId: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(
      `/stock/menu/${encodeURIComponent(menuItemId)}/ingredients/${encodeURIComponent(dishIngredientId)}`,
      { method: 'DELETE' }
    );
  }

  generateAiIngredients(menuItemId: string): Promise<{ ingredients: DishIngredient[]; source: string }> {
    return this.request<{ ingredients: DishIngredient[]; source: string }>(
      `/stock/menu/${encodeURIComponent(menuItemId)}/ai-ingredients`,
      { method: 'POST' }
    );
  }

  getDailyMakePlan(date?: string): Promise<{ date: string; plan: DailyMakePlanRow[] }> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.request<{ date: string; plan: DailyMakePlanRow[] }>(`/stock/daily-plan${qs}`);
  }

  updateDailyMakeTarget(
    menuItemId: string,
    input: { date: string; targetPortions: number }
  ): Promise<{ plan: DailyMakePlanRow[] }> {
    return this.request<{ plan: DailyMakePlanRow[] }>(
      `/stock/daily-plan/${encodeURIComponent(menuItemId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      }
    );
  }

  syncStockAvailability(): Promise<{ updatedCount: number; plan: DailyMakePlanRow[] }> {
    return this.request<{ updatedCount: number; plan: DailyMakePlanRow[] }>('/stock/sync-availability', {
      method: 'POST',
    });
  }

  prepareAllMissingRecipes(): Promise<{ preparedDishesCount: number }> {
    return this.request<{ preparedDishesCount: number }>('/stock/prepare-all-recipes', {
      method: 'POST',
    });
  }

  pushDailyPlanToRestock(date?: string): Promise<{
    pushedCount: number;
    items: Array<{
      ingredientId: string;
      name: string;
      unit: string;
      requiredQty: number;
      currentQty: number;
      shortageQty: number;
    }>;
  }> {
    return this.request('/stock/push-plan-restock', {
      method: 'POST',
      body: JSON.stringify({ date }),
    });
  }

  getOrders(status?: string): Promise<{ orders: RestaurantOrder[] }> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.request<{ orders: RestaurantOrder[] }>(`/orders${qs}`);
  }

  getOrderById(id: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(id)}`);
  }

  createOrder(input: {
    tableId?: string | null;
    orderType: OrderType;
    guestCount?: number;
    customerName?: string;
    newSeatGroup?: boolean;
    seatAllocations?: Array<{ tableId: string; seats: number }>;
  }): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>('/orders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  addOrderItem(
    orderId: string,
    input: { menuItemId: string; quantity: number; notes?: string }
  ): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/items`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateOrderItemQty(
    orderId: string,
    itemId: string,
    quantity: number
  ): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      }
    );
  }

  transferTable(orderId: string, targetTableId: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetTableId }),
    });
  }

  cancelOrder(orderId: string, reason: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  updateCustomerInfo(
    orderId: string,
    input: { customerName?: string; customerPhone?: string; customerGstin?: string }
  ): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/customer`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  applyDiscount(
    orderId: string,
    input: number | { couponCode?: string; discountCents?: number }
  ): Promise<{ order: RestaurantOrder }> {
    const payload = typeof input === 'number' ? { discountCents: input } : input;
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/discount`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  fireKot(orderId: string): Promise<{ order: RestaurantOrder; firedCount: number }> {
    return this.request<{ order: RestaurantOrder; firedCount: number }>(
      `/orders/${encodeURIComponent(orderId)}/kot`,
      { method: 'POST' }
    );
  }

  updateKotStatus(orderId: string, kotStatus: KotStatus): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/kot-status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ kotStatus }),
      }
    );
  }

  updateItemKotStatus(
    orderId: string,
    itemId: string,
    kotStatus: KotStatus
  ): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/kot-status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ kotStatus }),
      }
    );
  }

  sendToBiller(orderId: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/send-to-biller`,
      { method: 'POST' }
    );
  }

  notifyUpiPaid(orderId: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/upi-alert`,
      { method: 'POST' }
    );
  }

  markDelivered(orderId: string): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(
      `/orders/${encodeURIComponent(orderId)}/deliver`,
      { method: 'POST' }
    );
  }

  settleOrder(
    orderId: string,
    input: {
      idempotencyKey: string;
      payments: Array<{ method: PaymentMethod; amountCents: number; reference?: string }>;
    }
  ): Promise<{ order: RestaurantOrder }> {
    return this.request<{ order: RestaurantOrder }>(`/orders/${encodeURIComponent(orderId)}/settle`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getDailyReport(params?: { range?: string; from?: string; to?: string }): Promise<{ report: DailyReport }> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const query = qs.toString();
    return this.request<{ report: DailyReport }>(`/reports/daily${query ? `?${query}` : ''}`);
  }

  getAuditBills(params?: {
    range?: string;
    from?: string;
    to?: string;
  }): Promise<{ fromDate: string; toDate: string; rangeLabel: string; bills: RestaurantOrder[] }> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const query = qs.toString();
    return this.request<{ fromDate: string; toDate: string; rangeLabel: string; bills: RestaurantOrder[] }>(
      `/reports/audit-bills${query ? `?${query}` : ''}`
    );
  }

  createExpense(input: {
    title: string;
    category: string;
    amountCents: number;
    paymentMethod: PaymentMethod;
    notes?: string;
    expenseDate?: string;
  }): Promise<{ expense: DailyExpenseRecord }> {
    return this.request<{ expense: DailyExpenseRecord }>('/reports/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  deleteExpense(id: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/reports/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getSystemBackups(): Promise<{ backups: BackupRecord[]; settings: BackupSettings }> {
    return this.request<{ backups: BackupRecord[]; settings: BackupSettings }>('/admin/system/backups');
  }

  updateBackupSettings(settings: Partial<BackupSettings>): Promise<{ settings: BackupSettings }> {
    return this.request<{ settings: BackupSettings }>('/admin/system/backup-settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  }

  createBackup(type: BackupType): Promise<{ backup: BackupRecord }> {
    return this.request<{ backup: BackupRecord }>('/admin/system/backups', {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
  }

  restoreBackup(id: string): Promise<{ restored: boolean; safetyBackupId: string; summary: string }> {
    return this.request<{ restored: boolean; safetyBackupId: string; summary: string }>(
      `/admin/system/restore/${id}`,
      { method: 'POST' }
    );
  }

  deleteBackup(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/system/backups/${id}`, {
      method: 'DELETE',
    });
  }

  getBackupDownloadUrl(id: string): string {
    return `${this.config.baseUrl}/admin/system/backups/${id}/download`;
  }

  runSystemDiagnosis(autoFix = true): Promise<{ report: DiagnosisReport }> {
    return this.request<{ report: DiagnosisReport }>('/admin/system/diagnose', {
      method: 'POST',
      body: JSON.stringify({ autoFix }),
    });
  }

  getApkBuildStatus(): Promise<{ build: ApkBuildStatus | null }> {
    return this.request<{ build: ApkBuildStatus | null }>('/admin/system/apk-status');
  }

  triggerApkBuild(githubToken?: string): Promise<{ triggered: boolean; message: string; htmlUrl?: string }> {
    return this.request<{ triggered: boolean; message: string; htmlUrl?: string }>(
      '/admin/system/trigger-apk-build',
      {
        method: 'POST',
        body: JSON.stringify({ githubToken }),
      }
    );
  }

  getOsPrinters(): Promise<{ printers: string[] }> {
    return this.request<{ printers: string[] }>('/admin/system/printers');
  }

  getPrintJobs(): Promise<{ jobs: PrintJobRecord[] }> {
    return this.request<{ jobs: PrintJobRecord[] }>('/admin/system/print-jobs');
  }

  testPrint(input: {
    printerMode: PrinterMode;
    printerIp?: string;
    printerPort?: number;
    printerName?: string;
    paperWidthMm?: 80 | 58;
    autoCut?: boolean;
    cashDrawer?: boolean;
  }): Promise<{ ok: boolean; mode: string; message: string; jobId?: string }> {
    return this.request<{ ok: boolean; mode: string; message: string; jobId?: string }>(
      '/admin/system/test-print',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  }

  printOrderNetwork(
    orderId: string,
    target: 'BILL' | 'KOT' = 'BILL',
    printerId?: string
  ): Promise<{ ok: boolean; mode: string; message: string; jobId?: string }> {
    return this.request<{ ok: boolean; mode: string; message: string; jobId?: string }>(
      `/orders/${encodeURIComponent(orderId)}/print`,
      {
        method: 'POST',
        body: JSON.stringify({ target, printerId }),
      }
    );
  }

  getPrinterProfiles(): Promise<{ printers: PrinterProfile[] }> {
    return this.request<{ printers: PrinterProfile[] }>('/admin/system/printer-profiles');
  }

  createPrinterProfile(
    input: Omit<PrinterProfile, 'id' | 'createdAt'>
  ): Promise<{ printer: PrinterProfile }> {
    return this.request<{ printer: PrinterProfile }>('/admin/system/printer-profiles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updatePrinterProfile(
    id: string,
    input: Partial<PrinterProfile>
  ): Promise<{ printer: PrinterProfile }> {
    return this.request<{ printer: PrinterProfile }>(
      `/admin/system/printer-profiles/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  }

  deletePrinterProfile(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(
      `/admin/system/printer-profiles/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    );
  }

  bulkUploadStock(
    items: Array<{
      name: string;
      unit?: string;
      qty: number;
      minStockQty?: number;
      costPerUnitRupees?: number;
    }>
  ): Promise<{ createdCount: number; updatedCount: number }> {
    return this.request<{ createdCount: number; updatedCount: number }>('/stock/bulk', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }

  ocrParseReceipt(input: {
    imageBase64: string;
    mimeType?: string;
    target?: 'STOCK' | 'EXPENSES';
  }): Promise<{
    source: string;
    vendor: string;
    date: string;
    totalRupees: number;
    items: Array<{
      name: string;
      qty: number;
      unit: string;
      unitPriceRupees: number;
      totalRupees: number;
      category: string;
    }>;
    note?: string;
  }> {
    return this.request('/stock/ocr-parse', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  bulkUploadMenu(
    items: Array<{
      name: string;
      nameTa?: string;
      categoryName?: string;
      priceRupees: number;
      taxPercent?: number;
      isVeg?: boolean;
      description?: string;
    }>
  ): Promise<{ createdCount: number; updatedCount: number }> {
    return this.request<{ createdCount: number; updatedCount: number }>('/admin/menu/bulk', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }

  bulkUploadStaff(
    users: Array<{
      name: string;
      email: string;
      role?: StaffRole;
      password?: string;
      phone?: string;
      aadharNumber?: string;
      address?: string;
      baseSalaryRupees?: number;
      bankAccount?: string;
      pinCode?: string;
    }>
  ): Promise<{ createdCount: number; skippedCount: number }> {
    return this.request<{ createdCount: number; skippedCount: number }>('/admin/staff/bulk', {
      method: 'POST',
      body: JSON.stringify({ users }),
    });
  }

  bulkUploadExpenses(
    expenses: Array<{
      title: string;
      category?: string;
      amountRupees?: number;
      amountCents?: number;
      paymentMethod?: PaymentMethod;
      notes?: string;
      expenseDate?: string;
    }>
  ): Promise<{ createdCount: number; expenses: DailyExpenseRecord[] }> {
    return this.request<{ createdCount: number; expenses: DailyExpenseRecord[] }>('/reports/expenses/bulk', {
      method: 'POST',
      body: JSON.stringify({ expenses }),
    });
  }

  getTvPlaylist(deviceIp?: string): Promise<{ devices: TvDevice[]; ads: TvAdItem[] }> {
    const qs = deviceIp ? `?ip=${encodeURIComponent(deviceIp)}` : '';
    return this.request<{ devices: TvDevice[]; ads: TvAdItem[] }>(`/admin/tv/playlist${qs}`);
  }

  createTvDevice(input: {
    name: string;
    ipAddress: string;
    resolution: TvResolution;
    slideIntervalSec?: number;
  }): Promise<{ device: TvDevice }> {
    return this.request<{ device: TvDevice }>('/admin/tv/devices', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  deleteTvDevice(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/tv/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  createTvAd(input: {
    title: string;
    mediaType: TvMediaType;
    resolution: TvResolution;
    mediaUrl: string;
    durationSec?: number;
    deviceId?: string | null;
  }): Promise<{ ad: TvAdItem }> {
    return this.request<{ ad: TvAdItem }>('/admin/tv/ads', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  generateAiTvAd(input: {
    prompt: string;
    mediaType: TvMediaType;
    resolution: TvResolution;
    title?: string;
    durationSec?: number;
    deviceId?: string | null;
  }): Promise<{ ad: TvAdItem; source: string }> {
    return this.request<{ ad: TvAdItem; source: string }>('/admin/tv/ads/ai-generate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  toggleTvAd(id: string, isActive: boolean): Promise<{ ad: TvAdItem }> {
    return this.request<{ ad: TvAdItem }>(`/admin/tv/ads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  }

  deleteTvAd(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/tv/ads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getIdCardTemplates(): Promise<{ templates: IdCardTemplate[] }> {
    return this.request<{ templates: IdCardTemplate[] }>('/admin/id-cards/templates');
  }

  setDefaultIdCardTemplate(id: string): Promise<{ templates: IdCardTemplate[] }> {
    return this.request<{ templates: IdCardTemplate[] }>(
      `/admin/id-cards/templates/${encodeURIComponent(id)}/default`,
      { method: 'POST' }
    );
  }

  generateAiIdCardTemplate(prompt: string): Promise<{ template: IdCardTemplate }> {
    return this.request<{ template: IdCardTemplate }>('/admin/id-cards/templates/ai-generate', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    });
  }

  runBulkSimulation(input: {
    days?: number;
    billsPerDay?: number;
    waitersCount?: number;
  }): Promise<{
    createdBills: number;
    totalDishes: number;
    totalRevenueCents: number;
    waitersUsed: number;
    durationMs: number;
  }> {
    return this.request('/admin/system/simulate-bulk', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getVendors(): Promise<{ vendors: VendorRecord[] }> {
    return this.request<{ vendors: VendorRecord[] }>('/admin/vendors');
  }

  createVendor(input: {
    name: string;
    contactPerson?: string;
    phone?: string;
    altPhone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    category?: string;
    paymentTerms?: string;
    upiOrBank?: string;
    notes?: string;
  }): Promise<{ vendor: VendorRecord }> {
    return this.request<{ vendor: VendorRecord }>('/admin/vendors', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateVendor(id: string, input: Partial<VendorRecord>): Promise<{ vendor: VendorRecord }> {
    return this.request<{ vendor: VendorRecord }>(`/admin/vendors/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteVendor(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/vendors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getVendorTransactions(vendorId: string): Promise<{ transactions: VendorTransaction[] }> {
    return this.request<{ transactions: VendorTransaction[] }>(
      `/admin/vendors/${encodeURIComponent(vendorId)}/transactions`
    );
  }

  createVendorTransaction(
    vendorId: string,
    input: {
      txType: VendorTxType;
      amountCents: number;
      paymentMethod?: PaymentMethod;
      reference?: string;
      notes?: string;
      txDate?: string;
    }
  ): Promise<{ transaction: VendorTransaction; vendor: VendorRecord }> {
    return this.request<{ transaction: VendorTransaction; vendor: VendorRecord }>(
      `/admin/vendors/${encodeURIComponent(vendorId)}/transactions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  }

  getStaffAdvances(staffId?: string): Promise<{ advances: StaffAdvanceRecord[] }> {
    const qs = staffId ? `?staffId=${encodeURIComponent(staffId)}` : '';
    return this.request<{ advances: StaffAdvanceRecord[] }>(`/admin/staff-advances${qs}`);
  }

  createStaffAdvance(input: {
    staffId: string;
    amountCents: number;
    paymentMode?: 'BANK' | 'UPI' | 'CASH';
    notes?: string;
    givenAt?: string;
  }): Promise<{ advance: StaffAdvanceRecord }> {
    return this.request<{ advance: StaffAdvanceRecord }>('/admin/staff-advances', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  deleteStaffAdvance(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/admin/staff-advances/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getStaffAccountSummary(): Promise<{ summaries: StaffAccountSummary[] }> {
    return this.request<{ summaries: StaffAccountSummary[] }>('/admin/staff-account-summary');
  }

  getGitSyncStatus(fetchRemote = false): Promise<{ status: GitSyncStatus }> {
    return this.request<{ status: GitSyncStatus }>(
      `/admin/system/git-status${fetchRemote ? '?fetch=1' : ''}`
    );
  }

  triggerGitSync(): Promise<{ ok: boolean; logs: string[] }> {
    return this.request<{ ok: boolean; logs: string[] }>('/admin/system/git-sync', {
      method: 'POST',
    });
  }

  getGitSyncLog(): Promise<{ log: string; completed: boolean }> {
    return this.request<{ log: string; completed: boolean }>('/admin/system/git-sync-log');
  }

  getMyAttendance(): Promise<{ activeShift: StaffAttendanceRecord | null; todayLogs: StaffAttendanceRecord[] }> {
    return this.request('/attendance/me');
  }

  punchIn(notes?: string): Promise<{ record: StaffAttendanceRecord }> {
    return this.request('/attendance/punch-in', {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  }

  punchOut(notes?: string): Promise<{ record: StaffAttendanceRecord }> {
    return this.request('/attendance/punch-out', {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  }

  getAdminAttendance(date?: string): Promise<{
    date: string;
    records: StaffAttendanceRecord[];
    staffStatuses: Array<{
      staffId: string;
      staffName: string;
      staffRole: StaffRole;
      isPunchedIn: boolean;
      activeShift: StaffAttendanceRecord | null;
      monthDaysWorked: number;
    }>;
  }> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.request(`/admin/attendance${qs}`);
  }

  manualStaffPunch(input: {
    staffId: string;
    action: 'IN' | 'OUT';
    notes?: string;
  }): Promise<{ record: StaffAttendanceRecord }> {
    return this.request('/admin/attendance/manual', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getPurchases(params?: {
    vendorId?: string;
    paymentStatus?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<{ purchases: PurchaseRecord[] }> {
    const q = new URLSearchParams();
    if (params?.vendorId) q.set('vendorId', params.vendorId);
    if (params?.paymentStatus) q.set('paymentStatus', params.paymentStatus);
    if (params?.fromDate) q.set('fromDate', params.fromDate);
    if (params?.toDate) q.set('toDate', params.toDate);
    const qs = q.toString();
    return this.request(`/stock/purchases${qs ? `?${qs}` : ''}`);
  }

  createPurchase(input: {
    vendorId?: string;
    vendorName?: string;
    ingredientId?: string;
    itemName?: string;
    qty?: number;
    unit?: string;
    amountCents: number;
    paymentStatus: 'PAID' | 'BORROW' | 'PARTIAL';
    paidCents?: number;
    paymentMode?: 'CASH' | 'UPI' | 'BANK';
    purchaseDate?: string;
    notes?: string;
  }): Promise<{ purchase: PurchaseRecord }> {
    return this.request('/stock/purchases', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  markPurchasePaid(id: string, paymentMode?: 'CASH' | 'UPI' | 'BANK'): Promise<{ purchase: PurchaseRecord }> {
    return this.request(`/stock/purchases/${encodeURIComponent(id)}/mark-paid`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentMode }),
    });
  }

  getDeveloperReport(): Promise<{ report: DeveloperTelemetryReport }> {
    return this.request('/admin/system/developer-report');
  }

  buildDesktopSetupBundle(input: {
    os: 'WINDOWS' | 'UBUNTU' | 'MACOS' | 'CONFIG_JSON';
    webUrl: string;
    apiUrl: string;
    restaurantName?: string;
  }): Promise<{ filename: string; content: string; instructions: string }> {
    return this.request('/admin/system/client-setup-bundle', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  sendClientHeartbeat(input: {
    deviceId: string;
    deviceName: string;
    platform: ClientPlatform;
    appVersion: string;
    versionCode?: number;
    staffName?: string;
    staffRole?: string;
    lastError?: string;
  }): Promise<{ ok: boolean }> {
    return this.request('/admin/client-heartbeat', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  reportClientError(input: {
    source: 'SERVER' | 'WEB' | 'MOBILE' | 'DESKTOP';
    severity?: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
    message: string;
    details?: string;
    platform?: string;
    appVersion?: string;
  }): Promise<{ ok: boolean }> {
    return this.request('/admin/client-error', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  // Sub-Dishes & Menu Item Sub-Dish Links
  getSubDishes(): Promise<{ subDishes: SubDish[]; menuLinks: MenuItemSubDishLink[] }> {
    return this.request('/preorders/sub-dishes');
  }

  createSubDish(input: { name: string; unitLabel?: string; defaultPriceCents?: number }): Promise<{ subDish: SubDish }> {
    return this.request('/preorders/sub-dishes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateSubDish(
    id: string,
    input: { name?: string; unitLabel?: string; defaultPriceCents?: number }
  ): Promise<{ subDish: SubDish }> {
    return this.request(`/preorders/sub-dishes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  saveSubDishIngredient(
    subDishId: string,
    input: { ingredientId: string; qtyPerPortion: number }
  ): Promise<{ subDish: SubDish }> {
    return this.request(`/preorders/sub-dishes/${subDishId}/ingredients`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  deleteSubDishIngredient(subDishId: string, subDishIngredientId: string): Promise<{ deleted: boolean }> {
    return this.request(`/preorders/sub-dishes/${subDishId}/ingredients/${subDishIngredientId}`, {
      method: 'DELETE',
    });
  }

  linkMenuItemSubDish(
    menuItemId: string,
    input: { subDishId: string; qtyPerMain?: number }
  ): Promise<{ links: MenuItemSubDishLink[] }> {
    return this.request(`/preorders/menu-items/${menuItemId}/sub-dishes`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  unlinkMenuItemSubDish(menuItemId: string, subDishId: string): Promise<{ deleted: boolean }> {
    return this.request(`/preorders/menu-items/${menuItemId}/sub-dishes/${subDishId}`, {
      method: 'DELETE',
    });
  }

  // Pre-Orders & Admin Preparation/Purchase Alerts
  getPreOrders(params?: { status?: string }): Promise<{ preOrders: PreOrder[]; activeAlertsCount: number }> {
    const qs = params?.status ? `?status=${encodeURIComponent(params.status)}` : '';
    return this.request(`/preorders${qs}`);
  }

  createPreOrder(input: {
    customerName: string;
    primaryPhone: string;
    secondaryPhone?: string;
    deliveryAddress: string;
    deliveryDate: string;
    deliveryTime: string;
    notes?: string;
    advancePaidCents?: number;
    advanceMethod?: PaymentMethod;
    items: Array<{
      menuItemId?: string | null;
      itemName: string;
      unitPriceCents: number;
      taxRateBps?: number;
      quantity: number;
      subDishes: PreOrderSubDishSelection[];
    }>;
  }): Promise<{ preOrder: PreOrder }> {
    return this.request('/preorders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updatePreOrderStatus(
    id: string,
    input: {
      status?: PreOrderStatus;
      prePurchaseDone?: boolean;
      prepDone?: boolean;
      balancePaidCents?: number;
      balanceMethod?: PaymentMethod;
    }
  ): Promise<{ preOrder: PreOrder }> {
    return this.request(`/preorders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  pushPreOrderShortagesToRestock(id: string): Promise<{ pushedCount: number; message: string }> {
    return this.request(`/preorders/${id}/push-restock`, {
      method: 'POST',
    });
  }
}
