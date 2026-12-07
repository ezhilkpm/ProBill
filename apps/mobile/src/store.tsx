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

export interface ReadyPopup {
  orderId: string;
  itemId: string;
  tableLabel: string;
  itemName: string;
  quantity: number;
}

interface MobilePosValue {
  api: RestaurantApiClient;
  apiBase: string;
  user: StaffUser | null;
  isUnlocked: boolean;
  unlockSession: (user: StaffUser | null, token?: string) => void;
  lockApp: () => void;
  activeOrder: RestaurantOrder | null;
  setActiveOrder: (order: RestaurantOrder | null) => void;
  statusAlert: StatusAlert | null;
  dismissStatusAlert: () => void;
  readyPopup: ReadyPopup | null;
  pendingReadyList: ReadyPopup[];
  openReadyPopup: () => void;
  dismissReadyPopup: () => void;
  markReadyItemServed: (orderId: string, itemId: string) => Promise<void>;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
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
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [activeOrder, setActiveOrder] = useState<RestaurantOrder | null>(null);
  const [statusAlert, setStatusAlert] = useState<StatusAlert | null>(null);
  const [readyQueue, setReadyQueue] = useState<ReadyPopup[]>([]);
  const [pendingReadyList, setPendingReadyList] = useState<ReadyPopup[]>([]);
  const readyPopup = readyQueue[0] ?? null;
  const lastRemindAtRef = useRef<number>(0);
  const toneEnabledRef = useRef(true);
  const vibrationEnabledRef = useRef(true);
  const initializedRef = useRef(false);
  const orderStatusMapRef = useRef<Map<string, string>>(new Map());
  const itemStatusMapRef = useRef<Map<string, string>>(new Map());
  const upiAlertMapRef = useRef<Map<string, string>>(new Map());
  const seenReadyPopupIdsRef = useRef<Set<string>>(new Set());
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
    playStatusTone(kind, {
      toneEnabled: toneEnabledRef.current,
      vibrationEnabled: vibrationEnabledRef.current,
    });
    setStatusAlert({ id: `${Date.now()}`, message, kind });
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => setStatusAlert(null), 5000);
  }, []);

  useEffect(() => {
    const syncAlertSettings = () => {
      api
        .getConfig()
        .then((cfg) => {
          toneEnabledRef.current = cfg.billSettings.enableStaffAlertTone ?? true;
          vibrationEnabledRef.current = cfg.billSettings.enableStaffVibration ?? true;
        })
        .catch(() => {});
    };
    syncAlertSettings();
    const cfgTimer = setInterval(syncAlertSettings, 10000);

    const checkStatuses = () => {
      if (!user || !isUnlocked) return;
      api
        .getOrders()
        .then((res) => {
          const nextOrderMap = new Map<string, string>();
          const nextItemMap = new Map<string, string>();
          const nextUpiAlertMap = new Map<string, string>();
          let latestAlert: { message: string; kind: StatusToneKind } | null = null;
          const newlyReadyPopups: ReadyPopup[] = [];
          const allCurrentReady: ReadyPopup[] = [];

          // Re-remind every 30s if dishes are still sitting uncollected in READY
          const nowTs = Date.now();
          if (nowTs - lastRemindAtRef.current >= 30000) {
            seenReadyPopupIdsRef.current.clear();
            lastRemindAtRef.current = nowTs;
          }

          for (const ord of res.orders) {
            if (ord.status === 'PAID' || ord.status === 'CANCELLED') continue;
            const isAssignedToOtherWaiter =
              user.role === 'WAITER' && ord.staffId && ord.staffId !== user.id;
            nextOrderMap.set(ord.id, ord.status);
            const label = ord.tableNumber || ord.tokenNumber || ord.billNumber;
            const prevOrdStatus = orderStatusMapRef.current.get(ord.id);

            if (!isAssignedToOtherWaiter && ord.upiAlertAt) {
              nextUpiAlertMap.set(ord.id, ord.upiAlertAt);
              const prevUpi = upiAlertMapRef.current.get(ord.id);
              if (initializedRef.current && prevUpi !== ord.upiAlertAt) {
                latestAlert = {
                  message: `📲 UPI ALERT: ${label} (${ord.billNumber}) — Verify ₹${(ord.totalCents / 100).toFixed(2)}!`,
                  kind: 'BILLED',
                };
              }
            }

            if (!isAssignedToOtherWaiter && initializedRef.current && prevOrdStatus && prevOrdStatus !== ord.status) {
              if (ord.status === 'BILLED') {
                latestAlert = {
                  message: `🔔 ${label} moved to ${ord.status}`,
                  kind: ord.status,
                };
              }
            }

            for (const item of ord.items) {
              nextItemMap.set(item.id, item.kotSent ? item.kotStatus : 'UNSENT');
              const prevItemStatus = itemStatusMapRef.current.get(item.id);

              if (item.kotSent && item.kotStatus === 'READY') {
                const entry: ReadyPopup = {
                  orderId: ord.id,
                  itemId: item.id,
                  tableLabel: label,
                  itemName: item.itemName,
                  quantity: item.quantity,
                };
                allCurrentReady.push(entry);

                const shouldShowReadyPopup =
                  (user.role === 'WAITER' || user.role === 'MANAGER' || ord.staffId === user.id) &&
                  !seenReadyPopupIdsRef.current.has(item.id);

                if (shouldShowReadyPopup) {
                  seenReadyPopupIdsRef.current.add(item.id);
                  newlyReadyPopups.push(entry);
                  latestAlert = {
                    message: `🔔 ${label}: ${item.quantity}× ${item.itemName} is READY!`,
                    kind: 'READY',
                  };
                }
              }

              if (initializedRef.current && !isAssignedToOtherWaiter) {
                if (item.kotSent && item.kotStatus === 'NEW' && (!prevItemStatus || prevItemStatus === 'UNSENT')) {
                  if (user.role !== 'WAITER') {
                    latestAlert = {
                      message: `🔔 NEW KITCHEN ORDER: ${label} — ${item.quantity}× ${item.itemName}`,
                      kind: 'BILLED',
                    };
                  }
                } else if (prevItemStatus && prevItemStatus !== item.kotStatus && item.kotSent) {
                  if (item.kotStatus === 'READY') {
                    latestAlert = {
                      message: `🔔 ${label}: ${item.itemName} is READY!`,
                      kind: 'READY',
                    };
                  } else if (item.kotStatus === 'PREPARING' || item.kotStatus === 'SERVED') {
                    latestAlert = {
                      message: `🔔 ${label}: ${item.itemName} → ${item.kotStatus}`,
                      kind: item.kotStatus,
                    };
                  }
                }
              }
            }
          }

          orderStatusMapRef.current = nextOrderMap;
          itemStatusMapRef.current = nextItemMap;
          upiAlertMapRef.current = nextUpiAlertMap;
          initializedRef.current = true;
          setPendingReadyList(allCurrentReady);

          if (newlyReadyPopups.length > 0) {
            setReadyQueue((prev) => {
              const existingIds = new Set(prev.map((p) => p.itemId));
              const additions = newlyReadyPopups.filter((p) => !existingIds.has(p.itemId));
              return additions.length > 0 ? [...prev, ...additions] : prev;
            });
          }
          if (latestAlert) {
            triggerAlert(latestAlert.message, latestAlert.kind);
          }
        })
        .catch(() => {});
    };

    checkStatuses();
    const timer = setInterval(checkStatuses, 4000);
    return () => {
      clearInterval(timer);
      clearInterval(cfgTimer);
    };
  }, [api, triggerAlert, user, isUnlocked]);

  const unlockSession = useCallback((staffUser: StaffUser | null, nextToken?: string) => {
    if (nextToken) setToken(nextToken);
    if (staffUser) setUser(staffUser);
    setIsUnlocked(true);
  }, []);

  const lockApp = useCallback(() => {
    setIsUnlocked(false);
  }, []);

  const dismissStatusAlert = useCallback(() => {
    setStatusAlert(null);
  }, []);

  const openReadyPopup = useCallback(() => {
    setReadyQueue((prev) => (prev.length > 0 ? prev : pendingReadyList));
  }, [pendingReadyList]);

  const dismissReadyPopup = useCallback(() => {
    setReadyQueue((prev) => prev.slice(1));
  }, []);

  const markReadyItemServed = useCallback(
    async (orderId: string, itemId: string) => {
      await api.updateItemKotStatus(orderId, itemId, 'SERVED');
      setReadyQueue((prev) => prev.filter((p) => p.itemId !== itemId));
    },
    [api]
  );

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email: email.trim(), password });
      setToken(res.token);
      setUser(res.user);
      setIsUnlocked(false);
    },
    [api]
  );

  const loginWaiter = useCallback(async () => {
    const res = await api.login({ email: 'waiter@bistro-pos.dev', password: 'Demo1234!' });
    setToken(res.token);
    setUser(res.user);
  }, [api]);

  const logout = useCallback(() => {
    void api.logoutSession({ source: 'MOBILE' }).catch(() => {});
    setToken(null);
    setUser(null);
    setIsUnlocked(false);
  }, [api]);

  return (
    <MobilePosContext.Provider
      value={{
        api,
        apiBase: API_BASE,
        user,
        isUnlocked,
        unlockSession,
        lockApp,
        activeOrder,
        setActiveOrder,
        statusAlert,
        dismissStatusAlert,
        readyPopup,
        pendingReadyList,
        openReadyPopup,
        dismissReadyPopup,
        markReadyItemServed,
        loginWithCredentials,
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
