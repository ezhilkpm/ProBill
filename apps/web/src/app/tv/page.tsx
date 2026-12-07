'use client';

import React, { useEffect, useState } from 'react';
import type { TvAdItem, TvDevice } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export default function TvDisplayPage() {
  const { api } = usePosStore();
  const [ads, setAds] = useState<TvAdItem[]>([]);
  const [devices, setDevices] = useState<TvDevice[]>([]);
  const [idx, setIdx] = useState(0);
  const [deviceIp, setDeviceIp] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      setDeviceIp(sp.get('ip') || '');
    }
  }, []);

  useEffect(() => {
    const load = () => {
      api
        .getTvPlaylist(deviceIp || undefined)
        .then((res) => {
          setDevices(res.devices ?? []);
          setAds((res.ads ?? []).filter((a) => a.isActive));
        })
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [api, deviceIp]);

  const currentAd = ads.length > 0 ? ads[idx % ads.length] : null;
  const matchedDevice = deviceIp ? devices.find((d) => d.ipAddress === deviceIp) : devices[0];

  useEffect(() => {
    if (ads.length <= 1) return;
    const sec = Math.max(3, currentAd?.durationSec || matchedDevice?.slideIntervalSec || 10);
    const timer = setTimeout(() => {
      setIdx((i) => (i + 1) % ads.length);
    }, sec * 1000);
    return () => clearTimeout(timer);
  }, [ads.length, idx, currentAd?.durationSec, matchedDevice?.slideIntervalSec]);

  const isHtmlVideo =
    currentAd?.mediaType === 'VIDEO' &&
    !currentAd.mediaUrl.startsWith('data:image/svg+xml') &&
    !/\.svg(\?|$)/i.test(currentAd.mediaUrl);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: '#000000',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {!currentAd ? (
        <div style={{ textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 36, fontWeight: 900, marginBottom: 10 }}>📺 BistroPOS TV Ad Display</div>
          <div style={{ fontSize: 16, color: '#94a3b8' }}>
            {deviceIp ? `Device IP: ${deviceIp} · ` : ''}No active ads yet. Add or AI-generate ads in Admin → TV Ads.
          </div>
        </div>
      ) : isHtmlVideo ? (
        <video
          key={currentAd.id}
          src={currentAd.mediaUrl}
          autoPlay
          muted
          loop
          playsInline
          style={{ width: '100vw', height: '100vh', objectFit: 'contain' }}
        />
      ) : (
        <img
          key={currentAd.id}
          src={currentAd.mediaUrl}
          alt={currentAd.title}
          style={{ width: '100vw', height: '100vh', objectFit: 'contain' }}
        />
      )}

      <div
        style={{
          position: 'fixed',
          bottom: 14,
          right: 18,
          backgroundColor: 'rgba(15,23,42,0.72)',
          color: '#e2e8f0',
          padding: '6px 12px',
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 700,
          display: 'flex',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <span>
          {matchedDevice ? `${matchedDevice.name} (${matchedDevice.ipAddress})` : 'All TVs'} ·{' '}
          {currentAd?.resolution || matchedDevice?.resolution || '4K'}
        </span>
        <button
          type="button"
          onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          style={{
            background: '#f59e0b',
            color: '#111827',
            border: 'none',
            borderRadius: 6,
            padding: '3px 8px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          ⛶ Fullscreen
        </button>
      </div>
    </div>
  );
}
