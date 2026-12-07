'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { IdCardTemplate, StaffUser } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function StaffIdCardStudio({
  staffList,
  restaurantName,
}: {
  staffList: StaffUser[];
  restaurantName: string;
}) {
  const { api } = usePosStore();
  const [templates, setTemplates] = useState<IdCardTemplate[]>([]);
  const [selectedTplId, setSelectedTplId] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('ALL');
  const [aiPrompt, setAiPrompt] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await api.getIdCardTemplates();
    setTemplates(res.templates ?? []);
    const def = res.templates?.find((t) => t.isDefault) || res.templates?.[0];
    if (def && !selectedTplId) setSelectedTplId(def.id);
  }, [api, selectedTplId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeTemplate = templates.find((t) => t.id === selectedTplId) || templates[0];
  const cardsToRender =
    selectedStaffId === 'ALL' ? staffList : staffList.filter((s) => s.id === selectedStaffId);

  const handleSetDefault = async (id: string) => {
    const res = await api.setDefaultIdCardTemplate(id);
    setTemplates(res.templates ?? []);
    setSelectedTplId(id);
    setMsg('✅ Default ID Card template saved for all staff!');
  };

  const handleAiTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    const res = await api.generateAiIdCardTemplate(aiPrompt.trim());
    setTemplates((prev) => [...prev, res.template]);
    setSelectedTplId(res.template.id);
    setAiPrompt('');
    setMsg('✅ Custom Gemini ID Card template created!');
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>🪪 Staff ID Card Studio (10 Templates + Admin Control)</h2>
          <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
            Choose from 10 sample templates (or generate with Gemini), preview all user info, and print ID cards.
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          🖨️ Print / Save ID Card PDF
        </button>
      </div>

      {msg && (
        <div style={{ padding: 8, borderRadius: 6, background: '#ecfdf5', color: '#065f46', fontSize: 13, fontWeight: 700 }}>
          {msg}
        </div>
      )}

      {/* 10 Sample Template Picker */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
        {templates.map((t) => (
          <div
            key={t.id}
            onClick={() => setSelectedTplId(t.id)}
            style={{
              cursor: 'pointer',
              padding: 10,
              borderRadius: 10,
              background: t.bgGradient,
              color: t.textColor,
              border: selectedTplId === t.id ? `3px solid ${t.accentColor}` : '2px solid transparent',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800 }}>{t.name}</div>
            <div style={{ fontSize: 10, opacity: 0.85, marginTop: 2 }}>
              {t.layout} · {t.badgeLabel}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleSetDefault(t.id);
              }}
              style={{
                marginTop: 6,
                fontSize: 10,
                padding: '3px 7px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: t.isDefault ? t.accentColor : 'rgba(255,255,255,0.22)',
                color: t.isDefault ? '#111827' : t.textColor,
                fontWeight: 800,
              }}
            >
              {t.isDefault ? '★ Saved Default' : 'Save Template'}
            </button>
          </div>
        ))}
      </div>

      {/* Controls: Select Staff + Gemini Custom Template */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          className="input"
          style={{ width: 220 }}
          value={selectedStaffId}
          onChange={(e) => setSelectedStaffId(e.target.value)}
        >
          <option value="ALL">All Staff ({staffList.length})</option>
          {staffList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.role})
            </option>
          ))}
        </select>

        <form onSubmit={(e) => void handleAiTemplate(e)} style={{ display: 'flex', gap: 8, flex: 1, minWidth: 240 }}>
          <input
            className="input"
            placeholder="✨ Gemini AI Custom ID Badge Prompt (e.g. Executive Chef VIP)"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary">
            ✨ Create Template
          </button>
        </form>
      </div>

      {/* Live ID Card Previews */}
      {activeTemplate && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {cardsToRender.map((s) => (
            <div
              key={s.id}
              style={{
                background: activeTemplate.bgGradient,
                color: activeTemplate.textColor,
                borderRadius: 14,
                padding: 16,
                border: `2px solid ${activeTemplate.accentColor}`,
                boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 900, fontSize: 13 }}>{restaurantName || 'BistroPOS Restaurant'}</div>
                <span
                  style={{
                    background: activeTemplate.accentColor,
                    color: '#111827',
                    fontSize: 10,
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  {activeTemplate.badgeLabel}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 4 }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: '50%',
                    background: activeTemplate.accentColor,
                    color: '#111827',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 900,
                    fontSize: 20,
                    flexShrink: 0,
                  }}
                >
                  {s.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 900 }}>{s.name}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: activeTemplate.accentColor }}>{s.role}</div>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>ID: {s.id}</div>
                </div>
              </div>

              <div style={{ fontSize: 11, opacity: 0.92, borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 8 }}>
                <div>📞 Phone: {s.phone || '—'}</div>
                <div>📧 Email: {s.email}</div>
                <div>📅 Joined: {s.joiningDate || s.createdAt.slice(0, 10)}</div>
                {s.aadharNumber ? <div>🪪 Aadhar: {s.aadharNumber}</div> : null}
                {s.address ? <div>📍 Address: {s.address}</div> : null}
                {s.emergencyContact ? <div>🚨 Emergency: {s.emergencyContact}</div> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
