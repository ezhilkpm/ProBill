import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Alert, BackHandler, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockScreen } from '../src/LockScreen';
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

function ReadyPopupModal() {
  const { readyPopup, dismissReadyPopup, markReadyItemServed } = useMobileStore();
  if (!readyPopup) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismissReadyPopup}>
      <View style={styles.readyBackdrop}>
        <View style={styles.readyCard}>
          <Text style={styles.readyBadge}>🔔 KITCHEN READY</Text>
          <Text style={styles.readyTable}>{readyPopup.tableLabel}</Text>
          <Text style={styles.readyDish}>
            {readyPopup.quantity}× {readyPopup.itemName} is READY!
          </Text>
          <Text style={styles.readyHint}>
            Collect from Kitchen, serve to the table, and tap Served below.
          </Text>
          <Pressable
            style={styles.readyServeBtn}
            onPress={() => {
              void markReadyItemServed(readyPopup.orderId, readyPopup.itemId).catch(() =>
                dismissReadyPopup()
              );
            }}
          >
            <Text style={styles.readyServeText}>✅ Collected &amp; Served</Text>
          </Pressable>
          <Pressable style={styles.readyDismissBtn} onPress={dismissReadyPopup}>
            <Text style={styles.readyDismissText}>Dismiss</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function AppContent() {
  const { isUnlocked } = useMobileStore();
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isUnlocked && router.canGoBack()) {
        return false;
      }
      Alert.alert(
        'Exit BistroPOS?',
        'Are you sure you want to close the app?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Exit', style: 'destructive', onPress: () => BackHandler.exitApp() },
        ],
        { cancelable: true }
      );
      return true;
    });
    return () => sub.remove();
  }, [isUnlocked, router]);

  if (!isUnlocked) {
    return <LockScreen />;
  }

  return (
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
      <ReadyPopupModal />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MobileStoreProvider>
        <StatusBar style="light" />
        <AppContent />
      </MobileStoreProvider>
    </SafeAreaProvider>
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
  readyBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 25, 33, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  readyCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ecfdf5',
    borderWidth: 3,
    borderColor: '#10b981',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  readyBadge: {
    backgroundColor: '#10b981',
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 13,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    overflow: 'hidden',
  },
  readyTable: {
    fontSize: 34,
    fontWeight: '900',
    color: '#065f46',
    textAlign: 'center',
  },
  readyDish: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f1111',
    textAlign: 'center',
  },
  readyHint: {
    fontSize: 13,
    color: '#047857',
    textAlign: 'center',
  },
  readyServeBtn: {
    width: '100%',
    backgroundColor: '#16a34a',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  readyServeText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 16,
  },
  readyDismissBtn: {
    paddingVertical: 8,
    paddingHorizontal: 18,
  },
  readyDismissText: {
    color: '#565959',
    fontWeight: '700',
    fontSize: 13,
  },
});
