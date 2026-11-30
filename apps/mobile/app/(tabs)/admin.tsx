import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatCurrency,
  type AdminConfig,
  type DailyReport,
  type DiningTable,
  type MenuCategory,
  type MenuItem,
  type StaffActivityLog,
  type StaffRole,
  type StaffUser,
} from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

type AdminTab = 'settings' | 'menu' | 'tables' | 'staff' | 'reports';

export default function MobileAdminScreen() {
  const { api, user, logout } = useMobileStore();
  const [adminTab, setAdminTab] = useState<AdminTab>('settings');
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [logs, setLogs] = useState<StaffActivityLog[]>([]);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [busy, setBusy] = useState(false);

  // Settings form
  const [restName, setRestName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [upiVpa, setUpiVpa] = useState('');

  // Quick Add Menu Item
  const [menuSearch, setMenuSearch] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');

  // Quick Add Table
  const [newTableNum, setNewTableNum] = useState('');
  const [newTableZone, setNewTableZone] = useState('Main Hall');
  const [newTableCap, setNewTableCap] = useState('4');

  // Quick Add Staff
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPass, setNewStaffPass] = useState('Demo1234!');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('WAITER');

  const loadAdmin = useCallback(() => {
    Promise.all([
      api.getConfig(),
      api.getTables(true),
      api.getMenu({ includeUnavailable: true }),
      api.getStaff(),
      api.getStaffAnalytics(),
      api.getDailyReport({ range: 'today' }),
    ])
      .then(([cfg, tRes, mRes, sRes, aRes, rRes]) => {
        setConfig(cfg);
        setRestName(cfg.billSettings.restaurantName || '');
        setPhone(cfg.billSettings.phone || '');
        setAddress(cfg.billSettings.addressLine || '');
        setGstin(cfg.billSettings.gstin || '');
        setUpiVpa(cfg.billSettings.upiVpa || '');
        setTables(tRes.tables);
        setMenuItems(mRes.items);
        setCategories(mRes.categories);
        setStaffList(sRes.staff);
        setLogs(aRes.logs.slice(0, 20));
        setReport(rRes.report);
      })
      .catch(() => {});
  }, [api]);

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
          Sign in with an Administrator / Manager account to access full controls.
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
    ? menuItems.filter((i) => i.name.toLowerCase().includes(menuSearch.trim().toLowerCase()))
    : menuItems;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.subTabBar}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 12, alignItems: 'center' }}
      >
        {(
          [
            ['settings', '⚙️ Settings'],
            ['menu', `🍽️ Menu (${menuItems.length})`],
            ['tables', `🪑 Tables (${tables.length})`],
            ['staff', `👥 Staff (${staffList.length})`],
            ['reports', '📊 Reports'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            style={[styles.subTabBtn, adminTab === key && styles.subTabBtnActive]}
            onPress={() => setAdminTab(key)}
          >
            <Text style={[styles.subTabText, adminTab === key && styles.subTabTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 28 }}>
        {adminTab === 'settings' && (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>🏢 {bs?.restaurantName || 'BistroPOS'} · Admin Control</Text>
              <Text style={styles.meta}>
                Signed in as {user.name} ({user.role})
              </Text>
              <Pressable style={styles.logoutBtn} onPress={logout}>
                <Text style={styles.logoutText}>🔄 Switch User / Sign Out</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>🧾 Restaurant &amp; UPI Details</Text>
              <Text style={styles.label}>Restaurant Name</Text>
              <TextInput style={styles.input} value={restName} onChangeText={setRestName} placeholder="Restaurant Name" />
              <Text style={styles.label}>Phone</Text>
              <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Phone Number" />
              <Text style={styles.label}>Address</Text>
              <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Address Line" />
              <Text style={styles.label}>GSTIN</Text>
              <TextInput style={styles.input} value={gstin} onChangeText={setGstin} placeholder="GSTIN" />
              <Text style={styles.label}>Merchant UPI ID (VPA)</Text>
              <TextInput style={styles.input} value={upiVpa} onChangeText={setUpiVpa} placeholder="e.g. bistro@okicici" autoCapitalize="none" />
              <Pressable
                disabled={busy}
                style={styles.primaryBtn}
                onPress={() =>
                  void updateSetting(
                    {
                      restaurantName: restName.trim(),
                      phone: phone.trim(),
                      addressLine: address.trim(),
                      gstin: gstin.trim(),
                      upiVpa: upiVpa.trim(),
                    },
                    'Restaurant & UPI settings saved'
                  )
                }
              >
                <Text style={styles.primaryBtnText}>💾 Save Restaurant Settings</Text>
              </Pressable>
            </View>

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
              <Text style={styles.heading}>🔔 Staff Alert Settings</Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Staff Alert Tone</Text>
                <Switch
                  value={bs?.enableStaffAlertTone ?? true}
                  onValueChange={(val) =>
                    void updateSetting({ enableStaffAlertTone: val }, `Alert tone ${val ? 'enabled' : 'disabled'}`)
                  }
                />
              </View>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Staff Vibration Alerts</Text>
                <Switch
                  value={bs?.enableStaffVibration ?? true}
                  onValueChange={(val) =>
                    void updateSetting({ enableStaffVibration: val }, `Vibration ${val ? 'enabled' : 'disabled'}`)
                  }
                />
              </View>
            </View>
          </>
        )}

        {adminTab === 'menu' && (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>+ Quick Add Menu Item</Text>
              <TextInput
                style={styles.input}
                placeholder="Dish Name (e.g. Chicken 65)"
                value={newItemName}
                onChangeText={setNewItemName}
              />
              <TextInput
                style={styles.input}
                placeholder="Price in ₹ (e.g. 180)"
                keyboardType="numeric"
                value={newItemPrice}
                onChangeText={setNewItemPrice}
              />
              <Pressable
                style={styles.primaryBtn}
                onPress={async () => {
                  const rupees = Number(newItemPrice);
                  if (!newItemName.trim() || !rupees || rupees <= 0) {
                    Alert.alert('Invalid', 'Enter dish name and valid price in ₹');
                    return;
                  }
                  try {
                    await api.createMenuItem({
                      name: newItemName.trim(),
                      categoryId: categories[0]?.id || 'mcat_starters',
                      kitchenStation: 'Main Kitchen',
                      description: '',
                      imageUrl: '',
                      priceCents: Math.round(rupees * 100),
                      taxRateBps: bs?.defaultTaxRateBps ?? 500,
                      isVeg: true,
                    });
                    setNewItemName('');
                    setNewItemPrice('');
                    loadAdmin();
                    Alert.alert('Added', 'Menu item created!');
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add item');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>+ Add Dish</Text>
              </Pressable>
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
                <View key={item.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', fontSize: 14 }}>
                      {item.isVeg ? '🟢' : '🔴'} {item.name}
                    </Text>
                    <Text style={styles.meta}>
                      {formatCurrency(item.priceCents)} · {item.kitchenStation}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.pillBtn, { backgroundColor: item.isAvailable ? '#dcfce7' : '#fee2e2' }]}
                    onPress={async () => {
                      await api.toggleMenuItemAvailability(item.id, !item.isAvailable);
                      loadAdmin();
                    }}
                  >
                    <Text style={{ fontWeight: '800', fontSize: 11, color: item.isAvailable ? '#166534' : '#991b1b' }}>
                      {item.isAvailable ? 'ENABLED' : 'DISABLED'}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}

        {adminTab === 'tables' && (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>+ Add Dining Table</Text>
              <TextInput style={styles.input} placeholder="Table Number (e.g. T9)" value={newTableNum} onChangeText={setNewTableNum} />
              <TextInput style={styles.input} placeholder="Zone (e.g. Main Hall)" value={newTableZone} onChangeText={setNewTableZone} />
              <TextInput style={styles.input} placeholder="Seats" keyboardType="numeric" value={newTableCap} onChangeText={setNewTableCap} />
              <Pressable
                style={styles.primaryBtn}
                onPress={async () => {
                  if (!newTableNum.trim()) return;
                  try {
                    await api.createTable({
                      tableNumber: newTableNum.trim(),
                      zone: newTableZone.trim() || 'Main Hall',
                      capacity: Math.max(1, Number(newTableCap || 4)),
                    });
                    setNewTableNum('');
                    loadAdmin();
                    Alert.alert('Added', 'Table created');
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add table');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>+ Create Table</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>🪑 All Tables ({tables.length})</Text>
              {tables.map((t) => (
                <View key={t.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', fontSize: 15 }}>{t.tableNumber}</Text>
                    <Text style={styles.meta}>
                      {t.zone} · {t.capacity} seats · {t.status}
                    </Text>
                  </View>
                  {t.status !== 'AVAILABLE' && (
                    <Pressable
                      style={styles.releaseBtn}
                      onPress={async () => {
                        await api.releaseTable(t.id);
                        loadAdmin();
                      }}
                    >
                      <Text style={{ fontWeight: '700', fontSize: 11, color: '#0f1111' }}>🔄 Set Available</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          </>
        )}

        {adminTab === 'staff' && (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>+ Add Staff Member</Text>
              <TextInput style={styles.input} placeholder="Full Name" value={newStaffName} onChangeText={setNewStaffName} />
              <TextInput style={styles.input} placeholder="Email / Username" autoCapitalize="none" value={newStaffEmail} onChangeText={setNewStaffEmail} />
              <TextInput style={styles.input} placeholder="Password" value={newStaffPass} onChangeText={setNewStaffPass} />
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {(['WAITER', 'CHEF', 'CASHIER', 'MANAGER'] as StaffRole[]).map((role) => (
                  <Pressable
                    key={role}
                    style={[styles.roleChip, newStaffRole === role && styles.roleChipActive]}
                    onPress={() => setNewStaffRole(role)}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 11, color: newStaffRole === role ? '#131921' : '#565959' }}>
                      {role}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={styles.primaryBtn}
                onPress={async () => {
                  if (!newStaffName.trim() || !newStaffEmail.trim()) return;
                  try {
                    await api.createStaff({
                      name: newStaffName.trim(),
                      email: newStaffEmail.trim(),
                      password: newStaffPass || 'Demo1234!',
                      role: newStaffRole,
                      phone: '0000000000',
                      aadharNumber: '0000-0000-0000',
                      address: 'Restaurant',
                      joiningDate: new Date().toISOString().slice(0, 10),
                      baseSalaryCents: 1800000,
                    });
                    setNewStaffName('');
                    setNewStaffEmail('');
                    loadAdmin();
                    Alert.alert('Added', 'Staff account created');
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add staff');
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>+ Add Staff</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>👥 Staff Directory ({staffList.length})</Text>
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
              <Text style={styles.heading}>📜 Recent Staff Activity</Text>
              {logs.length === 0 ? (
                <Text style={styles.meta}>No activity logs recorded yet.</Text>
              ) : (
                logs.map((l) => (
                  <View key={l.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '700', fontSize: 13 }}>
                        {l.staffName} · {l.action} ({l.source})
                      </Text>
                      <Text style={styles.meta}>{l.details || l.createdAt}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}

        {adminTab === 'reports' && (
          <View style={styles.card}>
            <Text style={styles.heading}>📊 Today&apos;s Sales Report</Text>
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
                <Text style={[styles.heading, { fontSize: 14, marginTop: 6 }]}>Payment Breakdown</Text>
                {Object.entries(report.byPaymentMethod).map(([method, cents]) => (
                  <View key={method} style={styles.listRow}>
                    <Text style={{ fontWeight: '700' }}>{method}</Text>
                    <Text style={{ fontWeight: '800', color: '#007600' }}>{formatCurrency(cents)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#0f1111' },
  subTabBar: { maxHeight: 52, backgroundColor: '#232f3e' },
  subTabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#37475a',
  },
  subTabBtnActive: { backgroundColor: '#febd69' },
  subTabText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  subTabTextActive: { color: '#131921', fontWeight: '800' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#d5d9d9',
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
