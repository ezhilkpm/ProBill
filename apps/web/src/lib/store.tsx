'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { RestaurantApiClient, type StaffUser } from '@amazon-model/shared';

interface PosStoreValue {
  api: RestaurantApiClient;
  apiBase: string;
  user: StaffUser | null;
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
    if (!token) return;
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => localStorage.removeItem('pos_token'));
  }, [api]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      localStorage.setItem('pos_token', res.token);
      setUser(res.user);
    },
    [api]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('pos_token');
    setUser(null);
  }, []);

  return (
    <PosStoreContext.Provider value={{ api, apiBase, user, login, logout }}>
      {children}
    </PosStoreContext.Provider>
  );
}

export function usePosStore(): PosStoreValue {
  const ctx = useContext(PosStoreContext);
  if (!ctx) throw new Error('usePosStore must be used inside PosStoreProvider');
  return ctx;
}
