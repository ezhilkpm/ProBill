'use client';

import React from 'react';
import {
  formatCurrency,
  type BillSettings,
  type PrintLanguage,
  type RestaurantOrder,
} from '@amazon-model/shared';

function t(lang: PrintLanguage, en: string, ta: string): string {
  if (lang === 'ta') return ta;
  if (lang === 'bilingual') return `${en} / ${ta}`;
  return en;
}

export function PrintableReceipt({
  order,
  billSettings,
  cashTenderedCents,
  changeReturnedCents,
}: {
  order: RestaurantOrder | null;
  billSettings?: BillSettings | null;
  cashTenderedCents?: number;
  changeReturnedCents?: number;
}) {
  if (!order) return null;
  if (billSettings && !billSettings.enableBillPrint) return null;

  const lang: PrintLanguage = billSettings?.printLanguage || 'en';
  const title = billSettings?.restaurantName || 'BistroPOS Restaurant';
  const subtitle =
    billSettings?.invoiceTitle ||
    t(lang, 'Tax Invoice / Bill of Supply', 'வரி ரசீது / பில்');
  const address = billSettings?.addressLine || '';
  const gstin = billSettings?.gstin || '';
  const footer =
    billSettings?.footerText ||
    t(lang, 'Thank you for dining with us!', 'நன்றி! மீண்டும் வருக!');

  return (
    <div className="printable-receipt">
      <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 16, fontWeight: 800 }}>{title}</div>
        <div style={{ fontSize: 11 }}>{subtitle}</div>
        {address ? <div style={{ fontSize: 10 }}>{address}</div> : null}
        {gstin ? <div style={{ fontSize: 10 }}>{gstin}</div> : null}
      </div>

      {order.orderType === 'TAKEAWAY' && order.tokenNumber ? (
        <div
          style={{
            border: '2px solid #000',
            padding: '6px 8px',
            textAlign: 'center',
            marginBottom: 8,
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1 }}>TAKEAWAY TOKEN NO</div>
          <div style={{ fontSize: 22, fontWeight: 900 }}>{order.tokenNumber}</div>
        </div>
      ) : null}

      <div style={{ fontSize: 11, marginBottom: 8 }}>
        <div>
          {t(lang, 'Bill No', 'பில் எண்')}: {order.billNumber}
        </div>
        <div>
          {t(lang, 'Table', 'மேசை')}: {order.tableNumber || `${order.orderType} ${order.tokenNumber || ''}`.trim()} |{' '}
          {t(lang, 'Status', 'நிலை')}: {order.status}
        </div>
        <div>
          {t(lang, 'Date', 'தேதி')}: {new Date(order.paidAt || order.createdAt).toLocaleString('en-IN')}
        </div>
        {order.customerName ? (
          <div>
            {t(lang, 'Customer', 'வாடிக்கையாளர்')}: {order.customerName}
          </div>
        ) : null}
        {order.customerPhone ? (
          <div>
            {t(lang, 'Phone', 'தொலைபேசி')}: {order.customerPhone}
          </div>
        ) : null}
        {order.customerGstin ? <div>Customer GSTIN: {order.customerGstin}</div> : null}
      </div>

      <div style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', padding: '6px 0', marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
          <span style={{ flex: 1 }}>{t(lang, 'Item', 'பொருள்')}</span>
          <span style={{ width: 38, textAlign: 'center' }}>{t(lang, 'Qty', 'அளவு')}</span>
          <span style={{ width: 70, textAlign: 'right' }}>{t(lang, 'Amt', 'தொகை')}</span>
        </div>
        {order.items.map((item) => {
          const displayName =
            lang === 'ta'
              ? item.itemNameTa || item.itemName
              : lang === 'bilingual' && item.itemNameTa
                ? `${item.itemName} / ${item.itemNameTa}`
                : item.itemName;
          return (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ flex: 1, paddingRight: 4 }}>{displayName}</span>
              <span style={{ width: 38, textAlign: 'center' }}>{item.quantity}</span>
              <span style={{ width: 70, textAlign: 'right' }}>
                {formatCurrency(item.unitPriceCents * item.quantity)}
              </span>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{t(lang, 'Subtotal', 'கூட்டுத்தொகை')}</span>
          <span>{formatCurrency(order.subtotalCents)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{t(lang, 'GST Tax', 'ஜிஎஸ்டி வரி')}</span>
          <span>{formatCurrency(order.taxCents)}</span>
        </div>
        {order.serviceChargeCents > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t(lang, 'Service Charge', 'சேவை கட்டணம்')}</span>
            <span>{formatCurrency(order.serviceChargeCents)}</span>
          </div>
        )}
        {order.packagingChargeCents > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t(lang, 'Packaging Charge', 'பேக்கிங் கட்டணம்')}</span>
            <span>{formatCurrency(order.packagingChargeCents)}</span>
          </div>
        )}
        {order.discountCents > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>
              {t(lang, 'Discount', 'தள்ளுபடி')} {order.couponCode ? `(${order.couponCode})` : ''}
            </span>
            <span>-{formatCurrency(order.discountCents)}</span>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontWeight: 800,
            fontSize: 14,
            borderTop: '1px dashed #000',
            paddingTop: 5,
            marginTop: 4,
          }}
        >
          <span>{t(lang, 'GRAND TOTAL', 'மொத்த தொகை')}</span>
          <span>{formatCurrency(order.totalCents)}</span>
        </div>
      </div>

      {order.payments.length > 0 && (
        <div style={{ borderTop: '1px dashed #000', marginTop: 8, paddingTop: 6, fontSize: 11 }}>
          <div style={{ fontWeight: 700 }}>{t(lang, 'Paid Via', 'செலுத்திய முறை')}:</div>
          {order.payments.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{p.method}</span>
              <span>{formatCurrency(p.amountCents)}</span>
            </div>
          ))}
          {cashTenderedCents !== undefined && cashTenderedCents > 0 && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
                <span>{t(lang, 'Cash Tendered', 'வழங்கிய பணம்')}</span>
                <span>{formatCurrency(cashTenderedCents)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>{t(lang, 'Change Returned', 'மீதி தொகை')}</span>
                <span>{formatCurrency(changeReturnedCents || 0)}</span>
              </div>
            </>
          )}
        </div>
      )}

      <div style={{ textAlign: 'center', marginTop: 12, fontSize: 11 }}>
        {lang === 'ta' && billSettings?.footerText === 'Thank you for dining with us! Visit again!'
          ? 'நன்றி! மீண்டும் வருக!'
          : footer}
      </div>
    </div>
  );
}
