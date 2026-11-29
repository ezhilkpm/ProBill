'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { usePosStore } from '@/lib/store';

export function Navbar() {
  const { api, user, logout } = usePosStore();
  const pathname = usePathname();
  const [webLogoUrl, setWebLogoUrl] = useState('');
  const [brandName, setBrandName] = useState('');

  useEffect(() => {
    api
      .getConfig()
      .then((cfg) => {
        setWebLogoUrl(cfg.billSettings.webLogoUrl || '');
        setBrandName(cfg.billSettings.restaurantName || '');
      })
      .catch(() => {});
  }, [api, pathname]);

  if (!user && pathname === '/login') {
    return null;
  }

  const navLink = (href: string, label: string) => {
    const active = pathname === href;
    return (
      <Link
        href={href}
        style={{
          padding: '6px 12px',
          borderRadius: 6,
          fontWeight: 600,
          background: active ? 'var(--amz-amber)' : 'transparent',
          color: active ? '#131921' : '#e3e6e6',
        }}
      >
        {label}
      </Link>
    );
  };

  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 40 }}>
      <div
        style={{
          background: 'var(--amz-navy)',
          color: '#fff',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <Link href="/" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 8 }}>
            {webLogoUrl ? (
              <img src={webLogoUrl} alt="Logo" style={{ height: 30, width: 30, objectFit: 'contain', borderRadius: 6 }} />
            ) : null}
            <span>
              {brandName ? (
                brandName
              ) : (
                <>
                  Bistro<span style={{ color: 'var(--amz-amber)' }}>POS</span>
                </>
              )}
            </span>
          </Link>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, flexWrap: 'wrap' }}>
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CASHIER') &&
              navLink('/', '🍽️ Tables (POS)')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CHEF') &&
              navLink('/kds', '🍳 Kitchen (KDS)')}
            {(!user || user.role === 'MANAGER' || user.role === 'CASHIER') &&
              navLink('/biller', '🧾 Biller (PAY)')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CASHIER') &&
              navLink('/delivery', '🛍️ Delivery')}
            {(!user || user.role === 'MANAGER' || user.role === 'CHEF') &&
              navLink('/stock', '📦 Stock')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CHEF') &&
              navLink('/monitor', '⏱️ Monitor')}
            {(!user || user.role === 'MANAGER' || user.role === 'CASHIER') &&
              navLink('/reports', '📊 Reports')}
            {user?.role === 'MANAGER' && navLink('/admin', '⚙️ Admin')}
          </nav>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
          {user ? (
            <>
              <span>
                <strong>{user.name}</strong> ({user.role})
              </span>
              <button
                onClick={logout}
                style={{
                  background: 'transparent',
                  border: '1px solid #485769',
                  color: '#fff',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: 'pointer',
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" style={{ color: 'var(--amz-amber)', fontWeight: 700 }}>
              Staff Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
