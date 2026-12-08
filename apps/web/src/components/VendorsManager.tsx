'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  formatCurrency,
  type PaymentMethod,
  type VendorRecord,
  type VendorTransaction,
  type VendorTxType,
} from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

const VENDOR_CATEGORIES = [
  'Groceries & Vegetables',
  'Meat & Seafood',
  'Milk & Dairy',
  'Gas & Fuel',
  'Packaging & Disposables',
  'Beverages',
  'General',
];

export function VendorsManager() {
  const { api } = usePosStore();
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<VendorRecord | null>(null);
  const [txs, setTxs] = useState<VendorTransaction[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  // Vendor form fields
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [category, setCategory] = useState(VENDOR_CATEGORIES[0]);
  const [paymentTerms, setPaymentTerms] = useState('Cash / UPI');
  const [upiOrBank, setUpiOrBank] = useState('');
  const [notes, setNotes] = useState('');

  // Transaction form fields
  const [txType, setTxType] = useState<VendorTxType>('PURCHASE');
  const [txAmountRupees, setTxAmountRupees] = useState('');
  const [txMethod, setTxMethod] = useState<PaymentMethod>('CASH');
  const [txRef, setTxRef] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));

  const loadVendors = useCallback(async () => {
    const res = await api.getVendors();
    setVendors(res.vendors ?? []);
    if (selectedVendor) {
      const updated = res.vendors.find((v) => v.id === selectedVendor.id) || null;
      setSelectedVendor(updated);
    }
  }, [api, selectedVendor]);

  useEffect(() => {
    void loadVendors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  const loadTxs = async (vendorId: string) => {
    const res = await api.getVendorTransactions(vendorId);
    setTxs(res.transactions ?? []);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setContactPerson('');
    setPhone('');
    setAltPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setCategory(VENDOR_CATEGORIES[0]);
    setPaymentTerms('Cash / UPI');
    setUpiOrBank('');
    setNotes('');
  };

  const startEdit = (v: VendorRecord) => {
    setEditingId(v.id);
    setName(v.name);
    setContactPerson(v.contactPerson);
    setPhone(v.phone);
    setAltPhone(v.altPhone);
    setEmail(v.email);
    setAddress(v.address);
    setGstin(v.gstin);
    setCategory(v.category || VENDOR_CATEGORIES[0]);
    setPaymentTerms(v.paymentTerms || 'Cash / UPI');
    setUpiOrBank(v.upiOrBank);
    setNotes(v.notes);
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      altPhone: altPhone.trim(),
      email: email.trim(),
      address: address.trim(),
      gstin: gstin.trim(),
      category,
      paymentTerms: paymentTerms.trim(),
      upiOrBank: upiOrBank.trim(),
      notes: notes.trim(),
    };
    if (editingId) {
      await api.updateVendor(editingId, payload);
      setMsg('✅ Vendor updated.');
    } else {
      await api.createVendor(payload);
      setMsg('✅ Vendor added.');
    }
    resetForm();
    await loadVendors();
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendor) return;
    const rupees = Number(txAmountRupees);
    if (!Number.isFinite(rupees) || rupees <= 0) return;
    await api.createVendorTransaction(selectedVendor.id, {
      txType,
      amountCents: Math.round(rupees * 100),
      paymentMethod: txMethod,
      reference: txRef.trim(),
      notes: txNotes.trim(),
      txDate,
    });
    setTxAmountRupees('');
    setTxRef('');
    setTxNotes('');
    setMsg(`✅ Recorded ${txType} of ₹${rupees.toFixed(2)} for ${selectedVendor.name}.`);
    await Promise.all([loadVendors(), loadTxs(selectedVendor.id)]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && (
        <div className="card" style={{ background: '#ecfdf5', color: '#065f46', fontWeight: 700 }}>
          {msg}
        </div>
      )}

      {/* Add / Edit Vendor Form */}
      <form onSubmit={(e) => void handleSaveVendor(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {editingId ? '✏️ Edit Vendor Details' : '🚚 Add Regular Supplier / Vendor'}
          </h2>
          {editingId && (
            <button type="button" className="btn btn-secondary" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
          <input className="input" placeholder="Vendor / Shop Name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="input" placeholder="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
          <input className="input" placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <input className="input" placeholder="Alternate Phone" value={altPhone} onChange={(e) => setAltPhone(e.target.value)} />
          <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" placeholder="GSTIN (Optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {VENDOR_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input className="input" placeholder="Payment Terms (e.g. Weekly Credit)" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
          <input className="input" placeholder="UPI ID / Bank Account" value={upiOrBank} onChange={(e) => setUpiOrBank(e.target.value)} />
          <input className="input" placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <input className="input" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div>
          <button type="submit" className="btn btn-primary">
            {editingId ? '💾 Update Vendor' : '➕ Save Vendor'}
          </button>
        </div>
      </form>

      {/* Vendors Summary List */}
      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>📋 Vendors &amp; Purchase / Advance / Borrow Balances ({vendors.length})</h2>
        {vendors.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No vendors added yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '6px 4px' }}>Vendor</th>
                  <th style={{ padding: '6px 4px' }}>Contact</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Purchased</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Advance</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Borrowed</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Net Balance</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 4px' }}>
                      <div style={{ fontWeight: 700 }}>{v.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--amz-muted)' }}>
                        {v.category} · {v.paymentTerms}
                      </div>
                    </td>
                    <td style={{ padding: '6px 4px', fontSize: 12 }}>
                      <div>{v.contactPerson || '—'}</div>
                      <div style={{ color: 'var(--amz-muted)' }}>{v.phone}</div>
                    </td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{formatCurrency(v.totalPurchasedCents)}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right', color: '#047857' }}>
                      {formatCurrency(v.totalPaidCents)}
                    </td>
                    <td style={{ padding: '6px 4px', textAlign: 'right', color: '#0284c7' }}>
                      {formatCurrency(v.totalAdvanceCents)}
                    </td>
                    <td style={{ padding: '6px 4px', textAlign: 'right', color: '#b91c1c' }}>
                      {formatCurrency(v.totalBorrowedCents)}
                    </td>
                    <td
                      style={{
                        padding: '6px 4px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: v.netBalanceCents > 0 ? '#b91c1c' : '#047857',
                      }}
                    >
                      {v.netBalanceCents > 0
                        ? `Due ${formatCurrency(v.netBalanceCents)}`
                        : v.netBalanceCents < 0
                          ? `Adv ${formatCurrency(Math.abs(v.netBalanceCents))}`
                          : '₹0.00'}
                    </td>
                    <td style={{ padding: '6px 4px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ fontSize: 11, padding: '4px 8px', marginRight: 4 }}
                        onClick={() => {
                          setSelectedVendor(v);
                          void loadTxs(v.id);
                        }}
                      >
                        📒 Ledger
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '4px 8px', marginRight: 4 }}
                        onClick={() => startEdit(v)}
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() => void api.deleteVendor(v.id).then(loadVendors)}
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Selected Vendor Ledger (Purchase, Payment, Advance, Borrow) */}
      {selectedVendor && (
        <div className="card" style={{ border: '2px solid #0284c7', background: '#f8fafc' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              📒 Ledger: {selectedVendor.name} ({selectedVendor.netBalanceCents >= 0 ? 'Balance Due' : 'Advance Credit'}:{' '}
              {formatCurrency(Math.abs(selectedVendor.netBalanceCents))})
            </h2>
            <button type="button" className="btn btn-secondary" onClick={() => setSelectedVendor(null)}>
              Close
            </button>
          </div>

          <form
            onSubmit={(e) => void handleAddTx(e)}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}
          >
            <select className="input" style={{ width: 150 }} value={txType} onChange={(e) => setTxType(e.target.value as VendorTxType)}>
              <option value="PURCHASE">📦 Purchase Bill (+)</option>
              <option value="PAYMENT">💵 Paid to Vendor (−)</option>
              <option value="ADVANCE">💰 Advance Given (−)</option>
              <option value="BORROW">🔄 Borrowed / Credit (+)</option>
            </select>
            <input
              type="number"
              step="0.01"
              min="1"
              className="input"
              style={{ width: 130 }}
              placeholder="Amount (₹)"
              value={txAmountRupees}
              onChange={(e) => setTxAmountRupees(e.target.value)}
              required
            />
            <select className="input" style={{ width: 110 }} value={txMethod} onChange={(e) => setTxMethod(e.target.value as PaymentMethod)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="ONLINE">Online</option>
            </select>
            <input type="date" className="input" style={{ width: 'auto' }} value={txDate} onChange={(e) => setTxDate(e.target.value)} />
            <input className="input" style={{ flex: 1, minWidth: 140 }} placeholder="Bill No / Reference" value={txRef} onChange={(e) => setTxRef(e.target.value)} />
            <input className="input" style={{ flex: 1, minWidth: 140 }} placeholder="Notes" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} />
            <button type="submit" className="btn btn-primary">
              ➕ Record Entry
            </button>
          </form>

          {txs.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--amz-muted)' }}>No transactions recorded for this vendor yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: 4 }}>Date</th>
                    <th style={{ padding: 4 }}>Type</th>
                    <th style={{ padding: 4 }}>Mode</th>
                    <th style={{ padding: 4 }}>Reference / Notes</th>
                    <th style={{ padding: 4, textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: 4 }}>{t.txDate}</td>
                      <td style={{ padding: 4, fontWeight: 700 }}>{t.txType}</td>
                      <td style={{ padding: 4 }}>{t.paymentMethod}</td>
                      <td style={{ padding: 4 }}>
                        {t.reference} {t.notes ? `— ${t.notes}` : ''}
                      </td>
                      <td style={{ padding: 4, textAlign: 'right', fontWeight: 700 }}>{formatCurrency(t.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
