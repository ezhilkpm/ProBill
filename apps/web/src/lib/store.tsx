'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { RestaurantApiClient, type StaffUser } from '@amazon-model/shared';
import { playPortalTone } from './audio';

interface PosStoreValue {
  api: RestaurantApiClient;
  apiBase: string;
  user: StaffUser | null;
  authChecked: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const PosStoreContext = createContext<PosStoreValue | null>(null);
function resolveWebApiBase(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== origin) {
      return envUrl;
    }
    if (hostname.endsWith('.onrender.com')) {
      return `${protocol}//${hostname.replace('-web', '-api')}`;
    }
    return `${protocol}//${hostname}:4001`;
  }
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  return 'http://localhost:4001';
}

interface ReadyOrderPopup {
  orderId: string;
  tableLabel: string;
  billNumber: string;
  items: Array<{ itemId: string; itemName: string; quantity: number }>;
}

export function PosStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [readyQueue, setReadyQueue] = useState<ReadyOrderPopup[]>([]);
  const [pendingReadyGroups, setPendingReadyGroups] = useState<ReadyOrderPopup[]>([]);
  const seenReadyItemIdsRef = useRef<Set<string>>(new Set());
  const lastRemindAtRef = useRef<number>(0);
  const pathname = usePathname();
  const router = useRouter();
  const apiBase = useMemo(() => resolveWebApiBase(), []);

  const api = useMemo(
    () =>
      new RestaurantApiClient({
        baseUrl: apiBase,
        getToken: () => (typeof window !== 'undefined' ? localStorage.getItem('pos_token') : null),
      }),
    [apiBase]
  );

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('pos_token') : null;
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => localStorage.removeItem('pos_token'))
      .finally(() => setAuthChecked(true));
  }, [api]);

  useEffect(() => {
    if (authChecked && !user && pathname !== '/login' && pathname !== '/tv') {
      router.replace('/login');
    }
  }, [authChecked, user, pathname, router]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      localStorage.setItem('pos_token', res.token);
      setUser(res.user);
    },
    [api]
  );

  const logout = useCallback(() => {
    void api.logoutSession({ source: 'WEB' }).catch(() => {});
    localStorage.removeItem('pos_token');
    seenReadyItemIdsRef.current.clear();
    setReadyQueue([]);
    setUser(null);
  }, [api]);

  // Global Waiter Ready-to-Collect Popup (active for WAITER everywhere, and on table floor '/' for any staff)
  useEffect(() => {
    if (!user) return;
    const shouldMonitor = user.role === 'WAITER' || pathname === '/';
    if (!shouldMonitor) return;

    const pollReady = async () => {
      try {
        const { orders } = await api.getOrders();
        const newGroups: ReadyOrderPopup[] = [];
        const allReadyGroups: ReadyOrderPopup[] = [];

        const nowTs = Date.now();
        if (nowTs - lastRemindAtRef.current >= 30000) {
          seenReadyItemIdsRef.current.clear();
          lastRemindAtRef.current = nowTs;
        }

        for (const ord of orders) {
          if (ord.status === 'PAID' || ord.status === 'CANCELLED') continue;
          const allReadyForOrder = ord.items.filter((i) => i.kotSent && i.kotStatus === 'READY');
          if (allReadyForOrder.length > 0 && (user.role === 'WAITER' || ord.staffId === user.id || pathname === '/')) {
            allReadyGroups.push({
              orderId: ord.id,
              tableLabel: ord.tableNumber || ord.tokenNumber || ord.orderType,
              billNumber: ord.billNumber,
              items: allReadyForOrder.map((i) => ({
                itemId: i.id,
                itemName: i.itemName,
                quantity: i.quantity,
              })),
            });
          }

          const readyItems = allReadyForOrder.filter((i) => !seenReadyItemIdsRef.current.has(i.id));
          if (readyItems.length > 0 && (user.role === 'WAITER' || ord.staffId === user.id || pathname === '/')) {
            for (const i of readyItems) {
              seenReadyItemIdsRef.current.add(i.id);
            }
            newGroups.push({
              orderId: ord.id,
              tableLabel: ord.tableNumber || ord.tokenNumber || ord.orderType,
              billNumber: ord.billNumber,
              items: readyItems.map((i) => ({
                itemId: i.id,
                itemName: i.itemName,
                quantity: i.quantity,
              })),
            });
          }
        }

        setPendingReadyGroups(allReadyGroups);
        if (newGroups.length > 0) {
          playPortalTone('delivery');
          setReadyQueue((prev) => {
            const existingOrderIds = new Set(prev.map((g) => g.orderId));
            const additions = newGroups.filter((g) => !existingOrderIds.has(g.orderId));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
      } catch {
        // Ignore transient network errors during poll
      }
    };

    void pollReady();
    const timer = setInterval(() => {
      void pollReady();
    }, 4000);
    return () => clearInterval(timer);
  }, [api, user, pathname]);

  const currentReady = readyQueue[0] ?? null;

  const dismissCurrentReady = () => {
    setReadyQueue((prev) => prev.slice(1));
  };

  const collectAndServeItem = async (orderId: string, itemId: string) => {
    try {
      await api.updateItemKotStatus(orderId, itemId, 'SERVED');
    } finally {
      setReadyQueue((prev) =>
        prev
          .map((g) => (g.orderId === orderId ? { ...g, items: g.items.filter((i) => i.itemId !== itemId) } : g))
          .filter((g) => g.items.length > 0)
      );
    }
  };

  const collectAllForOrder = async (group: ReadyOrderPopup) => {
    try {
      await Promise.all(group.items.map((i) => api.updateItemKotStatus(group.orderId, i.itemId, 'SERVED')));
    } finally {
      setReadyQueue((prev) => prev.filter((g) => g.orderId !== group.orderId));
    }
  };

  return (
    <PosStoreContext.Provider value={{ api, apiBase, user, authChecked, login, logout }}>
      {!authChecked || (!user && pathname !== '/login' && pathname !== '/tv') ? (
        <div style={{ padding: 40, textAlign: 'center', fontWeight: 700, color: '#565959' }}>
          Checking BistroPOS session...
        </div>
      ) : (
        <>
          {children}
          {!currentReady && pendingReadyGroups.length > 0 && (
            <button
              type="button"
              onClick={() => setReadyQueue(pendingReadyGroups)}
              style={{
                position: 'fixed',
                bottom: 18,
                right: 18,
                zIndex: 9998,
                backgroundColor: '#16a34a',
                color: '#ffffff',
                border: '2px solid #bbf7d0',
                borderRadius: 999,
                padding: '12px 18px',
                fontWeight: 800,
                fontSize: 14,
                cursor: 'pointer',
                boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
              }}
            >
              🔔 {pendingReadyGroups.reduce((s, g) => s + g.items.length, 0)} Dish(es) Waiting for Pickup (
              {pendingReadyGroups[0].tableLabel}) — Collect →
            </button>
          )}
          {currentReady && (
            <div
              role="dialog"
              aria-modal="true"
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.78)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
              }}
            >
              <div
                style={{
                  width: '90%',
                  maxWidth: 520,
                  minHeight: '60vh',
                  maxHeight: '85vh',
                  overflowY: 'auto',
                  backgroundColor: '#ffffff',
                  borderRadius: 20,
                  border: '4px solid #16a34a',
                  padding: 24,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 18,
                  boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      display: 'inline-block',
                      backgroundColor: '#dcfce7',
                      color: '#15803d',
                      padding: '8px 18px',
                      borderRadius: 999,
                      fontWeight: 800,
                      fontSize: 15,
                      marginBottom: 12,
                    }}
                  >
                    🔔 READY TO COLLECT FROM KITCHEN
                  </div>
                  <div style={{ fontSize: 30, fontWeight: 900, color: '#0f1111' }}>
                    {currentReady.tableLabel} · {currentReady.billNumber}
                  </div>
                  <div style={{ fontSize: 14, color: '#565959', marginTop: 4 }}>
                    Collect these dishes from the kitchen and serve to the guest:
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {currentReady.items.map((item) => (
                    <div
                      key={item.itemId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 14px',
                        borderRadius: 12,
                        border: '1px solid #bbf7d0',
                        backgroundColor: '#f0fdf4',
                      }}
                    >
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#0f1111' }}>
                        {item.quantity}× {item.itemName}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', color: '#fff', fontWeight: 800 }}
                        onClick={() => void collectAndServeItem(currentReady.orderId, item.itemId)}
                      >
                        ✅ Served
                      </button>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      padding: '14px 18px',
                      fontSize: 17,
                      fontWeight: 800,
                      backgroundColor: '#16a34a',
                      borderColor: '#16a34a',
                      color: '#ffffff',
                    }}
                    onClick={() => void collectAllForOrder(currentReady)}
                  >
                    ✅ Collect All &amp; Mark Served
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: '100%', padding: '12px 18px', fontSize: 15, fontWeight: 700 }}
                    onClick={dismissCurrentReady}
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </PosStoreContext.Provider>
  );
}

export function usePosStore(): PosStoreValue {
  const ctx = useContext(PosStoreContext);
  if (!ctx) throw new Error('usePosStore must be used inside PosStoreProvider');
  return ctx;
}
