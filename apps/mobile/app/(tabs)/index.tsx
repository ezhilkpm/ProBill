import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DiningTable, RestaurantOrder } from '@amazon-model/shared';
import { formatCurrency } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

export default function TablesScreen() {
  const { api, apiBase, setActiveOrder } = useMobileStore();
  const router = useRouter();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [takeaways, setTakeaways] = useState<RestaurantOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTables = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([api.getTables(), api.getOrders()])
      .then(([tRes, oRes]) => {
        setTables(tRes.tables);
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
        setLoading(false);
      });
  }, [api, apiBase]);

  useFocusEffect(
    useCallback(() => {
      loadTables();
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

      {loading && tables.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007185" />
          <Text style={styles.centerText}>Loading tables from {apiBase}...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={loadTables}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={tables}
          numColumns={2}
          keyExtractor={(t) => t.id}
          refreshing={loading}
          onRefresh={loadTables}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
        ListFooterComponent={
          takeaways.length > 0 ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f1111' }}>
                🥡 Takeaway Tokens ({takeaways.length})
              </Text>
              {takeaways.map((o) => (
                <Pressable
                  key={o.id}
                  style={[styles.card, styles.cardOccupied]}
                  onPress={() => {
                    setActiveOrder(o);
                    router.push(o.status === 'BILLED' ? '/(tabs)/cart' : '/table/takeaway');
                  }}
                >
                  <Text style={styles.tableNum}>{o.tokenNumber || 'TAKEAWAY'}</Text>
                  <Text style={styles.zone}>
                    {o.billNumber} · {o.items.length} item(s) · {formatCurrency(o.totalCents)}
                  </Text>
                  <Text style={[styles.status, { color: '#b12704' }]}>{o.status}</Text>
                </Pressable>
              ))}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const occupied = item.status === 'OCCUPIED';
          const billed = item.status === 'BILLED';
          return (
            <Pressable
              style={[
                styles.card,
                occupied && styles.cardOccupied,
                billed && styles.cardBilled,
              ]}
              onPress={() => handleOpenTable(item)}
            >
              <Text style={styles.tableNum}>{item.tableNumber}</Text>
              <Text style={styles.zone}>
                {item.zone} · {item.capacity} seats
              </Text>
              <Text
                style={[
                  styles.status,
                  { color: billed ? '#1a73e8' : occupied ? '#b12704' : '#007600' },
                ]}
              >
                {billed ? 'AT BILLER' : item.status}
              </Text>
              {(occupied || billed) && (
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
                      loadTables();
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
