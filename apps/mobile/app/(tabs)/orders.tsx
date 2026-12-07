import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrency, type KotStatus, type RestaurantOrder } from '@amazon-model/shared';
import { playStatusTone } from '../../src/sound';
import { useMobileStore } from '../../src/store';

const DEFAULT_STATIONS = ['All', 'Main Kitchen', 'Tandoor & Grill', 'Beverage Bar', 'Dessert Counter'];

function formatMinSec(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export default function KitchenAndDeliveryScreen() {
  const { api, user, loginWaiter, logout } = useMobileStore();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [stations, setStations] = useState<string[]>(DEFAULT_STATIONS);
  const [station, setStation] = useState('All');
  const [viewMode, setViewMode] = useState<'kds' | 'delivery'>('kds');
  const [serviceMode, setServiceMode] = useState<'WAITER_COLLECT' | 'SERVER_ASSISTANCE'>('WAITER_COLLECT');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadOrders = useCallback(() => {
    Promise.all([api.getOrders(), api.getConfig().catch(() => null)])
      .then(([res, cfg]) => {
        setOrders(res.orders);
        if (cfg?.billSettings?.serviceMode) {
          setServiceMode(cfg.billSettings.serviceMode);
        }
        if (cfg?.kitchens && cfg.kitchens.length > 0) {
          setStations(['All', ...cfg.kitchens.filter((k) => k.isActive).map((k) => k.name)]);
        }
      })
      .catch(() => {});
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  useEffect(() => {
    const fetchT = setInterval(loadOrders, 4000);
    const tickT = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(fetchT);
      clearInterval(tickT);
    };
  }, [loadOrders]);

  const advanceDish = async (orderId: string, itemId: string, nextStatus: KotStatus) => {
    try {
      await api.updateItemKotStatus(orderId, itemId, nextStatus);
      loadOrders();
    } catch (err) {
      Alert.alert('KDS Error', err instanceof Error ? err.message : 'Unable to update status');
    }
  };

  const handleDeliver = async (orderId: string) => {
    try {
      await api.markDelivered(orderId);
      Alert.alert('Completed', 'Takeaway order handed over at Delivery Counter.');
      loadOrders();
    } catch (err) {
      Alert.alert('Delivery Error', err instanceof Error ? err.message : 'Unable to deliver');
    }
  };

  const kdsOrders = orders.filter(
    (o) =>
      o.status !== 'CANCELLED' &&
      !o.deliveredAt &&
      (o.status !== 'PAID' || o.orderType === 'TAKEAWAY') &&
      o.items.some(
        (i) => i.kotSent && i.kotStatus !== 'SERVED' && (station === 'All' || i.kitchenStation === station)
      )
  );

  const deliveryOrders = orders.filter((o) => {
    if (o.status === 'CANCELLED' || o.deliveredAt) return false;
    const hasReady = o.items.some((i) => i.kotStatus === 'READY');
    if (serviceMode === 'SERVER_ASSISTANCE') {
      return o.orderType === 'TAKEAWAY' || (o.orderType === 'DINE_IN' && hasReady);
    }
    // WAITER_COLLECT mode: Waiters see only their own assigned orders with READY dishes; plus Takeaway
    if (o.orderType === 'DINE_IN') {
      if (user?.role === 'WAITER' && o.staffId !== user.id) return false;
      return hasReady;
    }
    return o.orderType === 'TAKEAWAY';
  });

  return (
    <View style={styles.container}>
      <View style={styles.staffCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {user ? (
            <>
              <Text style={styles.name}>
                {user.name} ({user.role})
              </Text>
              <Pressable style={styles.btnSmall} onPress={logout}>
                <Text style={styles.btnText}>Sign out</Text>
              </Pressable>
            </>
          ) : (
            <Pressable style={[styles.btnPrimary, { flex: 1 }]} onPress={loginWaiter}>
              <Text style={styles.btnText}>Quick Sign In (Waiter: Maya Lin)</Text>
            </Pressable>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            style={[styles.modeBtn, viewMode === 'kds' && styles.modeBtnActive]}
            onPress={() => setViewMode('kds')}
          >
            <Text style={styles.btnText}>🍳 Kitchen ({kdsOrders.length})</Text>
          </Pressable>
          <Pressable
            style={[styles.modeBtn, viewMode === 'delivery' && styles.modeBtnActive]}
            onPress={() => setViewMode('delivery')}
          >
            <Text style={styles.btnText}>
              {serviceMode === 'SERVER_ASSISTANCE'
                ? `🛎️ Server Queue (${deliveryOrders.length})`
                : `🍽️ Serve Queue (${deliveryOrders.length})`}
            </Text>
          </Pressable>
        </View>
      </View>

      {viewMode === 'kds' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stationBar}>
            {stations.map((s) => (
              <Pressable
                key={s}
                onPress={() => setStation(s)}
                style={[styles.stationPill, station === s && styles.stationActive]}
              >
                <Text style={styles.stationText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <FlatList
            data={kdsOrders}
            keyExtractor={(o) => o.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.empty}>No active dishes in {station}.</Text>}
            renderItem={({ item: order }) => {
              const items = order.items.filter(
                (i) => i.kotSent && (station === 'All' || i.kitchenStation === station)
              );
              return (
                <View style={styles.card}>
                  <View style={styles.row}>
                    <Text style={styles.bill}>
                      {order.tableNumber || order.tokenNumber || order.orderType} · {order.billNumber}
                    </Text>
                    <Text style={styles.status}>
                      {order.orderType === 'TAKEAWAY' ? (order.paidAt ? '💳 PAID' : '⏳ UNPAID') : order.status}
                    </Text>
                  </View>

                  {items.map((dish) => {
                    const startMs = dish.preparingAt
                      ? new Date(dish.preparingAt).getTime()
                      : order.kotSentAt
                        ? new Date(order.kotSentAt).getTime()
                        : new Date(order.createdAt).getTime();
                    const elapsed = (dish.servedAt ? new Date(dish.servedAt).getTime() : nowMs) - startMs;

                    return (
                      <View key={dish.id} style={styles.dishRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dishName}>
                            {dish.quantity}× {dish.itemName} [{dish.kotStatus}]
                          </Text>
                          {dish.notes ? <Text style={styles.note}>Note: {dish.notes}</Text> : null}
                          <Text style={styles.timer}>⏱️ {formatMinSec(elapsed)}</Text>
                        </View>
                        {dish.kotStatus === 'NEW' && (
                          <Pressable
                            style={styles.btnPrepare}
                            onPress={() => advanceDish(order.id, dish.id, 'PREPARING')}
                          >
                            <Text style={styles.btnText}>Prepare</Text>
                          </Pressable>
                        )}
                        {dish.kotStatus === 'PREPARING' && (
                          <Pressable
                            style={styles.btnReady}
                            onPress={() => advanceDish(order.id, dish.id, 'READY')}
                          >
                            <Text style={styles.btnText}>Ready</Text>
                          </Pressable>
                        )}
                        {dish.kotStatus === 'READY' && (
                          <Pressable
                            style={{ backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                            onPress={() => advanceDish(order.id, dish.id, 'SERVED')}
                          >
                            <Text style={{ fontWeight: '800', fontSize: 11, color: '#ffffff' }}>
                              {serviceMode === 'SERVER_ASSISTANCE' ? '🛎️ Serve Now' : '🔔 Collect & Serve'}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            }}
          />
        </>
      ) : (
        <FlatList
          data={deliveryOrders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>No takeaway tokens at Delivery Counter.</Text>}
          renderItem={({ item: o }) => {
            const allReady =
              o.items.length > 0 &&
              o.items.every((i) => i.kotStatus === 'READY' || i.kotStatus === 'SERVED');
            const hasReady = o.items.some((i) => i.kotStatus === 'READY');
            const readyToCollect =
              (o.orderType === 'DINE_IN' && serviceMode === 'SERVER_ASSISTANCE' && hasReady) ||
              (Boolean(o.paidAt) && allReady);
            const tokenLabel = o.orderType === 'DINE_IN' ? `Table ${o.tableNumber || ''}` : o.tokenNumber || o.billNumber;
            const readyItems = o.items.filter((i) => i.kotStatus === 'READY');
            const isWaiterDineIn = o.orderType === 'DINE_IN' && serviceMode === 'WAITER_COLLECT';
            return (
              <View style={[styles.card, readyToCollect && { borderColor: '#007600', borderWidth: 2 }]}>
                <View style={styles.row}>
                  <Text style={styles.bill}>
                    {o.orderType === 'DINE_IN' ? `🍽️ ${o.tableNumber || 'Table'}` : o.tokenNumber || 'TAKEAWAY'} · {o.billNumber}
                  </Text>
                  <Text style={{ fontWeight: '700', color: o.paidAt || o.orderType === 'DINE_IN' ? '#007600' : '#b12704' }}>
                    {o.orderType === 'DINE_IN' ? 'DINE-IN' : o.paidAt ? 'PAID' : 'UNPAID'} · {allReady ? 'READY' : hasReady ? 'PARTIAL READY' : o.status}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  {formatCurrency(o.totalCents)} · {o.items.map((i) => `${i.quantity}× ${i.itemName} [${i.kotStatus}]`).join(', ')}
                </Text>
                {isWaiterDineIn && readyItems.length > 0 && (
                  <View style={{ gap: 6 }}>
                    {readyItems.map((ri) => (
                      <Pressable
                        key={ri.id}
                        style={[styles.btnServed, { paddingVertical: 10, alignItems: 'center' }]}
                        onPress={() => advanceDish(o.id, ri.id, 'SERVED')}
                      >
                        <Text style={styles.btnText}>
                          ✅ Collected &amp; Served: {ri.quantity}× {ri.itemName}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {!isWaiterDineIn && readyToCollect && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable
                      style={[styles.btnSmall, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 }]}
                      onPress={() => {
                        playStatusTone('READY');
                        if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                          window.speechSynthesis.cancel();
                          window.speechSynthesis.speak(
                            new SpeechSynthesisUtterance(`Token number ${tokenLabel.replace(/-/g, ' ')} is ready for pickup`)
                          );
                        } else {
                          Alert.alert('🔊 Calling Token', `Token ${tokenLabel} is ready for pickup!`);
                        }
                      }}
                    >
                      <Text style={styles.btnText}>🔊 Play Token #</Text>
                    </Pressable>
                    <Pressable style={[styles.btnPrimary, { flex: 1.4 }]} onPress={() => handleDeliver(o.id)}>
                      <Text style={styles.btnText}>🛍️ Complete</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  staffCard: { backgroundColor: '#fff', padding: 12, borderBottomWidth: 1, borderColor: '#d5d9d9', gap: 10 },
  name: { fontSize: 15, fontWeight: '700' },
  btnPrimary: { backgroundColor: '#ffd814', paddingVertical: 10, borderRadius: 18, alignItems: 'center' },
  btnSmall: { backgroundColor: '#f0f2f2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  modeBtn: { flex: 1, backgroundColor: '#f0f2f2', paddingVertical: 8, borderRadius: 16, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#febd69' },
  stationBar: { maxHeight: 46, backgroundColor: '#232f3e', paddingHorizontal: 10 },
  stationPill: { paddingHorizontal: 12, paddingVertical: 6, marginVertical: 7, marginRight: 8, borderRadius: 14, backgroundColor: '#37475a' },
  stationActive: { backgroundColor: '#febd69' },
  stationText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  btnText: { fontWeight: '700', color: '#0f1111', fontSize: 13 },
  list: { padding: 12, gap: 10 },
  empty: { textAlign: 'center', color: '#565959', marginTop: 24 },
  card: { backgroundColor: '#fff', padding: 12, borderRadius: 8, gap: 8, borderWidth: 1, borderColor: '#d5d9d9' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bill: { fontWeight: '800', fontSize: 15 },
  status: { fontWeight: '700', color: '#007185', fontSize: 12 },
  meta: { fontSize: 13, color: '#565959' },
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: '#f0f0f0', paddingTop: 8 },
  dishName: { fontWeight: '700', fontSize: 14 },
  note: { fontSize: 12, color: '#b12704' },
  timer: { fontSize: 12, color: '#b76e00', fontWeight: '700' },
  btnPrepare: { backgroundColor: '#ffd814', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  btnReady: { backgroundColor: '#ffa41c', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  btnServed: { backgroundColor: '#d4edda', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
});
