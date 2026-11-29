'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { usePosStore } from '@/lib/store';

export default function StaffLoginPage() {
  const { login } = usePosStore();
  const router = useRouter();
  const [email, setEmail] = useState('manager@bistro-pos.dev');
  const [password, setPassword] = useState('Demo1234!');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email, password);
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  return (
    <div style={{ maxWidth: 420, margin: '28px auto' }}>
      <form onSubmit={handleSubmit} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>BistroPOS Staff Sign In</h1>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setEmail('manager@bistro-pos.dev')} className="btn btn-secondary" style={{ fontSize: 12 }}>
            Manager
          </button>
          <button type="button" onClick={() => setEmail('waiter@bistro-pos.dev')} className="btn btn-secondary" style={{ fontSize: 12 }}>
            Waiter
          </button>
          <button type="button" onClick={() => setEmail('cashier@bistro-pos.dev')} className="btn btn-secondary" style={{ fontSize: 12 }}>
            Cashier
          </button>
        </div>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <div style={{ color: '#b12704', fontSize: 13 }}>{error}</div>}
        <button type="submit" className="btn btn-primary">
          Sign In
        </button>
      </form>
    </div>
  );
}
