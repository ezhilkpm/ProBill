import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MobileStoreProvider, useMobileStore } from '../src/store';

function StatusBanner() {
  const { statusAlert, dismissStatusAlert } = useMobileStore();
  if (!statusAlert) return null;

  const bg =
    statusAlert.kind === 'READY' || statusAlert.kind === 'PAID'
      ? '#16a34a'
      : statusAlert.kind === 'PREPARING'
        ? '#ea580c'
        : '#007185';

  return (
    <Pressable style={[styles.banner, { backgroundColor: bg }]} onPress={dismissStatusAlert}>
      <Text style={styles.bannerText}>{statusAlert.message}</Text>
    </Pressable>
  );
}

export default function RootLayout() {
  return (
    <MobileStoreProvider>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: '#131921' },
            headerTintColor: '#ffffff',
            headerTitleStyle: { fontWeight: '700' },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="table/[id]" options={{ title: 'Table Order' }} />
        </Stack>
        <StatusBanner />
      </View>
    </MobileStoreProvider>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 48,
    left: 14,
    right: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    zIndex: 999,
  },
  bannerText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
    textAlign: 'center',
  },
});
