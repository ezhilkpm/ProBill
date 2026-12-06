import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatCurrency, type AdminConfig, type PaymentMethod, type RestaurantOrder } from '@amazon-model/shared';
import { useMobileStore } from '../../src/store';

export default function BillScreen() {
  const { api, user, activeOrder, setActiveOrder } = useMobileStore();
  const router = useRouter();
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [workingOrders, setWorkingOrders] = useState<RestaurantOrder[]>([]);
  const [coupon, setCoupon] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [splitWays, setSplitWays] = useState('1');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedPayMode, setSelectedPayMode] = useState<PaymentMethod | null>(null);
  const [cashNotes, setCashNotes] = useState<Record<number, number>>({
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
  });
  const [cashOthers, setCashOthers] = useState('');
  const [confirmMethod, setConfirmMethod] = useState<'UPI' | 'CARD' | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [printPreview, setPrintPreview] = useState<{
    title: string;
    text: string;
    closeToTables?: boolean;
  } | null>(null);

  const loadWorkingOrders = useCallback(() => {
    api
      .getOrders()
      .then((res) => {
        setWorkingOrders(
          res.orders.filter((o) => o.status !== 'PAID' && o.status !== 'CANCELLED')
        );
      })
      .catch(() => {});
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      api
        .getConfig()
        .then(setConfig)
        .catch(() => {});
      loadWorkingOrders();
    }, [api, loadWorkingOrders])
  );

  const updateQty = async (itemId: string, qty: number) => {
    if (!activeOrder) return;
    const { order } = await api.updateOrderItemQty(activeOrder.id, itemId, qty);
    setActiveOrder(order);
  };

  const handleFireKot = async () => {
    if (!activeOrder) return;
    if (activeOrder.orderType === 'TAKEAWAY' && !activeOrder.paidAt) {
      Alert.alert(
        'Takeaway: Pay at Biller First',
        'For Takeaway orders, send to Biller first. Once payment succeeds, the order automatically moves to Kitchen!'
      );
      return;
    }
    setBusy(true);
    try {
      const { order, firedCount } = await api.fireKot(activeOrder.id);
      setActiveOrder(order);
      Alert.alert('Sent to Kitchen', `${firedCount} item(s) sent to Kitchen!`);
    } finally {
      setBusy(false);
    }
  };

  const handleSendToBiller = async () => {
    if (!activeOrder) return;
    setBusy(true);
    try {
      const { order } = await api.sendToBiller(activeOrder.id);
      setActiveOrder(order);
      loadWorkingOrders();
      Alert.alert('Sent to Biller', `${order.billNumber} is now ready at the Biller Desk.`);
    } finally {
      setBusy(false);
    }
  };

  const buildCustomerReceipt = (order: RestaurantOrder): string => {
    const tableLabel = order.tableNumber || order.tokenNumber || order.orderType;
    const waiterLabel = order.staffName || user?.name || 'Waiter';
    const upiVpa = config?.billSettings.upiVpa;
    const lines = [
      `Table No : ${tableLabel}`,
      `Waiter   : ${waiterLabel}`,
      `Bill No  : ${order.billNumber}`,
      '------------------------------',
      ...order.items.map(
        (item) =>
          `${item.quantity}x ${item.itemName.padEnd(18).slice(0, 18)} ${formatCurrency(item.unitPriceCents * item.quantity)}`
      ),
      '------------------------------',
      `TOTAL TO PAY: ${formatCurrency(order.totalCents)}`,
      ...(upiVpa
        ? [
            '------------------------------',
            'Scan & Pay UPI to avoid queue!',
            `UPI ID  : ${upiVpa}`,
            `Bill No : ${order.billNumber}`,
            `Amount  : ${formatCurrency(order.totalCents)}`,
          ]
        : []),
    ];
    return lines.join('\n');
  };

  const buildSettlementReceipt = (
    order: RestaurantOrder,
    method: PaymentMethod,
    cashPaise: number,
    changePaise: number,
    reference?: string
  ): string => {
    const tableLabel = order.tableNumber || order.tokenNumber || order.orderType;
    const lines = [
      '==============================',
      '          BistroPOS           ',
      '    FINAL SETTLEMENT BILL     ',
      '==============================',
      `Bill No : ${order.billNumber}`,
      `Table   : ${tableLabel}`,
      `Date    : ${new Date().toLocaleString()}`,
      ...(reference ? [`Ref No  : ${reference}`] : []),
      ...(order.customerName ? [`Guest   : ${order.customerName}`] : []),
      '------------------------------',
      ...order.items.map(
        (item) =>
          `${item.quantity}x ${item.itemName.padEnd(18).slice(0, 18)} ${formatCurrency(item.unitPriceCents * item.quantity)}`
      ),
      '------------------------------',
      `Subtotal: ${formatCurrency(order.subtotalCents)}`,
      `GST     : ${formatCurrency(order.taxCents)}`,
      ...(order.discountCents > 0 ? [`Discount: -${formatCurrency(order.discountCents)}`] : []),
      `TOTAL   : ${formatCurrency(order.totalCents)}`,
      '==============================',
      '   PAID - THANK YOU!          ',
    ];
    return lines.join('\n');
  };

  const triggerPrintOrShare = async (title: string, text: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
      return;
    }
    try {
      await Share.share({ title, message: text });
    } catch {
      // User cancelled share sheet
    }
  };

  const handlePrintBill = async () => {
    if (!activeOrder || activeOrder.items.length === 0) {
      Alert.alert('Empty Bill', 'Add items before printing the bill.');
      return;
    }
    setBusy(true);
    try {
      let currentOrder = activeOrder;
      if (currentOrder.status !== 'BILLED') {
        const { order } = await api.sendToBiller(currentOrder.id);
        currentOrder = order;
        setActiveOrder(order);
        loadWorkingOrders();
      }
      setPrintPreview({
        title: '🖨️ Customer Bill (Moved to Biller)',
        text: buildCustomerReceipt(currentOrder),
      });
    } catch (err) {
      Alert.alert('Print Error', err instanceof Error ? err.message : 'Could not prepare bill');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPrintOrShare = async () => {
    if (!printPreview) return;
    await triggerPrintOrShare(
      activeOrder ? `Bill ${activeOrder.billNumber}` : 'Customer Bill',
      printPreview.text
    );
  };

  const handleApplyCoupon = async () => {
    if (!activeOrder) return;
    try {
      const { order } = await api.applyDiscount(activeOrder.id, { couponCode: coupon });
      setActiveOrder(order);
    } catch (err) {
      Alert.alert('Coupon Error', err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const handleSaveCustomer = async () => {
    if (!activeOrder) return;
    const { order } = await api.updateCustomerInfo(activeOrder.id, {
      customerName: custName,
      customerPhone: custPhone,
    });
    setActiveOrder(order);
    Alert.alert('Saved', 'Customer details saved on bill.');
  };

  const handleSettle = async (method: PaymentMethod, reference?: string) => {
    if (!activeOrder || activeOrder.items.length === 0) return;
    const cleanRef = reference?.trim() || '';
    if (method === 'UPI' && config?.billSettings.upiRequireRef && !cleanRef) {
      Alert.alert('UTR Required', 'Admin requires UPI UTR / Reference No. before confirming.');
      return;
    }
    if (method === 'CARD' && config?.billSettings.cardRequireRef && !cleanRef) {
      Alert.alert('Card Ref Required', 'Admin requires Card Approval Code / RRN / Last 4 digits.');
      return;
    }

    const cashPaise = Math.round(Number(cashTendered || 0) * 100);
    if (method === 'CASH' && cashTendered && cashPaise < activeOrder.totalCents) {
      Alert.alert('Insufficient Cash', 'Cash tendered is less than Grand Total.');
      return;
    }
    const changePaise =
      method === 'CASH' && cashPaise > activeOrder.totalCents ? cashPaise - activeOrder.totalCents : 0;

    setBusy(true);
    try {
      const settledOrder = activeOrder;
      await api.settleOrder(settledOrder.id, {
        idempotencyKey: `mob_${settledOrder.id}_${settledOrder.totalCents}`,
        payments: [
          {
            method,
            amountCents: settledOrder.totalCents,
            reference: cleanRef || undefined,
          },
        ],
      });
      const settlementText = buildSettlementReceipt(
        settledOrder,
        method,
        cashPaise,
        changePaise,
        cleanRef || undefined
      );
      setCashTendered('');
      setConfirmMethod(null);
      setPaymentRef('');
      setPrintPreview({
        title: '✅ Final Settlement Bill (PAID)',
        text: settlementText,
        closeToTables: true,
      });
      void triggerPrintOrShare(`Settlement ${settledOrder.billNumber}`, settlementText);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Settlement failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) return;
    await api.cancelOrder(activeOrder.id, 'Cancelled from mobile');
    setActiveOrder(null);
    router.push('/(tabs)');
  };

  if (!activeOrder) {
    return (
      <View style={styles.container}>
        {workingOrders.length > 0 && (
          <View style={styles.workingBar}>
            <Text style={styles.workingLabel}>Active Bills ({workingOrders.length}):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {workingOrders.map((ord) => {
                const label = ord.tableNumber || ord.tokenNumber || 'Takeaway';
                return (
                  <Pressable
                    key={ord.id}
                    style={styles.workingPill}
                    onPress={() => setActiveOrder(ord)}
                  >
                    <Text style={styles.workingPillText}>
                      {ord.tableNumber ? '🍽️' : '🥡'} {label} ({ord.status})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No Active Table Bill</Text>
          <Text style={styles.emptySub}>Select a table or Takeaway token from the Tables tab or above.</Text>
        </View>
      </View>
    );
  }

  const enabledPayments = config?.paymentOptions.filter((p) => p.isEnabled) || [
    { id: '1', method: 'UPI' as PaymentMethod, label: 'UPI', icon: '📱', hint: '', isEnabled: true },
    { id: '2', method: 'CASH' as PaymentMethod, label: 'Cash', icon: '💵', hint: '', isEnabled: true },
    { id: '3', method: 'CARD' as PaymentMethod, label: 'Card', icon: '💳', hint: '', isEnabled: true },
    { id: '4', method: 'ONLINE' as PaymentMethod, label: 'Online', icon: '🌐', hint: '', isEnabled: true },
  ];
  const enabledCoupons = config?.coupons.filter((c) => c.isEnabled) || [];
  const couponsEnabled = Boolean(config && config.billSettings.enableCoupons && enabledCoupons.length > 0);

  const cashPaise = Math.round(Number(cashTendered || 0) * 100);
  const changeReturnPaise = cashPaise > activeOrder.totalCents ? cashPaise - activeOrder.totalCents : 0;
  const shortPaise = cashPaise > 0 && cashPaise < activeOrder.totalCents ? activeOrder.totalCents - cashPaise : 0;
  const perPersonPaise = Math.ceil(activeOrder.totalCents / Math.max(1, Number(splitWays || 1)));
  const isKitchenPushed =
    activeOrder.items.length > 0 && activeOrder.items.every((item) => item.kotSent);
  const isBillerPushed = activeOrder.status === 'BILLED';
  const canBill = user?.role === 'CASHIER' || user?.role === 'MANAGER';
  const billedQueueCount = workingOrders.filter((o) => !o.paidAt && o.status === 'BILLED').length;
  const exactRupees = Math.ceil(activeOrder.totalCents / 100);
  const cashDenominations = [500, 200, 100, 50, 20, 10];

  return (
    <ScrollView style={styles.container}>
      {workingOrders.length > 0 && (
        <View style={styles.workingBar}>
          <Text style={styles.workingLabel}>Working:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {workingOrders.map((ord) => {
              const isCurrent = activeOrder.id === ord.id;
              const label = ord.tableNumber || ord.tokenNumber || 'Takeaway';
              return (
                <Pressable
                  key={ord.id}
                  style={[styles.workingPill, isCurrent && styles.workingPillActive]}
                  onPress={() => setActiveOrder(ord)}
                >
                  <Text style={[styles.workingPillText, isCurrent && styles.workingPillTextActive]}>
                    {ord.tableNumber ? '🍽️' : '🥡'} {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.summary}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.billTitle}>
            {activeOrder.billNumber} · {activeOrder.tableNumber || activeOrder.tokenNumber || activeOrder.orderType}
          </Text>
          <Pressable
            style={styles.addMoreBtn}
            onPress={() => router.push(`/table/${activeOrder.tableId || 'takeaway'}`)}
          >
            <Text style={styles.btnText}>+ Add Items</Text>
          </Pressable>
        </View>

        <Text style={styles.totals}>
          Subtotal: {formatCurrency(activeOrder.subtotalCents)} · GST: {formatCurrency(activeOrder.taxCents)}
          {activeOrder.discountCents > 0 ? ` · Disc: -${formatCurrency(activeOrder.discountCents)}` : ''}
        </Text>
        <Text style={styles.grandTotal}>Total: {formatCurrency(activeOrder.totalCents)}</Text>

        {canBill && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#007185' }}>
              🧾 Ready for Biller ({billedQueueCount})
            </Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            style={[
              styles.actionBtn,
              isKitchenPushed ? styles.pushedGreenBtn : styles.pendingOrangeBtn,
            ]}
            onPress={handleFireKot}
            disabled={busy || isKitchenPushed}
          >
            <Text style={styles.actionBtnText}>
              {isKitchenPushed ? '✓ Pushed to Kitchen' : 'Send to Kitchen'}
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.actionBtn,
              isBillerPushed
                ? { backgroundColor: '#ede9fe', borderColor: '#7c3aed' }
                : styles.pendingOrangeBtn,
            ]}
            onPress={handleSendToBiller}
            disabled={busy || isBillerPushed}
          >
            <Text style={[styles.actionBtnText, isBillerPushed && { color: '#5b21b6' }]}>
              {isBillerPushed ? '✓ Sent to Biller Desk' : 'Send to Biller'}
            </Text>
          </Pressable>
        </View>

        {canBill && (
          <>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Text style={{ fontSize: 12, color: '#565959' }}>👥 Split ÷</Text>
              <TextInput
                value={splitWays}
                onChangeText={setSplitWays}
                keyboardType="numeric"
                style={[styles.couponInput, { maxWidth: 54, textAlign: 'center' }]}
              />
              <Text style={{ fontSize: 13, fontWeight: '700' }}>{formatCurrency(perPersonPaise)} / person</Text>
            </View>

            <Pressable style={styles.printBillBtn} onPress={handlePrintBill} disabled={busy}>
              <Text style={styles.printBillBtnText}>
                🖨️ Print Customer Bill {isBillerPushed ? '(At Biller)' : '& Move to Biller'}
              </Text>
            </Pressable>

            {config?.billSettings.printerMode && config.billSettings.printerMode !== 'OS_BROWSER' && (
              <Pressable
                style={[styles.actionBtn, styles.pushedGreenBtn]}
                disabled={busy}
                onPress={async () => {
                  try {
                    const r = await api.printOrderNetwork(activeOrder.id, 'BILL');
                    Alert.alert(r.ok ? 'Printed' : 'Print Error', r.message);
                  } catch (err) {
                    Alert.alert('Print Error', err instanceof Error ? err.message : 'Network print failed');
                  }
                }}
              >
                <Text style={styles.actionBtnText}>
                  📡 Network / Wi-Fi Direct Print ({config.billSettings.printerMode})
                </Text>
              </Pressable>
            )}

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                value={custName}
                onChangeText={setCustName}
                placeholder="Customer Name"
                style={[styles.couponInput, { flex: 1 }]}
              />
              <TextInput
                value={custPhone}
                onChangeText={setCustPhone}
                placeholder="Phone"
                style={[styles.couponInput, { flex: 1 }]}
              />
              <Pressable style={styles.couponBtn} onPress={handleSaveCustomer}>
                <Text style={styles.btnText}>Save</Text>
              </Pressable>
            </View>

            {couponsEnabled && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={coupon}
                  onChangeText={setCoupon}
                  placeholder="Coupon (WELCOME10, FLAT100)"
                  style={styles.couponInput}
                />
                <Pressable style={styles.couponBtn} onPress={handleApplyCoupon}>
                  <Text style={styles.btnText}>Apply</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.payRow}>
              {enabledPayments.map((pm) => {
                const isSelected = selectedPayMode === pm.method;
                return (
                  <Pressable
                    key={pm.id}
                    style={[
                      styles.payBtn,
                      isSelected && { borderWidth: 2, borderColor: '#f08804', backgroundColor: '#fef8f2' },
                    ]}
                    onPress={() => {
                      setSelectedPayMode(pm.method);
                      if (pm.method === 'CASH') {
                        return;
                      }
                      if (pm.method === 'UPI' || pm.method === 'CARD') {
                        setPaymentRef('');
                        setConfirmMethod(pm.method);
                      } else {
                        void handleSettle(pm.method);
                      }
                    }}
                    disabled={busy}
                  >
                    <Text style={styles.payBtnText}>
                      {pm.icon} {pm.method}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {selectedPayMode === 'CASH' && (() => {
              const applyDenom = (nextNotes: Record<number, number>, nextOthers: string) => {
                const notesSum = cashDenominations.reduce((s, d) => s + d * (nextNotes[d] || 0), 0);
                const otherVal = Math.max(0, Number(nextOthers || 0) || 0);
                const total = notesSum + otherVal;
                setCashTendered(total > 0 ? String(total) : '');
              };
              const parts = [
                ...cashDenominations.filter((d) => (cashNotes[d] || 0) > 0).map((d) => `${d} × ${cashNotes[d]}`),
                ...(Number(cashOthers || 0) > 0 ? [`Others ₹${Number(cashOthers)}`] : []),
              ];
              return (
                <View style={styles.cashBox}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.cashLabel}>💵 Quick Cash Count (₹)</Text>
                    <Pressable
                      onPress={() => {
                        setCashNotes({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
                        setCashOthers('');
                        setCashTendered('');
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#565959' }}>Reset</Text>
                    </Pressable>
                  </View>

                  <View style={styles.denomRow}>
                    {cashDenominations.map((note) => {
                      const qty = cashNotes[note] || 0;
                      return (
                        <View
                          key={note}
                          style={[
                            styles.denomBtn,
                            qty > 0 && styles.denomBtnActive,
                            { flexDirection: 'row', alignItems: 'center', gap: 6 },
                          ]}
                        >
                          <Pressable
                            onPress={() => {
                              const next = { ...cashNotes, [note]: Math.max(0, qty - 1) };
                              setCashNotes(next);
                              applyDenom(next, cashOthers);
                            }}
                          >
                            <Text style={[styles.denomText, qty > 0 && styles.denomTextActive]}>−</Text>
                          </Pressable>
                          <Text style={[styles.denomText, qty > 0 && styles.denomTextActive]}>
                            ₹{note} × {qty}
                          </Text>
                          <Pressable
                            onPress={() => {
                              const next = { ...cashNotes, [note]: qty + 1 };
                              setCashNotes(next);
                              applyDenom(next, cashOthers);
                            }}
                          >
                            <Text style={[styles.denomText, qty > 0 && styles.denomTextActive]}>+</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                    <Pressable
                      style={[styles.denomBtn, cashTendered === String(exactRupees) && styles.denomBtnActive]}
                      onPress={() => setCashTendered(String(exactRupees))}
                    >
                      <Text style={[styles.denomText, cashTendered === String(exactRupees) && styles.denomTextActive]}>
                        Exact
                      </Text>
                    </Pressable>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput
                      value={cashOthers}
                      onChangeText={(v) => {
                        setCashOthers(v);
                        applyDenom(cashNotes, v);
                      }}
                      keyboardType="numeric"
                      placeholder="Others ₹ (e.g. 30)"
                      style={[styles.couponInput, { flex: 1 }]}
                    />
                    <TextInput
                      value={cashTendered}
                      onChangeText={setCashTendered}
                      keyboardType="numeric"
                      placeholder="Total Cash (₹)"
                      style={[styles.couponInput, { flex: 1 }]}
                    />
                  </View>

                  {parts.length > 0 && (
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#007185' }}>
                      {parts.join(' + ')} = Total ₹{Number(cashTendered || 0).toFixed(2)}
                    </Text>
                  )}

                  {cashPaise >= activeOrder.totalCents && cashPaise > 0 ? (
                    <View style={styles.changeReturnBox}>
                      <Text style={styles.changeReturnText}>
                        Return Balance to Customer: {formatCurrency(changeReturnPaise)}
                      </Text>
                    </View>
                  ) : shortPaise > 0 ? (
                    <View style={styles.shortCashBox}>
                      <Text style={styles.shortCashText}>
                        Pending from Customer: {formatCurrency(shortPaise)}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    style={[styles.actionBtn, styles.pushedGreenBtn]}
                    disabled={busy}
                    onPress={() => void handleSettle('CASH')}
                  >
                    <Text style={styles.actionBtnText}>✅ Confirm Cash Received &amp; Close Bill</Text>
                  </Pressable>
                </View>
              );
            })()}
          </>
        )}

        <Pressable style={styles.voidBtn} onPress={handleCancelOrder}>
          <Text style={{ color: '#b12704', fontWeight: '700', fontSize: 12 }}>Void / Cancel Order</Text>
        </Pressable>
      </View>

      <FlatList
        scrollEnabled={false}
        data={activeOrder.items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>
                {item.itemName} {item.kotSent ? `[${item.kotStatus}]` : '[NEW]'}
              </Text>
              {item.notes ? <Text style={{ fontSize: 11, color: '#b12704' }}>Note: {item.notes}</Text> : null}
              <Text style={styles.itemMeta}>{formatCurrency(item.unitPriceCents)} each</Text>
            </View>
            <View style={styles.qtyRow}>
              <Pressable style={styles.qtyBtn} onPress={() => updateQty(item.id, item.quantity - 1)}>
                <Text style={styles.btnText}>-</Text>
              </Pressable>
              <Text style={styles.qtyNum}>{item.quantity}</Text>
              <Pressable style={styles.qtyBtn} onPress={() => updateQty(item.id, item.quantity + 1)}>
                <Text style={styles.btnText}>+</Text>
              </Pressable>
            </View>
          </View>
        )}
      />

      <Modal
        visible={Boolean(confirmMethod)}
        transparent
        animationType="slide"
        onRequestClose={() => setConfirmMethod(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {confirmMethod === 'UPI' ? '📱 Confirm UPI Payment' : '💳 Confirm Card Payment'}
            </Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#0f1111' }}>
              Amount: {formatCurrency(activeOrder.totalCents)}
            </Text>

            {confirmMethod === 'UPI' ? (
              config?.billSettings.upiVpa ? (
                <View style={{ alignItems: 'center', gap: 6, paddingVertical: 6 }}>
                  <Image
                    source={{
                      uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        `upi://pay?pa=${config.billSettings.upiVpa}&pn=${config.billSettings.upiMerchantName || config.billSettings.restaurantName}&am=${(activeOrder.totalCents / 100).toFixed(2)}&cu=INR&tn=${activeOrder.billNumber}`
                      )}`,
                    }}
                    style={{ width: 170, height: 170, borderRadius: 8, backgroundColor: '#f7f7f7' }}
                  />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#007185' }}>
                    UPI ID: {config.billSettings.upiVpa}
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 12, color: '#565959' }}>
                  Tip: Set Merchant UPI ID in Admin → Payments to show a dynamic QR code.
                </Text>
              )
            ) : (
              <Text style={{ fontSize: 12, color: '#565959' }}>
                Terminal Mode:{' '}
                {config?.billSettings.cardTerminalMode === 'INTEGRATED'
                  ? 'Integrated EDC Terminal'
                  : 'Standalone EDC / Swipe Machine'}
              </Text>
            )}

            <TextInput
              value={paymentRef}
              onChangeText={setPaymentRef}
              placeholder={
                confirmMethod === 'UPI'
                  ? config?.billSettings.upiRequireRef
                    ? 'UPI UTR / Reference No. (Required)'
                    : 'UPI UTR / Reference No. (Optional)'
                  : config?.billSettings.cardRequireRef
                    ? 'Card Approval / RRN / Last 4 Digits (Required)'
                    : 'Card Approval / RRN / Last 4 Digits (Optional)'
              }
              style={{
                borderWidth: 1,
                borderColor: '#d5d9d9',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
                fontSize: 13,
              }}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.actionBtn, styles.pushedGreenBtn]}
                onPress={() => {
                  if (confirmMethod) void handleSettle(confirmMethod, paymentRef);
                }}
                disabled={busy}
              >
                <Text style={styles.actionBtnText}>
                  {confirmMethod === 'UPI' ? '✅ Confirm UPI Received' : '✅ Confirm Card Paid'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: '#37475a' }]}
                onPress={() => setConfirmMethod(null)}
              >
                <Text style={styles.actionBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(printPreview)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          const goHome = printPreview?.closeToTables;
          setPrintPreview(null);
          if (goHome) {
            setActiveOrder(null);
            router.push('/(tabs)');
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{printPreview?.title}</Text>
            <ScrollView style={styles.receiptScroll}>
              <Text style={styles.receiptText}>{printPreview?.text}</Text>
              {!printPreview?.closeToTables && config?.billSettings.upiVpa ? (
                <View style={{ alignItems: 'center', marginTop: 12, gap: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#007185', textAlign: 'center' }}>
                    Scan &amp; Pay via UPI to avoid queue
                  </Text>
                  <Image
                    source={{
                      uri: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                        `upi://pay?pa=${config.billSettings.upiVpa}&pn=${config.billSettings.upiMerchantName || config.billSettings.restaurantName}&am=${(activeOrder.totalCents / 100).toFixed(2)}&cu=INR&tn=${activeOrder.billNumber}`
                      )}`,
                    }}
                    style={{ width: 150, height: 150, borderRadius: 8, backgroundColor: '#fff' }}
                  />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f1111' }}>
                    Bill: {activeOrder.billNumber} · Total: {formatCurrency(activeOrder.totalCents)}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
            {!printPreview?.closeToTables && (
              <Pressable
                style={[styles.actionBtn, styles.pendingOrangeBtn]}
                onPress={async () => {
                  try {
                    const { order } = await api.notifyUpiPaid(activeOrder.id);
                    setActiveOrder(order);
                    Alert.alert(
                      'UPI Alert Sent',
                      'Waiter, Biller & Admin have been alerted to verify the UPI payment!'
                    );
                  } catch (err) {
                    Alert.alert('Alert Error', err instanceof Error ? err.message : 'Failed to send alert');
                  }
                }}
              >
                <Text style={styles.actionBtnText}>
                  📲 Customer Paid UPI — Alert Biller &amp; Admin
                </Text>
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.actionBtn, styles.pushedGreenBtn]}
                onPress={handleConfirmPrintOrShare}
              >
                <Text style={styles.actionBtnText}>🖨️ Print / Share</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: '#37475a' }]}
                onPress={() => {
                  const goHome = printPreview?.closeToTables;
                  setPrintPreview(null);
                  if (goHome) {
                    setActiveOrder(null);
                    router.push('/(tabs)');
                  }
                }}
              >
                <Text style={styles.actionBtnText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eaeded' },
  workingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#232f3e',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  workingLabel: { color: '#febd69', fontSize: 12, fontWeight: '800' },
  workingPill: { backgroundColor: '#37475a', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 },
  workingPillActive: { backgroundColor: '#febd69' },
  workingPillText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  workingPillTextActive: { color: '#131921' },
  printBillBtn: {
    backgroundColor: '#131921',
    paddingVertical: 11,
    borderRadius: 18,
    alignItems: 'center',
  },
  printBillBtnText: { color: '#febd69', fontWeight: '800', fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    gap: 12,
    maxHeight: '85%',
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f1111' },
  receiptScroll: {
    backgroundColor: '#f7f7f7',
    borderRadius: 8,
    padding: 12,
    maxHeight: 340,
  },
  receiptText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    color: '#0f1111',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySub: { color: '#565959', marginTop: 6, textAlign: 'center' },
  summary: { backgroundColor: '#fff', padding: 14, borderBottomWidth: 1, borderColor: '#d5d9d9', gap: 8 },
  billTitle: { fontSize: 17, fontWeight: '800' },
  addMoreBtn: { backgroundColor: '#febd69', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  totals: { fontSize: 13, color: '#565959' },
  grandTotal: { fontSize: 22, fontWeight: '800', color: '#0f1111' },
  actionBtn: { flex: 1, paddingVertical: 11, borderRadius: 18, alignItems: 'center' },
  pendingOrangeBtn: { backgroundColor: '#ea580c' },
  pushedGreenBtn: { backgroundColor: '#16a34a' },
  actionBtnText: { fontWeight: '800', color: '#ffffff', fontSize: 13 },
  cashBox: { backgroundColor: '#f7fafa', borderWidth: 1, borderColor: '#d5d9d9', borderRadius: 10, padding: 10, gap: 8 },
  cashLabel: { fontSize: 12, fontWeight: '700', color: '#0f1111' },
  denomRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  denomBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d5d9d9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  denomBtnActive: { backgroundColor: '#007185', borderColor: '#007185' },
  denomText: { fontSize: 12, fontWeight: '700', color: '#0f1111' },
  denomTextActive: { color: '#ffffff' },
  clearCashBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#f0f2f2' },
  changeReturnBox: { backgroundColor: '#dcfce7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#86efac' },
  changeReturnText: { color: '#166534', fontWeight: '800', fontSize: 14 },
  shortCashBox: { backgroundColor: '#fee2e2', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#fca5a5' },
  shortCashText: { color: '#b91c1c', fontWeight: '700', fontSize: 13 },
  couponInput: { flex: 1, borderWidth: 1, borderColor: '#d5d9d9', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13 },
  couponBtn: { backgroundColor: '#f0f2f2', paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#d5d9d9' },
  payRow: { flexDirection: 'row', gap: 6 },
  payBtn: { flex: 1, backgroundColor: '#ffd814', paddingVertical: 10, borderRadius: 18, alignItems: 'center' },
  payBtnText: { fontWeight: '700', color: '#0f1111', fontSize: 11 },
  voidBtn: { alignItems: 'center', paddingVertical: 6 },
  btnText: { fontWeight: '700', color: '#0f1111', fontSize: 13 },
  list: { padding: 12, gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 8 },
  itemTitle: { fontWeight: '600', fontSize: 15 },
  itemMeta: { fontSize: 12, color: '#565959' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: { backgroundColor: '#f0f2f2', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  qtyNum: { fontWeight: '700', fontSize: 15 },
});
