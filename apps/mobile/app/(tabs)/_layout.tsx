import { Tabs, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileStore } from '../../src/store';

export default function TabsLayout() {
  const { activeOrder, user, lockApp } = useMobileStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [railOpen, setRailOpen] = useState(false);
  const count = activeOrder?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const canSeeStock = user?.role === 'MANAGER' || user?.role === 'CHEF';
  const isManager = user?.role === 'MANAGER';
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: '#131921' },
          headerTintColor: '#ffffff',
          headerTitleStyle: { fontWeight: '800' },
          headerLeft: () => (
            <Pressable
              onPress={() => setRailOpen((v) => !v)}
              style={{ marginLeft: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#232f3e' }}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>☰</Text>
            </Pressable>
          ),
          tabBarActiveTintColor: '#007185',
          tabBarInactiveTintColor: '#565959',
          tabBarStyle: {
            height: 58 + bottomPad,
            paddingBottom: bottomPad,
            paddingTop: 6,
            borderTopWidth: 1,
            borderTopColor: '#d5d9d9',
            backgroundColor: '#ffffff',
          },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '800' },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Tables & Tokens',
            tabBarLabel: 'Tables',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>🍽️</Text>
            ),
          }}
        />
        <Tabs.Screen
          name="cart"
          options={{
            title: 'Active Bill & Biller',
            tabBarLabel: count > 0 ? `Bill (${count})` : 'Bill',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>🧾</Text>
            ),
          }}
        />
        <Tabs.Screen
          name="orders"
          options={{
            title: 'Kitchen & Delivery',
            tabBarLabel: 'Kitchen',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>👨‍🍳</Text>
            ),
          }}
        />
        <Tabs.Screen
          name="stock"
          options={{
            href: canSeeStock ? undefined : null,
            title: 'Stock & Plan',
            tabBarLabel: 'Stock',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>📦</Text>
            ),
          }}
        />
        <Tabs.Screen
          name="admin"
          options={{
            href: isManager ? undefined : null,
            title: 'Admin Control',
            tabBarLabel: 'Admin',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>⚙️</Text>
            ),
          }}
        />
      </Tabs>

      {railOpen && (
        <View style={railStyles.overlay}>
          <View style={railStyles.rail}>
            <Text style={railStyles.railTitle}>Quick Menu</Text>
            <Pressable style={railStyles.railBtn} onPress={() => { setRailOpen(false); router.push('/(tabs)'); }}>
              <Text style={railStyles.railText}>🍽️ Tables &amp; Tokens</Text>
            </Pressable>
            <Pressable style={railStyles.railBtn} onPress={() => { setRailOpen(false); router.push('/(tabs)/cart'); }}>
              <Text style={railStyles.railText}>🧾 Bill {count > 0 ? `(${count})` : ''}</Text>
            </Pressable>
            <Pressable style={railStyles.railBtn} onPress={() => { setRailOpen(false); router.push('/(tabs)/orders'); }}>
              <Text style={railStyles.railText}>👨‍🍳 Kitchen &amp; Queue</Text>
            </Pressable>
            {canSeeStock && (
              <Pressable style={railStyles.railBtn} onPress={() => { setRailOpen(false); router.push('/(tabs)/stock'); }}>
                <Text style={railStyles.railText}>📦 Stock &amp; Plan</Text>
              </Pressable>
            )}
            {isManager && (
              <Pressable style={railStyles.railBtn} onPress={() => { setRailOpen(false); router.push('/(tabs)/admin'); }}>
                <Text style={railStyles.railText}>⚙️ Admin Control</Text>
              </Pressable>
            )}
            <Pressable style={[railStyles.railBtn, { marginTop: 'auto', backgroundColor: '#b12704' }]} onPress={() => { setRailOpen(false); lockApp(); }}>
              <Text style={railStyles.railText}>🔒 Lock App</Text>
            </Pressable>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setRailOpen(false)} />
        </View>
      )}
    </View>
  );
}

const railStyles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.35)',
    zIndex: 50,
  },
  rail: {
    width: 195,
    backgroundColor: '#131921',
    paddingTop: 52,
    paddingHorizontal: 12,
    paddingBottom: 24,
    gap: 10,
  },
  railTitle: {
    color: '#febd69',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  railBtn: {
    backgroundColor: '#232f3e',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  railText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
