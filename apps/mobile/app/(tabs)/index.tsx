import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrency, getTableQueueDisplay, type DiningTable, type RestaurantOrder } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

export default function TablesScreen() {
  const { api, apiBase, setActiveOrder } = useMobileStore();
  const router = useRouter();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [tableOrders, setTableOrders] = useState<Record<string, RestaurantOrder>>({});
  const [takeaways, setTakeaways] = useState<RestaurantOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTables = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    Promise.all([api.getTables(), api.getOrders()])
      .then(([tRes, oRes]) => {
        setTables(tRes.tables);
        const map: Record<string, RestaurantOrder> = {};
        for (const o of oRes.orders) {
          if (o.tableId && o.status !== 'PAID' && o.status !== 'CANCELLED' && !map[o.tableId]) {
            map[o.tableId] = o;
          }
        }
        setTableOrders(map);
        setTakeaways(
          oRes.orders.filter(
            (o) => o.orderType === 'TAKEAWAY' && o.status !== 'PAID' && o.status !== 'CANCELLED'
          )
        );
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Unable to connect to POS API';
        setError(`${msg}\nAPI: ${apiBase}`);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [api, apiBase]);

  useFocusEffect(
    useCallback(() => {
      loadTables(false);
      const timer = setInterval(() => loadTables(true), 4000);
      return () => clearInterval(timer);
    }, [loadTables])
  );

  const handleOpenTable = async (table: DiningTable) => {
    const { order } = await api.createOrder({ tableId: table.id, orderType: 'DINE_IN' });
    setActiveOrder(order);
    if (order.status === 'BILLED') {
      router.push('/(tabs)/cart');
    } else {
      router.push(`/table/${table.id}`);
    }
  };

  const handleTakeaway = async () => {
    const { order } = await api.createOrder({ tableId: null, orderType: 'TAKEAWAY' });
    setActiveOrder(order);
    router.push('/table/takeaway');
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Step 1: Select Table</Text>
        <Pressable style={styles.takeawayBtn} onPress={handleTakeaway}>
          <Text style={styles.takeawayText}>+ Takeaway</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 38, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#d5d9d9' }}
        contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 10, gap: 6 }}
      >
        {[
          ['AVAILABLE', '#dcfce7', '#15803d'],
          ['OCCUPIED', '#fef08a', '#a16207'],
          ['IN QUEUE', '#dbeafe', '#1d4ed8'],
          ['PREPARING', '#ffedd5', '#c2410c'],
          ['READY', '#d1fae5', '#047857'],
          ['SERVED', '#ccfbf1', '#0f766e'],
          ['AT BILLER', '#ede9fe', '#5b21b6'],
        ].map(([lbl, bg, fg]) => (
          <View key={lbl} style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
            <Text style={{ fontSize: 10, fontWeight: '800', color: fg }}>● {lbl}</Text>
          </View>
        ))}
      </ScrollView>

      {loading && tables.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007185" />
          <Text style={styles.centerText}>Loading tables from {apiBase}...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={() => loadTables(false)}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={tables}
          numColumns={2}
          keyExtractor={(t) => t.id}
          refreshing={loading}
          onRefresh={() => loadTables(false)}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
        ListFooterComponent={
          takeaways.length > 0 ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f1111' }}>
                🥡 Takeaway Tokens ({takeaways.length})
              </Text>
              {takeaways.map((o) => {
                const stage = getTableQueueDisplay(o.status === 'BILLED' ? 'BILLED' : 'OCCUPIED', o);
                return (
                <Pressable
                  key={o.id}
                  style={[styles.card, { backgroundColor: stage.bg, borderColor: stage.border, borderWidth: 2 }]}
                  onPress={() => {
                    setActiveOrder(o);
                    router.push(o.status === 'BILLED' ? '/(tabs)/cart' : '/table/takeaway');
                  }}
                >
                  <Text style={styles.tableNum}>{o.tokenNumber || 'TAKEAWAY'}</Text>
                  <Text style={styles.zone}>
                    {o.billNumber} · {o.items.length} item(s) · {formatCurrency(o.totalCents)}
                  </Text>
                  <View style={{ alignSelf: 'flex-start', backgroundColor: stage.badgeBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginTop: 4 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: stage.text }}>{stage.label}</Text>
                  </View>
                </Pressable>
                );
              })}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const ord = tableOrders[item.id] || null;
          const stage = getTableQueueDisplay(item.status, ord);
          return (
            <Pressable
              style={[
                styles.card,
                { backgroundColor: stage.bg, borderColor: stage.border, borderWidth: 2 },
              ]}
              onPress={() => handleOpenTable(item)}
            >
              <Text style={styles.tableNum}>{item.tableNumber}</Text>
              <Text style={styles.zone}>
                {item.zone} · {item.capacity} seats
              </Text>
              {ord && (
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f1111' }}>
                  {ord.items.length} item(s) · {formatCurrency(ord.totalCents)}
                </Text>
              )}
              {stage.breakdown ? (
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#334155', marginTop: 2 }}>
                  {stage.breakdown}
                </Text>
              ) : null}
              <View style={{ alignSelf: 'flex-start', backgroundColor: stage.badgeBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginTop: 6 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: stage.text }}>
                  {stage.label}
                </Text>
              </View>
              {item.status !== 'AVAILABLE' && (
                <Pressable
                  style={{
                    marginTop: 8,
                    backgroundColor: '#f0f2f2',
                    borderRadius: 6,
                    paddingVertical: 5,
                    paddingHorizontal: 8,
                    alignItems: 'center',
                  }}
                  onPress={async (e) => {
                    e.stopPropagation();
                    try {
                      await api.releaseTable(item.id);
                      loadTables(true);
                    } catch (err) {
                      Alert.alert('Table Error', err instanceof Error ? err.message : 'Unable to release table');
                    }
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f1111' }}>
                    🔄 Set Available
                  </Text>
                </Pressable>
              )}
            </Pressable>
          );
        }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  centerText: { color: '#565959', fontSize: 13, textAlign: 'center' },
  errorText: { color: '#b12704', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  retryBtn: { backgroundColor: '#007185', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '700' },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#232f3e',
  },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
  takeawayBtn: { backgroundColor: '#febd69', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  takeawayText: { fontWeight: '700', color: '#131921' },
  grid: { padding: 12, gap: 12 },
  row: { gap: 12 },
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: '#d5d9d9',
    gap: 4,
  },
  cardOccupied: { backgroundColor: '#fff4e5', borderColor: '#f08804', borderWidth: 2 },
  cardBilled: { backgroundColor: '#e8f0fe', borderColor: '#1a73e8', borderWidth: 2 },
  tableNum: { fontSize: 22, fontWeight: '800', color: '#0f1111' },
  zone: { fontSize: 12, color: '#565959' },
  status: { fontSize: 12, fontWeight: '700', marginTop: 6 },
});
