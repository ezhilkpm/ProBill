'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { RestaurantApiClient, type StaffUser } from '@amazon-model/shared';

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

export function PosStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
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
    if (authChecked && !user && pathname !== '/login') {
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
    setUser(null);
  }, [api]);

  return (
    <PosStoreContext.Provider value={{ api, apiBase, user, authChecked, login, logout }}>
      {!authChecked || (!user && pathname !== '/login') ? (
        <div style={{ padding: 40, textAlign: 'center', fontWeight: 700, color: '#565959' }}>
          Checking BistroPOS session...
        </div>
      ) : (
        children
      )}
    </PosStoreContext.Provider>
  );
}

export function usePosStore(): PosStoreValue {
  const ctx = useContext(PosStoreContext);
  if (!ctx) throw new Error('usePosStore must be used inside PosStoreProvider');
  return ctx;
}
