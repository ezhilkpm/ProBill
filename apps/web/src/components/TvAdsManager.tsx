'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { TvAdItem, TvDevice, TvMediaType, TvResolution } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function TvAdsManager() {
  const { api } = usePosStore();
  const [devices, setDevices] = useState<TvDevice[]>([]);
  const [ads, setAds] = useState<TvAdItem[]>([]);
  const [msg, setMsg] = useState('');

  // Device form
  const [devName, setDevName] = useState('');
  const [devIp, setDevIp] = useState('');
  const [devRes, setDevRes] = useState<TvResolution>('4K');
  const [devInterval, setDevInterval] = useState('10');

  // Upload Ad form
  const [adTitle, setAdTitle] = useState('');
  const [adType, setAdType] = useState<TvMediaType>('IMAGE');
  const [adRes, setAdRes] = useState<TvResolution>('4K');
  const [adUrl, setAdUrl] = useState('');
  const [adDuration, setAdDuration] = useState('10');
  const [adDeviceId, setAdDeviceId] = useState('');

  // Gemini AI Ad form
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiType, setAiType] = useState<TvMediaType>('IMAGE');
  const [aiRes, setAiRes] = useState<TvResolution>('4K');
  const [aiDeviceId, setAiDeviceId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api.getTvPlaylist();
    setDevices(res.devices ?? []);
    setAds(res.ads ?? []);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim() || !devIp.trim()) return;
    await api.createTvDevice({
      name: devName.trim(),
      ipAddress: devIp.trim(),
      resolution: devRes,
      slideIntervalSec: Number(devInterval || 10),
    });
    setDevName('');
    setDevIp('');
    setMsg('✅ TV Display device saved.');
    await load();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/')) setAdType('VIDEO');
    else setAdType('IMAGE');
    if (!adTitle.trim()) setAdTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => setAdUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim() || !adUrl.trim()) return;
    setBusy(true);
    try {
      await api.createTvAd({
        title: adTitle.trim(),
        mediaType: adType,
        resolution: adRes,
        mediaUrl: adUrl.trim(),
        durationSec: Number(adDuration || 10),
        deviceId: adDeviceId || null,
      });
      setAdTitle('');
      setAdUrl('');
      setMsg('✅ TV Ad added to playlist.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setBusy(true);
    try {
      const res = await api.generateAiTvAd({
        prompt: aiPrompt.trim(),
        mediaType: aiType,
        resolution: aiRes,
        deviceId: aiDeviceId || null,
      });
      setAiPrompt('');
      setMsg(`✨ Generated ${aiRes} ${aiType} Ad via ${res.source}!`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && (
        <div className="card" style={{ background: '#ecfdf5', color: '#065f46', fontWeight: 700 }}>
          {msg}
        </div>
      )}

      {/* 1. TV Display Devices (IP + 2K/4K/8K) */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>📺 TV Display Devices (IP &amp; Resolution Config)</h2>
          <a href="/tv" target="_blank" rel="noreferrer" className="btn btn-primary">
            ▶ Open Live TV Player (/tv)
          </a>
        </div>
        <form onSubmit={(e) => void handleAddDevice(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 150 }}
            placeholder="TV Name (e.g. Lobby TV)"
            value={devName}
            onChange={(e) => setDevName(e.target.value)}
            required
          />
          <input
            className="input"
            style={{ flex: 1, minWidth: 150 }}
            placeholder="Device IP (e.g. 192.168.1.120)"
            value={devIp}
            onChange={(e) => setDevIp(e.target.value)}
            required
          />
          <select className="input" style={{ width: 120 }} value={devRes} onChange={(e) => setDevRes(e.target.value as TvResolution)}>
            <option value="2K">2K (1440p)</option>
            <option value="4K">4K (2160p)</option>
            <option value="8K">8K (4320p)</option>
          </select>
          <input
            type="number"
            min="3"
            className="input"
            style={{ width: 110 }}
            placeholder="Sec/slide"
            value={devInterval}
            onChange={(e) => setDevInterval(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            ➕ Add TV Device
          </button>
        </form>

        {devices.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No TV devices configured yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {devices.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: '8px 12px',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                }}
              >
                <div>
                  <strong>{d.name}</strong> · <code>{d.ipAddress}</code> ·{' '}
                  <span style={{ fontWeight: 700, color: '#0369a1' }}>{d.resolution}</span> ({d.slideIntervalSec}s/slide)
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={`/tv?ip=${encodeURIComponent(d.ipAddress)}`} target="_blank" rel="noreferrer" className="btn btn-secondary">
                    ▶ Launch TV URL
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void api.deleteTvDevice(d.id).then(load)}
                  >
                    🗑 Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Gemini AI Ad Generator (2K / 4K / 8K Image or Video) */}
      <div className="card" style={{ border: '2px solid #f59e0b', background: '#fffbeb' }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>✨ Gemini AI TV Ad Maker (2K / 4K / 8K Image or Motion Video)</h2>
        <form onSubmit={(e) => void handleAiGenerate(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: 3, minWidth: 220 }}
            placeholder="Admin Prompt (e.g. Weekend Special Chicken Biryani + Free Gulab Jamun ₹199!)"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            required
          />
          <select className="input" style={{ width: 130 }} value={aiType} onChange={(e) => setAiType(e.target.value as TvMediaType)}>
            <option value="IMAGE">🖼 Image Ad</option>
            <option value="VIDEO">🎬 Video Motion Ad</option>
          </select>
          <select className="input" style={{ width: 120 }} value={aiRes} onChange={(e) => setAiRes(e.target.value as TvResolution)}>
            <option value="2K">2K UHD</option>
            <option value="4K">4K UHD</option>
            <option value="8K">8K UHD</option>
          </select>
          <select className="input" style={{ width: 150 }} value={aiDeviceId} onChange={(e) => setAiDeviceId(e.target.value)}>
            <option value="">All TVs</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.ipAddress})
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Generating...' : '✨ Generate Ad'}
          </button>
        </form>
      </div>

      {/* 3. Upload Image or Video Ad */}
      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>📤 Upload Image / Video Ad</h2>
        <form onSubmit={(e) => void handleSaveAd(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 150 }}
            placeholder="Ad Title"
            value={adTitle}
            onChange={(e) => setAdTitle(e.target.value)}
            required
          />
          <select className="input" style={{ width: 120 }} value={adType} onChange={(e) => setAdType(e.target.value as TvMediaType)}>
            <option value="IMAGE">Image</option>
            <option value="VIDEO">Video</option>
          </select>
          <select className="input" style={{ width: 110 }} value={adRes} onChange={(e) => setAdRes(e.target.value as TvResolution)}>
            <option value="2K">2K</option>
            <option value="4K">4K</option>
            <option value="8K">8K</option>
          </select>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
            📁 Choose Image/Video
            <input type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={handleFileUpload} />
          </label>
          <input
            className="input"
            style={{ flex: 2, minWidth: 180 }}
            placeholder="Or paste Image/Video URL"
            value={adUrl}
            onChange={(e) => setAdUrl(e.target.value)}
            required
          />
          <input
            type="number"
            min="3"
            className="input"
            style={{ width: 90 }}
            value={adDuration}
            onChange={(e) => setAdDuration(e.target.value)}
          />
          <select className="input" style={{ width: 140 }} value={adDeviceId} onChange={(e) => setAdDeviceId(e.target.value)}>
            <option value="">All TVs</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            ➕ Add to TV Playlist
          </button>
        </form>
      </div>

      {/* 4. Playlist */}
      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>🎬 TV Ad Playlist ({ads.length})</h2>
        {ads.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No ads uploaded yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {ads.map((ad) => (
              <div key={ad.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{ad.title}</div>
                <div style={{ fontSize: 11, color: 'var(--amz-muted)', marginBottom: 8 }}>
                  {ad.mediaType} · <strong>{ad.resolution}</strong> · {ad.durationSec}s · {ad.source}
                </div>
                <img
                  src={ad.mediaUrl}
                  alt={ad.title}
                  style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 6, background: '#0f172a' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void api.toggleTvAd(ad.id, !ad.isActive).then(load)}
                  >
                    {ad.isActive ? '✅ Active' : '⏸ Paused'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void api.deleteTvAd(ad.id).then(load)}
                  >
                    🗑 Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
