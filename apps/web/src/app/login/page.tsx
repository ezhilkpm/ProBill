'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { usePosStore } from '@/lib/store';

export default function StaffLoginPage() {
  const { login } = usePosStore();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        <h1 style={{ margin: 0, fontSize: 22 }}>🔐 BistroPOS Staff Sign In</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--amz-muted)' }}>
          Sign in with your Admin or Staff username/email and password.
        </p>
        <input
          className="input"
          type="text"
          placeholder="Username or Email (e.g. admin)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <div style={{ color: '#b12704', fontSize: 13 }}>{error}</div>}
        <button type="submit" className="btn btn-primary">
          Sign In
        </button>
      </form>
    </div>
  );
}
