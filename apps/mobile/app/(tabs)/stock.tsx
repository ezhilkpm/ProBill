import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DailyMakePlanRow, StockIngredient } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

export default function MobileStockScreen() {
  const { api } = useMobileStore();
  const [view, setView] = useState<'stock' | 'plan'>('stock');
  const [ingredients, setIngredients] = useState<StockIngredient[]>([]);
  const [plan, setPlan] = useState<DailyMakePlanRow[]>([]);

  const loadData = useCallback(() => {
    Promise.all([api.getStock(), api.getDailyMakePlan()])
      .then(([sRes, pRes]) => {
        setIngredients(sRes.ingredients);
        setPlan(pRes.plan);
      })
      .catch(() => {});
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleQuickRestock = async (ing: StockIngredient, delta: number) => {
    await api.restockIngredient(ing.id, { qty: delta, notes: 'Mobile quick restock' });
    Alert.alert('Restocked', `Added ${delta} ${ing.unit} to ${ing.name}`);
    loadData();
  };

  const handleSync = async () => {
    const res = await api.syncStockAvailability();
    Alert.alert('Synced', `Updated ${res.updatedCount} dish availability status(es).`);
    loadData();
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          style={[styles.tabBtn, view === 'stock' && styles.tabActive]}
          onPress={() => setView('stock')}
        >
          <Text style={styles.tabText}>📦 Stock ({ingredients.length})</Text>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, view === 'plan' && styles.tabActive]}
          onPress={() => setView('plan')}
        >
          <Text style={styles.tabText}>📋 Make Plan</Text>
        </Pressable>
      </View>

      {view === 'stock' ? (
        <FlatList
          data={ingredients}
          keyExtractor={(i) => i.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  {item.name} ({item.unit})
                </Text>
                <Text style={styles.meta}>
                  Available: {item.currentQty} {item.unit} · Min: {item.minStockQty} {item.unit}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: item.isLowStock ? '#b12704' : '#007600' }}>
                  {item.currentQty <= 0 ? 'OUT OF STOCK' : item.isLowStock ? 'LOW STOCK' : 'AVAILABLE'}
                </Text>
              </View>
              <Pressable style={styles.restockBtn} onPress={() => handleQuickRestock(item, 10)}>
                <Text style={styles.btnText}>+10 {item.unit}</Text>
              </Pressable>
            </View>
          )}
        />
      ) : (
        <View style={{ flex: 1 }}>
          <View style={{ padding: 12, paddingBottom: 0 }}>
            <Pressable style={styles.syncBtn} onPress={handleSync}>
              <Text style={styles.btnText}>🔄 Sync Available / Out-of-Stock to Menu</Text>
            </Pressable>
          </View>
          <FlatList
            data={plan}
            keyExtractor={(p) => p.menuItemId}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{item.menuItemName}</Text>
                  <Text style={styles.meta}>
                    Max Makeable: {item.maxMakeablePortions} portions · Target: {item.targetPortions}
                  </Text>
                </View>
                <Text
                  style={{
                    fontWeight: '800',
                    fontSize: 12,
                    color: item.calculatedStatus === 'OUT_OF_STOCK' ? '#b12704' : '#007600',
                  }}
                >
                  {item.calculatedStatus}
                </Text>
              </View>
            )}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  topBar: { flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#232f3e' },
  tabBtn: { flex: 1, backgroundColor: '#37475a', paddingVertical: 8, borderRadius: 16, alignItems: 'center' },
  tabActive: { backgroundColor: '#febd69' },
  tabText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  list: { padding: 12, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 8, gap: 10 },
  title: { fontWeight: '700', fontSize: 15 },
  meta: { fontSize: 12, color: '#565959', marginTop: 2 },
  restockBtn: { backgroundColor: '#ffd814', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  syncBtn: { backgroundColor: '#ffd814', paddingVertical: 10, borderRadius: 18, alignItems: 'center' },
  btnText: { fontWeight: '700', color: '#0f1111', fontSize: 12 },
});
