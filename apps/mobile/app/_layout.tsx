import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Alert, BackHandler, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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
    <Modal
      visible
      transparent
      statusBarTranslucent
      presentationStyle="overFullScreen"
      animationType="fade"
      onRequestClose={dismissReadyPopup}
    >
      <View style={styles.readyBackdrop}>
        <View style={styles.readyCard}>
          <Text style={styles.readyBadge}>🔔 READY TO SERVE</Text>

          <View style={{ alignItems: 'center', gap: 10 }}>
            <Text style={styles.readyTable}>{readyPopup.tableLabel}</Text>
            <Text style={styles.readyDish}>
              {readyPopup.quantity}× {readyPopup.itemName}
            </Text>
            <Text style={styles.readyHint}>
              is ready to serve. Please collect from kitchen.
            </Text>
          </View>

          <View style={{ width: '100%', gap: 10 }}>
            <Pressable style={styles.readyOkBtn} onPress={dismissReadyPopup}>
              <Text style={styles.readyOkText}>OK</Text>
            </Pressable>
            <Pressable
              style={styles.readyServeBtn}
              onPress={() => {
                void markReadyItemServed(readyPopup.orderId, readyPopup.itemId).catch(() =>
                  dismissReadyPopup()
                );
              }}
            >
              <Text style={styles.readyServeText}>✅ Collected &amp; Mark Served</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ReadyPickupPill() {
  const { pendingReadyList, readyPopup, openReadyPopup } = useMobileStore();
  if (readyPopup || pendingReadyList.length === 0) return null;
  const first = pendingReadyList[0];
  return (
    <Pressable
      onPress={openReadyPopup}
      style={{
        position: 'absolute',
        bottom: 72,
        left: 16,
        right: 16,
        backgroundColor: '#16a34a',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        elevation: 8,
        zIndex: 45,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 13, flex: 1 }}>
        🔔 {pendingReadyList.length} Dish{pendingReadyList.length > 1 ? 'es' : ''} Waiting for Pickup ({first.tableLabel})
      </Text>
      <Text style={{ color: '#dcfce7', fontWeight: '800', fontSize: 12 }}>COLLECT →</Text>
    </Pressable>
  );
}

function AppContent() {
  const { isUnlocked, apiBase, user } = useMobileStore();
  const router = useRouter();
  const [updatePrompt, setUpdatePrompt] = useState<{
    version: string;
    versionCode: number;
    apkUrl: string;
    notes: string;
  } | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const currentVersion = String(Constants.expoConfig?.version || '1.0.3');
    const currentCode = Number(Constants.expoConfig?.android?.versionCode || 4);
    const deviceId = `android_${Constants.sessionId || 'bistropos'}`;

    fetch(`${apiBase}/admin/client-heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId,
        deviceName: Constants.deviceName || 'Android Staff Device',
        platform: 'ANDROID',
        appVersion: currentVersion,
        versionCode: currentCode,
        staffName: user?.name || '',
        staffRole: user?.role || '',
      }),
    }).catch(() => {});

    fetch(`${apiBase}/admin/mobile-version`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { version?: string; versionCode?: number; apkUrl?: string; notes?: string } | null) => {
        if (data?.versionCode && data.versionCode > currentCode && data.apkUrl) {
          setUpdatePrompt({
            version: data.version || 'latest',
            versionCode: data.versionCode,
            apkUrl: data.apkUrl,
            notes: data.notes || 'Latest BistroPOS update available. Tap OK to download and install.',
          });
        }
      })
      .catch(() => {});
  }, [apiBase, user?.name, user?.role]);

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

  const updateModal = updatePrompt ? (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setUpdatePrompt(null)}>
      <View style={styles.readyBackdrop}>
        <View style={styles.readyCard}>
          <Text style={styles.readyBadge}>📲 UPDATE AVAILABLE · v{updatePrompt.version}</Text>
          <Text style={styles.readyHint}>{updatePrompt.notes}</Text>
          <View style={{ width: '100%', gap: 10 }}>
            <Pressable
              style={styles.readyOkBtn}
              onPress={() => {
                const url = updatePrompt.apkUrl;
                setUpdatePrompt(null);
                void Linking.openURL(url);
              }}
            >
              <Text style={styles.readyOkText}>OK · Download &amp; Update Now</Text>
            </Pressable>
            <Pressable style={styles.readyServeBtn} onPress={() => setUpdatePrompt(null)}>
              <Text style={styles.readyServeText}>Later</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  ) : null;

  if (!isUnlocked) {
    return (
      <View style={{ flex: 1 }}>
        <LockScreen />
        {updateModal}
      </View>
    );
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
      <ReadyPickupPill />
      <ReadyPopupModal />
      {updateModal}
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
    backgroundColor: 'rgba(19, 25, 33, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  readyCard: {
    width: '92%',
    minHeight: '75%',
    backgroundColor: '#ecfdf5',
    borderWidth: 4,
    borderColor: '#10b981',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  readyBadge: {
    backgroundColor: '#10b981',
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 16,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 18,
    overflow: 'hidden',
  },
  readyTable: {
    fontSize: 56,
    fontWeight: '900',
    color: '#065f46',
    textAlign: 'center',
  },
  readyDish: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0f1111',
    textAlign: 'center',
  },
  readyHint: {
    fontSize: 18,
    fontWeight: '700',
    color: '#047857',
    textAlign: 'center',
    lineHeight: 26,
  },
  readyOkBtn: {
    width: '100%',
    backgroundColor: '#16a34a',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  readyOkText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 20,
  },
  readyServeBtn: {
    width: '100%',
    backgroundColor: '#d1fae5',
    borderWidth: 2,
    borderColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  readyServeText: {
    color: '#065f46',
    fontWeight: '800',
    fontSize: 15,
  },
});
