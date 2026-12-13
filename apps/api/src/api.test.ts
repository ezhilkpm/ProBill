import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { RestaurantApiClient } from '@amazon-model/shared';
import { createApp } from './app.js';
import { initDatabase } from './db.js';

let baseUrl = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

before(async () => {
  const db = initDatabase(':memory:');
  const app = createApp(db);
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Restaurant Billing API (INR + Kitchen + Biller)', () => {
  it('blocks unauthenticated POS and Stock requests with 401', async () => {
    const anonClient = new RestaurantApiClient({ baseUrl });
    await assert.rejects(() => anonClient.getOrders(), /authentication required/i);
    await assert.rejects(() => anonClient.getStock(), /authentication required/i);
  });

  it('runs full Table -> Menu -> Kitchen -> Served -> Add Item -> Send to Biller -> Coupon & Split Payment flow', async () => {
    let token: string | null = null;
    const client = new RestaurantApiClient({ baseUrl, getToken: () => token });

    const auth = await client.login({ email: 'waiter@bistro-pos.dev', password: 'Demo1234!' });
    token = auth.token;
    assert.equal(auth.user.role, 'WAITER');

    const { items: menuItems } = await client.getMenu();
    assert.ok(menuItems.every((m) => Boolean(m.imageUrl)));

    const { order: opened } = await client.createOrder({ tableId: 'tbl_1', orderType: 'DINE_IN' });
    assert.match(opened.billNumber, /^[A-Z0-9]{2,4}\d{6}-000001$/);
    await client.addOrderItem(opened.id, { menuItemId: 'mi_1', quantity: 1 });
    await client.fireKot(opened.id);

    // Step-by-step KDS: KOT_SENT -> PREPARING -> READY -> SERVED
    const { order: prep } = await client.updateKotStatus(opened.id, 'PREPARING');
    assert.equal(prep.status, 'PREPARING');
    assert.ok(prep.preparingAt);
    const { order: ready } = await client.updateKotStatus(opened.id, 'READY');
    assert.equal(ready.status, 'READY');
    const { order: served } = await client.updateKotStatus(opened.id, 'SERVED');
    assert.equal(served.status, 'SERVED');
    assert.ok(served.servedAt);

    // Once SERVED, cannot move back to PREPARING
    await assert.rejects(() => client.updateKotStatus(opened.id, 'PREPARING'));

    // User adds another item with kitchen note after first course is served -> re-enters KDS cycle via per-dish endpoint
    const { order: withDrink } = await client.addOrderItem(opened.id, { menuItemId: 'mi_7', quantity: 1, notes: 'Less Ice' });
    const drinkItem = withDrink.items.find((i) => i.menuItemId === 'mi_7')!;
    const { firedCount, order: refired } = await client.fireKot(opened.id);
    assert.equal(firedCount, 1);
    assert.equal(refired.status, 'KOT_SENT');
    await client.updateItemKotStatus(opened.id, drinkItem.id, 'PREPARING');
    await client.updateItemKotStatus(opened.id, drinkItem.id, 'READY');
    const { order: reServed } = await client.updateItemKotStatus(opened.id, drinkItem.id, 'SERVED');
    assert.equal(reServed.status, 'SERVED');
    await assert.rejects(() => client.updateItemKotStatus(opened.id, drinkItem.id, 'PREPARING'));

    // Transfer table T1 -> T2 and save customer info
    const { order: transferred } = await client.transferTable(opened.id, 'tbl_2');
    assert.equal(transferred.tableNumber, 'T2');
    const { order: withCustomer } = await client.updateCustomerInfo(opened.id, {
      customerName: 'Rohan',
      customerPhone: '9876543210',
    });
    assert.equal(withCustomer.customerName, 'Rohan');

    // Send to biller
    const { order: billed } = await client.sendToBiller(opened.id);
    assert.equal(billed.status, 'BILLED');

    // Apply coupon WELCOME10 (10% off subtotal)
    const { order: discounted } = await client.applyDiscount(opened.id, { couponCode: 'WELCOME10' });
    assert.equal(discounted.couponCode, 'WELCOME10');
    assert.ok(discounted.discountCents > 0);

    // Settle with UPI + Cash + Online split
    const total = discounted.totalCents;
    const upi = Math.floor(total / 2);
    const online = total - upi;
    const settled = await client.settleOrder(opened.id, {
      idempotencyKey: 'settle_inr_001',
      payments: [
        { method: 'UPI', amountCents: upi },
        { method: 'ONLINE', amountCents: online },
      ],
    });
    assert.equal(settled.order.status, 'PAID');
    assert.equal(settled.order.payments.length, 2);

    const { report } = await client.getDailyReport();
    assert.equal(report.paidBillsCount, 1);
    assert.equal(report.totalDishesSold, 2);
    assert.ok(report.topSellingDish);
    assert.equal(report.dishSales.length, 2);
    assert.ok(report.topStaff);
    assert.equal(report.topStaff?.staffId, auth.user.id);
    assert.equal(report.byPaymentMethod.UPI, upi);
    assert.equal(report.byPaymentMethod.ONLINE, online);

    const { expense } = await client.createExpense({
      title: 'Gas Cylinder',
      category: 'Gas & Fuel',
      amountCents: 95000,
      paymentMethod: 'CASH',
    });
    const { report: reportWithExp } = await client.getDailyReport();
    assert.equal(reportWithExp.loggedExpensesCents, 95000);
    assert.equal(reportWithExp.totalSpendCents >= 95000, true);
    assert.equal(reportWithExp.netProfitCents, reportWithExp.netRevenueCents - reportWithExp.totalSpendCents);
    await client.deleteExpense(expense.id);

    const auditRes = await client.getAuditBills();
    assert.equal(auditRes.bills.length, 1);
    assert.equal(auditRes.bills[0].items.length, 2);

    // Waiter role must be blocked from Admin operations (403)
    await assert.rejects(() =>
      client.createStaff({
        name: 'Blocked Waiter Test',
        email: 'blocked@bistro-pos.dev',
        role: 'WAITER',
      })
    );

    // Sign in as Admin (MANAGER) for Staff User Database + Payroll
    const adminAuth = await client.login({ email: 'admin', password: 'Admin@123' });
    token = adminAuth.token;
    assert.equal(adminAuth.user.role, 'MANAGER');

    // Staff User Database (with Aadhar & Joining Date) + Payroll
    const { staff: newStaff } = await client.createStaff({
      name: 'Karthik Raj',
      email: 'karthik@bistro-pos.dev',
      role: 'CHEF',
      phone: '9876540011',
      aadharNumber: '123456789012',
      address: 'T. Nagar, Chennai',
      joiningDate: '2026-11-01',
      baseSalaryCents: 3000000,
      bankAccount: 'karthik@upi',
    });
    assert.equal(newStaff.aadharNumber, '1234 5678 9012');

    const { record } = await client.createPayroll({
      staffId: newStaff.id,
      payMonth: '2026-11',
      daysWorked: 30,
      bonusCents: 200000,
      deductionsCents: 0,
      paymentMode: 'UPI',
    });
    assert.equal(record.netPayCents, 3200000);
    const { record: paidRec } = await client.markPayrollPaid(record.id);
    assert.equal(paidRec.status, 'PAID');

    // Takeaway token -> Push to Biller -> Pay FIRST -> Auto-move to Kitchen -> Ready -> Delivery Counter
    const { order: tk1 } = await client.createOrder({ tableId: null, orderType: 'TAKEAWAY' });
    assert.equal(tk1.tokenNumber, 'TK-0001');
    assert.match(tk1.billNumber, /^[A-Z0-9]{2,4}\d{6}-000002$/);
    const { order: tkWithItem } = await client.addOrderItem(tk1.id, { menuItemId: 'mi_1', quantity: 1 });
    const tkItem = tkWithItem.items[0];
    // Cannot send takeaway to Kitchen before payment
    await assert.rejects(() => client.fireKot(tk1.id));
    const { order: tkBilled } = await client.sendToBiller(tk1.id);
    assert.ok(tkBilled.billedAt);
    const { order: tkPaid } = await client.settleOrder(tk1.id, {
      idempotencyKey: 'settle_tk1',
      payments: [{ method: 'UPI', amountCents: tkBilled.totalCents }],
    });
    assert.ok(tkPaid.kotSentAt); // auto-moved to kitchen upon payment
    await client.updateItemKotStatus(tk1.id, tkItem.id, 'PREPARING');
    await client.updateItemKotStatus(tk1.id, tkItem.id, 'READY');
    const { order: delivered } = await client.markDelivered(tk1.id);
    assert.ok(delivered.deliveredAt);

    // Stock, Gemini AI ingredients & Daily Make Plan
    const stockRes = await client.getStock();
    assert.ok(stockRes.ingredients.length >= 10);
    const aiRes = await client.generateAiIngredients('mi_1');
    assert.ok(aiRes.ingredients.length >= 2);
    const planRes = await client.getDailyMakePlan();
    assert.ok(planRes.plan.length >= 9);
    const syncRes = await client.syncStockAvailability();
    assert.ok(syncRes.plan.length >= 9);
    await client.updateDailyMakeTarget('mi_1', { targetPortions: 500 });
    const pushRes = await client.pushDailyPlanToRestock();
    assert.ok(pushRes.pushedCount >= 1);
    assert.ok(pushRes.items.length >= 1);

    // Staff Punch In & Punch Out
    const pIn = await client.punchIn('Test shift start');
    assert.ok(pIn.record.id);
    const myAtt = await client.getMyAttendance();
    assert.ok(myAtt.activeShift);
    const pOut = await client.punchOut('Test shift end');
    assert.ok(pOut.record.punchOutAt);

    // Database Backup, Self-Diagnosis, Download & Safe Restore
    const { backup } = await client.createBackup('DB');
    assert.ok(backup.id);
    assert.equal(backup.type, 'DB');
    assert.ok(backup.sizeBytes > 0);

    const listRes = await client.getSystemBackups();
    assert.ok(listRes.backups.some((b) => b.id === backup.id));

    const { settings: updatedBakSettings } = await client.updateBackupSettings({ retentionCount: 12 });
    assert.equal(updatedBakSettings.retentionCount, 12);

    const dlRes = await fetch(`${baseUrl}/admin/system/backups/${encodeURIComponent(backup.id)}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dlRes.status, 200);
    const dlBuf = await dlRes.arrayBuffer();
    assert.ok(dlBuf.byteLength > 0);

    const { report: diagReport } = await client.runSystemDiagnosis();
    assert.ok(diagReport.checks.length >= 4);
    assert.ok(['HEALTHY', 'WARN', 'ERROR'].includes(diagReport.overallStatus));

    // Create a post-backup expense, then restore to the backup and verify rollback
    const { expense: postBakExp } = await client.createExpense({
      title: 'Post-Backup Temp Expense',
      category: 'Misc',
      amountCents: 12300,
      paymentMethod: 'CASH',
    });
    const repBeforeRestore = await client.getDailyReport();
    assert.ok(repBeforeRestore.report.expenses.some((e) => e.id === postBakExp.id));

    const restoreRes = await client.restoreBackup(backup.id);
    assert.equal(restoreRes.restored, true);
    assert.ok(restoreRes.safetyBackupId);

    const repAfterRestore = await client.getDailyReport();
    assert.equal(repAfterRestore.report.expenses.some((e) => e.id === postBakExp.id), false);

    // Clean up test backup files
    await client.deleteBackup(backup.id);
    await client.deleteBackup(restoreRes.safetyBackupId);

    // Bulk Stock, Menu, Staff, Expenses & Receipt OCR Parse
    const bulkStockRes = await client.bulkUploadStock([
      { name: 'Bulk Basmati Rice', unit: 'kg', qty: 15, minStockQty: 3, costPerUnitRupees: 95 },
    ]);
    assert.equal(bulkStockRes.createdCount, 1);

    const bulkMenuRes = await client.bulkUploadMenu([
      { name: 'Bulk Paneer Roll', categoryName: 'Starters', priceRupees: 120, taxPercent: 5, isVeg: true },
    ]);
    assert.equal(bulkMenuRes.createdCount, 1);

    const bulkStaffRes = await client.bulkUploadStaff([
      { name: 'Bulk Waiter', email: 'bulkwaiter@bistro-pos.dev', role: 'WAITER', phone: '9988776655', baseSalaryRupees: 15000 },
    ]);
    assert.equal(bulkStaffRes.createdCount, 1);

    const bulkExpRes = await client.bulkUploadExpenses([
      { title: 'Bulk Market Veg', category: 'Groceries & Vegetables', amountRupees: 450, paymentMethod: 'CASH' },
    ]);
    assert.equal(bulkExpRes.createdCount, 1);

    const ocrRes = await client.ocrParseReceipt({
      imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      mimeType: 'image/png',
      target: 'STOCK',
    });
    assert.ok(Array.isArray(ocrRes.items));

    // TV Display Devices, 2K/4K/8K AI Ads & 10 Staff ID Card Templates
    const { device: tvDev } = await client.createTvDevice({
      name: 'Lobby 8K TV',
      ipAddress: '192.168.1.150',
      resolution: '8K',
      slideIntervalSec: 12,
    });
    assert.equal(tvDev.resolution, '8K');

    const { ad: aiAd } = await client.generateAiTvAd({
      prompt: 'Weekend Special Biryani Feast',
      mediaType: 'VIDEO',
      resolution: '8K',
      deviceId: tvDev.id,
    });
    assert.equal(aiAd.resolution, '8K');
    assert.equal(aiAd.mediaType, 'VIDEO');

    const playlist = await client.getTvPlaylist('192.168.1.150');
    assert.ok(playlist.ads.some((a) => a.id === aiAd.id));

    const { templates: idTpls } = await client.getIdCardTemplates();
    assert.ok(idTpls.length >= 10);
    const { templates: updatedTpls } = await client.setDefaultIdCardTemplate(idTpls[1].id);
    assert.equal(updatedTpls.find((t) => t.id === idTpls[1].id)?.isDefault, true);

    const simRes = await client.runBulkSimulation({ days: 2, billsPerDay: 5, waitersCount: 5 });
    assert.equal(simRes.createdBills, 10);
    assert.equal(simRes.waitersUsed, 5);

    // Auto-deducted stock movements on sale + Days-based restock fields
    const afterSaleStock = await client.getStock();
    assert.ok(afterSaleStock.movements.some((m) => m.movementType === 'CONSUME'));
    assert.ok(typeof afterSaleStock.ingredients[0].autoMaxQty === 'number');

    // Vendor Management + Purchase / Advance / Borrow / Paid Balance
    const { vendor: vnd } = await client.createVendor({
      name: 'Fresh Farm Suppliers',
      contactPerson: 'Ramesh',
      phone: '9876543210',
      category: 'Groceries & Vegetables',
    });
    await client.createVendorTransaction(vnd.id, { txType: 'PURCHASE', amountCents: 100000 });
    await client.createVendorTransaction(vnd.id, { txType: 'ADVANCE', amountCents: 20000 });
    await client.createVendorTransaction(vnd.id, { txType: 'BORROW', amountCents: 10000 });
    const payTxRes = await client.createVendorTransaction(vnd.id, { txType: 'PAYMENT', amountCents: 30000 });
    assert.equal(payTxRes.vendor.netBalanceCents, 60000);
    const { vendor: editedVnd } = await client.updateVendor(vnd.id, { paymentTerms: 'Weekly 7d' });
    assert.equal(editedVnd.paymentTerms, 'Weekly 7d');
    const delVnd = await client.deleteVendor(vnd.id);
    assert.equal(delVnd.deleted, true);

    // Shared table: 2 separate customer seat groups -> 2 independent bills on 1 table
    const { tables: tablesBefore } = await client.getTables();
    const sharedTable = tablesBefore.find((t) => t.status === 'AVAILABLE');
    assert.ok(sharedTable);

    const { order: c1Order } = await client.createOrder({
      tableId: sharedTable.id,
      orderType: 'DINE_IN',
      guestCount: 2,
      newSeatGroup: true,
    });
    assert.equal(c1Order.guestCount, 2);
    assert.ok((c1Order.customerName || '').includes('Customer 1'));
    const { order: c1WithItem } = await client.addOrderItem(c1Order.id, { menuItemId: 'mi_1', quantity: 1 });

    const { order: c2Order } = await client.createOrder({
      tableId: sharedTable.id,
      orderType: 'DINE_IN',
      guestCount: 2,
      newSeatGroup: true,
    });
    assert.notEqual(c2Order.id, c1Order.id);
    assert.equal(c2Order.guestCount, 2);
    assert.ok((c2Order.customerName || '').includes('Customer 2'));
    const { order: c2WithItem } = await client.addOrderItem(c2Order.id, { menuItemId: 'mi_1', quantity: 1 });

    await client.sendToBiller(c1Order.id);
    await client.settleOrder(c1Order.id, {
      idempotencyKey: `settle_${c1Order.id}`,
      payments: [{ method: 'CASH', amountCents: c1WithItem.totalCents }],
    });
    const { tables: tablesMid } = await client.getTables();
    assert.equal(tablesMid.find((t) => t.id === sharedTable.id)?.status, 'OCCUPIED');

    await client.sendToBiller(c2Order.id);
    await client.settleOrder(c2Order.id, {
      idempotencyKey: `settle_${c2Order.id}`,
      payments: [{ method: 'UPI', amountCents: c2WithItem.totalCents }],
    });
    const { tables: tablesAfter } = await client.getTables();
    assert.equal(tablesAfter.find((t) => t.id === sharedTable.id)?.status, 'AVAILABLE');

    // Group dining: 10 customers across 2 full tables (4+4) + 2 seats on 3rd table -> 1 single bill,
    // while another 2-seat customer takes the remaining 2 seats on the 3rd table (separate bill).
    const avail3 = tablesAfter.filter((t) => t.status === 'AVAILABLE').slice(0, 3);
    assert.equal(avail3.length, 3);
    const { order: grpOrder } = await client.createOrder({
      tableId: avail3[0].id,
      orderType: 'DINE_IN',
      newSeatGroup: true,
      seatAllocations: [
        { tableId: avail3[0].id, seats: 4 },
        { tableId: avail3[1].id, seats: 4 },
        { tableId: avail3[2].id, seats: 2 },
      ],
    });
    assert.equal(grpOrder.guestCount, 10);
    assert.equal(grpOrder.seatAllocations?.length, 3);
    const { order: grpWithItem } = await client.addOrderItem(grpOrder.id, { menuItemId: 'mi_1', quantity: 2 });

    const { order: sideOrder } = await client.createOrder({
      tableId: avail3[2].id,
      orderType: 'DINE_IN',
      guestCount: 2,
      newSeatGroup: true,
    });
    const { order: sideWithItem } = await client.addOrderItem(sideOrder.id, { menuItemId: 'mi_1', quantity: 1 });

    // Settle group bill: tables 0 & 1 become AVAILABLE, table 2 stays OCCUPIED for sideOrder
    await client.sendToBiller(grpOrder.id);
    await client.settleOrder(grpOrder.id, {
      idempotencyKey: `settle_${grpOrder.id}`,
      payments: [{ method: 'CARD', amountCents: grpWithItem.totalCents }],
    });
    const { tables: afterGrpSettle } = await client.getTables();
    assert.equal(afterGrpSettle.find((t) => t.id === avail3[0].id)?.status, 'AVAILABLE');
    assert.equal(afterGrpSettle.find((t) => t.id === avail3[1].id)?.status, 'AVAILABLE');
    assert.equal(afterGrpSettle.find((t) => t.id === avail3[2].id)?.status, 'OCCUPIED');

    await client.sendToBiller(sideOrder.id);
    await client.settleOrder(sideOrder.id, {
      idempotencyKey: `settle_${sideOrder.id}`,
      payments: [{ method: 'CASH', amountCents: sideWithItem.totalCents }],
    });
    const { tables: afterSideSettle } = await client.getTables();
    assert.equal(afterSideSettle.find((t) => t.id === avail3[2].id)?.status, 'AVAILABLE');

    // Sub-Dishes + Pre-Orders + Ingredient Requirements + Admin Notification lifecycle
    const { ingredients: curIngs } = await client.getStock();
    const testIng = curIngs[0];
    assert.ok(testIng);
    const { subDishes } = await client.getSubDishes();
    const sambarSd = subDishes.find((s) => s.name === 'Sambar');
    assert.ok(sambarSd);
    const tablePaperSd = subDishes.find((s) => s.id === 'sd_table_paper');
    assert.ok(tablePaperSd);
    const { subDish: updatedPaper } = await client.updateSubDish(tablePaperSd.id, { defaultPriceCents: 450 });
    assert.equal(updatedPaper.defaultPriceCents, 450);
    await client.saveSubDishIngredient(sambarSd.id, { ingredientId: testIng.id, qtyPerPortion: 100 });
    await client.linkMenuItemSubDish('mi_1', { subDishId: sambarSd.id, qtyPerMain: 1 });

    const { preOrder } = await client.createPreOrder({
      customerName: 'Karthik Catering',
      primaryPhone: '9876543210',
      secondaryPhone: '9123456780',
      deliveryAddress: '12 Main Road, Chennai',
      deliveryDate: '2026-12-20',
      deliveryTime: '12:30',
      advancePaidCents: 100000,
      advanceMethod: 'UPI',
      items: [
        {
          menuItemId: 'mi_1',
          itemName: 'Meals / Paneer Special',
          unitPriceCents: 20000,
          taxRateBps: 500,
          quantity: 100,
          subDishes: [{ subDishId: sambarSd.id, name: 'Sambar', quantity: 100 }],
        },
      ],
    });
    assert.ok(preOrder.preorderNumber.startsWith('PRE-'));
    assert.ok((preOrder.ingredientRequirements || []).some((r) => r.ingredientId === testIng.id && r.requiredQty >= 10000));

    const poListActive = await client.getPreOrders();
    assert.equal(poListActive.activeAlertsCount, 1);

    const pushPoRes = await client.pushPreOrderShortagesToRestock(preOrder.id);
    assert.ok(pushPoRes.pushedCount >= 1);

    await client.updatePreOrderStatus(preOrder.id, {
      status: 'DELIVERED',
      balancePaidCents: preOrder.balanceDueCents,
      balanceMethod: 'CASH',
    });
    const poListAfter = await client.getPreOrders();
    assert.equal(poListAfter.activeAlertsCount, 0);

    // Verify KG unit conversion: 200g recipe on KG stock -> 50 portions requires 10 KG (not 10,000 KG)
    const riceIng = await client.createStockIngredient({
      name: 'Test Samba Rice',
      unit: 'g',
      currentQty: 8000,
      minStockQty: 2000,
      costPerUnitCents: 10,
    });
    await client.upsertDishIngredient('mi_2', { ingredientId: riceIng.ingredient.id, qtyPerPortion: 200 });
    await client.updateStockIngredient(riceIng.ingredient.id, { unit: 'KG', currentQty: 8, minStockQty: 2 });
    const { preOrder: kgPo } = await client.createPreOrder({
      customerName: 'KG Unit Check',
      primaryPhone: '9000011111',
      deliveryAddress: 'Chennai',
      deliveryDate: '2026-12-21',
      deliveryTime: '13:00',
      items: [
        {
          menuItemId: 'mi_2',
          itemName: 'Rice Dish',
          unitPriceCents: 15000,
          quantity: 50,
          subDishes: [],
        },
      ],
    });
    const riceReq = (kgPo.ingredientRequirements || []).find((r) => r.ingredientId === riceIng.ingredient.id);
    assert.ok(riceReq);
    assert.equal(riceReq.requiredQty, 10);
    assert.equal(riceReq.shortageQty, 2);
  });
});
