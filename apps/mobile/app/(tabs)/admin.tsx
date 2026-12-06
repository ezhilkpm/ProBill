import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatCurrency,
  type AdminConfig,
  type ApkBuildStatus,
  type BackupRecord,
  type BackupSettings,
  type DailyReport,
  type DiagnosisReport,
  type DiningTable,
  type DishIngredient,
  type MenuCategory,
  type MenuItem,
  type PrinterMode,
  type PrinterProfile,
  type StaffActivityLog,
  type StaffEfficiencyMetric,
  type StaffPayrollRecord,
  type StaffRole,
  type StaffUser,
} from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

type AdminTab =
  | 'wizard'
  | 'menu'
  | 'tables'
  | 'kitchens'
  | 'payments'
  | 'coupons'
  | 'bill'
  | 'staff'
  | 'activity'
  | 'mobile'
  | 'backup';

const APK_URL = 'https://github.com/ezhilkpm/ProBill/releases/latest/download/bistropos.apk';

export default function MobileAdminScreen() {
  const { api, user, logout } = useMobileStore();
  const [adminTab, setAdminTab] = useState<AdminTab>('menu');
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [payroll, setPayroll] = useState<StaffPayrollRecord[]>([]);
  const [logs, setLogs] = useState<StaffActivityLog[]>([]);
  const [metrics, setMetrics] = useState<StaffEfficiencyMetric[]>([]);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [busy, setBusy] = useState(false);

  // Bill / Settings form
  const [restName, setRestName] = useState('');
  const [invoiceTitle, setInvoiceTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [footerText, setFooterText] = useState('');
  const [upiVpa, setUpiVpa] = useState('');
  const [upiName, setUpiName] = useState('');
  const [printLang, setPrintLang] = useState<'en' | 'ta' | 'bilingual'>('en');
  const [serviceChargePct, setServiceChargePct] = useState('0');
  const [packagingRupees, setPackagingRupees] = useState('0');
  const [gstPercent, setGstPercent] = useState('5');
  const [printerMode, setPrinterMode] = useState<PrinterMode>('OS_BROWSER');
  const [printerIp, setPrinterIp] = useState('');
  const [printerPort, setPrinterPort] = useState('9100');
  const [printerName, setPrinterName] = useState('');
  const [printerAutoCut, setPrinterAutoCut] = useState(true);
  const [printerCashDrawer, setPrinterCashDrawer] = useState(false);
  const [printerPaperMm, setPrinterPaperMm] = useState<80 | 58>(80);
  const [printerProfiles, setPrinterProfiles] = useState<PrinterProfile[]>([]);
  const [prtName, setPrtName] = useState('');
  const [prtMode, setPrtMode] = useState<PrinterMode>('RAW_TCP');
  const [prtIp, setPrtIp] = useState('');
  const [prtPort, setPrtPort] = useState('9100');
  const [prtOsName, setPrtOsName] = useState('');
  const [prtRoles, setPrtRoles] = useState<string[]>(['CASHIER']);
  const [prtUsers, setPrtUsers] = useState<string[]>([]);
  const [reportRange, setReportRange] = useState<'today' | '7d' | '30d'>('today');

  // Menu state
  const [menuSearch, setMenuSearch] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemNameTa, setNewItemNameTa] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemStation, setNewItemStation] = useState('Main Kitchen');
  const [newItemVeg, setNewItemVeg] = useState(true);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [recipesMap, setRecipesMap] = useState<Record<string, DishIngredient[]>>({});

  // Tables state
  const [newTableNum, setNewTableNum] = useState('TB-1');
  const [newTableZone, setNewTableZone] = useState('Main Hall');
  const [newTableCap, setNewTableCap] = useState('4');
  const [newTableCount, setNewTableCount] = useState('1');
  const [editingTable, setEditingTable] = useState<DiningTable | null>(null);
  const [githubPat, setGithubPat] = useState('');

  // Kitchens state
  const [newKitchenName, setNewKitchenName] = useState('');
  const [newKitchenTarget, setNewKitchenTarget] = useState('15');

  // Coupons state
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [newCouponVal, setNewCouponVal] = useState('10');

  // Staff & Payroll state
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPass, setNewStaffPass] = useState('Demo1234!');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('WAITER');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffSalary, setNewStaffSalary] = useState('18000');
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [payStaffId, setPayStaffId] = useState('');
  const [payDays, setPayDays] = useState('26');
  const [payBonus, setPayBonus] = useState('0');
  const [payDeductions, setPayDeductions] = useState('0');
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupSettings, setBackupSettings] = useState<BackupSettings | null>(null);
  const [diagReport, setDiagReport] = useState<DiagnosisReport | null>(null);
  const [apkBuild, setApkBuild] = useState<ApkBuildStatus | null>(null);

  const loadAdmin = useCallback(() => {
    Promise.all([
      api.getConfig(),
      api.getTables(true),
      api.getMenu({ includeUnavailable: true }),
      api.getMenuRecipes(),
      api.getStaff(),
      api.getPayroll(),
      api.getStaffAnalytics(),
      api.getDailyReport({ range: reportRange }),
    ])
      .then(([cfg, tRes, mRes, recRes, sRes, pRes, aRes, rRes]) => {
        setConfig(cfg);
        setRestName(cfg.billSettings.restaurantName || '');
        setInvoiceTitle(cfg.billSettings.invoiceTitle || '');
        setPhone(cfg.billSettings.phone || '');
        setAddress(cfg.billSettings.addressLine || '');
        setGstin(cfg.billSettings.gstin || '');
        setFooterText(cfg.billSettings.footerText || '');
        setUpiVpa(cfg.billSettings.upiVpa || '');
        setUpiName(cfg.billSettings.upiMerchantName || '');
        setPrintLang(cfg.billSettings.printLanguage || 'en');
        setServiceChargePct(String((cfg.billSettings.serviceChargeBps || 0) / 100));
        setPackagingRupees(String((cfg.billSettings.takeawayPackagingCents || 0) / 100));
        setGstPercent(String((cfg.billSettings.defaultTaxRateBps ?? 500) / 100));
        setPrinterMode(cfg.billSettings.printerMode || 'OS_BROWSER');
        setPrinterIp(cfg.billSettings.printerIp || '');
        setPrinterPort(String(cfg.billSettings.printerPort || 9100));
        setPrinterName(cfg.billSettings.printerName || '');
        setPrinterAutoCut(cfg.billSettings.printerAutoCut !== false);
        setPrinterCashDrawer(Boolean(cfg.billSettings.printerCashDrawer));
        setPrinterPaperMm(cfg.billSettings.printerPaperWidthMm === 58 ? 58 : 80);
        setTables(tRes.tables);
        setMenuItems(mRes.items);
        setCategories(mRes.categories);
        setRecipesMap(recRes.recipes);
        setStaffList(sRes.staff);
        if (!payStaffId && sRes.staff.length > 0) {
          setPayStaffId(sRes.staff[0].id);
        }
        setPayroll(pRes.payroll);
        setLogs(aRes.logs.slice(0, 25));
        setMetrics(aRes.metrics);
        setReport(rRes.report);
        Promise.all([
          api.getSystemBackups().catch(() => null),
          api.getApkBuildStatus().catch(() => null),
          api.getPrinterProfiles().catch(() => null),
        ]).then(([bkRes, apkRes, prtRes]) => {
          if (bkRes) {
            setBackups(bkRes.backups);
            setBackupSettings(bkRes.settings);
          }
          if (apkRes) setApkBuild(apkRes.build);
          if (prtRes) setPrinterProfiles(prtRes.printers);
        });
      })
      .catch(() => {});
  }, [api, payStaffId, reportRange]);

  useFocusEffect(
    useCallback(() => {
      if (user?.role === 'MANAGER') {
        loadAdmin();
      }
    }, [loadAdmin, user?.role])
  );

  if (user?.role !== 'MANAGER') {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Manager Access Required</Text>
        <Text style={styles.meta}>
          Sign in with an Administrator / Manager account to access the Administrator Control Panel.
        </Text>
      </View>
    );
  }

  const bs = config?.billSettings;
  const serviceMode = bs?.serviceMode || 'WAITER_COLLECT';

  const updateSetting = async (patch: Record<string, unknown>, label: string) => {
    setBusy(true);
    try {
      await api.updateBillSettings(patch);
      loadAdmin();
      Alert.alert('Saved', label);
    } catch (err) {
      Alert.alert('Admin Error', err instanceof Error ? err.message : 'Failed to update setting');
    } finally {
      setBusy(false);
    }
  };

  const filteredMenu = menuSearch.trim()
    ? menuItems.filter(
        (i) =>
          i.name.toLowerCase().includes(menuSearch.trim().toLowerCase()) ||
          (i.nameTa || '').includes(menuSearch.trim())
      )
    : menuItems;

  const tabs: Array<{ key: AdminTab; label: string }> = [
    { key: 'wizard', label: '🪄 Setup Wizard' },
    { key: 'menu', label: '🍽️ Menu Items' },
    { key: 'tables', label: '🪑 Dining Tables' },
    { key: 'kitchens', label: '🍳 Kitchens & Settings' },
    { key: 'payments', label: '💳 Payment Modes' },
    { key: 'coupons', label: '🏷️ Coupons & Discounts' },
    { key: 'bill', label: '🖨️ Bill Print Words & Details' },
    { key: 'staff', label: '👥 User Database & Payroll' },
    { key: 'activity', label: '📊 Staff Activity & Efficiency' },
    { key: 'mobile', label: '📱 Mobile App & Export' },
    { key: 'backup', label: '🛡️ Backup & Diagnosis' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}>
      <View style={styles.headerCard}>
        <Text style={styles.panelTitle}>⚙️ Administrator Control Panel</Text>
        <View style={styles.pillWrap}>
          {tabs.map((t) => {
            const active = adminTab === t.key;
            return (
              <Pressable
                key={t.key}
                style={[styles.navPill, active && styles.navPillActive]}
                onPress={() => setAdminTab(t.key)}
              >
                <Text style={[styles.navPillText, active && styles.navPillTextActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {adminTab === 'wizard' && (
        <View style={styles.card}>
          <Text style={styles.heading}>🪄 Setup Readiness Checklist</Text>
          <Text style={styles.meta}>
            {bs?.restaurantName && bs?.phone && bs?.addressLine ? '✅' : '⚠️'} Restaurant:{' '}
            {bs?.restaurantName || 'Missing'} · {bs?.phone || 'No Phone'}
          </Text>
          <Text style={styles.meta}>
            {bs?.upiVpa ? '✅' : '⚠️'} UPI Payment QR: {bs?.upiVpa || 'Not configured'}
          </Text>
          <Text style={styles.meta}>
            {tables.length > 0 ? '✅' : '⚠️'} Tables: {tables.length} · Menu Items: {menuItems.length} · Staff:{' '}
            {staffList.length}
          </Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Setup Completed</Text>
            <Switch
              value={bs?.setupCompleted ?? false}
              onValueChange={(val) =>
                void updateSetting({ setupCompleted: val }, `Setup marked ${val ? 'completed' : 'incomplete'}`)
              }
            />
          </View>
          <Pressable style={styles.logoutBtn} onPress={logout}>
            <Text style={styles.logoutText}>🔄 Switch User / Sign Out</Text>
          </Pressable>
        </View>
      )}

      {adminTab === 'menu' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>
              {editingItem ? `✏️ Edit Dish: ${editingItem.name}` : '+ Add New Menu Item'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Dish Name (English)"
              value={editingItem ? editingItem.name : newItemName}
              onChangeText={(v) =>
                editingItem ? setEditingItem({ ...editingItem, name: v }) : setNewItemName(v)
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Tamil Name (தமிழ் பெயர் - Optional)"
              value={editingItem ? editingItem.nameTa || '' : newItemNameTa}
              onChangeText={(v) =>
                editingItem ? setEditingItem({ ...editingItem, nameTa: v }) : setNewItemNameTa(v)
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Price in ₹ (e.g. 180)"
              keyboardType="numeric"
              value={
                editingItem ? String(Math.round(editingItem.priceCents / 100)) : newItemPrice
              }
              onChangeText={(v) => {
                if (editingItem) {
                  const rupees = Number(v || 0);
                  setEditingItem({ ...editingItem, priceCents: Math.round(rupees * 100) });
                } else {
                  setNewItemPrice(v);
                }
              }}
            />
            {editingItem && (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Image URL (https://...)"
                  autoCapitalize="none"
                  value={editingItem.imageUrl.startsWith('data:') ? '' : editingItem.imageUrl}
                  onChangeText={(v) => setEditingItem({ ...editingItem, imageUrl: v })}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Description"
                  value={editingItem.description}
                  onChangeText={(v) => setEditingItem({ ...editingItem, description: v })}
                />
              </>
            )}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Vegetarian</Text>
              <Switch
                value={editingItem ? editingItem.isVeg : newItemVeg}
                onValueChange={(val) =>
                  editingItem ? setEditingItem({ ...editingItem, isVeg: val }) : setNewItemVeg(val)
                }
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (editingItem) {
                    try {
                      await api.updateMenuItem(editingItem.id, {
                        name: editingItem.name.trim(),
                        nameTa: editingItem.nameTa?.trim() || '',
                        description: editingItem.description || '',
                        imageUrl: editingItem.imageUrl || '',
                        priceCents: editingItem.priceCents,
                        isVeg: editingItem.isVeg,
                      });
                      setEditingItem(null);
                      loadAdmin();
                      Alert.alert('Updated', 'Dish updated!');
                    } catch (err) {
                      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update item');
                    }
                    return;
                  }
                  const rupees = Number(newItemPrice);
                  if (!newItemName.trim() || !rupees || rupees <= 0) {
                    Alert.alert('Invalid', 'Enter dish name and valid price in ₹');
                    return;
                  }
                  try {
                    await api.createMenuItem({
                      name: newItemName.trim(),
                      nameTa: newItemNameTa.trim() || undefined,
                      categoryId: categories[0]?.id || 'mcat_starters',
                      kitchenStation: newItemStation,
                      description: '',
                      imageUrl: '',
                      priceCents: Math.round(rupees * 100),
                      taxRateBps: bs?.defaultTaxRateBps ?? 500,
                      isVeg: newItemVeg,
                    });
                    setNewItemName('');
                    setNewItemNameTa('');
                    setNewItemPrice('');
                    loadAdmin();
                    Alert.alert('Added', 'Menu item created!');
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add item');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {editingItem ? '💾 Save Dish Changes' : '+ Add Dish'}
                </Text>
              </Pressable>
              {editingItem && (
                <Pressable
                  style={[styles.secondaryBtn, { justifyContent: 'center' }]}
                  onPress={() => setEditingItem(null)}
                >
                  <Text style={{ fontWeight: '700', fontSize: 12 }}>Cancel</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>🍽️ Menu Items ({filteredMenu.length})</Text>
            <TextInput
              style={styles.input}
              placeholder="Search dish..."
              value={menuSearch}
              onChangeText={setMenuSearch}
            />
            {filteredMenu.map((item) => (
              <View key={item.id} style={styles.menuCard}>
                <Pressable
                  onPress={() => setDetailItem(item)}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', fontSize: 14, color: '#007185' }}>
                      {item.isVeg ? '🟢' : '🔴'} {item.name}
                      {item.nameTa ? ` · ${item.nameTa}` : ''}
                    </Text>
                    <Text style={styles.meta}>
                      {formatCurrency(item.priceCents)} · {item.kitchenStation} · {(recipesMap[item.id] || []).length} ingredients
                    </Text>
                  </View>
                </Pressable>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: '#ffd814' }]}
                    onPress={() => setEditingItem(item)}
                  >
                    <Text style={styles.miniBtnText}>✏️ Edit</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: '#e0f2fe' }]}
                    onPress={async () => {
                      setBusy(true);
                      try {
                        await api.aiValidateMenuItem(item.id, 'all');
                        loadAdmin();
                        Alert.alert('Gemini AI', `Validated ${item.name}`);
                      } catch (err) {
                        Alert.alert('AI Error', err instanceof Error ? err.message : 'AI validation failed');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Text style={styles.miniBtnText}>🤖 AI Validate</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.miniBtn,
                      { backgroundColor: item.isAvailable ? '#dcfce7' : '#fee2e2' },
                    ]}
                    onPress={async () => {
                      await api.toggleMenuItemAvailability(item.id, !item.isAvailable);
                      loadAdmin();
                    }}
                  >
                    <Text
                      style={[
                        styles.miniBtnText,
                        { color: item.isAvailable ? '#166534' : '#991b1b' },
                      ]}
                    >
                      {item.isAvailable ? '✅ Enabled' : '⛔ Disabled'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: '#fce8e6' }]}
                    onPress={() =>
                      Alert.alert('Delete Dish?', `Remove ${item.name}?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: async () => {
                            await api.deleteMenuItem(item.id);
                            loadAdmin();
                          },
                        },
                      ])
                    }
                  >
                    <Text style={[styles.miniBtnText, { color: '#b12704' }]}>🗑️ Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      {adminTab === 'tables' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>
              {editingTable
                ? `✏️ Edit Table: ${editingTable.tableNumber}`
                : '+ Add Dining Table (Single or Bulk Incremental)'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Starting Table Number (e.g. TB-1 or T9)"
              value={editingTable ? editingTable.tableNumber : newTableNum}
              onChangeText={(v) =>
                editingTable ? setEditingTable({ ...editingTable, tableNumber: v }) : setNewTableNum(v)
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Zone (e.g. Main Hall)"
              value={editingTable ? editingTable.zone : newTableZone}
              onChangeText={(v) =>
                editingTable ? setEditingTable({ ...editingTable, zone: v }) : setNewTableZone(v)
              }
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Seats"
                keyboardType="numeric"
                value={editingTable ? String(editingTable.capacity) : newTableCap}
                onChangeText={(v) =>
                  editingTable
                    ? setEditingTable({ ...editingTable, capacity: Math.max(1, Number(v || 4)) })
                    : setNewTableCap(v)
                }
              />
              {!editingTable && (
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="How Many (e.g. 5)"
                  keyboardType="numeric"
                  value={newTableCount}
                  onChangeText={setNewTableCount}
                />
              )}
            </View>
            {editingTable && (
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Table Active</Text>
                <Switch
                  value={editingTable.isActive}
                  onValueChange={(val) => setEditingTable({ ...editingTable, isActive: val })}
                />
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (editingTable) {
                    try {
                      await api.updateTable(editingTable.id, {
                        tableNumber: editingTable.tableNumber.trim(),
                        zone: editingTable.zone.trim() || 'Main Hall',
                        capacity: Math.max(1, Number(editingTable.capacity || 4)),
                        isActive: editingTable.isActive,
                      });
                      setEditingTable(null);
                      loadAdmin();
                      Alert.alert('Updated', 'Table updated!');
                    } catch (err) {
                      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update table');
                    }
                    return;
                  }
                  if (!newTableNum.trim()) {
                    Alert.alert('Required', 'Enter a starting table number (e.g. TB-1)');
                    return;
                  }
                  try {
                    const count = Math.max(1, Number(newTableCount || 1));
                    const res = await api.createTable({
                      tableNumber: newTableNum.trim(),
                      zone: newTableZone.trim() || 'Main Hall',
                      capacity: Math.max(1, Number(newTableCap || 4)),
                      count,
                    });
                    setNewTableNum('');
                    setNewTableCount('1');
                    loadAdmin();
                    const createdCount = res.tables?.length ?? 1;
                    Alert.alert('Added', `Created ${createdCount} table(s)!`);
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add table');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {editingTable ? '💾 Save Table' : '+ Create Table(s)'}
                </Text>
              </Pressable>
              {editingTable && (
                <Pressable
                  style={[styles.secondaryBtn, { justifyContent: 'center' }]}
                  onPress={() => setEditingTable(null)}
                >
                  <Text style={{ fontWeight: '700', fontSize: 12 }}>Cancel</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>🪑 All Tables ({tables.length})</Text>
            {tables.map((t) => (
              <View key={t.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 15 }}>
                    {t.tableNumber} {!t.isActive ? '(Inactive)' : ''}
                  </Text>
                  <Text style={styles.meta}>
                    {t.zone} · {t.capacity} seats · {t.status}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: '#ffd814' }]}
                    onPress={() => setEditingTable(t)}
                  >
                    <Text style={styles.miniBtnText}>✏️</Text>
                  </Pressable>
                  {t.status !== 'AVAILABLE' && (
                    <Pressable
                      style={styles.releaseBtn}
                      onPress={async () => {
                        await api.releaseTable(t.id);
                        loadAdmin();
                      }}
                    >
                      <Text style={{ fontWeight: '700', fontSize: 11, color: '#0f1111' }}>🔄 Free</Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.miniBtn, { backgroundColor: '#fce8e6' }]}
                    onPress={async () => {
                      await api.deleteTable(t.id);
                      loadAdmin();
                    }}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 11, color: '#b12704' }}>🗑️</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      {adminTab === 'kitchens' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>🍽️ Kitchen-to-Table Server Mode</Text>
            <Pressable
              disabled={busy}
              style={[styles.modeBtn, serviceMode === 'WAITER_COLLECT' && styles.modeBtnActive]}
              onPress={() =>
                void updateSetting(
                  { serviceMode: 'WAITER_COLLECT' },
                  'Server mode set to Waiter Collect & Serve'
                )
              }
            >
              <Text style={styles.modeTitle}>🧑‍🍳 Waiter Collect &amp; Serve</Text>
              <Text style={styles.modeSub}>Waiters pick up Dine-In orders directly from Kitchen</Text>
            </Pressable>
            <Pressable
              disabled={busy}
              style={[styles.modeBtn, serviceMode === 'SERVER_ASSISTANCE' && styles.modeBtnActive]}
              onPress={() =>
                void updateSetting(
                  { serviceMode: 'SERVER_ASSISTANCE' },
                  'Server mode set to Server Assistance Collect & Serve'
                )
              }
            >
              <Text style={styles.modeTitle}>🛎️ Server Assistance Collect &amp; Serve</Text>
              <Text style={styles.modeSub}>All Kitchen-ready orders move to Server Delivery Queue</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>🍳 Kitchen Stations ({config?.kitchens.length || 0})</Text>
            <TextInput style={styles.input} placeholder="Kitchen Name" value={newKitchenName} onChangeText={setNewKitchenName} />
            <TextInput style={styles.input} placeholder="Prep Target (mins)" keyboardType="numeric" value={newKitchenTarget} onChangeText={setNewKitchenTarget} />
            <Pressable
              style={styles.primaryBtn}
              onPress={async () => {
                if (!newKitchenName.trim()) return;
                await api.createKitchen({
                  name: newKitchenName.trim(),
                  prepTargetMinutes: Number(newKitchenTarget || 15),
                });
                setNewKitchenName('');
                loadAdmin();
              }}
            >
              <Text style={styles.primaryBtnText}>+ Add Kitchen Station</Text>
            </Pressable>
            {(config?.kitchens || []).map((k) => (
              <View key={k.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 14 }}>{k.name}</Text>
                  <Text style={styles.meta}>Target: {k.prepTargetMinutes} min</Text>
                </View>
                <Pressable
                  style={[styles.miniBtn, { backgroundColor: '#fce8e6' }]}
                  onPress={async () => {
                    await api.deleteKitchen(k.id);
                    loadAdmin();
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 11, color: '#b12704' }}>Delete</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}

      {adminTab === 'payments' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>💳 Payment Modes</Text>
            {(config?.paymentOptions || []).map((p) => (
              <View key={p.id} style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  {p.icon} {p.label} ({p.method})
                </Text>
                <Switch
                  value={p.isEnabled}
                  onValueChange={async (val) => {
                    await api.updatePaymentOption(p.method, { isEnabled: val });
                    loadAdmin();
                  }}
                />
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>📱 UPI &amp; Staff Alert Settings</Text>
            <Text style={styles.label}>Merchant UPI ID (VPA)</Text>
            <TextInput style={styles.input} value={upiVpa} onChangeText={setUpiVpa} placeholder="e.g. bistro@okicici" autoCapitalize="none" />
            <Text style={styles.label}>UPI Merchant Display Name</Text>
            <TextInput style={styles.input} value={upiName} onChangeText={setUpiName} placeholder="Merchant Name" />
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Require UPI UTR / Reference No.</Text>
              <Switch
                value={bs?.upiRequireRef ?? false}
                onValueChange={(val) =>
                  void updateSetting({ upiRequireRef: val }, `UPI Ref ${val ? 'required' : 'optional'}`)
                }
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Require Card Approval / RRN</Text>
              <Switch
                value={bs?.cardRequireRef ?? false}
                onValueChange={(val) =>
                  void updateSetting({ cardRequireRef: val }, `Card Ref ${val ? 'required' : 'optional'}`)
                }
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>🔔 Staff Alert Tone</Text>
              <Switch
                value={bs?.enableStaffAlertTone ?? true}
                onValueChange={(val) =>
                  void updateSetting({ enableStaffAlertTone: val }, `Alert tone ${val ? 'enabled' : 'disabled'}`)
                }
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>📳 Staff Vibration Alerts</Text>
              <Switch
                value={bs?.enableStaffVibration ?? true}
                onValueChange={(val) =>
                  void updateSetting({ enableStaffVibration: val }, `Vibration ${val ? 'enabled' : 'disabled'}`)
                }
              />
            </View>
            <Pressable
              style={styles.primaryBtn}
              onPress={() =>
                void updateSetting(
                  { upiVpa: upiVpa.trim(), upiMerchantName: upiName.trim() },
                  'UPI settings saved'
                )
              }
            >
              <Text style={styles.primaryBtnText}>💾 Save UPI Settings</Text>
            </Pressable>
          </View>
        </>
      )}

      {adminTab === 'coupons' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>🏷️ Coupons &amp; GST Rate</Text>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Enable Coupons</Text>
              <Switch
                value={bs?.enableCoupons ?? true}
                onValueChange={(val) =>
                  void updateSetting({ enableCoupons: val }, `Coupons ${val ? 'enabled' : 'disabled'}`)
                }
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Enable Custom Discount</Text>
              <Switch
                value={bs?.enableCustomDiscount ?? true}
                onValueChange={(val) =>
                  void updateSetting({ enableCustomDiscount: val }, `Custom discount ${val ? 'enabled' : 'disabled'}`)
                }
              />
            </View>
            <Text style={styles.label}>GST % (applies to all menu items)</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" value={gstPercent} onChangeText={setGstPercent} />
              <Pressable
                style={styles.releaseBtn}
                onPress={async () => {
                  const bps = Math.round(Number(gstPercent || 0) * 100);
                  await api.applyGstToAllMenu(bps);
                  loadAdmin();
                  Alert.alert('Applied', `GST ${gstPercent}% applied to all menu items`);
                }}
              >
                <Text style={{ fontWeight: '800', fontSize: 12 }}>Apply GST</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>+ Add Coupon</Text>
            <TextInput style={styles.input} placeholder="Coupon Code (e.g. SAVE10)" autoCapitalize="characters" value={newCouponCode} onChangeText={setNewCouponCode} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['PERCENT', 'FLAT'] as const).map((ct) => (
                <Pressable
                  key={ct}
                  style={[styles.roleChip, newCouponType === ct && styles.roleChipActive]}
                  onPress={() => setNewCouponType(ct)}
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>{ct === 'PERCENT' ? '% Percent' : '₹ Flat Off'}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput style={styles.input} placeholder={newCouponType === 'PERCENT' ? 'Discount % (e.g. 10)' : 'Flat ₹ Off (e.g. 50)'} keyboardType="numeric" value={newCouponVal} onChangeText={setNewCouponVal} />
            <Pressable
              style={styles.primaryBtn}
              onPress={async () => {
                if (!newCouponCode.trim()) return;
                await api.createCoupon({
                  code: newCouponCode.trim().toUpperCase(),
                  discountType: newCouponType,
                  value: newCouponType === 'FLAT' ? Math.round(Number(newCouponVal || 0) * 100) : Number(newCouponVal || 10),
                });
                setNewCouponCode('');
                loadAdmin();
              }}
            >
              <Text style={styles.primaryBtnText}>+ Create Coupon</Text>
            </Pressable>
            {(config?.coupons || []).map((c) => (
              <View key={c.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800' }}>{c.code}</Text>
                  <Text style={styles.meta}>
                    {c.discountType === 'PERCENT' ? `${c.value}%` : formatCurrency(c.value)} · {c.isEnabled ? 'Active' : 'Disabled'}
                  </Text>
                </View>
                <Pressable
                  style={[styles.miniBtn, { backgroundColor: c.isEnabled ? '#dcfce7' : '#fee2e2' }]}
                  onPress={async () => {
                    await api.updateCoupon(c.id, { isEnabled: !c.isEnabled });
                    loadAdmin();
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>{c.isEnabled ? 'ON' : 'OFF'}</Text>
                </Pressable>
                <Pressable
                  style={[styles.miniBtn, { backgroundColor: '#fce8e6' }]}
                  onPress={async () => {
                    await api.deleteCoupon(c.id);
                    loadAdmin();
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 11, color: '#b12704' }}>Delete</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}

      {adminTab === 'bill' && (
        <>
        <View style={styles.card}>
          <Text style={styles.heading}>🖨️ Bill Print Words &amp; Details</Text>
          <Text style={styles.label}>Restaurant Name</Text>
          <TextInput style={styles.input} value={restName} onChangeText={setRestName} />
          <Text style={styles.label}>Invoice Title</Text>
          <TextInput style={styles.input} value={invoiceTitle} onChangeText={setInvoiceTitle} />
          <Text style={styles.label}>Phone</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} />
          <Text style={styles.label}>Address</Text>
          <TextInput style={styles.input} value={address} onChangeText={setAddress} />
          <Text style={styles.label}>GSTIN</Text>
          <TextInput style={styles.input} value={gstin} onChangeText={setGstin} />
          <Text style={styles.label}>Receipt Footer Text</Text>
          <TextInput style={styles.input} value={footerText} onChangeText={setFooterText} />
          <Text style={styles.label}>Service Charge % &amp; Takeaway Packaging (₹)</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" placeholder="Service %" value={serviceChargePct} onChangeText={setServiceChargePct} />
            <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" placeholder="Packaging ₹" value={packagingRupees} onChangeText={setPackagingRupees} />
          </View>
          <Text style={styles.label}>Print Language</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([['en', 'English'], ['ta', 'தமிழ்'], ['bilingual', 'Both']] as const).map(([lang, lbl]) => (
              <Pressable
                key={lang}
                style={[styles.roleChip, printLang === lang && styles.roleChipActive]}
                onPress={() => setPrintLang(lang)}
              >
                <Text style={{ fontWeight: '700', fontSize: 11 }}>{lbl}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Enable Bill Print</Text>
            <Switch
              value={bs?.enableBillPrint ?? true}
              onValueChange={(val) =>
                void updateSetting({ enableBillPrint: val }, `Bill print ${val ? 'enabled' : 'disabled'}`)
              }
            />
          </View>

          <Text style={[styles.heading, { fontSize: 15, marginTop: 8 }]}>🖨️ Printer Hardware Setup</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['OS_BROWSER', 'Browser/OS'],
                ['RAW_TCP', 'Raw TCP :9100'],
                ['WIFI_TCP', 'Wi-Fi :9100'],
                ['OS_SPOOLER', 'OS Spooler'],
                ['CLOUD_BRIDGE', 'Cloud Bridge'],
              ] as const
            ).map(([m, lbl]) => (
              <Pressable
                key={m}
                style={[styles.roleChip, printerMode === m && styles.roleChipActive]}
                onPress={() => setPrinterMode(m)}
              >
                <Text style={{ fontWeight: '700', fontSize: 11 }}>{lbl}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[styles.input, { flex: 2 }]}
              placeholder="Printer IP (e.g. 192.168.1.200)"
              autoCapitalize="none"
              value={printerIp}
              onChangeText={setPrinterIp}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Port"
              keyboardType="numeric"
              value={printerPort}
              onChangeText={setPrinterPort}
            />
          </View>
          <TextInput
            style={styles.input}
            placeholder="OS Installed Printer Name (for Spooler)"
            value={printerName}
            onChangeText={setPrinterName}
          />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([80, 58] as const).map((w) => (
              <Pressable
                key={w}
                style={[styles.roleChip, printerPaperMm === w && styles.roleChipActive]}
                onPress={() => setPrinterPaperMm(w)}
              >
                <Text style={{ fontWeight: '700', fontSize: 11 }}>{w}mm Roll</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>✂️ Auto-Cut Paper</Text>
            <Switch value={printerAutoCut} onValueChange={setPrinterAutoCut} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>💵 Open Cash Drawer</Text>
            <Switch value={printerCashDrawer} onValueChange={setPrinterCashDrawer} />
          </View>
          <Pressable
            style={[styles.secondaryBtn, { alignItems: 'center' }]}
            onPress={async () => {
              try {
                const r = await api.testPrint({
                  printerMode,
                  printerIp,
                  printerPort: Number(printerPort || 9100),
                  printerName,
                  paperWidthMm: printerPaperMm,
                  autoCut: printerAutoCut,
                  cashDrawer: printerCashDrawer,
                });
                Alert.alert(r.ok ? 'Test Print' : 'Print Error', r.message);
              } catch (err) {
                Alert.alert('Print Error', err instanceof Error ? err.message : 'Test print failed');
              }
            }}
          >
            <Text style={{ fontWeight: '800', fontSize: 12 }}>🧪 Test Print Now</Text>
          </Pressable>

          <Pressable
            disabled={busy}
            style={styles.primaryBtn}
            onPress={() =>
              void updateSetting(
                {
                  restaurantName: restName.trim(),
                  invoiceTitle: invoiceTitle.trim(),
                  phone: phone.trim(),
                  addressLine: address.trim(),
                  gstin: gstin.trim(),
                  footerText: footerText.trim(),
                  printLanguage: printLang,
                  serviceChargeBps: Math.round(Number(serviceChargePct || 0) * 100),
                  takeawayPackagingCents: Math.round(Number(packagingRupees || 0) * 100),
                  printerMode,
                  printerIp: printerIp.trim(),
                  printerPort: Math.max(1, Number(printerPort || 9100)),
                  printerName: printerName.trim(),
                  printerAutoCut,
                  printerCashDrawer,
                  printerPaperWidthMm: printerPaperMm,
                },
                'Bill & Printer settings saved'
              )
            }
          >
            <Text style={styles.primaryBtnText}>💾 Save Bill Print Settings</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>🖨️ Multiple Printers &amp; User Assignment ({printerProfiles.length})</Text>
          <TextInput style={styles.input} placeholder="Printer Label (e.g. Biller 80mm)" value={prtName} onChangeText={setPrtName} />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {(['RAW_TCP', 'WIFI_TCP', 'OS_SPOOLER', 'OS_BROWSER', 'CLOUD_BRIDGE'] as PrinterMode[]).map((m) => (
              <Pressable key={m} style={[styles.roleChip, prtMode === m && styles.roleChipActive]} onPress={() => setPrtMode(m)}>
                <Text style={{ fontWeight: '700', fontSize: 10 }}>{m}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 2 }]} placeholder="Printer IP (192.168.1.200)" autoCapitalize="none" value={prtIp} onChangeText={setPrtIp} />
            <TextInput style={[styles.input, { flex: 1 }]} placeholder="Port" keyboardType="numeric" value={prtPort} onChangeText={setPrtPort} />
          </View>
          <TextInput style={styles.input} placeholder="OS Printer Name (optional)" value={prtOsName} onChangeText={setPrtOsName} />
          <Text style={styles.label}>Assign to Roles:</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {[
              ['CASHIER', 'Biller'],
              ['MANAGER', 'Admin'],
              ['WAITER', 'Waiter'],
              ['CHEF', 'Kitchen'],
              ['DELIVERY', 'Delivery'],
            ].map(([rk, rl]) => {
              const active = prtRoles.includes(rk);
              return (
                <Pressable
                  key={rk}
                  style={[styles.roleChip, active && styles.roleChipActive]}
                  onPress={() =>
                    setPrtRoles((prev) => (prev.includes(rk) ? prev.filter((r) => r !== rk) : [...prev, rk]))
                  }
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>{active ? '✓ ' : ''}{rl}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>Assign to Specific Users:</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {staffList.map((s) => {
              const active = prtUsers.includes(s.id);
              return (
                <Pressable
                  key={s.id}
                  style={[styles.roleChip, active && styles.roleChipActive]}
                  onPress={() =>
                    setPrtUsers((prev) => (prev.includes(s.id) ? prev.filter((u) => u !== s.id) : [...prev, s.id]))
                  }
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>{active ? '✓ ' : ''}{s.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            style={styles.primaryBtn}
            onPress={async () => {
              if (!prtName.trim()) {
                Alert.alert('Required', 'Enter Printer Label');
                return;
              }
              await api.createPrinterProfile({
                name: prtName.trim(),
                mode: prtMode,
                ip: prtIp.trim(),
                port: Number(prtPort || 9100),
                osPrinterName: prtOsName.trim(),
                paperWidthMm: printerPaperMm,
                autoCut: true,
                cashDrawer: prtRoles.includes('CASHIER'),
                assignedRoles: prtRoles,
                assignedUserIds: prtUsers,
                isDefault: printerProfiles.length === 0,
                isActive: true,
              });
              setPrtName('');
              setPrtIp('');
              setPrtOsName('');
              loadAdmin();
              Alert.alert('Saved', 'Printer installed & assigned!');
            }}
          >
            <Text style={styles.primaryBtnText}>+ Install &amp; Assign Printer</Text>
          </Pressable>
          {printerProfiles.map((p) => (
            <View key={p.id} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', fontSize: 13 }}>
                  🖨️ {p.name} {p.isDefault ? '⭐' : ''}
                </Text>
                <Text style={styles.meta}>
                  {p.mode} · {p.ip ? `${p.ip}:${p.port}` : p.osPrinterName || 'OS Default'}
                </Text>
                <Text style={{ fontSize: 11, color: '#007185', fontWeight: '700' }}>
                  Roles: {p.assignedRoles.join(', ') || 'None'}
                </Text>
              </View>
              <Pressable
                style={[styles.miniBtn, { backgroundColor: '#ffd814' }]}
                onPress={async () => {
                  const r = await api.testPrint({
                    printerMode: p.mode,
                    printerIp: p.ip,
                    printerPort: p.port,
                    printerName: p.osPrinterName,
                    paperWidthMm: p.paperWidthMm,
                  });
                  Alert.alert('Test Print', r.message);
                }}
              >
                <Text style={styles.miniBtnText}>🧪</Text>
              </Pressable>
              <Pressable
                style={[styles.miniBtn, { backgroundColor: '#fce8e6' }]}
                onPress={async () => {
                  await api.deletePrinterProfile(p.id);
                  loadAdmin();
                }}
              >
                <Text style={[styles.miniBtnText, { color: '#b12704' }]}>🗑️</Text>
              </Pressable>
            </View>
          ))}
        </View>
        </>
      )}

      {adminTab === 'staff' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>
              {editingStaff ? `✏️ Edit Staff: ${editingStaff.name}` : '+ Add Staff Member'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={editingStaff ? editingStaff.name : newStaffName}
              onChangeText={(v) =>
                editingStaff ? setEditingStaff({ ...editingStaff, name: v }) : setNewStaffName(v)
              }
            />
            {!editingStaff && (
              <>
                <TextInput style={styles.input} placeholder="Email / Username" autoCapitalize="none" value={newStaffEmail} onChangeText={setNewStaffEmail} />
                <TextInput style={styles.input} placeholder="Password" value={newStaffPass} onChangeText={setNewStaffPass} />
              </>
            )}
            <TextInput
              style={styles.input}
              placeholder="Phone Number"
              value={editingStaff ? editingStaff.phone || '' : newStaffPhone}
              onChangeText={(v) =>
                editingStaff ? setEditingStaff({ ...editingStaff, phone: v }) : setNewStaffPhone(v)
              }
            />
            {editingStaff && (
              <TextInput
                style={styles.input}
                placeholder="4-digit Mobile PIN"
                keyboardType="numeric"
                maxLength={4}
                value={editingStaff.pinCode || '1234'}
                onChangeText={(v) => setEditingStaff({ ...editingStaff, pinCode: v })}
              />
            )}
            <TextInput
              style={styles.input}
              placeholder="Monthly Salary ₹"
              keyboardType="numeric"
              value={
                editingStaff
                  ? String(Math.round((editingStaff.baseSalaryCents || 1800000) / 100))
                  : newStaffSalary
              }
              onChangeText={(v) =>
                editingStaff
                  ? setEditingStaff({ ...editingStaff, baseSalaryCents: Math.round(Number(v || 0) * 100) })
                  : setNewStaffSalary(v)
              }
            />
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {(['WAITER', 'CHEF', 'CASHIER', 'MANAGER'] as StaffRole[]).map((role) => {
                const activeRole = editingStaff ? editingStaff.role : newStaffRole;
                return (
                  <Pressable
                    key={role}
                    style={[styles.roleChip, activeRole === role && styles.roleChipActive]}
                    onPress={() =>
                      editingStaff ? setEditingStaff({ ...editingStaff, role }) : setNewStaffRole(role)
                    }
                  >
                    <Text style={{ fontWeight: '700', fontSize: 11, color: activeRole === role ? '#131921' : '#565959' }}>
                      {role}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (editingStaff) {
                    try {
                      await api.updateStaff(editingStaff.id, {
                        name: editingStaff.name.trim(),
                        role: editingStaff.role,
                        phone: editingStaff.phone || '',
                        pinCode: editingStaff.pinCode || '1234',
                        baseSalaryCents: editingStaff.baseSalaryCents || 1800000,
                      });
                      setEditingStaff(null);
                      loadAdmin();
                      Alert.alert('Saved', 'Staff updated');
                    } catch (err) {
                      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update staff');
                    }
                    return;
                  }
                  if (!newStaffName.trim() || !newStaffEmail.trim()) return;
                  try {
                    await api.createStaff({
                      name: newStaffName.trim(),
                      email: newStaffEmail.trim(),
                      password: newStaffPass || 'Demo1234!',
                      role: newStaffRole,
                      phone: newStaffPhone.trim() || '0000000000',
                      aadharNumber: '0000-0000-0000',
                      address: 'Restaurant',
                      joiningDate: new Date().toISOString().slice(0, 10),
                      baseSalaryCents: Math.round(Number(newStaffSalary || 18000) * 100),
                    });
                    setNewStaffName('');
                    setNewStaffEmail('');
                    setNewStaffPhone('');
                    loadAdmin();
                    Alert.alert('Added', 'Staff account created');
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add staff');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>{editingStaff ? '💾 Save Staff' : '+ Add Staff'}</Text>
              </Pressable>
              {editingStaff && (
                <Pressable
                  style={[styles.secondaryBtn, { justifyContent: 'center' }]}
                  onPress={() => setEditingStaff(null)}
                >
                  <Text style={{ fontWeight: '700', fontSize: 12 }}>Cancel</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>👥 User Database ({staffList.length})</Text>
            {staffList.map((s) => (
              <View key={s.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 14 }}>
                    {s.name} ({s.role})
                  </Text>
                  <Text style={styles.meta}>
                    {s.email} · PIN: {s.pinCode || '1234'}
                  </Text>
                </View>
                <Pressable
                  style={[styles.miniBtn, { backgroundColor: '#ffd814' }]}
                  onPress={() => setEditingStaff(s)}
                >
                  <Text style={styles.miniBtnText}>✏️</Text>
                </Pressable>
                <Pressable
                  style={[styles.pillBtn, { backgroundColor: s.isActive !== false ? '#dcfce7' : '#fee2e2' }]}
                  onPress={async () => {
                    await api.updateStaff(s.id, { isActive: s.isActive === false });
                    loadAdmin();
                  }}
                >
                  <Text style={{ fontWeight: '800', fontSize: 11, color: s.isActive !== false ? '#166534' : '#991b1b' }}>
                    {s.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>💵 Generate Payroll</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {staffList.map((s) => (
                <Pressable
                  key={s.id}
                  style={[styles.roleChip, payStaffId === s.id && styles.roleChipActive]}
                  onPress={() => setPayStaffId(s.id)}
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>{s.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" placeholder="Days" value={payDays} onChangeText={setPayDays} />
              <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" placeholder="Bonus ₹" value={payBonus} onChangeText={setPayBonus} />
              <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" placeholder="Deduct ₹" value={payDeductions} onChangeText={setPayDeductions} />
            </View>
            <Pressable
              style={styles.primaryBtn}
              onPress={async () => {
                if (!payStaffId) return;
                try {
                  await api.createPayroll({
                    staffId: payStaffId,
                    payMonth: new Date().toISOString().slice(0, 7),
                    daysWorked: Math.max(1, Number(payDays || 26)),
                    bonusCents: Math.round(Number(payBonus || 0) * 100),
                    deductionsCents: Math.round(Number(payDeductions || 0) * 100),
                    paymentMode: 'BANK',
                  });
                  loadAdmin();
                  Alert.alert('Payroll', 'Payroll record generated');
                } catch (err) {
                  Alert.alert('Error', err instanceof Error ? err.message : 'Unable to create payroll');
                }
              }}
            >
              <Text style={styles.primaryBtnText}>+ Create Payroll Record</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>💵 Payroll Records ({payroll.length})</Text>
            {payroll.length === 0 ? (
              <Text style={styles.meta}>No payroll records yet.</Text>
            ) : (
              payroll.map((p) => (
                <View key={p.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', fontSize: 13 }}>
                      {p.staffName} · {p.payMonth}
                    </Text>
                    <Text style={styles.meta}>
                      Net: {formatCurrency(p.netPayCents)} · {p.status}
                    </Text>
                  </View>
                  {p.status !== 'PAID' && (
                    <Pressable
                      style={styles.releaseBtn}
                      onPress={async () => {
                        await api.markPayrollPaid(p.id);
                        loadAdmin();
                      }}
                    >
                      <Text style={{ fontWeight: '700', fontSize: 11 }}>Mark Paid</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        </>
      )}

      {adminTab === 'activity' && (
        <>
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <Text style={styles.heading}>📊 Sales Report</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {([['today', 'Today'], ['7d', '7 Days'], ['30d', '30 Days']] as const).map(([rng, lbl]) => (
                  <Pressable
                    key={rng}
                    style={[styles.roleChip, reportRange === rng && styles.roleChipActive]}
                    onPress={() => setReportRange(rng)}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 11 }}>{lbl}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            {!report ? (
              <Text style={styles.meta}>Loading report...</Text>
            ) : (
              <View style={{ gap: 10 }}>
                <View style={styles.metricRow}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricVal}>{formatCurrency(report.netRevenueCents)}</Text>
                    <Text style={styles.meta}>Net Revenue</Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricVal}>{report.paidBillsCount}</Text>
                    <Text style={styles.meta}>Paid Bills</Text>
                  </View>
                </View>
                <View style={styles.metricRow}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricVal}>{formatCurrency(report.taxCollectedCents)}</Text>
                    <Text style={styles.meta}>GST Collected</Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricVal}>{formatCurrency(report.grossSalesCents)}</Text>
                    <Text style={styles.meta}>Gross Sales</Text>
                  </View>
                </View>
                {report.topItems && report.topItems.length > 0 && (
                  <View style={{ gap: 4, borderTopWidth: 1, borderColor: '#eee', paddingTop: 8 }}>
                    <Text style={{ fontWeight: '800', fontSize: 13 }}>🔥 Top Selling Items</Text>
                    {report.topItems.slice(0, 5).map((ti) => (
                      <View key={ti.itemName} style={styles.listRow}>
                        <Text style={{ fontWeight: '700', fontSize: 12 }}>{ti.quantity}× {ti.itemName}</Text>
                        <Text style={{ fontWeight: '800', fontSize: 12, color: '#007600' }}>
                          {formatCurrency(ti.revenueCents)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>⚡ Staff Efficiency ({metrics.length})</Text>
            {metrics.map((m) => (
              <View key={m.staffId} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 13 }}>
                    {m.name} ({m.role})
                  </Text>
                  <Text style={styles.meta}>
                    Orders: {m.ordersToday} · Revenue: {formatCurrency(m.revenueTodayCents)}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>📜 Recent Staff Activity</Text>
            {logs.map((l) => (
              <View key={l.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', fontSize: 13 }}>
                    {l.staffName} · {l.action} ({l.source})
                  </Text>
                  <Text style={styles.meta}>{l.details || l.createdAt}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      {adminTab === 'mobile' && (
        <View style={styles.card}>
          <Text style={styles.heading}>📱 Mobile App &amp; Direct APK</Text>
          <Text style={styles.meta}>Download or share the latest BistroPOS Android APK:</Text>
          <Text style={{ fontSize: 12, color: '#007185', fontWeight: '700' }}>{APK_URL}</Text>
          {apkBuild && (
            <Text style={styles.meta}>
              Latest Build (#{apkBuild.runId} · {apkBuild.headSha}): {apkBuild.status}{' '}
              {apkBuild.conclusion || ''}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Pressable
              style={[styles.primaryBtn, { flex: 1 }]}
              onPress={() => void Linking.openURL(APK_URL)}
            >
              <Text style={styles.primaryBtnText}>⬇️ Download APK</Text>
            </Pressable>
            <Pressable
              style={[styles.secondaryBtn, { flex: 1, alignItems: 'center', justifyContent: 'center' }]}
              onPress={() => void Share.share({ message: `BistroPOS Android APK: ${APK_URL}` })}
            >
              <Text style={{ fontWeight: '800', fontSize: 12 }}>📤 Share Link</Text>
            </Pressable>
          </View>
          <TextInput
            style={styles.input}
            placeholder="GitHub Token (optional if set on server)"
            secureTextEntry
            autoCapitalize="none"
            value={githubPat}
            onChangeText={setGithubPat}
          />
          <Pressable
            disabled={busy}
            style={[styles.secondaryBtn, { alignItems: 'center', marginTop: 4 }]}
            onPress={async () => {
              setBusy(true);
              try {
                const res = await api.triggerApkBuild(githubPat.trim() || undefined);
                Alert.alert('APK Build', res.message);
                loadAdmin();
              } catch (err) {
                Alert.alert('APK Build', err instanceof Error ? err.message : 'Unable to trigger build');
              } finally {
                setBusy(false);
              }
            }}
          >
            <Text style={{ fontWeight: '800', fontSize: 12 }}>🔨 Build Update APK Now</Text>
          </Pressable>
        </View>
      )}

      {adminTab === 'backup' && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>🩺 Self-Diagnosis &amp; Auto-Heal</Text>
            <Text style={styles.meta}>
              Validates DB integrity, table sync, configs, and backups, and auto-fixes safe issues.
            </Text>
            <Pressable
              disabled={busy}
              style={styles.primaryBtn}
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await api.runSystemDiagnosis(true);
                  setDiagReport(res.report);
                  loadAdmin();
                  Alert.alert(res.report.overallStatus, res.report.summary);
                } catch (err) {
                  Alert.alert('Diagnosis Error', err instanceof Error ? err.message : 'Failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>🔍 Run Self-Diagnosis &amp; Auto-Fix</Text>
            </Pressable>
            {diagReport &&
              diagReport.checks.map((c) => (
                <View key={c.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', fontSize: 12 }}>
                      {c.status === 'OK' ? '✅' : c.status === 'FIXED' ? '🛠️' : '❌'} {c.name}
                    </Text>
                    <Text style={styles.meta}>{c.details}</Text>
                  </View>
                </View>
              ))}
          </View>

          {backupSettings && (
            <View style={styles.card}>
              <Text style={styles.heading}>⏰ Auto-Backup Schedule</Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Auto-Backup Enabled</Text>
                <Switch
                  value={backupSettings.autoBackupEnabled}
                  onValueChange={(val) =>
                    setBackupSettings({ ...backupSettings, autoBackupEnabled: val })
                  }
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Full Code+DB (hrs)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={String(backupSettings.fullBackupIntervalHours)}
                    onChangeText={(v) =>
                      setBackupSettings({
                        ...backupSettings,
                        fullBackupIntervalHours: Math.max(1, Number(v || 12)),
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>DB Backup (hrs)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={String(backupSettings.dbBackupIntervalHours)}
                    onChangeText={(v) =>
                      setBackupSettings({
                        ...backupSettings,
                        dbBackupIntervalHours: Math.max(1, Number(v || 4)),
                      })
                    }
                  />
                </View>
              </View>
              <Pressable
                style={styles.primaryBtn}
                onPress={async () => {
                  const res = await api.updateBackupSettings(backupSettings);
                  setBackupSettings(res.settings);
                  Alert.alert('Saved', 'Auto-backup schedule saved!');
                }}
              >
                <Text style={styles.primaryBtnText}>💾 Save Backup Schedule</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.heading}>💾 Backups &amp; Safe Restore ({backups.length})</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                disabled={busy}
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await api.createBackup('FULL');
                    loadAdmin();
                    Alert.alert('Backup', 'Full Code + DB backup created!');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>📦 Full Backup</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                style={[styles.secondaryBtn, { flex: 1, alignItems: 'center', justifyContent: 'center' }]}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await api.createBackup('DB');
                    loadAdmin();
                    Alert.alert('Backup', 'Database backup created!');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Text style={{ fontWeight: '800', fontSize: 12 }}>🗄️ DB Backup</Text>
              </Pressable>
            </View>
            {backups.map((b) => (
              <View key={b.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 12 }}>
                    {b.type} · {b.fileName}
                  </Text>
                  <Text style={styles.meta}>
                    {b.trigger} · {(b.sizeBytes / 1024).toFixed(1)} KB · {b.summary}
                  </Text>
                </View>
                <Pressable
                  style={styles.releaseBtn}
                  onPress={() =>
                    Alert.alert(
                      'Safe Restore?',
                      `Validate & restore from ${b.fileName}? A pre-restore safety snapshot will be created first.`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Restore',
                          onPress: async () => {
                            try {
                              const r = await api.restoreBackup(b.id);
                              loadAdmin();
                              Alert.alert('Restored Safely', r.summary);
                            } catch (err) {
                              Alert.alert('Aborted', err instanceof Error ? err.message : 'Restore failed');
                            }
                          },
                        },
                      ]
                    )
                  }
                >
                  <Text style={{ fontWeight: '700', fontSize: 11 }}>♻️ Restore</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}

      <Modal
        visible={Boolean(detailItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailItem(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 }}>
          <View style={[styles.card, { maxHeight: '85%' }]}>
            {detailItem && (() => {
              const ings = recipesMap[detailItem.id] || [];
              return (
                <ScrollView contentContainerStyle={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.heading, { flex: 1 }]}>
                      {detailItem.name} {detailItem.nameTa ? `· ${detailItem.nameTa}` : ''}
                    </Text>
                    <Pressable style={styles.miniBtn} onPress={() => setDetailItem(null)}>
                      <Text style={{ fontWeight: '800' }}>✕</Text>
                    </Pressable>
                  </View>
                  {detailItem.imageUrl ? (
                    <Image
                      source={{ uri: detailItem.imageUrl }}
                      style={{ width: '100%', height: 140, borderRadius: 8, backgroundColor: '#f7f7f7' }}
                      resizeMode="cover"
                    />
                  ) : null}
                  <Text style={styles.meta}>
                    {detailItem.isVeg ? '🟢 VEG' : '🔴 NON-VEG'} · {detailItem.categoryName} · {detailItem.kitchenStation}
                  </Text>
                  <Text style={{ fontWeight: '800', fontSize: 15 }}>
                    {formatCurrency(detailItem.priceCents)} · GST {(detailItem.taxRateBps / 100).toFixed(0)}% ·{' '}
                    {detailItem.isAvailable ? 'ENABLED' : 'DISABLED'}
                  </Text>
                  {detailItem.description ? <Text style={styles.meta}>{detailItem.description}</Text> : null}
                  <View style={{ borderTopWidth: 1, borderColor: '#eee', paddingTop: 8, gap: 6 }}>
                    <Text style={{ fontWeight: '800', fontSize: 14 }}>
                      🥗 Full Ingredients / Portion ({ings.length})
                    </Text>
                    {ings.length === 0 ? (
                      <Text style={styles.meta}>No ingredients prepared yet.</Text>
                    ) : (
                      ings.map((ing) => (
                        <View key={ing.id} style={styles.listRow}>
                          <Text style={{ fontWeight: '700', fontSize: 13 }}>{ing.ingredientName}</Text>
                          <Text style={styles.meta}>
                            {ing.qtyPerPortion} {ing.unit} (Stock: {ing.currentStockQty} {ing.unit})
                          </Text>
                        </View>
                      ))
                    )}
                    <Pressable
                      disabled={busy}
                      style={styles.primaryBtn}
                      onPress={async () => {
                        setBusy(true);
                        try {
                          const r = await api.generateAiIngredients(detailItem.id);
                          loadAdmin();
                          Alert.alert('Gemini AI', `Prepared ${r.ingredients.length} ingredients!`);
                        } catch (err) {
                          Alert.alert('Error', err instanceof Error ? err.message : 'AI generation failed');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Text style={styles.primaryBtnText}>✨ Generate Full Ingredients (Gemini AI)</Text>
                    </Pressable>
                  </View>
                </ScrollView>
              );
            })()}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#0f1111' },
  headerCard: { gap: 10 },
  panelTitle: { fontSize: 22, fontWeight: '800', color: '#0f1111' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  navPill: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d5d9d9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  navPillActive: {
    backgroundColor: '#ffd814',
    borderColor: '#f08804',
  },
  navPillText: { fontSize: 13, fontWeight: '700', color: '#0f1111' },
  navPillTextActive: { fontWeight: '800', color: '#0f1111' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#d5d9d9',
  },
  menuCard: {
    borderTopWidth: 1,
    borderColor: '#f0f0f0',
    paddingTop: 10,
  },
  heading: { fontSize: 16, fontWeight: '800', color: '#0f1111' },
  label: { fontSize: 12, fontWeight: '700', color: '#565959', marginTop: 2 },
  meta: { fontSize: 12, color: '#565959' },
  input: {
    backgroundColor: '#f7fafa',
    borderWidth: 1,
    borderColor: '#d5d9d9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  primaryBtn: {
    backgroundColor: '#ffd814',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontWeight: '800', color: '#0f1111', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: '#f0f2f2',
    borderWidth: 1,
    borderColor: '#d5d9d9',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  miniBtnText: { fontWeight: '700', fontSize: 11, color: '#0f1111' },
  modeBtn: {
    borderWidth: 1,
    borderColor: '#d5d9d9',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#f7fafa',
  },
  modeBtnActive: {
    borderWidth: 2,
    borderColor: '#007185',
    backgroundColor: '#e6f7fa',
  },
  modeTitle: { fontWeight: '800', fontSize: 14, color: '#0f1111' },
  modeSub: { fontSize: 12, color: '#565959', marginTop: 2 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '700', color: '#0f1111' },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#f0f0f0',
    paddingTop: 8,
    gap: 8,
  },
  pillBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  roleChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#f0f2f2',
    borderWidth: 1,
    borderColor: '#d5d9d9',
  },
  roleChipActive: { backgroundColor: '#febd69', borderColor: '#f08804' },
  releaseBtn: {
    backgroundColor: '#ffd814',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  logoutBtn: {
    marginTop: 4,
    backgroundColor: '#232f3e',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  metricRow: { flexDirection: 'row', gap: 10 },
  metricBox: {
    flex: 1,
    backgroundColor: '#f7fafa',
    borderWidth: 1,
    borderColor: '#d5d9d9',
    borderRadius: 8,
    padding: 10,
  },
  metricVal: { fontSize: 16, fontWeight: '800', color: '#007185' },
});
