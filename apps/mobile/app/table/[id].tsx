import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatCurrency, type MenuCategory, type MenuItem, type RestaurantOrder } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

function getCategoryIcon(slugOrName: string): string {
  const key = slugOrName.toLowerCase();
  if (key.includes('starter') || key.includes('appetizer') || key.includes('snack')) return '🥟';
  if (key.includes('biryani') || key.includes('rice')) return '🍚';
  if (key.includes('main') || key.includes('curry') || key.includes('gravy')) return '🍛';
  if (key.includes('bread') || key.includes('roti') || key.includes('naan')) return '🫓';
  if (key.includes('tandoor') || key.includes('grill') || key.includes('kebab')) return '🔥';
  if (key.includes('drink') || key.includes('beverage') || key.includes('juice') || key.includes('coffee') || key.includes('tea')) return '🥤';
  if (key.includes('dessert') || key.includes('sweet') || key.includes('ice')) return '🍨';
  if (key.includes('soup') || key.includes('salad')) return '🥗';
  if (key.includes('combo') || key.includes('thali')) return '🍱';
  return '🍽️';
}

export default function TableOrderMenuScreen() {
  const { api, activeOrder, setActiveOrder } = useMobileStore();
  const router = useRouter();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [category, setCategory] = useState('');
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [search, setSearch] = useState('');
  const [kitchenNote, setKitchenNote] = useState('');
  const [workingOrders, setWorkingOrders] = useState<RestaurantOrder[]>([]);

  useEffect(() => {
    api
      .getOrders()
      .then((res) => {
        setWorkingOrders(
          res.orders.filter((o) => o.status !== 'PAID' && o.status !== 'CANCELLED')
        );
      })
      .catch(() => {});
  }, [api, activeOrder]);

  useEffect(() => {
    api
      .getMenu({ q: search.trim() || undefined, category: category || undefined })
      .then((res) => {
        setCategories(res.categories);
        setItems(res.items);
      })
      .catch(() => {});
  }, [api, search, category]);

  const handleAdd = async (item: MenuItem, modNote?: string) => {
    if (!activeOrder) return;
    const notes = modNote || kitchenNote.trim() || undefined;
    const { order } = await api.addOrderItem(activeOrder.id, { menuItemId: item.id, quantity: 1, notes });
    setActiveOrder(order);
    if (!modNote && kitchenNote) setKitchenNote('');
  };

  const activeTableLabel = activeOrder
    ? activeOrder.tableNumber
      ? `🍽️ ${activeOrder.tableNumber}`
      : `🥡 ${activeOrder.tokenNumber || 'Takeaway'}`
    : 'Table Order';

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: activeOrder ? `${activeTableLabel} · ${activeOrder.billNumber}` : 'Table Order',
        }}
      />

      {workingOrders.length > 0 && (
        <View style={styles.workingBar}>
          <Text style={styles.workingLabel}>Working:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {workingOrders.map((ord) => {
              const isCurrent = activeOrder?.id === ord.id;
              const label = ord.tableNumber || ord.tokenNumber || 'Takeaway';
              const itemCount = ord.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <Pressable
                  key={ord.id}
                  style={[styles.workingPill, isCurrent && styles.workingPillActive]}
                  onPress={() => setActiveOrder(ord)}
                >
                  <Text style={[styles.workingPillText, isCurrent && styles.workingPillTextActive]}>
                    {ord.tableNumber ? '🍽️' : '🥡'} {label} ({itemCount})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.topBar}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search menu..."
          style={styles.search}
        />
        <Pressable style={styles.viewBillBtn} onPress={() => router.push('/(tabs)/cart')}>
          <Text style={styles.viewBillText}>
            Order ({activeOrder ? formatCurrency(activeOrder.totalCents) : '₹0.00'})
          </Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 10, paddingBottom: 8, backgroundColor: '#131921' }}>
        <TextInput
          value={kitchenNote}
          onChangeText={setKitchenNote}
          placeholder="Kitchen note (e.g. Less Spicy, No Onion)..."
          style={styles.search}
        />
      </View>

      <View style={styles.bodyRow}>
        <View style={[styles.sidebar, sidebarExpanded ? styles.sidebarExpanded : styles.sidebarCollapsed]}>
          <Pressable
            style={styles.expandToggle}
            onPress={() => setSidebarExpanded((prev) => !prev)}
          >
            <Text style={styles.expandToggleText}>
              {sidebarExpanded ? '« Collapse' : '»'}
            </Text>
          </Pressable>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sidebarList}>
            <Pressable
              onPress={() => setCategory('')}
              style={[
                styles.catSideItem,
                !sidebarExpanded && styles.catSideItemCompact,
                !category && styles.catActive,
              ]}
            >
              <Text style={styles.catIcon}>📋</Text>
              {sidebarExpanded ? (
                <Text style={[styles.catText, !category && styles.catTextActive]} numberOfLines={2}>
                  All Items
                </Text>
              ) : (
                <Text style={[styles.catMiniText, !category && styles.catTextActive]} numberOfLines={1}>
                  All
                </Text>
              )}
            </Pressable>

            {categories.map((c) => {
              const active = category === c.slug;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(c.slug)}
                  style={[
                    styles.catSideItem,
                    !sidebarExpanded && styles.catSideItemCompact,
                    active && styles.catActive,
                  ]}
                >
                  <Text style={styles.catIcon}>{getCategoryIcon(c.slug || c.name)}</Text>
                  {sidebarExpanded ? (
                    <Text style={[styles.catText, active && styles.catTextActive]} numberOfLines={2}>
                      {c.name}
                    </Text>
                  ) : (
                    <Text style={[styles.catMiniText, active && styles.catTextActive]} numberOfLines={1}>
                      {c.name.slice(0, 6)}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          style={{ flex: 1 }}
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.veg, { color: item.isVeg ? '#007600' : '#b12704' }]}>
                {item.isVeg ? '● VEG' : '▲ NON-VEG'} · {item.kitchenStation || 'Main Kitchen'}
              </Text>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.price}>{formatCurrency(item.priceCents)}</Text>
              {item.modifiers.length > 0 && item.isAvailable && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                  {item.modifiers.map((mod) => (
                    <Pressable
                      key={mod}
                      onPress={() => handleAdd(item, mod)}
                      style={{
                        backgroundColor: '#f0f2f2',
                        paddingHorizontal: 6,
                        paddingVertical: 3,
                        borderRadius: 6,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '600' }}>+ {mod}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            <Pressable
              style={[styles.addBtn, !item.isAvailable && { opacity: 0.4 }]}
              onPress={() => handleAdd(item)}
              disabled={!item.isAvailable}
            >
              <Text style={styles.addText}>{item.isAvailable ? '+ Add' : 'Out'}</Text>
            </Pressable>
          </View>
        )}
      />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  workingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#232f3e',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
    borderBottomWidth: 1,
    borderColor: '#37475a',
  },
  workingLabel: { color: '#febd69', fontSize: 12, fontWeight: '800' },
  workingPill: {
    backgroundColor: '#37475a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  workingPillActive: { backgroundColor: '#febd69' },
  workingPillText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  workingPillTextActive: { color: '#131921' },
  topBar: { flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#131921', alignItems: 'center' },
  search: { flex: 1, backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  viewBillBtn: { backgroundColor: '#febd69', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
  viewBillText: { fontWeight: '800', color: '#131921', fontSize: 13 },
  bodyRow: { flex: 1, flexDirection: 'row' },
  sidebar: { backgroundColor: '#232f3e', borderRightWidth: 1, borderColor: '#37475a' },
  sidebarExpanded: { width: 136 },
  sidebarCollapsed: { width: 64 },
  expandToggle: {
    backgroundColor: '#131921',
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#37475a',
  },
  expandToggleText: { color: '#febd69', fontWeight: '700', fontSize: 12 },
  sidebarList: { padding: 6, gap: 6 },
  catSideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#37475a',
  },
  catSideItemCompact: {
    flexDirection: 'column',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 8,
    alignItems: 'center',
  },
  catActive: { backgroundColor: '#febd69' },
  catIcon: { fontSize: 18 },
  catText: { color: '#fff', fontWeight: '600', fontSize: 12, flex: 1 },
  catMiniText: { color: '#fff', fontWeight: '600', fontSize: 10, textAlign: 'center' },
  catTextActive: { color: '#131921', fontWeight: '800' },
  list: { padding: 10, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 10, borderRadius: 10, gap: 10 },
  thumb: { width: 68, height: 68, borderRadius: 8, backgroundColor: '#f7f7f7' },
  veg: { fontSize: 11, fontWeight: '700' },
  name: { fontSize: 15, fontWeight: '700' },
  price: { fontSize: 16, fontWeight: '800' },
  addBtn: { backgroundColor: '#ffd814', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20 },
  addText: { fontWeight: '700', color: '#0f1111' },
});
