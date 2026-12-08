'use client';

import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import type { BillSettings } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export default function StaffLoginPage() {
  const { api, login } = usePosStore();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [brand, setBrand] = useState<BillSettings | null>(null);

  useEffect(() => {
    api
      .getConfig()
      .then((cfg) => setBrand(cfg.billSettings))
      .catch(() => {});
  }, [api]);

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

  const logoUrl = brand?.webLogoUrl || brand?.appLogoUrl || '';
  const bgUrl = brand?.backgroundLogoUrl || '';
  const restaurantName = brand?.restaurantName || 'BistroPOS';

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 96px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        borderRadius: 16,
        position: 'relative',
        overflow: 'hidden',
        backgroundImage: bgUrl
          ? `linear-gradient(rgba(15, 23, 42, 0.58), rgba(15, 23, 42, 0.68)), url(${bgUrl})`
          : 'linear-gradient(135deg, #131921 0%, #232f3e 55%, #37475a 100%)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="card"
        style={{
          width: '100%',
          maxWidth: 430,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
          padding: 24,
        }}
      >
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={restaurantName}
              style={{
                width: 84,
                height: 84,
                objectFit: 'contain',
                borderRadius: 14,
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                padding: 6,
              }}
            />
          ) : (
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: 16,
                backgroundColor: '#131921',
                color: '#f59e0b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 30,
                fontWeight: 900,
              }}
            >
              🍽️
            </div>
          )}
          <h1 style={{ margin: 0, fontSize: 22, color: '#0f1111' }}>{restaurantName}</h1>
          {brand?.addressLine ? (
            <div style={{ fontSize: 12, color: '#565959' }}>{brand.addressLine}</div>
          ) : null}
          <p style={{ margin: 0, fontSize: 13, color: 'var(--amz-muted)' }}>
            Sign in with your Admin or Staff username/email and password.
          </p>
        </div>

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
        {error && <div style={{ color: '#b12704', fontSize: 13, fontWeight: 600 }}>{error}</div>}
        <button type="submit" className="btn btn-primary" style={{ padding: '12px 16px', fontSize: 15 }}>
          🔐 Sign In
        </button>
      </form>
    </div>
  );
}
