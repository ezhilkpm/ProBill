import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { AdminConfig, DiningTable } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

export default function MobileAdminScreen() {
  const { api, user, logout } = useMobileStore();
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [busy, setBusy] = useState(false);

  const loadAdmin = useCallback(() => {
    Promise.all([api.getConfig(), api.getTables()])
      .then(([cfg, tRes]) => {
        setConfig(cfg);
        setTables(tRes.tables);
      })
      .catch(() => {});
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      loadAdmin();
    }, [loadAdmin])
  );

  if (user?.role !== 'MANAGER') {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Manager Access Required</Text>
        <Text style={styles.meta}>Sign in with an Administrator / Manager account to access controls.</Text>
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

  const occupiedTables = tables.filter((t) => t.status !== 'AVAILABLE');

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 14, gap: 14 }}>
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
        <Text style={styles.heading}>🍽️ Kitchen-to-Table Server Mode</Text>
        <Text style={styles.meta}>
          Choose whether Waiters collect food or Server Assistance handles all ready orders in the Delivery Queue.
        </Text>
        <View style={{ gap: 8, marginTop: 6 }}>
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

      <View style={styles.card}>
        <Text style={styles.heading}>🪑 Occupied / Billed Tables ({occupiedTables.length})</Text>
        {occupiedTables.length === 0 ? (
          <Text style={styles.meta}>All dining tables are currently AVAILABLE.</Text>
        ) : (
          occupiedTables.map((t) => (
            <View key={t.id} style={styles.tableRow}>
              <View>
                <Text style={{ fontWeight: '800', fontSize: 15 }}>{t.tableNumber}</Text>
                <Text style={styles.meta}>
                  {t.zone} · {t.status}
                </Text>
              </View>
              <Pressable
                style={styles.releaseBtn}
                onPress={async () => {
                  try {
                    await api.releaseTable(t.id);
                    loadAdmin();
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Unable to release table');
                  }
                }}
              >
                <Text style={{ fontWeight: '700', fontSize: 12, color: '#0f1111' }}>🔄 Set Available</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#0f1111' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 8, borderWidth: 1, borderColor: '#d5d9d9' },
  heading: { fontSize: 16, fontWeight: '800', color: '#0f1111' },
  meta: { fontSize: 12, color: '#565959' },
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
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#f0f0f0',
    paddingTop: 8,
  },
  releaseBtn: {
    backgroundColor: '#ffd814',
    paddingHorizontal: 12,
    paddingVertical: 7,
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
});
