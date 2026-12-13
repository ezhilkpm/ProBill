'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import type { StaffAttendanceRecord } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function Navbar() {
  const { api, user, logout } = usePosStore();
  const pathname = usePathname();
  const [webLogoUrl, setWebLogoUrl] = useState('');
  const [brandName, setBrandName] = useState('');
  const [activeShift, setActiveShift] = useState<StaffAttendanceRecord | null>(null);
  const [preOrderAlerts, setPreOrderAlerts] = useState<number>(0);
  const [punchBusy, setPunchBusy] = useState(false);
  const [punchModal, setPunchModal] = useState<{
    kind: 'IN' | 'OUT' | 'ERROR';
    title: string;
    dateStr: string;
    timeStr: string;
    durationStr?: string;
    errorMsg?: string;
  } | null>(null);

  const formatWorkedDuration = (inIso: string, outIso: string) => {
    const diffMs = Math.max(0, new Date(outIso).getTime() - new Date(inIso).getTime());
    const totalMins = Math.round(diffMs / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${hrs} hr${hrs === 1 ? '' : 's'} ${mins} min${mins === 1 ? '' : 's'} worked`;
  };

  const loadShift = useCallback(() => {
    if (!user) {
      setActiveShift(null);
      return;
    }
    api
      .getMyAttendance()
      .then((res) => setActiveShift(res.activeShift))
      .catch(() => {});
  }, [api, user]);

  useEffect(() => {
    loadShift();
    const handler = () => loadShift();
    if (typeof window !== 'undefined') {
      window.addEventListener('bistropos-attendance-changed', handler);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('bistropos-attendance-changed', handler);
      }
    };
  }, [loadShift]);

  useEffect(() => {
    api
      .getConfig()
      .then((cfg) => {
        setWebLogoUrl(cfg.billSettings.webLogoUrl || '');
        setBrandName(cfg.billSettings.restaurantName || '');
      })
      .catch(() => {});
    if (user) {
      api
        .getPreOrders()
        .then((res) => setPreOrderAlerts(res.activeAlertsCount || 0))
        .catch(() => {});
    }
  }, [api, pathname, user]);

  if (!user && pathname === '/login') {
    return null;
  }

  const navLink = (href: string, label: string) => {
    const active = pathname === href;
    return (
      <Link
        href={href}
        style={{
          padding: '5px 9px',
          borderRadius: 6,
          fontWeight: 600,
          whiteSpace: 'nowrap',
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
          padding: '6px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link href="/" style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
            {webLogoUrl ? (
              <img src={webLogoUrl} alt="Logo" style={{ height: 26, width: 26, objectFit: 'contain', borderRadius: 6 }} />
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
          <nav style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, flexWrap: 'wrap' }}>
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CASHIER') &&
              navLink('/', '🍽️ Tables (POS)')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CHEF') &&
              navLink('/kds', '🍳 Kitchen (KDS)')}
            {(!user || user.role === 'MANAGER' || user.role === 'CASHIER') &&
              navLink('/biller', '🧾 Biller (PAY)')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CASHIER') &&
              navLink('/delivery', '🛍️ Delivery')}
            {(!user || user.role === 'MANAGER' || user.role === 'WAITER' || user.role === 'CASHIER') &&
              navLink('/preorder', preOrderAlerts > 0 ? `📅 Pre-Orders (${preOrderAlerts})` : '📅 Pre-Orders')}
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
              {activeShift ? (
                <button
                  type="button"
                  disabled={punchBusy}
                  onClick={async () => {
                    setPunchBusy(true);
                    try {
                      const res = await api.punchOut('Staff self punch-out');
                      const rec = res.record;
                      setActiveShift(null);
                      const inT = new Date(rec.punchInAt).toLocaleTimeString('en-IN');
                      const outT = rec.punchOutAt ? new Date(rec.punchOutAt).toLocaleTimeString('en-IN') : new Date().toLocaleTimeString('en-IN');
                      setPunchModal({
                        kind: 'OUT',
                        title: '🙏 Thanks for Punch Out!',
                        dateStr: new Date(rec.punchInAt).toLocaleDateString('en-IN'),
                        timeStr: `Punch In: ${inT}  →  Punch Out: ${outT}`,
                        durationStr: formatWorkedDuration(rec.punchInAt, rec.punchOutAt || new Date().toISOString()),
                      });
                    } catch (err) {
                      setPunchModal({
                        kind: 'ERROR',
                        title: '⚠️ Punch Out Error',
                        dateStr: new Date().toLocaleDateString('en-IN'),
                        timeStr: new Date().toLocaleTimeString('en-IN'),
                        errorMsg: err instanceof Error ? err.message : 'Unable to punch out. Please try again.',
                      });
                    } finally {
                      setPunchBusy(false);
                    }
                  }}
                  title={`Punched in at ${new Date(activeShift.punchInAt).toLocaleTimeString('en-IN')}`}
                  style={{
                    background: '#14532d',
                    border: '1px solid #22c55e',
                    color: '#dcfce7',
                    borderRadius: 999,
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {punchBusy
                    ? '⏳...'
                    : `🟢 ${new Date(activeShift.punchInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · 🔴 Punch Out`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={punchBusy}
                  onClick={async () => {
                    setPunchBusy(true);
                    try {
                      const res = await api.punchIn('Staff self punch-in');
                      setActiveShift(res.record);
                      if (typeof window !== 'undefined') window.dispatchEvent(new Event('bistropos-attendance-changed'));
                      setPunchModal({
                        kind: 'IN',
                        title: '✅ Your Today Attendance Marked as PRESENT',
                        dateStr: new Date(res.record.punchInAt).toLocaleDateString('en-IN'),
                        timeStr: `Punch In Time: ${new Date(res.record.punchInAt).toLocaleTimeString('en-IN')}`,
                      });
                    } catch (err) {
                      setPunchModal({
                        kind: 'ERROR',
                        title: '⚠️ Punch In Failed',
                        dateStr: new Date().toLocaleDateString('en-IN'),
                        timeStr: new Date().toLocaleTimeString('en-IN'),
                        errorMsg: err instanceof Error ? err.message : 'Unable to punch in. Please sign out and sign in again.',
                      });
                    } finally {
                      setPunchBusy(false);
                    }
                  }}
                  style={{
                    background: '#7c2d12',
                    border: '1px solid #f97316',
                    color: '#ffedd5',
                    borderRadius: 999,
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {punchBusy ? '⏳ Punching In...' : '⏱️ Punch In'}
                </button>
              )}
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
      {punchModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 100,
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: 440,
              width: '100%',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              borderTop: `4px solid ${punchModal.kind === 'IN' ? '#16a34a' : punchModal.kind === 'OUT' ? '#007185' : '#b12704'}`,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 19 }}>{punchModal.title}</h2>
            <div style={{ fontSize: 14, color: '#0f1111', background: '#f7fafa', padding: 10, borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div>Date: <strong>{punchModal.dateStr}</strong></div>
              <div><strong>{punchModal.timeStr}</strong></div>
              {punchModal.durationStr && (
                <div style={{ color: '#007600', fontWeight: 800, fontSize: 15, marginTop: 4 }}>
                  ⏱️ {punchModal.durationStr} · Attendance Closed
                </div>
              )}
              {punchModal.errorMsg && (
                <div style={{ color: '#b12704', fontWeight: 700 }}>{punchModal.errorMsg}</div>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const kind = punchModal.kind;
                setPunchModal(null);
                if (kind === 'OUT' && typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('bistropos-attendance-changed'));
                }
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
