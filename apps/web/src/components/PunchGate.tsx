'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { StaffAttendanceRecord } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function PunchGate({ children }: { children: React.ReactNode }) {
  const { api, user, logout } = usePosStore();
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  const [activeShift, setActiveShift] = useState<StaffAttendanceRecord | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadShift = useCallback(async () => {
    if (!user) {
      setActiveShift(null);
      setChecked(true);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getMyAttendance();
      setActiveShift(res.activeShift);
      setError(null);
    } catch {
      setActiveShift(null);
    } finally {
      setLoading(false);
      setChecked(true);
    }
  }, [api, user]);

  useEffect(() => {
    void loadShift();
    const handler = () => void loadShift();
    if (typeof window !== 'undefined') {
      window.addEventListener('bistropos-attendance-changed', handler);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('bistropos-attendance-changed', handler);
      }
    };
  }, [loadShift]);

  // Public display / login routes are never blocked
  if (!user || pathname === '/login' || pathname === '/tv') {
    return <>{children}</>;
  }

  // MANAGER can always access Admin & workspace (or punch in from Navbar)
  if (user.role === 'MANAGER') {
    return <>{children}</>;
  }

  if (!checked || loading) {
    return (
      <div className="card" style={{ maxWidth: 460, margin: '48px auto', textAlign: 'center' }}>
        Checking shift punch-in status...
      </div>
    );
  }

  if (!activeShift) {
    return (
      <div
        className="card"
        style={{
          maxWidth: 520,
          margin: '48px auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          textAlign: 'center',
          borderTop: '4px solid var(--amz-orange)',
        }}
      >
        <div style={{ fontSize: 36 }}>⏱️</div>
        <h2 style={{ margin: 0 }}>Punch In Required to Start Work</h2>
        <div style={{ fontSize: 14, color: 'var(--amz-muted)' }}>
          Signed in as <strong>{user.name}</strong> ({user.role}). Please punch in to open your POS / Kitchen / Biller workspace.
        </div>
        <div style={{ fontSize: 13, color: '#0f1111', background: '#f7fafa', padding: '8px 12px', borderRadius: 8 }}>
          Date: <strong>{new Date().toLocaleDateString('en-IN')}</strong> · Time:{' '}
          <strong>{new Date().toLocaleTimeString('en-IN')}</strong>
        </div>
        {error && <div style={{ color: '#b12704', fontSize: 13, fontWeight: 700 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={busy}
            className="btn btn-primary"
            style={{ fontSize: 15, padding: '10px 22px' }}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const res = await api.punchIn('Staff self punch-in');
                setActiveShift(res.record);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('bistropos-attendance-changed'));
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Punch in failed');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Punching In...' : '🟢 Punch In & Open Workspace'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
