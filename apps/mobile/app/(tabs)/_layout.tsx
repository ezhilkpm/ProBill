import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useMobileStore } from '../../src/store';

export default function TabsLayout() {
  const { activeOrder } = useMobileStore();
  const count = activeOrder?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#131921' },
        headerTintColor: '#ffffff',
        tabBarActiveTintColor: '#007185',
        tabBarInactiveTintColor: '#565959',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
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
          title: 'Stock & Plan',
          tabBarLabel: 'Stock',
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>📦</Text>
          ),
        }}
      />
    </Tabs>
  );
}
