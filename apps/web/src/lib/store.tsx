'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { RestaurantApiClient, type StaffUser } from '@amazon-model/shared';

interface PosStoreValue {
  api: RestaurantApiClient;
  user: StaffUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const PosStoreContext = createContext<PosStoreValue | null>(null);
const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:4001`
    : 'http://localhost:4001');

export function PosStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);

  const api = useMemo(
    () =>
      new RestaurantApiClient({
        baseUrl: API_BASE,
        getToken: () => (typeof window !== 'undefined' ? localStorage.getItem('pos_token') : null),
      }),
    []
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
    <PosStoreContext.Provider value={{ api, user, login, logout }}>
      {children}
    </PosStoreContext.Provider>
  );
}

export function usePosStore(): PosStoreValue {
  const ctx = useContext(PosStoreContext);
  if (!ctx) throw new Error('usePosStore must be used inside PosStoreProvider');
  return ctx;
}
