import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { RestaurantApiClient, type RestaurantOrder, type StaffUser } from '@amazon-model/shared';
import { playStatusTone, type StatusToneKind } from './sound';

export interface StatusAlert {
  id: string;
  message: string;
  kind: StatusToneKind;
}

interface MobilePosValue {
  api: RestaurantApiClient;
  apiBase: string;
  user: StaffUser | null;
  activeOrder: RestaurantOrder | null;
  setActiveOrder: (order: RestaurantOrder | null) => void;
  statusAlert: StatusAlert | null;
  dismissStatusAlert: () => void;
  loginWaiter: () => Promise<void>;
  logout: () => void;
}

const MobilePosContext = createContext<MobilePosValue | null>(null);

function resolveApiBase(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.endsWith('.onrender.com')) {
      return `${protocol}//${hostname.replace('-mobile', '-api')}`;
    }
    return `${protocol}//${hostname}:4001`;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4001`;
    }
  }
  return Platform.OS === 'android' ? 'http://10.0.2.2:4001' : 'http://localhost:4001';
}

const API_BASE = resolveApiBase();

export function MobileStoreProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [activeOrder, setActiveOrder] = useState<RestaurantOrder | null>(null);
  const [statusAlert, setStatusAlert] = useState<StatusAlert | null>(null);
  const initializedRef = useRef(false);
  const orderStatusMapRef = useRef<Map<string, string>>(new Map());
  const itemStatusMapRef = useRef<Map<string, string>>(new Map());
  const upiAlertMapRef = useRef<Map<string, string>>(new Map());
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const api = useMemo(
    () =>
      new RestaurantApiClient({
        baseUrl: API_BASE,
        getToken: () => token,
      }),
    [token]
  );

  const triggerAlert = useCallback((message: string, kind: StatusToneKind) => {
    playStatusTone(kind);
    setStatusAlert({ id: `${Date.now()}`, message, kind });
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => setStatusAlert(null), 5000);
  }, []);

  useEffect(() => {
    const checkStatuses = () => {
      api
        .getOrders()
        .then((res) => {
          const nextOrderMap = new Map<string, string>();
          const nextItemMap = new Map<string, string>();
          const nextUpiAlertMap = new Map<string, string>();
          let latestAlert: { message: string; kind: StatusToneKind } | null = null;

          for (const ord of res.orders) {
            nextOrderMap.set(ord.id, ord.status);
            const label = ord.tableNumber || ord.tokenNumber || ord.billNumber;
            const prevOrdStatus = orderStatusMapRef.current.get(ord.id);

            if (ord.upiAlertAt && ord.status !== 'PAID' && ord.status !== 'CANCELLED') {
              nextUpiAlertMap.set(ord.id, ord.upiAlertAt);
              const prevUpi = upiAlertMapRef.current.get(ord.id);
              if (initializedRef.current && prevUpi !== ord.upiAlertAt) {
                latestAlert = {
                  message: `📲 UPI ALERT: ${label} (${ord.billNumber}) — Verify ₹${(ord.totalCents / 100).toFixed(2)}!`,
                  kind: 'BILLED',
                };
              }
            }

            if (initializedRef.current && prevOrdStatus && prevOrdStatus !== ord.status) {
              if (ord.status === 'BILLED' || ord.status === 'PAID') {
                latestAlert = {
                  message: `🔔 ${label} moved to ${ord.status}`,
                  kind: ord.status,
                };
              }
            }

            for (const item of ord.items) {
              nextItemMap.set(item.id, item.kotStatus);
              const prevItemStatus = itemStatusMapRef.current.get(item.id);
              if (initializedRef.current && prevItemStatus && prevItemStatus !== item.kotStatus) {
                if (
                  item.kotStatus === 'PREPARING' ||
                  item.kotStatus === 'READY' ||
                  item.kotStatus === 'SERVED'
                ) {
                  latestAlert = {
                    message: `🔔 ${label}: ${item.itemName} → ${item.kotStatus}`,
                    kind: item.kotStatus,
                  };
                }
              }
            }
          }

          orderStatusMapRef.current = nextOrderMap;
          itemStatusMapRef.current = nextItemMap;
          upiAlertMapRef.current = nextUpiAlertMap;
          initializedRef.current = true;

          if (latestAlert) {
            triggerAlert(latestAlert.message, latestAlert.kind);
          }
        })
        .catch(() => {});
    };

    checkStatuses();
    const timer = setInterval(checkStatuses, 4000);
    return () => clearInterval(timer);
  }, [api, triggerAlert]);

  const dismissStatusAlert = useCallback(() => {
    setStatusAlert(null);
  }, []);

  const loginWaiter = useCallback(async () => {
    const res = await api.login({ email: 'waiter@bistro-pos.dev', password: 'Demo1234!' });
    setToken(res.token);
    setUser(res.user);
  }, [api]);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return (
    <MobilePosContext.Provider
      value={{
        api,
        apiBase: API_BASE,
        user,
        activeOrder,
        setActiveOrder,
        statusAlert,
        dismissStatusAlert,
        loginWaiter,
        logout,
      }}
    >
      {children}
    </MobilePosContext.Provider>
  );
}

export function useMobileStore(): MobilePosValue {
  const ctx = useContext(MobilePosContext);
  if (!ctx) throw new Error('useMobileStore must be used inside MobileStoreProvider');
  return ctx;
}
