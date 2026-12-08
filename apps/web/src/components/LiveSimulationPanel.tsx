'use client';

import React, { useRef, useState } from 'react';
import { formatCurrency, type PaymentMethod } from '@amazon-model/shared';
import { usePosStore } from '@/lib/store';

export function LiveSimulationPanel({ onUpdated }: { onUpdated?: () => Promise<void> | void }) {
  const { api } = usePosStore();
  const [liveCount, setLiveCount] = useState(5);
  const [stepDelayMs, setStepDelayMs] = useState(500);
  const [liveRunning, setLiveRunning] = useState(false);
  const stopRef = useRef(false);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);
  const [liveStats, setLiveStats] = useState({ completed: 0, currentStep: 'Idle' });

  // Bulk 10-day x 500-bills state
  const [days, setDays] = useState(10);
  const [billsPerDay, setBillsPerDay] = useState(500);
  const [waitersCount, setWaitersCount] = useState(5);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<string>('');

  const appendLog = (line: string) => {
    setLiveLogs((prev) => [`[${new Date().toLocaleTimeString('en-IN')}] ${line}`, ...prev].slice(0, 80));
  };

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const startLiveSimulation = async () => {
    if (liveRunning) return;
    stopRef.current = false;
    setLiveRunning(true);
    setLiveLogs([`[${new Date().toLocaleTimeString('en-IN')}] 🚀 Starting Live Simulation (${liveCount} orders across 5 waiters)...`]);
    setLiveStats({ completed: 0, currentStep: 'Preparing 5 Waiters, Tables & Menu...' });

    try {
      const [{ tables }, { items: menu }, { staff }] = await Promise.all([
        api.getTables(),
        api.getMenu(),
        api.getStaff(),
      ]);

      let waiters = staff.filter((s) => s.role === 'WAITER');
      for (let i = waiters.length + 1; i <= 5; i++) {
        try {
          const res = await api.createStaff({
            name: `Waiter ${i}`,
            email: `waiter${i}@bistro-pos.dev`,
            role: 'WAITER',
            phone: `987650000${i}`,
            aadharNumber: `1000 2000 300${i}`,
            address: 'Floor Dining',
            joiningDate: new Date().toISOString().slice(0, 10),
            baseSalaryCents: 1800000,
          });
          waiters.push(res.staff);
        } catch {
          // ignore if already exists
        }
      }
      if (waiters.length === 0) waiters = staff;

      const availableMenu = menu.filter((m) => m.isAvailable);
      if (tables.length === 0 || availableMenu.length === 0) {
        appendLog('❌ Need at least 1 active table and 1 available menu item.');
        return;
      }

      const payModes: PaymentMethod[] = ['UPI', 'CASH', 'CARD', 'ONLINE'];

      for (let n = 0; n < liveCount; n++) {
        if (stopRef.current) {
          appendLog('⏹ Live simulation paused by user.');
          break;
        }

        const waiter = waiters[n % Math.min(5, waiters.length)];
        const { tables: latestTables } = await api.getTables();
        const freeTables = latestTables.filter((t) => t.status === 'AVAILABLE');
        const table = freeTables[n % Math.max(1, freeTables.length)];
        const dish1 = availableMenu[n % availableMenu.length];
        const dish2 = availableMenu[(n + 2) % availableMenu.length];

        setLiveStats({
          completed: n,
          currentStep: `${waiter.name} → Opening ${table ? `Table ${table.tableNumber}` : 'Takeaway'}...`,
        });
        const { order: opened } = await api.createOrder(
          table ? { tableId: table.id, orderType: 'DINE_IN' } : { tableId: null, orderType: 'TAKEAWAY' }
        );
        let curOrder = opened;
        const label = table ? `Table ${table.tableNumber}` : `Takeaway ${curOrder.tokenNumber || ''}`.trim();
        appendLog(`🪑 ${waiter.name} clicked ${label} → Bill ${curOrder.billNumber}`);
        await sleep(stepDelayMs);
        if (stopRef.current) break;

        setLiveStats({ completed: n, currentStep: `${waiter.name} → Adding ${dish1.name} & ${dish2.name}...` });
        await api.addOrderItem(curOrder.id, { menuItemId: dish1.id, quantity: 1 + (n % 2) });
        const { order: withItems } = await api.addOrderItem(curOrder.id, { menuItemId: dish2.id, quantity: 1 });
        curOrder = withItems;
        appendLog(`🍛 Added ${dish1.name} + ${dish2.name} (${formatCurrency(curOrder.totalCents)})`);
        await sleep(stepDelayMs);
        if (stopRef.current) break;

        if (curOrder.orderType !== 'TAKEAWAY') {
          setLiveStats({ completed: n, currentStep: `${curOrder.billNumber} → Firing KOT to Kitchen...` });
          const { order: kotOrder } = await api.fireKot(curOrder.id);
          curOrder = kotOrder;
          appendLog(`🔥 Fired KOT for ${label} (${curOrder.billNumber}) to Kitchen`);
          await sleep(stepDelayMs);
          if (stopRef.current) break;

          if (curOrder.status === 'KOT_SENT') {
            setLiveStats({ completed: n, currentStep: `${curOrder.billNumber} → Kitchen Preparing...` });
            curOrder = (await api.updateKotStatus(curOrder.id, 'PREPARING')).order;
            appendLog(`👨‍🍳 Kitchen PREPARING ${label}`);
            await sleep(stepDelayMs);
            if (stopRef.current) break;
          }

          if (curOrder.status === 'PREPARING') {
            setLiveStats({ completed: n, currentStep: `${curOrder.billNumber} → Kitchen READY for Waiter Pickup!` });
            curOrder = (await api.updateKotStatus(curOrder.id, 'READY')).order;
            appendLog(`🔔 Kitchen READY → Waiter Pickup alert for ${label}`);
            await sleep(stepDelayMs);
            if (stopRef.current) break;
          }

          if (curOrder.status === 'READY') {
            setLiveStats({ completed: n, currentStep: `${waiter.name} → Serving ${label}...` });
            curOrder = (await api.updateKotStatus(curOrder.id, 'SERVED')).order;
            appendLog(`🍽️ ${waiter.name} collected & served ${label}`);
            await sleep(stepDelayMs);
            if (stopRef.current) break;
          }
        }

        setLiveStats({ completed: n, currentStep: `${curOrder.billNumber} → Sending to Biller & Settling...` });
        if (curOrder.status !== 'BILLED' && curOrder.status !== 'PAID') {
          curOrder = (await api.sendToBiller(curOrder.id)).order;
        }
        if (curOrder.status !== 'PAID') {
          const method = payModes[n % payModes.length];
          await api.settleOrder(curOrder.id, {
            idempotencyKey: `live_sim_${curOrder.id}_${Date.now()}`,
            payments: [{ method, amountCents: curOrder.totalCents }],
          });
          appendLog(`✅ Settled ${curOrder.billNumber} via ${method} (${formatCurrency(curOrder.totalCents)})`);
        }
        setLiveStats({ completed: n + 1, currentStep: `Completed ${n + 1}/${liveCount} live orders` });
        await sleep(stepDelayMs);
      }

      await onUpdated?.();
    } catch (err) {
      appendLog(`❌ Error: ${err instanceof Error ? err.message : 'Simulation failed'}`);
    } finally {
      setLiveRunning(false);
    }
  };

  const handleBulkRun = async () => {
    setBulkBusy(true);
    setBulkResult('');
    try {
      const res = await api.runBulkSimulation({ days, billsPerDay, waitersCount });
      setBulkResult(
        `✅ Generated ${res.createdBills} bills (${res.totalDishes} dishes, ${formatCurrency(
          res.totalRevenueCents
        )}) across ${res.waitersUsed} waiters in ${res.durationMs}ms! All data is saved in your live server DB.`
      );
      await onUpdated?.();
    } catch (err) {
      setBulkResult(`❌ ${err instanceof Error ? err.message : 'Bulk simulation failed'}`);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Mode A: Live Visual Step-by-Step Simulation */}
      <div className="card" style={{ border: '2px solid #0284c7', background: '#f0f9ff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>🎬 Live Step-by-Step Order Simulation (5 Waiters)</h2>
            <div style={{ fontSize: 12, color: '#0369a1' }}>
              Watch live as 5 waiters click tables, add dishes, fire KOT, cook in Kitchen, collect &amp; serve, and settle bills. Data stays saved!
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a href="/" target="_blank" rel="noreferrer" className="btn btn-secondary">
              🪑 Watch Tables
            </a>
            <a href="/kds" target="_blank" rel="noreferrer" className="btn btn-secondary">
              👨‍🍳 Watch KDS
            </a>
            <a href="/reports" target="_blank" rel="noreferrer" className="btn btn-secondary">
              📊 Open Reports
            </a>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Live Orders:
            <input
              type="number"
              min={1}
              max={100}
              className="input"
              style={{ width: 80, marginLeft: 6 }}
              value={liveCount}
              onChange={(e) => setLiveCount(Number(e.target.value || 5))}
              disabled={liveRunning}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Step Speed (ms):
            <input
              type="number"
              min={150}
              max={3000}
              step={100}
              className="input"
              style={{ width: 90, marginLeft: 6 }}
              value={stepDelayMs}
              onChange={(e) => setStepDelayMs(Number(e.target.value || 500))}
              disabled={liveRunning}
            />
          </label>
          {!liveRunning ? (
            <button type="button" className="btn btn-primary" onClick={() => void startLiveSimulation()}>
              ▶ Start Live Simulation
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ background: '#dc2626', color: '#fff' }}
              onClick={() => {
                stopRef.current = true;
              }}
            >
              ⏹ Stop Simulation
            </button>
          )}
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
            Status: {liveStats.currentStep} ({liveStats.completed}/{liveCount})
          </span>
        </div>

        {liveLogs.length > 0 && (
          <div
            style={{
              marginTop: 12,
              maxHeight: 240,
              overflowY: 'auto',
              background: '#0f172a',
              color: '#e2e8f0',
              padding: 12,
              borderRadius: 10,
              fontFamily: 'monospace',
              fontSize: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {liveLogs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        )}
      </div>

      {/* Mode B: Fast 10-Day x 500 Bills Generator */}
      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>⚡ 10-Day × 500 Bills/Day Live Database Simulation (5 Waiters)</h2>
        <div style={{ fontSize: 13, color: 'var(--amz-muted)', marginBottom: 12 }}>
          Generates full multi-day billing history directly into your live server database (without cleaning) so you can test Reports, Audit CSV Export, 5-Waiter Leaderboard, and Backup/Restore.
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Days:
            <input
              type="number"
              min={1}
              max={30}
              className="input"
              style={{ width: 80, marginLeft: 6 }}
              value={days}
              onChange={(e) => setDays(Number(e.target.value || 10))}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Bills / Day:
            <input
              type="number"
              min={1}
              max={1000}
              className="input"
              style={{ width: 90, marginLeft: 6 }}
              value={billsPerDay}
              onChange={(e) => setBillsPerDay(Number(e.target.value || 500))}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Waiters:
            <input
              type="number"
              min={1}
              max={20}
              className="input"
              style={{ width: 80, marginLeft: 6 }}
              value={waitersCount}
              onChange={(e) => setWaitersCount(Number(e.target.value || 5))}
            />
          </label>
          <button type="button" className="btn btn-primary" disabled={bulkBusy} onClick={() => void handleBulkRun()}>
            {bulkBusy ? 'Generating 5,000 Bills...' : `🚀 Run ${days * billsPerDay}-Bill Simulation`}
          </button>
        </div>

        {bulkResult && (
          <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: '#ecfdf5', color: '#065f46', fontWeight: 700 }}>
            {bulkResult}
          </div>
        )}
      </div>
    </div>
  );
}
