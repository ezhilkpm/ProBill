'use client';

import React, { useState } from 'react';
import type { PaymentMethod, StaffRole } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export type BulkMode = 'STOCK' | 'EXPENSES' | 'MENU' | 'STAFF';

interface ParsedRow {
  id: string;
  selected: boolean;
  col1: string; // name / title
  col2: string; // unit / category / categoryName / email
  col3: string; // qty / amountRupees / priceRupees / role
  col4: string; // minStockQty / paymentMethod / taxPercent / phone
  col5: string; // costPerUnitRupees / date / isVeg / baseSalaryRupees
  col6: string; // notes / nameTa / aadhar
}

const TEMPLATES: Record<BulkMode, { header: string[]; sample: string; filename: string }> = {
  STOCK: {
    header: ['name', 'unit', 'qty', 'minStockQty', 'costPerUnitRupees'],
    sample: 'name,unit,qty,minStockQty,costPerUnitRupees\nBasmati Rice,kg,25,5,95\nCooking Oil,l,15,3,140\nChicken Breast,kg,10,2,260',
    filename: 'BistroPOS-Stock-Template.csv',
  },
  EXPENSES: {
    header: ['title', 'category', 'amountRupees', 'paymentMethod', 'expenseDate', 'notes'],
    sample: `title,category,amountRupees,paymentMethod,expenseDate,notes\nFresh Vegetables,Groceries & Vegetables,1250,CASH,${new Date().toISOString().slice(0, 10)},Morning market\nCommercial Gas Cylinder,Gas & Fuel,1950,UPI,${new Date().toISOString().slice(0, 10)},Kitchen cylinder`,
    filename: 'BistroPOS-Expenses-Template.csv',
  },
  MENU: {
    header: ['name', 'categoryName', 'priceRupees', 'taxPercent', 'isVeg', 'nameTa', 'description'],
    sample: 'name,categoryName,priceRupees,taxPercent,isVeg,nameTa,description\nMutton Biryani,Meals & Biryani,260,5,false,மட்டன் பிரியாணி,Slow-cooked aromatic mutton biryani\nPaneer Butter Masala,Gravy Items,190,5,true,பன்னீர் பட்டர் மசாலா,Rich creamy tomato gravy',
    filename: 'BistroPOS-Menu-Template.csv',
  },
  STAFF: {
    header: ['name', 'email', 'role', 'phone', 'baseSalaryRupees', 'aadharNumber', 'pinCode'],
    sample: 'name,email,role,phone,baseSalaryRupees,aadharNumber,pinCode\nSuresh Kumar,suresh@bistro-pos.dev,WAITER,9876509988,18000,123456789012,4321\nPriya Devi,priya@bistro-pos.dev,CASHIER,9876507766,22000,987654321098,5678',
    filename: 'BistroPOS-Staff-Template.csv',
  },
};

function parseCsvLines(raw: string): string[][] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if ((ch === ',' || ch === '\t') && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
}

export function BulkAndOcrPanel({
  mode,
  onUploaded,
}: {
  mode: BulkMode;
  onUploaded?: () => Promise<void> | void;
}) {
  const { api } = usePosStore();
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [saveTarget, setSaveTarget] = useState<'STOCK' | 'EXPENSES'>(mode === 'EXPENSES' ? 'EXPENSES' : 'STOCK');
  const [ocrInfo, setOcrInfo] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const allowOcr = mode === 'STOCK' || mode === 'EXPENSES';

  const downloadTemplate = () => {
    const tpl = TEMPLATES[mode];
    const blob = new Blob(['\uFEFF' + tpl.sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tpl.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const loadCsvIntoPreview = (text: string) => {
    const matrix = parseCsvLines(text);
    if (matrix.length === 0) return;
    const first = matrix[0].map((c) => c.toLowerCase());
    const hasHeader =
      first.includes('name') ||
      first.includes('title') ||
      first.includes('email') ||
      first.includes('pricerupees') ||
      first.includes('amountrupees');
    const dataRows = hasHeader ? matrix.slice(1) : matrix;
    const today = new Date().toISOString().slice(0, 10);

    const parsed: ParsedRow[] = dataRows.map((cols, idx) => ({
      id: `row_${Date.now()}_${idx}`,
      selected: true,
      col1: cols[0] || '',
      col2:
        cols[1] ||
        (mode === 'STOCK'
          ? 'kg'
          : mode === 'EXPENSES'
            ? 'Groceries & Vegetables'
            : mode === 'MENU'
              ? 'General'
              : ''),
      col3: cols[2] || (mode === 'STAFF' ? 'WAITER' : '1'),
      col4: cols[3] || (mode === 'EXPENSES' ? 'CASH' : mode === 'MENU' ? '5' : mode === 'STOCK' ? '2' : ''),
      col5: cols[4] || (mode === 'EXPENSES' ? today : mode === 'MENU' ? 'true' : '0'),
      col6: cols[5] || '',
    }));
    setRows(parsed);
    setOcrInfo(`Loaded ${parsed.length} row(s) from CSV. Review and click Confirm & Upload.`);
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setCsvText(text);
      loadCsvIntoPreview(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImageOcr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg('');
    setOcrInfo('Scanning receipt image with OCR...');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || '');
        const res = await api.ocrParseReceipt({
          imageBase64: dataUrl,
          mimeType: file.type || 'image/jpeg',
          target: saveTarget,
        });
        const today = res.date || new Date().toISOString().slice(0, 10);
        const mapped: ParsedRow[] = (res.items || []).map((item, idx) => ({
          id: `ocr_${Date.now()}_${idx}`,
          selected: true,
          col1: item.name,
          col2: saveTarget === 'STOCK' ? item.unit || 'kg' : item.category || 'Groceries & Vegetables',
          col3: saveTarget === 'STOCK' ? String(item.qty || 1) : String(item.totalRupees || item.unitPriceRupees || 0),
          col4: saveTarget === 'STOCK' ? '1' : 'CASH',
          col5: saveTarget === 'STOCK' ? String(item.unitPriceRupees || 0) : today,
          col6: res.vendor ? `Bill: ${res.vendor}` : '',
        }));
        setRows(mapped);
        setOcrInfo(
          res.note ||
            `${res.source}: Extracted ${mapped.length} item(s)${res.vendor ? ` from "${res.vendor}"` : ''}. Verify before confirming.`
        );
      } catch (err) {
        setOcrInfo(err instanceof Error ? err.message : 'OCR scan failed');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addBlankRow = () => {
    const today = new Date().toISOString().slice(0, 10);
    setRows((prev) => [
      ...prev,
      {
        id: `manual_${Date.now()}`,
        selected: true,
        col1: '',
        col2: mode === 'STOCK' || saveTarget === 'STOCK' ? 'kg' : mode === 'EXPENSES' ? 'Groceries & Vegetables' : '',
        col3: mode === 'STAFF' ? 'WAITER' : '1',
        col4: mode === 'EXPENSES' || saveTarget === 'EXPENSES' ? 'CASH' : '5',
        col5: mode === 'EXPENSES' || saveTarget === 'EXPENSES' ? today : '0',
        col6: '',
      },
    ]);
  };

  const updateRow = (id: string, patch: Partial<ParsedRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleConfirmUpload = async () => {
    const active = rows.filter((r) => r.selected && r.col1.trim());
    if (active.length === 0) {
      setStatusMsg('Select at least one valid row to upload.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    try {
      const effectiveMode: BulkMode = allowOcr ? saveTarget : mode;
      if (effectiveMode === 'STOCK') {
        const res = await api.bulkUploadStock(
          active.map((r) => ({
            name: r.col1.trim(),
            unit: r.col2.trim() || 'g',
            qty: Number(r.col3 || 0),
            minStockQty: Number(r.col4 || 0),
            costPerUnitRupees: Number(r.col5 || 0),
          }))
        );
        setStatusMsg(`✅ Stock updated: ${res.createdCount} created, ${res.updatedCount} restocked.`);
      } else if (effectiveMode === 'EXPENSES') {
        const res = await api.bulkUploadExpenses(
          active.map((r) => ({
            title: r.col1.trim(),
            category: r.col2.trim() || 'General',
            amountRupees: Number(r.col3 || 0),
            paymentMethod: (r.col4 as PaymentMethod) || 'CASH',
            expenseDate: r.col5.trim() || new Date().toISOString().slice(0, 10),
            notes: r.col6.trim(),
          }))
        );
        setStatusMsg(`✅ Expenses saved: ${res.createdCount} expense entries added.`);
      } else if (effectiveMode === 'MENU') {
        const res = await api.bulkUploadMenu(
          active.map((r) => ({
            name: r.col1.trim(),
            categoryName: r.col2.trim() || 'General',
            priceRupees: Number(r.col3 || 0),
            taxPercent: Number(r.col4 || 5),
            isVeg: r.col5.toLowerCase() !== 'false' && r.col5 !== '0',
            nameTa: r.col6.trim(),
          }))
        );
        setStatusMsg(`✅ Menu updated: ${res.createdCount} created, ${res.updatedCount} updated.`);
      } else if (effectiveMode === 'STAFF') {
        const res = await api.bulkUploadStaff(
          active.map((r) => ({
            name: r.col1.trim(),
            email: r.col2.trim(),
            role: (r.col3.trim().toUpperCase() as StaffRole) || 'WAITER',
            phone: r.col4.trim(),
            baseSalaryRupees: Number(r.col5 || 0),
            aadharNumber: r.col6.trim(),
          }))
        );
        setStatusMsg(`✅ Staff uploaded: ${res.createdCount} created, ${res.skippedCount} skipped.`);
      }
      setRows([]);
      setCsvText('');
      await onUploaded?.();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const colHeaders =
    (allowOcr ? saveTarget : mode) === 'STOCK'
      ? ['Ingredient Name', 'Unit', 'Qty', 'Min Qty', 'Cost/Unit (₹)', 'Notes']
      : (allowOcr ? saveTarget : mode) === 'EXPENSES'
        ? ['Expense Title', 'Category', 'Amount (₹)', 'Paid Via', 'Date', 'Notes']
        : mode === 'MENU'
          ? ['Dish Name', 'Category', 'Price (₹)', 'Tax %', 'Veg (true/false)', 'Tamil Name']
          : ['Full Name', 'Email / Username', 'Role', 'Phone', 'Salary (₹)', 'Aadhar'];

  return (
    <div className="card" style={{ border: '1px solid #cbd5e1', background: '#f8fafc' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <strong style={{ fontSize: 15 }}>
            {allowOcr
              ? `📥 Bulk ${mode === 'STOCK' ? 'Stock' : 'Expenses'} Upload & 📷 Receipt Image OCR`
              : `📥 Bulk ${mode === 'MENU' ? 'Menu' : 'Staff User'} Upload (CSV / Excel)`}
          </strong>
          <div style={{ fontSize: 12, color: 'var(--amz-muted)' }}>
            Upload CSV, paste rows, or scan a bill image — review &amp; confirm before saving.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={downloadTemplate}>
            ⬇️ Download Sample CSV Template
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide Uploader' : 'Open Bulk / OCR Upload'}
          </button>
        </div>
      </div>

      <div
        style={{
          marginTop: 10,
          padding: '8px 10px',
          borderRadius: 8,
          background: '#ffffff',
          border: '1px dashed #94a3b8',
          fontSize: 12,
        }}
      >
        <div style={{ fontWeight: 700, marginBottom: 4 }}>
          📋 Required CSV Format ({TEMPLATES[allowOcr ? saveTarget : mode].filename}):
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
          {TEMPLATES[allowOcr ? saveTarget : mode].header.map((col, idx) => (
            <code
              key={col}
              style={{
                background: '#f1f5f9',
                padding: '2px 6px',
                borderRadius: 4,
                border: '1px solid #cbd5e1',
                fontWeight: 700,
              }}
            >
              {idx + 1}. {col}
            </code>
          ))}
        </div>
        <div style={{ color: 'var(--amz-muted)', fontFamily: 'monospace', fontSize: 11, whiteSpace: 'pre-wrap' }}>
          Sample: {TEMPLATES[allowOcr ? saveTarget : mode].sample.split('\n')[1]}
        </div>
      </div>

      {statusMsg && (
        <div style={{ marginTop: 10, padding: 8, borderRadius: 6, background: '#ecfdf5', color: '#065f46', fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {open && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              📂 Upload CSV File
              <input type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={handleCsvFile} />
            </label>

            {allowOcr && (
              <>
                <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                  📷 Scan Bill / Receipt Image (OCR)
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageOcr} />
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <span>Save scanned/entered rows to:</span>
                  <select
                    className="input"
                    style={{ width: 'auto' }}
                    value={saveTarget}
                    onChange={(e) => setSaveTarget(e.target.value as 'STOCK' | 'EXPENSES')}
                  >
                    <option value="STOCK">📦 Kitchen Stock</option>
                    <option value="EXPENSES">🧾 Daily Expenses</option>
                  </select>
                </div>
              </>
            )}

            <button type="button" className="btn btn-secondary" onClick={addBlankRow}>
              ➕ Add Row Manually
            </button>
          </div>

          <textarea
            className="input"
            rows={3}
            placeholder={`Or paste CSV / Excel rows here (${TEMPLATES[mode].header.join(', ')})...`}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          {csvText.trim() && (
            <div>
              <button type="button" className="btn btn-secondary" onClick={() => loadCsvIntoPreview(csvText)}>
                🔍 Parse Pasted Rows for Confirmation
              </button>
            </div>
          )}

          {ocrInfo && (
            <div style={{ fontSize: 13, padding: 8, borderRadius: 6, background: '#eff6ff', color: '#1e40af' }}>
              {ocrInfo}
            </div>
          )}

          {rows.length > 0 && (
            <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 8, border: '1px solid #e2e8f0', padding: 10 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 14 }}>
                ✅ Confirmation Preview ({rows.filter((r) => r.selected).length} selected →{' '}
                {allowOcr ? saveTarget : mode})
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: 4 }}>Use</th>
                    {colHeaders.map((h) => (
                      <th key={h} style={{ padding: 4 }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: 4 }}>
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => updateRow(r.id, { selected: e.target.checked })}
                        />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col1} onChange={(e) => updateRow(r.id, { col1: e.target.value })} />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col2} onChange={(e) => updateRow(r.id, { col2: e.target.value })} />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col3} onChange={(e) => updateRow(r.id, { col3: e.target.value })} />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col4} onChange={(e) => updateRow(r.id, { col4: e.target.value })} />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col5} onChange={(e) => updateRow(r.id, { col5: e.target.value })} />
                      </td>
                      <td style={{ padding: 4 }}>
                        <input className="input" value={r.col6} onChange={(e) => updateRow(r.id, { col6: e.target.value })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setRows([])} disabled={busy}>
                  Clear
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleConfirmUpload()} disabled={busy}>
                  {busy ? 'Uploading...' : `✅ Confirm & Save to ${allowOcr ? saveTarget : mode}`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
