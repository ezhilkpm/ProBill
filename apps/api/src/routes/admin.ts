import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type {
  BillSettings,
  Coupon,
  DiningTable,
  IdCardTemplate,
  KitchenStation,
  MenuItem,
  PaymentMethod,
  PaymentOption,
  StaffAccountSummary,
  StaffAdvanceRecord,
  StaffAttendanceRecord,
  StaffPayrollRecord,
  StaffRole,
  StaffUser,
  TvAdItem,
  TvDevice,
  TvMediaType,
  TvResolution,
  VendorRecord,
  VendorTransaction,
  VendorTxType,
} from '@amazon-model/shared';
import { hashPassword, verifyToken } from '../auth.js';
import { createSystemRouter } from './system.js';

export function createAdminRouter(db: DatabaseSync): Router {
  const router = Router();

  // Enforce MANAGER role for all admin routes except public GET /config, /tv/playlist, /mobile-version & client telemetry POSTs
  router.use((req, res, next) => {
    if (
      (req.method === 'GET' &&
        (req.path === '/config' || req.path === '/tv/playlist' || req.path === '/mobile-version')) ||
      (req.method === 'POST' && (req.path === '/client-heartbeat' || req.path === '/client-error'))
    ) {
      next();
      return;
    }
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      res.status(401).json({ error: 'Authentication required for Admin operations' });
      return;
    }
    try {
      const payload = verifyToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Invalid or expired token' });
        return;
      }
      if (payload.role !== 'MANAGER') {
        res.status(403).json({ error: `Access denied: ${payload.role} cannot access Admin settings (MANAGER required)` });
        return;
      }
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  });

  router.get('/mobile-version', (_req, res) => {
    const repo = process.env.GITHUB_REPO || 'ezhilkpm/ProBill';
    const apkUrl = `https://github.com/${repo}/releases/latest/download/bistropos.apk`;
    let version = '1.0.2';
    let versionCode = 3;
    const candidates = [
      path.resolve(process.cwd(), 'apps/mobile/app.json'),
      path.resolve(process.cwd(), '../mobile/app.json'),
      path.resolve(process.cwd(), '../../apps/mobile/app.json'),
    ];
    for (const p of candidates) {
      try {
        if (fs.existsSync(p)) {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as {
            expo?: { version?: string; android?: { versionCode?: number } };
          };
          if (parsed.expo?.version) version = parsed.expo.version;
          if (parsed.expo?.android?.versionCode) versionCode = Number(parsed.expo.android.versionCode);
          break;
        }
      } catch {
        // ignore
      }
    }
    res.json({
      version,
      versionCode,
      apkUrl,
      notes: 'Latest BistroPOS Android APK update available. Tap OK to download and install.',
    });
  });

  router.post('/client-heartbeat', (req, res) => {
    const body = req.body as {
      deviceId?: string;
      deviceName?: string;
      platform?: string;
      appVersion?: string;
      versionCode?: number;
      staffName?: string;
      staffRole?: string;
      lastError?: string;
    };
    const id = (body.deviceId || '').trim() || `dev_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const ip =
      String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

    db.prepare(
      `INSERT INTO client_devices (
        id, device_name, platform, app_version, version_code, staff_name, staff_role, ip_address, last_error, last_seen_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        device_name = excluded.device_name,
        platform = excluded.platform,
        app_version = excluded.app_version,
        version_code = excluded.version_code,
        staff_name = CASE WHEN excluded.staff_name != '' THEN excluded.staff_name ELSE client_devices.staff_name END,
        staff_role = CASE WHEN excluded.staff_role != '' THEN excluded.staff_role ELSE client_devices.staff_role END,
        ip_address = excluded.ip_address,
        last_error = excluded.last_error,
        last_seen_at = excluded.last_seen_at`
    ).run(
      id,
      (body.deviceName || 'BistroPOS Client').trim(),
      (body.platform || 'WEB').toUpperCase(),
      (body.appVersion || '1.0.0').trim(),
      Math.max(1, Math.round(Number(body.versionCode || 1))),
      (body.staffName || '').trim(),
      (body.staffRole || '').trim(),
      ip,
      (body.lastError || '').trim(),
      now,
      now
    );
    res.json({ ok: true });
  });

  router.post('/client-error', (req, res) => {
    const body = req.body as {
      source?: string;
      severity?: string;
      message?: string;
      details?: string;
      platform?: string;
      appVersion?: string;
    };
    if (!body.message?.trim()) {
      res.status(400).json({ error: 'message is required' });
      return;
    }
    const id = `err_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO client_error_logs (id, source, severity, message, details, platform, app_version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      (body.source || 'WEB').toUpperCase(),
      (body.severity || 'ERROR').toUpperCase(),
      body.message.trim(),
      (body.details || '').trim(),
      (body.platform || '').trim(),
      (body.appVersion || '').trim(),
      now
    );
    res.status(201).json({ ok: true });
  });

  router.get('/config', (_req, res) => {
    const paymentOptions = db
      .prepare('SELECT id, method, label, icon, hint, is_enabled FROM payment_options')
      .all() as {
      id: string;
      method: PaymentOption['method'];
      label: string;
      icon: string;
      hint: string;
      is_enabled: number;
    }[];

    const coupons = db
      .prepare('SELECT id, code, discount_type, value, is_enabled FROM coupons ORDER BY code ASC')
      .all() as {
      id: string;
      code: string;
      discount_type: 'PERCENT' | 'FLAT';
      value: number;
      is_enabled: number;
    }[];

    const bs = db
      .prepare('SELECT * FROM bill_settings WHERE id = ?')
      .get('default') as {
      restaurant_name: string;
      invoice_title: string;
      address_line: string;
      gstin: string;
      footer_text: string;
      enable_bill_print: number;
      enable_coupons: number;
      enable_custom_discount: number;
      service_charge_bps: number;
      takeaway_packaging_cents: number;
      default_tax_rate_bps: number;
      print_language: BillSettings['printLanguage'];
      upi_vpa: string;
      upi_merchant_name: string;
      upi_require_ref: number;
      card_terminal_mode: 'STANDALONE' | 'INTEGRATED';
      card_require_ref: number;
      phone: string;
      map_location: string;
      web_logo_url: string;
      app_logo_url: string;
      background_logo_url: string;
      setup_completed: number;
      enable_staff_alert_tone: number;
      enable_staff_vibration: number;
      service_mode: 'WAITER_COLLECT' | 'SERVER_ASSISTANCE';
      printer_mode?: BillSettings['printerMode'];
      printer_ip?: string;
      printer_port?: number;
      printer_name?: string;
      printer_auto_cut?: number;
      printer_cash_drawer?: number;
      printer_paper_width_mm?: number;
      stock_min_days?: number;
      stock_max_days?: number;
    };

    res.json({
      paymentOptions: paymentOptions.map((p) => ({
        id: p.id,
        method: p.method,
        label: p.label,
        icon: p.icon,
        hint: p.hint,
        isEnabled: Boolean(p.is_enabled),
      })),
      coupons: coupons.map((c) => ({
        id: c.id,
        code: c.code,
        discountType: c.discount_type,
        value: c.value,
        isEnabled: Boolean(c.is_enabled),
      })),
      billSettings: {
        restaurantName: bs.restaurant_name,
        invoiceTitle: bs.invoice_title,
        addressLine: bs.address_line,
        gstin: bs.gstin,
        footerText: bs.footer_text,
        enableBillPrint: Boolean(bs.enable_bill_print),
        enableCoupons: Boolean(bs.enable_coupons),
        enableCustomDiscount: Boolean(bs.enable_custom_discount),
        serviceChargeBps: bs.service_charge_bps || 0,
        takeawayPackagingCents: bs.takeaway_packaging_cents || 0,
        defaultTaxRateBps: bs.default_tax_rate_bps ?? 500,
        printLanguage: bs.print_language || 'en',
        upiVpa: bs.upi_vpa || '',
        upiMerchantName: bs.upi_merchant_name || bs.restaurant_name || '',
        upiRequireRef: Boolean(bs.upi_require_ref),
        cardTerminalMode: bs.card_terminal_mode || 'STANDALONE',
        cardRequireRef: Boolean(bs.card_require_ref),
        phone: bs.phone || '',
        mapLocation: bs.map_location || '',
        webLogoUrl: bs.web_logo_url || '',
        appLogoUrl: bs.app_logo_url || '',
        backgroundLogoUrl: bs.background_logo_url || '',
        setupCompleted: Boolean(bs.setup_completed),
        enableStaffAlertTone: bs.enable_staff_alert_tone !== 0,
        enableStaffVibration: bs.enable_staff_vibration !== 0,
        stockMinDays: Number((bs as { stock_min_days?: number }).stock_min_days ?? 1),
        stockMaxDays: Number((bs as { stock_max_days?: number }).stock_max_days ?? 10),
        serviceMode: bs.service_mode || 'WAITER_COLLECT',
        printerMode: bs.printer_mode || 'OS_BROWSER',
        printerIp: bs.printer_ip || '',
        printerPort: bs.printer_port || 9100,
        printerName: bs.printer_name || '',
        printerAutoCut: bs.printer_auto_cut !== 0,
        printerCashDrawer: Boolean(bs.printer_cash_drawer),
        printerPaperWidthMm: bs.printer_paper_width_mm === 58 ? 58 : 80,
      } satisfies BillSettings,
      kitchens: (
        db
          .prepare('SELECT id, name, printer_name, printer_ip, printer_port, prep_target_minutes, is_active, sort_order FROM kitchen_stations ORDER BY sort_order ASC, name ASC')
          .all() as {
          id: string;
          name: string;
          printer_name: string;
          printer_ip?: string;
          printer_port?: number;
          prep_target_minutes: number;
          is_active: number;
          sort_order: number;
        }[]
      ).map(
        (k): KitchenStation => ({
          id: k.id,
          name: k.name,
          printerName: k.printer_name || '',
          printerIp: k.printer_ip || '',
          printerPort: k.printer_port || 9100,
          prepTargetMinutes: k.prep_target_minutes || 15,
          isActive: Boolean(k.is_active),
          sortOrder: k.sort_order || 0,
        })
      ),
    });
  });

  router.patch('/bill-settings', (req, res) => {
    const body = req.body as Partial<BillSettings>;
    const current = db.prepare('SELECT * FROM bill_settings WHERE id = ?').get('default') as {
      restaurant_name: string;
      invoice_title: string;
      address_line: string;
      gstin: string;
      footer_text: string;
      enable_bill_print: number;
      enable_coupons: number;
      enable_custom_discount: number;
      service_charge_bps: number;
      takeaway_packaging_cents: number;
      default_tax_rate_bps: number;
      print_language: BillSettings['printLanguage'];
      upi_vpa: string;
      upi_merchant_name: string;
      upi_require_ref: number;
      card_terminal_mode: 'STANDALONE' | 'INTEGRATED';
      card_require_ref: number;
      phone: string;
      map_location: string;
      web_logo_url: string;
      app_logo_url: string;
      background_logo_url: string;
      setup_completed: number;
      enable_staff_alert_tone: number;
      enable_staff_vibration: number;
      service_mode: 'WAITER_COLLECT' | 'SERVER_ASSISTANCE';
      printer_mode?: BillSettings['printerMode'];
      printer_ip?: string;
      printer_port?: number;
      printer_name?: string;
      printer_auto_cut?: number;
      printer_cash_drawer?: number;
      printer_paper_width_mm?: number;
      stock_min_days?: number;
      stock_max_days?: number;
    };

    const next: BillSettings = {
      restaurantName: body.restaurantName ?? current.restaurant_name,
      invoiceTitle: body.invoiceTitle ?? current.invoice_title,
      addressLine: body.addressLine ?? current.address_line,
      gstin: body.gstin ?? current.gstin,
      footerText: body.footerText ?? current.footer_text,
      enableBillPrint: body.enableBillPrint ?? Boolean(current.enable_bill_print),
      enableCoupons: body.enableCoupons ?? Boolean(current.enable_coupons),
      enableCustomDiscount: body.enableCustomDiscount ?? Boolean(current.enable_custom_discount),
      serviceChargeBps: body.serviceChargeBps ?? (current.service_charge_bps || 0),
      takeawayPackagingCents: body.takeawayPackagingCents ?? (current.takeaway_packaging_cents || 0),
      defaultTaxRateBps: body.defaultTaxRateBps ?? (current.default_tax_rate_bps ?? 500),
      printLanguage: body.printLanguage ?? (current.print_language || 'en'),
      upiVpa: body.upiVpa ?? (current.upi_vpa || ''),
      upiMerchantName: body.upiMerchantName ?? (current.upi_merchant_name || current.restaurant_name || ''),
      upiRequireRef: body.upiRequireRef ?? Boolean(current.upi_require_ref),
      cardTerminalMode: body.cardTerminalMode ?? (current.card_terminal_mode || 'STANDALONE'),
      cardRequireRef: body.cardRequireRef ?? Boolean(current.card_require_ref),
      phone: body.phone ?? (current.phone || ''),
      mapLocation: body.mapLocation ?? (current.map_location || ''),
      webLogoUrl: body.webLogoUrl ?? (current.web_logo_url || ''),
      appLogoUrl: body.appLogoUrl ?? (current.app_logo_url || ''),
      backgroundLogoUrl: body.backgroundLogoUrl ?? (current.background_logo_url || ''),
      setupCompleted: body.setupCompleted ?? Boolean(current.setup_completed),
      enableStaffAlertTone: body.enableStaffAlertTone ?? (current.enable_staff_alert_tone !== 0),
      enableStaffVibration: body.enableStaffVibration ?? (current.enable_staff_vibration !== 0),
      serviceMode: body.serviceMode ?? (current.service_mode || 'WAITER_COLLECT'),
      printerMode: body.printerMode ?? (current.printer_mode || 'OS_BROWSER'),
      printerIp: body.printerIp ?? (current.printer_ip || ''),
      printerPort: body.printerPort ?? (current.printer_port || 9100),
      printerName: body.printerName ?? (current.printer_name || ''),
      printerAutoCut: body.printerAutoCut ?? (current.printer_auto_cut !== 0),
      printerCashDrawer: body.printerCashDrawer ?? Boolean(current.printer_cash_drawer),
      printerPaperWidthMm: body.printerPaperWidthMm ?? (current.printer_paper_width_mm === 58 ? 58 : 80),
      stockMinDays: body.stockMinDays ?? Number(current.stock_min_days ?? 1),
      stockMaxDays: body.stockMaxDays ?? Number(current.stock_max_days ?? 10),
    };

    db.prepare(
      `UPDATE bill_settings
       SET restaurant_name = ?, invoice_title = ?, address_line = ?, gstin = ?, footer_text = ?,
           enable_bill_print = ?, enable_coupons = ?, enable_custom_discount = ?,
           service_charge_bps = ?, takeaway_packaging_cents = ?,
           default_tax_rate_bps = ?, print_language = ?,
           upi_vpa = ?, upi_merchant_name = ?, upi_require_ref = ?,
           card_terminal_mode = ?, card_require_ref = ?,
           phone = ?, map_location = ?, web_logo_url = ?, app_logo_url = ?, background_logo_url = ?, setup_completed = ?,
           enable_staff_alert_tone = ?, enable_staff_vibration = ?, service_mode = ?,
           printer_mode = ?, printer_ip = ?, printer_port = ?, printer_name = ?,
           printer_auto_cut = ?, printer_cash_drawer = ?, printer_paper_width_mm = ?,
           stock_min_days = ?, stock_max_days = ?
       WHERE id = 'default'`
    ).run(
      next.restaurantName,
      next.invoiceTitle,
      next.addressLine,
      next.gstin,
      next.footerText,
      next.enableBillPrint ? 1 : 0,
      next.enableCoupons ? 1 : 0,
      next.enableCustomDiscount ? 1 : 0,
      Math.max(0, Math.round(next.serviceChargeBps)),
      Math.max(0, Math.round(next.takeawayPackagingCents)),
      Math.max(0, Math.round(next.defaultTaxRateBps)),
      next.printLanguage,
      next.upiVpa.trim(),
      next.upiMerchantName.trim(),
      next.upiRequireRef ? 1 : 0,
      next.cardTerminalMode,
      next.cardRequireRef ? 1 : 0,
      next.phone.trim(),
      next.mapLocation.trim(),
      next.webLogoUrl.trim(),
      next.appLogoUrl.trim(),
      next.backgroundLogoUrl.trim(),
      next.setupCompleted ? 1 : 0,
      next.enableStaffAlertTone ? 1 : 0,
      next.enableStaffVibration ? 1 : 0,
      next.serviceMode,
      next.printerMode || 'OS_BROWSER',
      (next.printerIp || '').trim(),
      Math.max(1, Math.round(Number(next.printerPort || 9100))),
      (next.printerName || '').trim(),
      next.printerAutoCut !== false ? 1 : 0,
      next.printerCashDrawer ? 1 : 0,
      next.printerPaperWidthMm === 58 ? 58 : 80,
      Math.max(1, Math.round(Number(next.stockMinDays || 1))),
      Math.max(1, Math.round(Number(next.stockMaxDays || 10)))
    );

    res.json({ billSettings: next });
  });

  router.post('/apply-gst', (req, res) => {
    const taxRateBps = Math.max(0, Math.round(Number((req.body as { taxRateBps?: number }).taxRateBps ?? 500)));
    db.prepare("UPDATE bill_settings SET default_tax_rate_bps = ? WHERE id = 'default'").run(taxRateBps);
    const result = db.prepare('UPDATE menu_items SET tax_rate_bps = ?').run(taxRateBps);
    res.json({ updatedCount: Number(result.changes), taxRateBps });
  });

  // Tables CRUD
  router.post('/tables', (req, res) => {
    const { tableNumber, zone, capacity, count } = req.body as {
      tableNumber?: string;
      zone?: string;
      capacity?: number;
      count?: number;
    };
    if (!tableNumber?.trim()) {
      res.status(400).json({ error: 'tableNumber is required' });
      return;
    }

    const totalCount = Math.min(50, Math.max(1, Math.round(Number(count || 1))));
    const raw = tableNumber.trim().toUpperCase();
    const zoneVal = zone?.trim() || 'Main Hall';
    const capVal = Math.max(1, Math.round(Number(capacity || 4)));

    const existingRows = db.prepare('SELECT table_number FROM dining_tables').all() as { table_number: string }[];
    const existingSet = new Set(existingRows.map((r) => r.table_number.toUpperCase()));

    const created: DiningTable[] = [];
    const insertStmt = db.prepare(
      'INSERT INTO dining_tables (id, table_number, zone, capacity, status, is_active) VALUES (?, ?, ?, ?, ?, 1)'
    );

    if (totalCount === 1 && !existingSet.has(raw)) {
      const id = `tbl_${crypto.randomUUID().slice(0, 8)}`;
      insertStmt.run(id, raw, zoneVal, capVal, 'AVAILABLE');
      const table = db
        .prepare('SELECT id, table_number as tableNumber, zone, capacity, status, is_active as isActive FROM dining_tables WHERE id = ?')
        .get(id) as unknown as DiningTable;
      created.push({ ...table, isActive: Boolean(table.isActive), activeOrderId: null });
    } else {
      const match = /^(.*?)(\d+)$/.exec(raw);
      const prefix = match ? match[1] : `${raw}-`;
      let num = match ? Number(match[2]) : 1;

      while (created.length < totalCount) {
        const candidate = `${prefix}${num}`;
        num++;
        if (existingSet.has(candidate)) continue;
        existingSet.add(candidate);
        const id = `tbl_${crypto.randomUUID().slice(0, 8)}`;
        insertStmt.run(id, candidate, zoneVal, capVal, 'AVAILABLE');
        const table = db
          .prepare('SELECT id, table_number as tableNumber, zone, capacity, status, is_active as isActive FROM dining_tables WHERE id = ?')
          .get(id) as unknown as DiningTable;
        created.push({ ...table, isActive: Boolean(table.isActive), activeOrderId: null });
      }
    }

    res.status(201).json({ table: created[0], tables: created });
  });

  router.patch('/tables/:id', (req, res) => {
    const id = String(req.params.id);
    const { tableNumber, zone, capacity, isActive } = req.body as {
      tableNumber?: string;
      zone?: string;
      capacity?: number;
      isActive?: boolean;
    };
    const cur = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id) as
      | { id: string; table_number: string; zone: string; capacity: number; status: string; is_active: number }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }

    db.prepare(
      'UPDATE dining_tables SET table_number = ?, zone = ?, capacity = ?, is_active = ? WHERE id = ?'
    ).run(
      tableNumber?.trim().toUpperCase() || cur.table_number,
      zone?.trim() || cur.zone,
      capacity ?? cur.capacity,
      isActive === undefined ? cur.is_active : isActive ? 1 : 0,
      id
    );

    const updated = db
      .prepare('SELECT id, table_number as tableNumber, zone, capacity, status, is_active as isActive FROM dining_tables WHERE id = ?')
      .get(id) as unknown as DiningTable;
    res.json({ table: { ...updated, isActive: Boolean(updated.isActive), activeOrderId: null } });
  });

  router.delete('/tables/:id', (req, res) => {
    const id = String(req.params.id);
    db.prepare('UPDATE orders SET table_id = NULL WHERE table_id = ?').run(id);
    const resDel = db.prepare('DELETE FROM dining_tables WHERE id = ?').run(id);
    res.json({ deleted: resDel.changes > 0 });
  });

  // Kitchens CRUD
  router.post('/kitchens', (req, res) => {
    const { name, printerName, printerIp, printerPort, prepTargetMinutes } = req.body as {
      name?: string;
      printerName?: string;
      printerIp?: string;
      printerPort?: number;
      prepTargetMinutes?: number;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Kitchen name is required' });
      return;
    }
    const cleanName = name.trim();
    const dup = db.prepare('SELECT id FROM kitchen_stations WHERE LOWER(name) = LOWER(?)').get(cleanName);
    if (dup) {
      res.status(409).json({ error: 'A kitchen with this name already exists' });
      return;
    }
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM kitchen_stations').get() as { m: number };
    const id = `kit_${crypto.randomUUID().slice(0, 8)}`;
    const printer = (printerName || `KOT-${cleanName.slice(0, 8).toUpperCase().replace(/\s+/g, '')}`).trim();
    const cleanIp = (printerIp || '').trim();
    const cleanPort = Math.max(1, Math.round(Number(printerPort || 9100)));
    const targetMin = Math.max(1, Math.round(Number(prepTargetMinutes || 15)));
    const sortOrder = (maxSort.m || 0) + 1;

    db.prepare(
      'INSERT INTO kitchen_stations (id, name, printer_name, printer_ip, printer_port, prep_target_minutes, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
    ).run(id, cleanName, printer, cleanIp, cleanPort, targetMin, sortOrder);

    res.status(201).json({
      kitchen: {
        id,
        name: cleanName,
        printerName: printer,
        printerIp: cleanIp,
        printerPort: cleanPort,
        prepTargetMinutes: targetMin,
        isActive: true,
        sortOrder,
      } satisfies KitchenStation,
    });
  });

  router.patch('/kitchens/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM kitchen_stations WHERE id = ?').get(id) as
      | { id: string; name: string; printer_name: string; printer_ip?: string; printer_port?: number; prep_target_minutes: number; is_active: number; sort_order: number }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Kitchen station not found' });
      return;
    }
    const body = req.body as Partial<KitchenStation>;
    const nextName = body.name?.trim() || cur.name;
    const nextPrinter = body.printerName?.trim() ?? cur.printer_name;
    const nextIp = body.printerIp !== undefined ? body.printerIp.trim() : (cur.printer_ip || '');
    const nextPort = body.printerPort !== undefined ? Math.max(1, Math.round(Number(body.printerPort))) : (cur.printer_port || 9100);
    const nextTarget = body.prepTargetMinutes !== undefined ? Math.max(1, Math.round(Number(body.prepTargetMinutes))) : cur.prep_target_minutes;
    const nextActive = body.isActive === undefined ? cur.is_active : body.isActive ? 1 : 0;

    db.prepare(
      'UPDATE kitchen_stations SET name = ?, printer_name = ?, printer_ip = ?, printer_port = ?, prep_target_minutes = ?, is_active = ? WHERE id = ?'
    ).run(nextName, nextPrinter, nextIp, nextPort, nextTarget, nextActive, id);

    if (nextName !== cur.name) {
      db.prepare('UPDATE menu_items SET kitchen_station = ? WHERE kitchen_station = ?').run(nextName, cur.name);
    }

    res.json({
      kitchen: {
        id,
        name: nextName,
        printerName: nextPrinter,
        prepTargetMinutes: nextTarget,
        isActive: Boolean(nextActive),
        sortOrder: cur.sort_order,
      } satisfies KitchenStation,
    });
  });

  router.delete('/kitchens/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT name FROM kitchen_stations WHERE id = ?').get(id) as { name: string } | undefined;
    const resDel = db.prepare('DELETE FROM kitchen_stations WHERE id = ?').run(id);
    if (cur && resDel.changes > 0) {
      db.prepare("UPDATE menu_items SET kitchen_station = 'Main Kitchen' WHERE kitchen_station = ?").run(cur.name);
    }
    res.json({ deleted: resDel.changes > 0 });
  });

  // Menu CRUD
  router.post('/menu', (req, res) => {
    const { categoryId, name, nameTa, kitchenStation, description, imageUrl, priceCents, taxRateBps, isVeg } =
      req.body as {
        categoryId?: string;
        name?: string;
        nameTa?: string;
        kitchenStation?: string;
        description?: string;
        imageUrl?: string;
        priceCents?: number;
        taxRateBps?: number;
        isVeg?: boolean;
      };
    if (!name?.trim() || !categoryId) {
      res.status(400).json({ error: 'name and categoryId are required' });
      return;
    }
    const id = `mi_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO menu_items (id, category_id, name, name_ta, kitchen_station, description, image_url, price_cents, tax_rate_bps, is_veg, is_available, modifiers_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '[]')`
    ).run(
      id,
      categoryId,
      name.trim(),
      nameTa?.trim() || '',
      kitchenStation?.trim() || 'Main Kitchen',
      description?.trim() || '',
      imageUrl?.trim() || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
      Math.max(0, Math.round(Number(priceCents || 0))),
      Math.max(0, Math.round(Number(taxRateBps ?? 500))),
      isVeg === false ? 0 : 1
    );

    const row = db
      .prepare('SELECT m.*, c.name as category_name, c.slug as category_slug FROM menu_items m JOIN menu_categories c ON c.id = m.category_id WHERE m.id = ?')
      .get(id) as Record<string, unknown>;
    res.status(201).json({
      item: {
        id: row.id,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categorySlug: row.category_slug,
        name: row.name,
        nameTa: row.name_ta || undefined,
        kitchenStation: String(row.kitchen_station || 'Main Kitchen'),
        description: row.description,
        imageUrl: row.image_url,
        priceCents: row.price_cents,
        taxRateBps: row.tax_rate_bps,
        isVeg: Boolean(row.is_veg),
        isAvailable: Boolean(row.is_available),
        modifiers: JSON.parse(String(row.modifiers_json)) as string[],
      } as MenuItem,
    });
  });

  router.patch('/menu/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }
    const body = req.body as Partial<MenuItem>;
    db.prepare(
      `UPDATE menu_items
       SET category_id = ?, name = ?, name_ta = ?, kitchen_station = ?, description = ?, image_url = ?, price_cents = ?, tax_rate_bps = ?, is_veg = ?, is_available = ?
       WHERE id = ?`
    ).run(
      String(body.categoryId ?? cur.category_id),
      String(body.name?.trim() ?? cur.name),
      String(body.nameTa?.trim() ?? cur.name_ta ?? ''),
      String(body.kitchenStation?.trim() ?? cur.kitchen_station ?? 'Main Kitchen'),
      String(body.description?.trim() ?? cur.description),
      String(body.imageUrl?.trim() ?? cur.image_url),
      Number(body.priceCents ?? cur.price_cents),
      Number(body.taxRateBps ?? cur.tax_rate_bps),
      body.isVeg === undefined ? Number(cur.is_veg) : body.isVeg ? 1 : 0,
      body.isAvailable === undefined ? Number(cur.is_available) : body.isAvailable ? 1 : 0,
      id
    );

    const row = db
      .prepare('SELECT m.*, c.name as category_name, c.slug as category_slug FROM menu_items m JOIN menu_categories c ON c.id = m.category_id WHERE m.id = ?')
      .get(id) as Record<string, unknown>;
    res.json({
      item: {
        id: row.id,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categorySlug: row.category_slug,
        name: row.name,
        nameTa: row.name_ta || undefined,
        kitchenStation: String(row.kitchen_station || 'Main Kitchen'),
        description: row.description,
        imageUrl: row.image_url,
        priceCents: row.price_cents,
        taxRateBps: row.tax_rate_bps,
        isVeg: Boolean(row.is_veg),
        isAvailable: Boolean(row.is_available),
        modifiers: JSON.parse(String(row.modifiers_json)) as string[],
      } as MenuItem,
    });
  });

  router.delete('/menu/:id', (req, res) => {
    const id = String(req.params.id);
    try {
      const del = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
      res.json({ deleted: del.changes > 0 });
    } catch {
      // If referenced by historical order_items, disable instead
      db.prepare('UPDATE menu_items SET is_available = 0 WHERE id = ?').run(id);
      res.json({ deleted: true });
    }
  });

  router.post('/menu/:id/ai-validate', async (req, res) => {
    const id = String(req.params.id);
    const mode = ((req.body as { mode?: string })?.mode || 'all') as
      | 'all'
      | 'name'
      | 'image'
      | 'ingredients';

    const cur = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }

    let nextName = String(cur.name || '').trim();
    let nextNameTa = String(cur.name_ta || '').trim();
    let nextDesc = String(cur.description || '').trim();
    let nextImg = String(cur.image_url || '').trim();
    let source = 'Gemini AI Culinary Preset';
    const report: string[] = [];

    type AiMenuSuggestion = {
      name?: string;
      nameTa?: string;
      description?: string;
      ingredients?: Array<{ name: string; unit: string; qtyPerPortion: number }>;
    };
    let aiData = null as AiMenuSuggestion | null;

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const prompt = `For the Indian restaurant dish "${nextName}" (current Tamil: "${nextNameTa}", desc: "${nextDesc}"), return ONLY valid JSON: {"name": string, "nameTa": string (accurate Tamil script name), "description": string (concise 1-line description), "ingredients": [{"name": string, "unit": "g"|"ml"|"pcs", "qtyPerPortion": number}]}.`;
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          }
        );
        if (gRes.ok) {
          const body = (await gRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const txt = body.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonMatch = txt.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            aiData = JSON.parse(jsonMatch[0]) as AiMenuSuggestion;
            source = 'Gemini AI (gemini-2.5-flash)';
          }
        }
      } catch {
        // Fallback below
      }
    }

    const lower = nextName.toLowerCase();
    const tamilPreset = (): string => {
      if (lower.includes('65 briyani') || lower.includes('65 biryani')) return '65 பிரியாணி';
      if (lower.includes('briyani') || lower.includes('biryani')) return 'பிரியாணி';
      if (lower.includes('kushka')) return 'குஸ்கா';
      if (lower === 'meals') return 'சாதம் / மீல்ஸ்';
      if (lower.includes('egg extra')) return 'முட்டை (எக்ஸ்ட்ரா)';
      if (lower.includes('chicken rice')) return 'சிக்கன் பிரைடு ரைஸ்';
      if (lower.includes('egg rice')) return 'முட்டை பிரைடு ரைஸ்';
      if (lower.includes('paneer rice')) return 'பன்னீர் பிரைடு ரைஸ்';
      if (lower.includes('gobi rice')) return 'கோபி பிரைடு ரைஸ்';
      if (lower.includes('mushroom rice')) return 'காளான் பிரைடு ரைஸ்';
      if (lower.includes('veg rice')) return 'வெஜ் பிரைடு ரைஸ்';
      if (lower.includes('chicken noodles')) return 'சிக்கன் நூடுல்ஸ்';
      if (lower.includes('egg noodles')) return 'முட்டை நூடுல்ஸ்';
      if (lower.includes('paneer noodles')) return 'பன்னீர் நூடுல்ஸ்';
      if (lower.includes('gobi noodles')) return 'கோபி நூடுல்ஸ்';
      if (lower.includes('mushroom noodles')) return 'காளான் நூடுல்ஸ்';
      if (lower.includes('veg noodles')) return 'வெஜ் நூடுல்ஸ்';
      if (lower.includes('chicken leg 65')) return 'சிக்கன் லெக் 65';
      if (lower.includes('chicken 65')) return 'சிக்கன் 65';
      if (lower.includes('sauce lollipop')) return 'சாஸ் லாலிபாப்';
      if (lower.includes('lollipop')) return 'சிக்கன் லாலிபாப்';
      if (lower.includes('chilli chicken')) return 'சில்லி சிக்கன்';
      if (lower.includes('pepper chicken gravy') || lower.includes('chettinad')) return 'செட்டிநாடு பெப்பர் சிக்கன் கிரேவி';
      if (lower.includes('pepper chicken')) return 'பெப்பர் சிக்கன்';
      if (lower.includes('dragon chicken')) return 'டிராகன் சிக்கன்';
      if (lower.includes('ginger') || lower.includes('garlic')) return 'இஞ்சி பூண்டு சிக்கன்';
      if (lower.includes('gobi manchurian')) return 'கோபி மஞ்சூரியன்';
      if (lower.includes('paneer manchurian')) return 'பன்னீர் மஞ்சூரியன்';
      if (lower.includes('mushroom manchurian')) return 'காளான் மஞ்சூரியன்';
      if (lower.includes('gobi pepper')) return 'கோபி பெப்பர் ஃப்ரை';
      if (lower.includes('paneer pepper')) return 'பன்னீர் பெப்பர் ஃப்ரை';
      if (lower.includes('mushroom pepper')) return 'காளான் பெப்பர் ஃப்ரை';
      if (lower.includes('butter chicken')) return 'பட்டர் சிக்கன்';
      if (lower.includes('kadai chicken')) return 'கடாய் சிக்கன்';
      if (lower.includes('paneer butter masala')) return 'பன்னீர் பட்டர் மசாலா';
      if (lower.includes('kadai paneer')) return 'கடாய் பன்னீர்';
      return nextNameTa || `${nextName} (தமிழ்)`;
    };

    if (mode === 'all' || mode === 'name') {
      if (aiData?.name?.trim()) nextName = aiData.name.trim();
      nextNameTa = aiData?.nameTa?.trim() || tamilPreset();
      if (aiData?.description?.trim()) nextDesc = aiData.description.trim();
      else if (!nextDesc) nextDesc = `Freshly prepared ${nextName}.`;
      db.prepare('UPDATE menu_items SET name = ?, name_ta = ?, description = ? WHERE id = ?').run(
        nextName,
        nextNameTa,
        nextDesc,
        id
      );
      report.push(`Name & Tamil validated: ${nextName} / ${nextNameTa}`);
    }

    if (mode === 'all' || mode === 'image') {
      const isCustomUpload = nextImg.startsWith('data:image/');
      if (!isCustomUpload) {
        if (lower.includes('65') && (lower.includes('briyani') || lower.includes('biryani'))) {
          nextImg = 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=600';
        } else if (lower.includes('briyani') || lower.includes('biryani') || lower.includes('kushka')) {
          nextImg = 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600';
        } else if (lower.includes('meals')) {
          nextImg = 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=600';
        } else if (lower.includes('egg')) {
          nextImg = 'https://images.unsplash.com/photo-1510693206972-df098062cb71?w=600';
        } else if (lower.includes('noodles')) {
          nextImg = 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600';
        } else if (lower.includes('rice')) {
          nextImg = 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600';
        } else if (lower.includes('paneer')) {
          nextImg = 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600';
        } else if (lower.includes('gobi') || lower.includes('mushroom')) {
          nextImg = 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600';
        } else if (lower.includes('lollipop') || lower.includes('65') || lower.includes('chicken')) {
          nextImg = 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600';
        } else {
          nextImg = 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600';
        }
        db.prepare('UPDATE menu_items SET image_url = ? WHERE id = ?').run(nextImg, id);
        report.push('Image updated with matched dish photo');
      } else {
        report.push('Custom uploaded image preserved');
      }
    }

    let ingredientsCount = 0;
    if (mode === 'all' || mode === 'ingredients') {
      const generatedIngs =
        aiData?.ingredients && aiData.ingredients.length > 0
          ? aiData.ingredients.slice(0, 12)
          : lower.includes('paneer')
            ? [
                { name: 'Paneer (Cottage Cheese)', unit: 'g', qtyPerPortion: 160 },
                { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 70 },
                { name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 20 },
              ]
            : lower.includes('chicken') || lower.includes('lollipop') || lower.includes('briyani') || lower.includes('biryani')
              ? [
                  { name: 'Chicken Boneless/Wings', unit: 'g', qtyPerPortion: 200 },
                  { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 75 },
                  ...(lower.includes('briyani') || lower.includes('biryani') || lower.includes('rice')
                    ? [{ name: 'Basmati Rice', unit: 'g', qtyPerPortion: 200 }]
                    : [{ name: 'Butter & Ghee', unit: 'g', qtyPerPortion: 20 }]),
                ]
              : lower.includes('rice') || lower.includes('kushka') || lower.includes('meals')
                ? [
                    { name: 'Basmati Rice', unit: 'g', qtyPerPortion: 220 },
                    { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 60 },
                  ]
                : [
                    { name: 'Refined Flour / Maida', unit: 'g', qtyPerPortion: 160 },
                    { name: 'Tomato Puree & Spices', unit: 'g', qtyPerPortion: 60 },
                  ];

      db.prepare('DELETE FROM menu_item_ingredients WHERE menu_item_id = ?').run(id);
      for (const ing of generatedIngs) {
        let existingIng = db
          .prepare('SELECT id FROM ingredients WHERE LOWER(name) = LOWER(?)')
          .get(ing.name.trim()) as { id: string } | undefined;
        if (!existingIng) {
          const newIngId = `ing_${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(
            'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, 5000, 500, 20)'
          ).run(newIngId, ing.name.trim(), ing.unit || 'g');
          existingIng = { id: newIngId };
        }
        db.prepare(
          'INSERT INTO menu_item_ingredients (id, menu_item_id, ingredient_id, qty_per_portion) VALUES (?, ?, ?, ?)'
        ).run(`rec_${crypto.randomUUID().slice(0, 8)}`, id, existingIng.id, Math.max(1, Number(ing.qtyPerPortion || 50)));
        ingredientsCount++;
      }
      report.push(`Prepared ${ingredientsCount} raw ingredients`);
    }

    const row = db
      .prepare('SELECT m.*, c.name as category_name, c.slug as category_slug FROM menu_items m JOIN menu_categories c ON c.id = m.category_id WHERE m.id = ?')
      .get(id) as Record<string, unknown>;

    res.json({
      item: {
        id: row.id,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categorySlug: row.category_slug,
        name: row.name,
        nameTa: row.name_ta || undefined,
        kitchenStation: String(row.kitchen_station || 'Main Kitchen'),
        description: row.description,
        imageUrl: row.image_url,
        priceCents: row.price_cents,
        taxRateBps: row.tax_rate_bps,
        isVeg: Boolean(row.is_veg),
        isAvailable: Boolean(row.is_available),
        modifiers: JSON.parse(String(row.modifiers_json)) as string[],
      } as MenuItem,
      ingredientsCount,
      report,
      source,
    });
  });

  // Payment Options
  router.patch('/payment-options/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM payment_options WHERE id = ?').get(id) as
      | { id: string; method: PaymentOption['method']; label: string; icon: string; hint: string; is_enabled: number }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Payment option not found' });
      return;
    }
    const body = req.body as Partial<PaymentOption>;
    const next = {
      label: body.label?.trim() || cur.label,
      icon: body.icon?.trim() || cur.icon,
      hint: body.hint?.trim() || cur.hint,
      isEnabled: body.isEnabled === undefined ? Boolean(cur.is_enabled) : body.isEnabled,
    };
    db.prepare('UPDATE payment_options SET label = ?, icon = ?, hint = ?, is_enabled = ? WHERE id = ?').run(
      next.label,
      next.icon,
      next.hint,
      next.isEnabled ? 1 : 0,
      id
    );
    res.json({
      paymentOption: { id: cur.id, method: cur.method, ...next },
    });
  });

  // Coupons CRUD
  router.post('/coupons', (req, res) => {
    const { code, discountType, value } = req.body as {
      code?: string;
      discountType?: 'PERCENT' | 'FLAT';
      value?: number;
    };
    if (!code?.trim() || !discountType || !value) {
      res.status(400).json({ error: 'code, discountType, and value are required' });
      return;
    }
    const id = `cpn_${crypto.randomUUID().slice(0, 8)}`;
    const normalized = code.trim().toUpperCase();
    db.prepare('INSERT INTO coupons (id, code, discount_type, value, is_enabled) VALUES (?, ?, ?, ?, 1)').run(
      id,
      normalized,
      discountType,
      Math.round(Number(value))
    );
    res.status(201).json({
      coupon: { id, code: normalized, discountType, value: Math.round(Number(value)), isEnabled: true } satisfies Coupon,
    });
  });

  router.patch('/coupons/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as
      | { id: string; code: string; discount_type: 'PERCENT' | 'FLAT'; value: number; is_enabled: number }
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }
    const body = req.body as Partial<Coupon>;
    const next: Coupon = {
      id: cur.id,
      code: body.code?.trim().toUpperCase() || cur.code,
      discountType: body.discountType || cur.discount_type,
      value: body.value ?? cur.value,
      isEnabled: body.isEnabled === undefined ? Boolean(cur.is_enabled) : body.isEnabled,
    };
    db.prepare('UPDATE coupons SET code = ?, discount_type = ?, value = ?, is_enabled = ? WHERE id = ?').run(
      next.code,
      next.discountType,
      next.value,
      next.isEnabled ? 1 : 0,
      id
    );
    res.json({ coupon: next });
  });

  router.delete('/coupons/:id', (req, res) => {
    const id = String(req.params.id);
    const del = db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
    res.json({ deleted: del.changes > 0 });
  });

  // Staff / User Database & Payroll
  router.get('/staff', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, email, name, role, phone, aadhar_number, address, emergency_contact,
                joining_date, base_salary_cents, salary_type, daily_salary_cents, bank_account, is_active, pin_code, pattern_code, created_at
         FROM staff_users ORDER BY created_at ASC`
      )
      .all() as {
      id: string;
      email: string;
      name: string;
      role: StaffRole;
      phone: string;
      aadhar_number: string;
      address: string;
      emergency_contact: string;
      joining_date: string;
      base_salary_cents: number;
      salary_type?: 'MONTHLY' | 'DAILY';
      daily_salary_cents?: number;
      bank_account: string;
      is_active: number;
      pin_code?: string;
      pattern_code?: string;
      created_at: string;
    }[];

    const staff: StaffUser[] = rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      phone: r.phone || '',
      aadharNumber: r.aadhar_number || '',
      address: r.address || '',
      emergencyContact: r.emergency_contact || '',
      joiningDate: r.joining_date || '',
      baseSalaryCents: r.base_salary_cents || 0,
      salaryType: r.salary_type === 'DAILY' ? 'DAILY' : 'MONTHLY',
      dailySalaryCents: r.daily_salary_cents || 0,
      bankAccount: r.bank_account || '',
      isActive: Boolean(r.is_active),
      pinCode: r.pin_code || '1234',
      patternCode: r.pattern_code || '1-2-3-6',
      createdAt: r.created_at,
    }));

    res.json({ staff });
  });

  router.post('/staff', (req, res) => {
    const body = req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: StaffRole;
      phone?: string;
      aadharNumber?: string;
      address?: string;
      emergencyContact?: string;
      joiningDate?: string;
      baseSalaryCents?: number;
      salaryType?: 'MONTHLY' | 'DAILY';
      dailySalaryCents?: number;
      bankAccount?: string;
      pinCode?: string;
      patternCode?: string;
    };

    const aadharClean = (body.aadharNumber || '').replace(/\s+/g, '');
    if (!body.name?.trim() || !body.email?.trim()) {
      res.status(400).json({ error: 'Name and username/email are required' });
      return;
    }
    if (aadharClean && !/^\d{12}$/.test(aadharClean)) {
      res.status(400).json({ error: 'Aadhar number must be 12 digits if provided' });
      return;
    }

    const normalizedEmail = body.email.trim().toLowerCase();
    const exists = db.prepare('SELECT id FROM staff_users WHERE email = ?').get(normalizedEmail);
    if (exists) {
      res.status(409).json({ error: 'A staff user with this username/email already exists' });
      return;
    }

    const id = `stf_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const formattedAadhar = aadharClean ? aadharClean.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3') : '';

    const salaryType: 'MONTHLY' | 'DAILY' = body.salaryType === 'DAILY' ? 'DAILY' : 'MONTHLY';
    const dailySalaryCents = Math.max(0, Math.round(Number(body.dailySalaryCents || 0)));
    const baseSalaryCents = Math.max(
      0,
      Math.round(Number(body.baseSalaryCents || (salaryType === 'DAILY' ? dailySalaryCents * 30 : 0)))
    );

    db.prepare(
      `INSERT INTO staff_users (
        id, email, password_hash, name, role, phone, aadhar_number, address,
        emergency_contact, joining_date, base_salary_cents, salary_type, daily_salary_cents, bank_account, pin_code, pattern_code, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      normalizedEmail,
      hashPassword(body.password || 'Demo1234!'),
      body.name.trim(),
      body.role || 'WAITER',
      (body.phone || '').trim(),
      formattedAadhar,
      (body.address || '').trim(),
      (body.emergencyContact || '').trim(),
      body.joiningDate || now.slice(0, 10),
      baseSalaryCents,
      salaryType,
      dailySalaryCents,
      (body.bankAccount || '').trim(),
      (body.pinCode || '1234').trim(),
      (body.patternCode || '1-2-3-6').trim(),
      now
    );

    res.status(201).json({
      staff: {
        id,
        email: normalizedEmail,
        name: body.name.trim(),
        role: body.role || 'WAITER',
        phone: (body.phone || '').trim(),
        aadharNumber: formattedAadhar,
        address: (body.address || '').trim(),
        emergencyContact: (body.emergencyContact || '').trim(),
        joiningDate: body.joiningDate || now.slice(0, 10),
        baseSalaryCents,
        salaryType,
        dailySalaryCents,
        bankAccount: (body.bankAccount || '').trim(),
        isActive: true,
        createdAt: now,
      } satisfies StaffUser,
    });
  });

  router.patch('/staff/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Staff user not found' });
      return;
    }
    const body = req.body as Partial<StaffUser> & { password?: string };
    const nextEmail = body.email?.trim() ? body.email.trim().toLowerCase() : String(cur.email);
    const nextPasswordHash =
      body.password && body.password.trim().length > 0
        ? hashPassword(body.password.trim())
        : String(cur.password_hash);

    db.prepare(
      `UPDATE staff_users
       SET email = ?, password_hash = ?, name = ?, role = ?, phone = ?, aadhar_number = ?, address = ?, emergency_contact = ?,
           joining_date = ?, base_salary_cents = ?, salary_type = ?, daily_salary_cents = ?, bank_account = ?, is_active = ?, pin_code = ?, pattern_code = ?
       WHERE id = ?`
    ).run(
      nextEmail,
      nextPasswordHash,
      String(body.name?.trim() || cur.name),
      String(body.role ?? cur.role),
      String(body.phone?.trim() ?? cur.phone ?? ''),
      String(body.aadharNumber?.trim() ?? cur.aadhar_number ?? ''),
      String(body.address?.trim() ?? cur.address ?? ''),
      String(body.emergencyContact?.trim() ?? cur.emergency_contact ?? ''),
      String(body.joiningDate ?? cur.joining_date ?? ''),
      Number(body.baseSalaryCents ?? cur.base_salary_cents ?? 0),
      String(body.salaryType ?? cur.salary_type ?? 'MONTHLY'),
      Number(body.dailySalaryCents ?? cur.daily_salary_cents ?? 0),
      String(body.bankAccount?.trim() ?? cur.bank_account ?? ''),
      body.isActive === undefined ? Number(cur.is_active ?? 1) : body.isActive ? 1 : 0,
      String(body.pinCode?.trim() || cur.pin_code || '1234'),
      String(body.patternCode?.trim() || cur.pattern_code || '1-2-3-6'),
      id
    );

    const updated = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({
      staff: {
        id: String(updated.id),
        email: String(updated.email),
        name: String(updated.name),
        role: updated.role as StaffRole,
        phone: String(updated.phone || ''),
        aadharNumber: String(updated.aadhar_number || ''),
        address: String(updated.address || ''),
        emergencyContact: String(updated.emergency_contact || ''),
        joiningDate: String(updated.joining_date || ''),
        baseSalaryCents: Number(updated.base_salary_cents || 0),
        salaryType: updated.salary_type === 'DAILY' ? 'DAILY' : 'MONTHLY',
        dailySalaryCents: Number(updated.daily_salary_cents || 0),
        bankAccount: String(updated.bank_account || ''),
        isActive: Boolean(updated.is_active),
        pinCode: String(updated.pin_code || '1234'),
        patternCode: String(updated.pattern_code || '1-2-3-6'),
        createdAt: String(updated.created_at),
      } satisfies StaffUser,
    });
  });

  router.get('/staff-analytics', (req, res) => {
    const staffFilter = typeof req.query.staffId === 'string' ? req.query.staffId.trim() : '';
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const logRows = (
      staffFilter
        ? db
            .prepare(
              'SELECT * FROM staff_activity_logs WHERE staff_id = ? ORDER BY created_at DESC LIMIT 150'
            )
            .all(staffFilter)
        : db.prepare('SELECT * FROM staff_activity_logs ORDER BY created_at DESC LIMIT 150').all()
    ) as {
      id: string;
      staff_id: string;
      staff_name: string;
      staff_role: StaffRole;
      action: 'LOGIN' | 'LOGOUT' | 'MOBILE_UNLOCK' | 'ORDER_CREATED' | 'KOT_SENT' | 'PAYMENT_SETTLED';
      source: 'WEB' | 'MOBILE';
      details: string;
      created_at: string;
    }[];

    const staffRows = db
      .prepare('SELECT id, email, name, role, is_active FROM staff_users ORDER BY created_at ASC')
      .all() as { id: string; email: string; name: string; role: StaffRole; is_active: number }[];

    const orderRows = db
      .prepare('SELECT staff_id, status, total_cents, created_at FROM orders WHERE status != ?')
      .all('CANCELLED') as {
      staff_id: string | null;
      status: string;
      total_cents: number;
      created_at: string;
    }[];

    const allLogs = db
      .prepare('SELECT staff_id, action, created_at FROM staff_activity_logs ORDER BY created_at DESC')
      .all() as { staff_id: string; action: string; created_at: string }[];

    const metrics = staffRows.map((s) => {
      const myLogs = allLogs.filter((l) => l.staff_id === s.id);
      const latestLog = myLogs[0];
      const lastLogin = myLogs.find((l) => l.action === 'LOGIN' || l.action === 'MOBILE_UNLOCK');
      const lastLogout = myLogs.find((l) => l.action === 'LOGOUT');

      const myOrders = orderRows.filter((o) => o.staff_id === s.id);
      const myOrdersToday = myOrders.filter((o) => o.created_at.startsWith(todayPrefix));
      const paidOrders = myOrders.filter((o) => o.status === 'PAID');
      const paidToday = myOrdersToday.filter((o) => o.status === 'PAID');

      const revenueTodayCents = paidToday.reduce((sum, o) => sum + o.total_cents, 0);
      const revenueTotalCents = paidOrders.reduce((sum, o) => sum + o.total_cents, 0);
      const avgOrderValueCents =
        paidOrders.length > 0 ? Math.round(revenueTotalCents / paidOrders.length) : 0;

      const isOnline = Boolean(
        latestLog && (latestLog.action === 'LOGIN' || latestLog.action === 'MOBILE_UNLOCK')
      );
      const efficiencyScore = Math.min(
        100,
        (isOnline ? 20 : 0) + myOrdersToday.length * 15 + paidToday.length * 10
      );

      return {
        staffId: s.id,
        name: s.name,
        username: s.email,
        role: s.role,
        isActive: Boolean(s.is_active),
        isOnline,
        lastLoginAt: lastLogin?.created_at || null,
        lastLogoutAt: lastLogout?.created_at || null,
        ordersToday: myOrdersToday.length,
        customersToday: myOrdersToday.length,
        revenueTodayCents,
        ordersTotal: myOrders.length,
        revenueTotalCents,
        avgOrderValueCents,
        efficiencyScore,
      };
    });

    res.json({
      logs: logRows.map((l) => ({
        id: l.id,
        staffId: l.staff_id,
        staffName: l.staff_name,
        staffRole: l.staff_role,
        action: l.action,
        source: l.source,
        details: l.details,
        createdAt: l.created_at,
      })),
      metrics,
    });
  });

  router.delete('/staff/:id', (req, res) => {
    const id = String(req.params.id);
    db.prepare('UPDATE orders SET staff_id = NULL WHERE staff_id = ?').run(id);
    const del = db.prepare('DELETE FROM staff_users WHERE id = ?').run(id);
    res.json({ deleted: del.changes > 0 });
  });

  router.get('/payroll', (req, res) => {
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const where = month ? 'WHERE p.pay_month = ?' : '';
    const params = month ? [month] : [];
    const rows = db
      .prepare(
        `SELECT p.*, s.name as staff_name, s.role as staff_role, s.aadhar_number
         FROM staff_payroll p
         JOIN staff_users s ON s.id = p.staff_id
         ${where}
         ORDER BY p.created_at DESC`
      )
      .all(...params) as {
      id: string;
      staff_id: string;
      staff_name: string;
      staff_role: StaffRole;
      aadhar_number: string;
      pay_month: string;
      days_worked: number;
      base_salary_cents: number;
      bonus_cents: number;
      deductions_cents: number;
      net_pay_cents: number;
      payment_mode: 'BANK' | 'UPI' | 'CASH';
      status: 'PENDING' | 'PAID';
      paid_at: string | null;
      notes: string;
      created_at: string;
    }[];

    const payroll: StaffPayrollRecord[] = rows.map((r) => ({
      id: r.id,
      staffId: r.staff_id,
      staffName: r.staff_name,
      staffRole: r.staff_role,
      aadharNumber: r.aadhar_number || '',
      payMonth: r.pay_month,
      daysWorked: r.days_worked,
      baseSalaryCents: r.base_salary_cents,
      bonusCents: r.bonus_cents,
      deductionsCents: r.deductions_cents,
      netPayCents: r.net_pay_cents,
      paymentMode: r.payment_mode,
      status: r.status,
      paidAt: r.paid_at,
      notes: r.notes || '',
      createdAt: r.created_at,
    }));

    res.json({ payroll });
  });

  router.post('/payroll', (req, res) => {
    const body = req.body as {
      staffId?: string;
      payMonth?: string;
      fromDate?: string;
      toDate?: string;
      attendanceOnly?: boolean;
      daysWorked?: number;
      bonusCents?: number;
      deductionsCents?: number;
      paymentMode?: 'BANK' | 'UPI' | 'CASH';
      notes?: string;
    };

    if (!body.staffId || !body.payMonth?.trim()) {
      res.status(400).json({ error: 'staffId and payMonth (YYYY-MM) are required' });
      return;
    }

    const payMonth = body.payMonth.trim();
    const [yrStr, moStr] = payMonth.split('-');
    const yr = Number(yrStr || new Date().getFullYear());
    const mo = Number(moStr || new Date().getMonth() + 1);
    const daysInMonth = new Date(yr, mo, 0).getDate() || 30;
    const fromDate = body.fromDate?.trim() || `${payMonth}-01`;
    const toDate = body.toDate?.trim() || `${payMonth}-${String(daysInMonth).padStart(2, '0')}`;
    const useAttendance = body.attendanceOnly ?? (body.staffId === '__ALL__' || Boolean(body.fromDate || body.toDate));

    type StaffPayRow = {
      id: string;
      name: string;
      role: StaffRole;
      aadhar_number: string;
      base_salary_cents: number;
      salary_type?: 'MONTHLY' | 'DAILY';
      daily_salary_cents?: number;
    };

    const targets: StaffPayRow[] =
      body.staffId === '__ALL__'
        ? (db
            .prepare(
              'SELECT id, name, role, aadhar_number, base_salary_cents, salary_type, daily_salary_cents FROM staff_users WHERE is_active = 1 ORDER BY name ASC'
            )
            .all() as StaffPayRow[])
        : (() => {
            const one = db
              .prepare(
                'SELECT id, name, role, aadhar_number, base_salary_cents, salary_type, daily_salary_cents FROM staff_users WHERE id = ?'
              )
              .get(body.staffId) as StaffPayRow | undefined;
            return one ? [one] : [];
          })();

    if (targets.length === 0) {
      res.status(404).json({ error: 'Staff user not found' });
      return;
    }

    const bonusCents = Math.max(0, Math.round(Number(body.bonusCents || 0)));
    const deductionsCents = Math.max(0, Math.round(Number(body.deductionsCents || 0)));
    const now = new Date().toISOString();
    const created: StaffPayrollRecord[] = [];
    const skippedZeroPresent: string[] = [];

    for (const staff of targets) {
      let daysWorked = Math.max(0, Math.min(31, Math.round(Number(body.daysWorked ?? daysInMonth))));
      if (useAttendance) {
        const att = db
          .prepare(
            `SELECT COUNT(DISTINCT work_date) as cnt
             FROM staff_attendance
             WHERE staff_id = ? AND work_date >= ? AND work_date <= ?`
          )
          .get(staff.id, fromDate, toDate) as { cnt: number };
        daysWorked = Number(att?.cnt || 0);
        if (daysWorked <= 0) {
          skippedZeroPresent.push(staff.name);
          continue;
        }
      }

      const proRatedBase =
        staff.salary_type === 'DAILY' || (Number(staff.daily_salary_cents || 0) > 0 && staff.base_salary_cents === 0)
          ? Math.round(Number(staff.daily_salary_cents || 0) * daysWorked)
          : Math.round((staff.base_salary_cents * daysWorked) / daysInMonth);
      const netPayCents = Math.max(0, proRatedBase + bonusCents - deductionsCents);
      const id = `payr_${crypto.randomUUID().slice(0, 8)}`;
      const noteText =
        (body.notes || '').trim() ||
        (useAttendance ? `Attendance ${fromDate} to ${toDate} (${daysWorked}/${daysInMonth}d)` : '');

      db.prepare(
        `INSERT INTO staff_payroll (
          id, staff_id, pay_month, days_worked, base_salary_cents, bonus_cents,
          deductions_cents, net_pay_cents, payment_mode, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
      ).run(
        id,
        staff.id,
        payMonth,
        daysWorked,
        proRatedBase,
        bonusCents,
        deductionsCents,
        netPayCents,
        body.paymentMode || 'UPI',
        noteText,
        now
      );

      created.push({
        id,
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        aadharNumber: staff.aadhar_number || '',
        payMonth,
        daysWorked,
        baseSalaryCents: proRatedBase,
        bonusCents,
        deductionsCents,
        netPayCents,
        paymentMode: body.paymentMode || 'UPI',
        status: 'PENDING',
        paidAt: null,
        notes: noteText,
        createdAt: now,
      });
    }

    if (created.length === 0 && body.staffId !== '__ALL__') {
      res.status(400).json({
        error: `${targets[0].name} has 0 present days between ${fromDate} and ${toDate}. Punch in attendance first or uncheck attendance-only.`,
      });
      return;
    }

    res.status(201).json({
      record: created[0],
      records: created,
      generatedCount: created.length,
      skippedZeroPresent,
    });
  });

  router.patch('/payroll/:id/pay', (req, res) => {
    const id = String(req.params.id);
    const now = new Date().toISOString();
    const upd = db
      .prepare("UPDATE staff_payroll SET status = 'PAID', paid_at = ? WHERE id = ?")
      .run(now, id);
    if (upd.changes === 0) {
      res.status(404).json({ error: 'Payroll record not found' });
      return;
    }

    const r = db
      .prepare(
        `SELECT p.*, s.name as staff_name, s.role as staff_role, s.aadhar_number
         FROM staff_payroll p JOIN staff_users s ON s.id = p.staff_id WHERE p.id = ?`
      )
      .get(id) as Record<string, unknown>;

    res.json({
      record: {
        id: String(r.id),
        staffId: String(r.staff_id),
        staffName: String(r.staff_name),
        staffRole: r.staff_role as StaffRole,
        aadharNumber: String(r.aadhar_number || ''),
        payMonth: String(r.pay_month),
        daysWorked: Number(r.days_worked),
        baseSalaryCents: Number(r.base_salary_cents),
        bonusCents: Number(r.bonus_cents),
        deductionsCents: Number(r.deductions_cents),
        netPayCents: Number(r.net_pay_cents),
        paymentMode: r.payment_mode as 'BANK' | 'UPI' | 'CASH',
        status: r.status as 'PENDING' | 'PAID',
        paidAt: r.paid_at ? String(r.paid_at) : null,
        notes: String(r.notes || ''),
        createdAt: String(r.created_at),
      } satisfies StaffPayrollRecord,
    });
  });

  router.get('/staff-advances', (req, res) => {
    const staffId = typeof req.query.staffId === 'string' ? req.query.staffId.trim() : '';
    const where = staffId ? 'WHERE a.staff_id = ?' : '';
    const params = staffId ? [staffId] : [];
    const rows = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_advances a
         JOIN staff_users s ON s.id = a.staff_id
         ${where}
         ORDER BY a.given_at DESC, a.created_at DESC`
      )
      .all(...params) as Array<{
      id: string;
      staff_id: string;
      staff_name: string;
      staff_role: StaffRole;
      amount_cents: number;
      payment_mode: 'BANK' | 'UPI' | 'CASH';
      notes: string;
      given_at: string;
      created_at: string;
    }>;

    const advances: StaffAdvanceRecord[] = rows.map((r) => ({
      id: r.id,
      staffId: r.staff_id,
      staffName: r.staff_name,
      staffRole: r.staff_role,
      amountCents: r.amount_cents,
      paymentMode: r.payment_mode,
      notes: r.notes || '',
      givenAt: r.given_at,
      createdAt: r.created_at,
    }));
    res.json({ advances });
  });

  router.post('/staff-advances', (req, res) => {
    const body = req.body as {
      staffId?: string;
      amountCents?: number;
      paymentMode?: 'BANK' | 'UPI' | 'CASH';
      notes?: string;
      givenAt?: string;
    };
    if (!body.staffId || !body.amountCents || Number(body.amountCents) <= 0) {
      res.status(400).json({ error: 'staffId and positive amountCents are required' });
      return;
    }
    const staff = db
      .prepare('SELECT id, name, role FROM staff_users WHERE id = ?')
      .get(body.staffId) as { id: string; name: string; role: StaffRole } | undefined;
    if (!staff) {
      res.status(404).json({ error: 'Staff user not found' });
      return;
    }
    const id = `adv_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const givenAt = body.givenAt?.trim() || now.slice(0, 10);
    const amountCents = Math.round(Number(body.amountCents));
    const paymentMode = body.paymentMode || 'CASH';
    const notes = (body.notes || '').trim();

    db.prepare(
      `INSERT INTO staff_advances (id, staff_id, amount_cents, payment_mode, notes, given_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, staff.id, amountCents, paymentMode, notes, givenAt, now);

    res.status(201).json({
      advance: {
        id,
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        amountCents,
        paymentMode,
        notes,
        givenAt,
        createdAt: now,
      } satisfies StaffAdvanceRecord,
    });
  });

  router.delete('/staff-advances/:id', (req, res) => {
    db.prepare('DELETE FROM staff_advances WHERE id = ?').run(String(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/staff-account-summary', (_req, res) => {
    const staffRows = db
      .prepare(
        `SELECT id, name, role, base_salary_cents, salary_type, daily_salary_cents
         FROM staff_users ORDER BY name ASC`
      )
      .all() as Array<{
      id: string;
      name: string;
      role: StaffRole;
      base_salary_cents: number;
      salary_type?: 'MONTHLY' | 'DAILY';
      daily_salary_cents?: number;
    }>;

    const payrollAgg = db
      .prepare(
        `SELECT staff_id,
                COALESCE(SUM(net_pay_cents), 0) as total_earned,
                COALESCE(SUM(CASE WHEN status = 'PAID' THEN net_pay_cents ELSE 0 END), 0) as total_paid,
                COALESCE(SUM(CASE WHEN status != 'PAID' THEN net_pay_cents ELSE 0 END), 0) as total_pending
         FROM staff_payroll GROUP BY staff_id`
      )
      .all() as Array<{ staff_id: string; total_earned: number; total_paid: number; total_pending: number }>;

    const advanceAgg = db
      .prepare('SELECT staff_id, COALESCE(SUM(amount_cents), 0) as total_adv FROM staff_advances GROUP BY staff_id')
      .all() as Array<{ staff_id: string; total_adv: number }>;

    const payMap = new Map(payrollAgg.map((r) => [r.staff_id, r]));
    const advMap = new Map(advanceAgg.map((r) => [r.staff_id, Number(r.total_adv || 0)]));

    const summaries: StaffAccountSummary[] = staffRows.map((s) => {
      const p = payMap.get(s.id);
      const totalEarnedCents = Number(p?.total_earned || 0);
      const totalPaidCents = Number(p?.total_paid || 0);
      const pendingPayCents = Number(p?.total_pending || 0);
      const totalAdvanceCents = advMap.get(s.id) || 0;
      const netBalanceDueCents = Math.max(0, pendingPayCents - totalAdvanceCents);
      return {
        staffId: s.id,
        staffName: s.name,
        staffRole: s.role,
        salaryType: s.salary_type === 'DAILY' ? 'DAILY' : 'MONTHLY',
        baseSalaryCents: Number(s.base_salary_cents || 0),
        dailySalaryCents: Number(s.daily_salary_cents || 0),
        totalEarnedCents,
        totalAdvanceCents,
        totalPaidCents,
        pendingPayCents,
        netBalanceDueCents,
      };
    });

    res.json({ summaries });
  });

  router.get('/attendance', (req, res) => {
    const date =
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : new Date().toISOString().slice(0, 10);
    const monthPrefix = date.slice(0, 7);

    const rows = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a
         JOIN staff_users s ON s.id = a.staff_id
         WHERE a.work_date = ?
         ORDER BY a.punch_in_at DESC`
      )
      .all(date) as Array<{
      id: string;
      staff_id: string;
      staff_name: string;
      staff_role: StaffRole;
      work_date: string;
      punch_in_at: string;
      punch_out_at: string | null;
      marked_by_admin: number;
      notes: string;
      created_at: string;
    }>;

    const records: StaffAttendanceRecord[] = rows.map((r) => ({
      id: r.id,
      staffId: r.staff_id,
      staffName: r.staff_name,
      staffRole: r.staff_role,
      workDate: r.work_date,
      punchInAt: r.punch_in_at,
      punchOutAt: r.punch_out_at,
      markedByAdmin: Boolean(r.marked_by_admin),
      notes: r.notes || '',
      createdAt: r.created_at,
    }));

    const allStaff = db
      .prepare('SELECT id, name, role FROM staff_users WHERE is_active = 1 ORDER BY name ASC')
      .all() as Array<{ id: string; name: string; role: StaffRole }>;

    const openShifts = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a
         JOIN staff_users s ON s.id = a.staff_id
         WHERE a.punch_out_at IS NULL`
      )
      .all() as typeof rows;
    const openMap = new Map(openShifts.map((r) => [r.staff_id, r]));

    const monthDaysRows = db
      .prepare(
        `SELECT staff_id, COUNT(DISTINCT work_date) as days_cnt
         FROM staff_attendance
         WHERE substr(work_date, 1, 7) = ?
         GROUP BY staff_id`
      )
      .all(monthPrefix) as Array<{ staff_id: string; days_cnt: number }>;
    const daysMap = new Map(monthDaysRows.map((r) => [r.staff_id, Number(r.days_cnt || 0)]));

    const staffStatuses = allStaff.map((s) => {
      const active = openMap.get(s.id);
      return {
        staffId: s.id,
        staffName: s.name,
        staffRole: s.role,
        isPunchedIn: Boolean(active),
        activeShift: active
          ? {
              id: active.id,
              staffId: active.staff_id,
              staffName: active.staff_name,
              staffRole: active.staff_role,
              workDate: active.work_date,
              punchInAt: active.punch_in_at,
              punchOutAt: active.punch_out_at,
              markedByAdmin: Boolean(active.marked_by_admin),
              notes: active.notes || '',
              createdAt: active.created_at,
            }
          : null,
        monthDaysWorked: daysMap.get(s.id) || 0,
      };
    });

    res.json({ date, records, staffStatuses });
  });

  router.post('/attendance/manual', (req, res) => {
    const body = req.body as { staffId?: string; action?: 'IN' | 'OUT'; notes?: string };
    if (!body.staffId || (body.action !== 'IN' && body.action !== 'OUT')) {
      res.status(400).json({ error: 'staffId and action (IN or OUT) are required' });
      return;
    }
    const staff = db
      .prepare('SELECT id, name, role FROM staff_users WHERE id = ?')
      .get(body.staffId) as { id: string; name: string; role: StaffRole } | undefined;
    if (!staff) {
      res.status(404).json({ error: 'Staff user not found' });
      return;
    }

    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const notes = (body.notes || 'Marked by Admin').trim();

    if (body.action === 'IN') {
      const existing = db
        .prepare('SELECT id FROM staff_attendance WHERE staff_id = ? AND punch_out_at IS NULL LIMIT 1')
        .get(staff.id) as { id: string } | undefined;
      const id = existing?.id || `att_${crypto.randomUUID().slice(0, 8)}`;
      if (!existing) {
        db.prepare(
          `INSERT INTO staff_attendance (id, staff_id, work_date, punch_in_at, punch_out_at, marked_by_admin, notes, created_at)
           VALUES (?, ?, ?, ?, NULL, 1, ?, ?)`
        ).run(id, staff.id, today, now, notes, now);
      }
      const row = db
        .prepare(
          `SELECT a.*, s.name as staff_name, s.role as staff_role
           FROM staff_attendance a JOIN staff_users s ON s.id = a.staff_id WHERE a.id = ?`
        )
        .get(id) as Record<string, unknown>;
      res.status(201).json({
        record: {
          id: String(row.id),
          staffId: String(row.staff_id),
          staffName: String(row.staff_name),
          staffRole: row.staff_role as StaffRole,
          workDate: String(row.work_date),
          punchInAt: String(row.punch_in_at),
          punchOutAt: row.punch_out_at ? String(row.punch_out_at) : null,
          markedByAdmin: Boolean(row.marked_by_admin),
          notes: String(row.notes || ''),
          createdAt: String(row.created_at),
        } satisfies StaffAttendanceRecord,
      });
      return;
    }

    const active = db
      .prepare('SELECT id FROM staff_attendance WHERE staff_id = ? AND punch_out_at IS NULL ORDER BY punch_in_at DESC LIMIT 1')
      .get(staff.id) as { id: string } | undefined;
    if (!active) {
      res.status(400).json({ error: `${staff.name} is not currently punched in` });
      return;
    }
    db.prepare('UPDATE staff_attendance SET punch_out_at = ?, marked_by_admin = 1 WHERE id = ?').run(now, active.id);
    const row = db
      .prepare(
        `SELECT a.*, s.name as staff_name, s.role as staff_role
         FROM staff_attendance a JOIN staff_users s ON s.id = a.staff_id WHERE a.id = ?`
      )
      .get(active.id) as Record<string, unknown>;
    res.json({
      record: {
        id: String(row.id),
        staffId: String(row.staff_id),
        staffName: String(row.staff_name),
        staffRole: row.staff_role as StaffRole,
        workDate: String(row.work_date),
        punchInAt: String(row.punch_in_at),
        punchOutAt: row.punch_out_at ? String(row.punch_out_at) : null,
        markedByAdmin: Boolean(row.marked_by_admin),
        notes: String(row.notes || ''),
        createdAt: String(row.created_at),
      } satisfies StaffAttendanceRecord,
    });
  });

  router.post('/menu/bulk', (req, res) => {
    const { items } = req.body as {
      items?: Array<{
        name?: string;
        nameTa?: string;
        categoryName?: string;
        priceRupees?: number;
        taxPercent?: number;
        isVeg?: boolean;
        description?: string;
      }>;
    };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'items array is required' });
      return;
    }

    let createdCount = 0;
    let updatedCount = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const raw of items) {
        const cleanName = (raw.name || '').trim();
        if (!cleanName) continue;
        const catName = (raw.categoryName || 'General').trim();
        let cat = db
          .prepare('SELECT id FROM menu_categories WHERE LOWER(name) = LOWER(?)')
          .get(catName) as { id: string } | undefined;
        if (!cat) {
          const catId = `mcat_${crypto.randomUUID().slice(0, 8)}`;
          const slug = `${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${catId.slice(-4)}`;
          db.prepare('INSERT INTO menu_categories (id, name, slug, sort_order) VALUES (?, ?, ?, 99)').run(
            catId,
            catName,
            slug
          );
          cat = { id: catId };
        }

        const priceCents = Math.max(0, Math.round(Number(raw.priceRupees || 0) * 100));
        const taxRateBps = Math.max(0, Math.round(Number(raw.taxPercent ?? 5) * 100));
        const isVeg = raw.isVeg === false ? 0 : 1;
        const cleanTa = (raw.nameTa || '').trim();
        const cleanDesc = (raw.description || '').trim();

        const existing = db
          .prepare('SELECT id FROM menu_items WHERE LOWER(name) = LOWER(?)')
          .get(cleanName) as { id: string } | undefined;

        if (existing) {
          db.prepare(
            `UPDATE menu_items
             SET category_id = ?, price_cents = ?, tax_rate_bps = ?, is_veg = ?,
                 name_ta = COALESCE(NULLIF(?, ''), name_ta),
                 description = COALESCE(NULLIF(?, ''), description)
             WHERE id = ?`
          ).run(cat.id, priceCents, taxRateBps, isVeg, cleanTa, cleanDesc, existing.id);
          updatedCount += 1;
        } else {
          db.prepare(
            `INSERT INTO menu_items (id, category_id, name, name_ta, description, image_url, price_cents, tax_rate_bps, is_veg, is_available, modifiers_json)
             VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, 1, '[]')`
          ).run(`mi_${crypto.randomUUID().slice(0, 8)}`, cat.id, cleanName, cleanTa, cleanDesc, priceCents, taxRateBps, isVeg);
          createdCount += 1;
        }
      }
      db.exec('COMMIT');
      res.status(201).json({ createdCount, updatedCount });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk menu upload failed' });
    }
  });

  router.post('/staff/bulk', (req, res) => {
    const { users } = req.body as {
      users?: Array<{
        name?: string;
        email?: string;
        role?: StaffRole;
        password?: string;
        phone?: string;
        aadharNumber?: string;
        address?: string;
        baseSalaryRupees?: number;
        bankAccount?: string;
        pinCode?: string;
      }>;
    };
    if (!Array.isArray(users) || users.length === 0) {
      res.status(400).json({ error: 'users array is required' });
      return;
    }

    let createdCount = 0;
    let skippedCount = 0;
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const u of users) {
        const cleanName = (u.name || '').trim();
        const cleanEmail = (u.email || '').trim().toLowerCase();
        if (!cleanName || !cleanEmail) {
          skippedCount += 1;
          continue;
        }
        const exists = db.prepare('SELECT id FROM staff_users WHERE LOWER(email) = LOWER(?)').get(cleanEmail);
        if (exists) {
          skippedCount += 1;
          continue;
        }
        const validRole: StaffRole =
          u.role === 'MANAGER' || u.role === 'CASHIER' || u.role === 'CHEF' ? u.role : 'WAITER';
        const cleanAadhar = (u.aadharNumber || '').replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ');
        const salaryCents = Math.max(0, Math.round(Number(u.baseSalaryRupees || 0) * 100));
        const pin = (u.pinCode || '1234').replace(/\D/g, '').slice(0, 6) || '1234';

        db.prepare(
          `INSERT INTO staff_users (id, email, password_hash, name, role, phone, aadhar_number, address, base_salary_cents, bank_account, pin_code, pattern_code, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1-2-3-6', 1, ?)`
        ).run(
          `stf_${crypto.randomUUID().slice(0, 8)}`,
          cleanEmail,
          hashPassword(u.password || 'Demo1234!'),
          cleanName,
          validRole,
          (u.phone || '').trim(),
          cleanAadhar,
          (u.address || '').trim(),
          salaryCents,
          (u.bankAccount || '').trim(),
          pin,
          now
        );
        createdCount += 1;
      }
      db.exec('COMMIT');
      res.status(201).json({ createdCount, skippedCount });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk staff upload failed' });
    }
  });

  // ==================== TV DISPLAY DEVICES & 2K/4K/8K ADS ====================
  router.get('/tv/playlist', (req, res) => {
    const ipFilter = typeof req.query.ip === 'string' ? req.query.ip.trim() : '';
    const devices = db
      .prepare('SELECT * FROM tv_devices ORDER BY created_at DESC')
      .all() as Array<{
      id: string;
      name: string;
      ip_address: string;
      resolution: TvResolution;
      slide_interval_sec: number;
      is_active: number;
      created_at: string;
    }>;

    const matchedDevice = ipFilter ? devices.find((d) => d.ip_address === ipFilter) : undefined;
    const ads = db
      .prepare('SELECT * FROM tv_ads ORDER BY created_at DESC')
      .all() as Array<{
      id: string;
      title: string;
      media_type: TvMediaType;
      resolution: TvResolution;
      media_url: string;
      prompt: string;
      source: 'UPLOAD' | 'GEMINI_AI';
      duration_sec: number;
      device_id: string | null;
      is_active: number;
      created_at: string;
    }>;

    const filteredAds = matchedDevice
      ? ads.filter((a) => !a.device_id || a.device_id === matchedDevice.id)
      : ads;

    res.json({
      devices: devices.map((d) => ({
        id: d.id,
        name: d.name,
        ipAddress: d.ip_address,
        resolution: d.resolution,
        slideIntervalSec: d.slide_interval_sec,
        isActive: Boolean(d.is_active),
        createdAt: d.created_at,
      } satisfies TvDevice)),
      ads: filteredAds.map((a) => ({
        id: a.id,
        title: a.title,
        mediaType: a.media_type,
        resolution: a.resolution,
        mediaUrl: a.media_url,
        prompt: a.prompt,
        source: a.source,
        durationSec: a.duration_sec,
        deviceId: a.device_id,
        isActive: Boolean(a.is_active),
        createdAt: a.created_at,
      } satisfies TvAdItem)),
    });
  });

  router.post('/tv/devices', (req, res) => {
    const { name, ipAddress, resolution, slideIntervalSec } = req.body as {
      name?: string;
      ipAddress?: string;
      resolution?: TvResolution;
      slideIntervalSec?: number;
    };
    if (!name?.trim() || !ipAddress?.trim()) {
      res.status(400).json({ error: 'Device name and IP address are required' });
      return;
    }
    const id = `tvd_${crypto.randomUUID().slice(0, 8)}`;
    const resVal: TvResolution = resolution === '2K' || resolution === '8K' ? resolution : '4K';
    const interval = Math.max(3, Math.round(Number(slideIntervalSec || 10)));
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO tv_devices (id, name, ip_address, resolution, slide_interval_sec, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(id, name.trim(), ipAddress.trim(), resVal, interval, now);
    res.status(201).json({
      device: {
        id,
        name: name.trim(),
        ipAddress: ipAddress.trim(),
        resolution: resVal,
        slideIntervalSec: interval,
        isActive: true,
        createdAt: now,
      } satisfies TvDevice,
    });
  });

  router.delete('/tv/devices/:id', (req, res) => {
    db.prepare('DELETE FROM tv_devices WHERE id = ?').run(String(req.params.id));
    res.json({ deleted: true });
  });

  router.post('/tv/ads', (req, res) => {
    const { title, mediaType, resolution, mediaUrl, durationSec, deviceId } = req.body as {
      title?: string;
      mediaType?: TvMediaType;
      resolution?: TvResolution;
      mediaUrl?: string;
      durationSec?: number;
      deviceId?: string | null;
    };
    if (!title?.trim() || !mediaUrl?.trim()) {
      res.status(400).json({ error: 'Ad title and mediaUrl are required' });
      return;
    }
    const id = `tvad_${crypto.randomUUID().slice(0, 8)}`;
    const mType: TvMediaType = mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE';
    const resVal: TvResolution = resolution === '2K' || resolution === '8K' ? resolution : '4K';
    const dur = Math.max(3, Math.round(Number(durationSec || 10)));
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO tv_ads (id, title, media_type, resolution, media_url, prompt, source, duration_sec, device_id, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, '', 'UPLOAD', ?, ?, 1, ?)`
    ).run(id, title.trim(), mType, resVal, mediaUrl.trim(), dur, deviceId || null, now);

    res.status(201).json({
      ad: {
        id,
        title: title.trim(),
        mediaType: mType,
        resolution: resVal,
        mediaUrl: mediaUrl.trim(),
        prompt: '',
        source: 'UPLOAD',
        durationSec: dur,
        deviceId: deviceId || null,
        isActive: true,
        createdAt: now,
      } satisfies TvAdItem,
    });
  });

  router.post('/tv/ads/ai-generate', async (req, res) => {
    const { prompt, mediaType, resolution, title, durationSec, deviceId } = req.body as {
      prompt?: string;
      mediaType?: TvMediaType;
      resolution?: TvResolution;
      title?: string;
      durationSec?: number;
      deviceId?: string | null;
    };
    if (!prompt?.trim()) {
      res.status(400).json({ error: 'Prompt is required for Gemini AI Ad generation' });
      return;
    }

    const mType: TvMediaType = mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE';
    const resVal: TvResolution = resolution === '2K' || resolution === '8K' ? resolution : '4K';
    const dims = resVal === '8K' ? { w: 7680, h: 4320 } : resVal === '2K' ? { w: 2560, h: 1440 } : { w: 3840, h: 2160 };
    const cleanPrompt = prompt.trim();
    const adTitle = (title || cleanPrompt.slice(0, 48)).trim();
    const dur = Math.max(5, Math.round(Number(durationSec || 12)));

    const bs = db.prepare('SELECT restaurant_name FROM bill_settings WHERE id = ?').get('default') as
      | { restaurant_name?: string }
      | undefined;
    const brand = bs?.restaurant_name || 'BistroPOS Restaurant';

    let headline = adTitle;
    let subline = cleanPrompt;
    let cta = 'ORDER NOW · FRESH & HOT';
    let sourceLabel = 'Gemini AI High-Res Studio';
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey) {
      try {
        const gemRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Create a punchy ${resVal} TV digital signage ad copy for "${brand}" based on: "${cleanPrompt}". Return ONLY JSON: {"headline": string (max 6 words), "subline": string (max 14 words), "cta": string (max 5 words)}.`,
                    },
                  ],
                },
              ],
            }),
          }
        );
        if (gemRes.ok) {
          const data = (await gemRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const txt = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const match = txt.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as { headline?: string; subline?: string; cta?: string };
            if (parsed.headline) headline = parsed.headline;
            if (parsed.subline) subline = parsed.subline;
            if (parsed.cta) cta = parsed.cta;
            sourceLabel = 'Gemini 2.5 Flash AI';
          }
        }
      } catch {
        // Use fallback copy
      }
    }

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const motionAnim =
      mType === 'VIDEO'
        ? `<animateTransform attributeName="transform" type="scale" values="1;1.06;1" dur="6s" repeatCount="indefinite" additive="sum"/>`
        : '';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#7c2d12"/>
    </linearGradient>
    <linearGradient id="badge" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <circle cx="${Math.round(dims.w * 0.85)}" cy="${Math.round(dims.h * 0.2)}" r="${Math.round(dims.h * 0.35)}" fill="#f59e0b" opacity="0.12">${motionAnim}</circle>
  <rect x="${Math.round(dims.w * 0.07)}" y="${Math.round(dims.h * 0.12)}" width="${Math.round(dims.w * 0.24)}" height="${Math.round(dims.h * 0.07)}" rx="40" fill="url(#badge)"/>
  <text x="${Math.round(dims.w * 0.19)}" y="${Math.round(dims.h * 0.168)}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${Math.round(dims.h * 0.032)}" font-weight="bold" text-anchor="middle">${esc(brand.toUpperCase())} · ${resVal} ${mType}</text>
  <text x="${Math.round(dims.w * 0.07)}" y="${Math.round(dims.h * 0.44)}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${Math.round(dims.h * 0.09)}" font-weight="900">${esc(headline)}</text>
  <text x="${Math.round(dims.w * 0.07)}" y="${Math.round(dims.h * 0.56)}" fill="#fde68a" font-family="Arial,sans-serif" font-size="${Math.round(dims.h * 0.042)}" font-weight="600">${esc(subline)}</text>
  <rect x="${Math.round(dims.w * 0.07)}" y="${Math.round(dims.h * 0.7)}" width="${Math.round(dims.w * 0.38)}" height="${Math.round(dims.h * 0.11)}" rx="30" fill="#16a34a"/>
  <text x="${Math.round(dims.w * 0.26)}" y="${Math.round(dims.h * 0.77)}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${Math.round(dims.h * 0.04)}" font-weight="900" text-anchor="middle">${esc(cta)}</text>
</svg>`;

    const mediaUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
    const id = `tvad_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO tv_ads (id, title, media_type, resolution, media_url, prompt, source, duration_sec, device_id, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'GEMINI_AI', ?, ?, 1, ?)`
    ).run(id, adTitle, mType, resVal, mediaUrl, cleanPrompt, dur, deviceId || null, now);

    res.status(201).json({
      source: sourceLabel,
      ad: {
        id,
        title: adTitle,
        mediaType: mType,
        resolution: resVal,
        mediaUrl,
        prompt: cleanPrompt,
        source: 'GEMINI_AI',
        durationSec: dur,
        deviceId: deviceId || null,
        isActive: true,
        createdAt: now,
      } satisfies TvAdItem,
    });
  });

  router.patch('/tv/ads/:id', (req, res) => {
    const id = String(req.params.id);
    const { isActive } = req.body as { isActive?: boolean };
    db.prepare('UPDATE tv_ads SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
    const row = db.prepare('SELECT * FROM tv_ads WHERE id = ?').get(id) as
      | {
          id: string;
          title: string;
          media_type: TvMediaType;
          resolution: TvResolution;
          media_url: string;
          prompt: string;
          source: 'UPLOAD' | 'GEMINI_AI';
          duration_sec: number;
          device_id: string | null;
          is_active: number;
          created_at: string;
        }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'TV Ad not found' });
      return;
    }
    res.json({
      ad: {
        id: row.id,
        title: row.title,
        mediaType: row.media_type,
        resolution: row.resolution,
        mediaUrl: row.media_url,
        prompt: row.prompt,
        source: row.source,
        durationSec: row.duration_sec,
        deviceId: row.device_id,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
      } satisfies TvAdItem,
    });
  });

  router.delete('/tv/ads/:id', (req, res) => {
    db.prepare('DELETE FROM tv_ads WHERE id = ?').run(String(req.params.id));
    res.json({ deleted: true });
  });

  // ==================== STAFF ID CARD TEMPLATES (10 SAMPLES + AI) ====================
  router.get('/id-cards/templates', (_req, res) => {
    const rows = db.prepare('SELECT * FROM id_card_templates ORDER BY rowid ASC').all() as Array<{
      id: string;
      name: string;
      bg_gradient: string;
      accent_color: string;
      text_color: string;
      badge_label: string;
      layout: 'VERTICAL' | 'HORIZONTAL';
      is_default: number;
    }>;
    res.json({
      templates: rows.map((r) => ({
        id: r.id,
        name: r.name,
        bgGradient: r.bg_gradient,
        accentColor: r.accent_color,
        textColor: r.text_color,
        badgeLabel: r.badge_label,
        layout: r.layout,
        isDefault: Boolean(r.is_default),
      } satisfies IdCardTemplate)),
    });
  });

  router.post('/id-cards/templates/:id/default', (req, res) => {
    const id = String(req.params.id);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE id_card_templates SET is_default = 0').run();
      db.prepare('UPDATE id_card_templates SET is_default = 1 WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to set default template' });
      return;
    }
    const rows = db.prepare('SELECT * FROM id_card_templates ORDER BY rowid ASC').all() as Array<{
      id: string;
      name: string;
      bg_gradient: string;
      accent_color: string;
      text_color: string;
      badge_label: string;
      layout: 'VERTICAL' | 'HORIZONTAL';
      is_default: number;
    }>;
    res.json({
      templates: rows.map((r) => ({
        id: r.id,
        name: r.name,
        bgGradient: r.bg_gradient,
        accentColor: r.accent_color,
        textColor: r.text_color,
        badgeLabel: r.badge_label,
        layout: r.layout,
        isDefault: Boolean(r.is_default),
      } satisfies IdCardTemplate)),
    });
  });

  router.post('/id-cards/templates/ai-generate', (req, res) => {
    const { prompt } = req.body as { prompt?: string };
    const clean = (prompt || 'Custom Restaurant VIP').trim();
    const id = `tpl_${crypto.randomUUID().slice(0, 8)}`;
    const tpl: IdCardTemplate = {
      id,
      name: `AI: ${clean.slice(0, 26)}`,
      bgGradient: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
      accentColor: '#fbbf24',
      textColor: '#ffffff',
      badgeLabel: clean.slice(0, 18).toUpperCase() || 'STAFF PASS',
      layout: 'VERTICAL',
      isDefault: false,
    };
    db.prepare(
      `INSERT INTO id_card_templates (id, name, bg_gradient, accent_color, text_color, badge_label, layout, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(tpl.id, tpl.name, tpl.bgGradient, tpl.accentColor, tpl.textColor, tpl.badgeLabel, tpl.layout);
    res.status(201).json({ template: tpl });
  });

  // ==================== VENDORS & PURCHASE / ADVANCE / BORROW / PAID LEDGER ====================
  function hydrateVendor(v: {
    id: string;
    name: string;
    contact_person: string;
    phone: string;
    alt_phone: string;
    email: string;
    address: string;
    gstin: string;
    category: string;
    payment_terms: string;
    upi_or_bank: string;
    notes: string;
    is_active: number;
    created_at: string;
  }): VendorRecord {
    const sums = db
      .prepare(
        `SELECT tx_type, COALESCE(SUM(amount_cents), 0) as total
         FROM vendor_transactions
         WHERE vendor_id = ?
         GROUP BY tx_type`
      )
      .all(v.id) as Array<{ tx_type: VendorTxType; total: number }>;
    const map = new Map(sums.map((s) => [s.tx_type, Number(s.total || 0)]));
    const totalPurchasedCents = map.get('PURCHASE') || 0;
    const totalPaidCents = map.get('PAYMENT') || 0;
    const totalAdvanceCents = map.get('ADVANCE') || 0;
    const totalBorrowedCents = map.get('BORROW') || 0;
    const netBalanceCents = totalPurchasedCents + totalBorrowedCents - totalPaidCents - totalAdvanceCents;

    return {
      id: v.id,
      name: v.name,
      contactPerson: v.contact_person || '',
      phone: v.phone || '',
      altPhone: v.alt_phone || '',
      email: v.email || '',
      address: v.address || '',
      gstin: v.gstin || '',
      category: v.category || 'General',
      paymentTerms: v.payment_terms || 'Cash / UPI',
      upiOrBank: v.upi_or_bank || '',
      notes: v.notes || '',
      isActive: Boolean(v.is_active),
      totalPurchasedCents,
      totalPaidCents,
      totalAdvanceCents,
      totalBorrowedCents,
      netBalanceCents,
      createdAt: v.created_at,
    };
  }

  router.get('/vendors', (_req, res) => {
    const rows = db.prepare('SELECT * FROM vendors ORDER BY name ASC').all() as Array<
      Parameters<typeof hydrateVendor>[0]
    >;
    res.json({ vendors: rows.map(hydrateVendor) });
  });

  router.post('/vendors', (req, res) => {
    const b = req.body as Partial<VendorRecord>;
    if (!b.name?.trim()) {
      res.status(400).json({ error: 'Vendor name is required' });
      return;
    }
    const id = `vnd_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO vendors (id, name, contact_person, phone, alt_phone, email, address, gstin, category, payment_terms, upi_or_bank, notes, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      b.name.trim(),
      (b.contactPerson || '').trim(),
      (b.phone || '').trim(),
      (b.altPhone || '').trim(),
      (b.email || '').trim(),
      (b.address || '').trim(),
      (b.gstin || '').trim(),
      (b.category || 'General').trim(),
      (b.paymentTerms || 'Cash / UPI').trim(),
      (b.upiOrBank || '').trim(),
      (b.notes || '').trim(),
      now
    );
    const created = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id) as Parameters<typeof hydrateVendor>[0];
    res.status(201).json({ vendor: hydrateVendor(created) });
  });

  router.patch('/vendors/:id', (req, res) => {
    const id = String(req.params.id);
    const cur = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id) as
      | Parameters<typeof hydrateVendor>[0]
      | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Vendor not found' });
      return;
    }
    const b = req.body as Partial<VendorRecord>;
    db.prepare(
      `UPDATE vendors
       SET name = ?, contact_person = ?, phone = ?, alt_phone = ?, email = ?, address = ?, gstin = ?,
           category = ?, payment_terms = ?, upi_or_bank = ?, notes = ?, is_active = ?
       WHERE id = ?`
    ).run(
      b.name !== undefined ? b.name.trim() : cur.name,
      b.contactPerson !== undefined ? b.contactPerson.trim() : cur.contact_person,
      b.phone !== undefined ? b.phone.trim() : cur.phone,
      b.altPhone !== undefined ? b.altPhone.trim() : cur.alt_phone,
      b.email !== undefined ? b.email.trim() : cur.email,
      b.address !== undefined ? b.address.trim() : cur.address,
      b.gstin !== undefined ? b.gstin.trim() : cur.gstin,
      b.category !== undefined ? b.category.trim() : cur.category,
      b.paymentTerms !== undefined ? b.paymentTerms.trim() : cur.payment_terms,
      b.upiOrBank !== undefined ? b.upiOrBank.trim() : cur.upi_or_bank,
      b.notes !== undefined ? b.notes.trim() : cur.notes,
      b.isActive !== undefined ? (b.isActive ? 1 : 0) : cur.is_active,
      id
    );
    const updated = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id) as Parameters<typeof hydrateVendor>[0];
    res.json({ vendor: hydrateVendor(updated) });
  });

  router.delete('/vendors/:id', (req, res) => {
    const id = String(req.params.id);
    const del = db.prepare('DELETE FROM vendors WHERE id = ?').run(id);
    res.json({ deleted: del.changes > 0 });
  });

  router.get('/vendors/:id/transactions', (req, res) => {
    const vendorId = String(req.params.id);
    const rows = db
      .prepare('SELECT * FROM vendor_transactions WHERE vendor_id = ? ORDER BY tx_date DESC, created_at DESC')
      .all(vendorId) as Array<{
      id: string;
      vendor_id: string;
      tx_type: VendorTxType;
      amount_cents: number;
      payment_method: PaymentMethod;
      reference: string;
      notes: string;
      tx_date: string;
      created_by: string;
      created_at: string;
    }>;
    res.json({
      transactions: rows.map((r) => ({
        id: r.id,
        vendorId: r.vendor_id,
        txType: r.tx_type,
        amountCents: r.amount_cents,
        paymentMethod: r.payment_method,
        reference: r.reference,
        notes: r.notes,
        txDate: r.tx_date,
        createdBy: r.created_by,
        createdAt: r.created_at,
      } satisfies VendorTransaction)),
    });
  });

  router.post('/vendors/:id/transactions', (req, res) => {
    const vendorId = String(req.params.id);
    const vendorRow = db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId) as
      | Parameters<typeof hydrateVendor>[0]
      | undefined;
    if (!vendorRow) {
      res.status(404).json({ error: 'Vendor not found' });
      return;
    }
    const { txType, amountCents, paymentMethod, reference, notes, txDate } = req.body as {
      txType?: VendorTxType;
      amountCents?: number;
      paymentMethod?: PaymentMethod;
      reference?: string;
      notes?: string;
      txDate?: string;
    };
    const validType: VendorTxType =
      txType === 'PAYMENT' || txType === 'ADVANCE' || txType === 'BORROW' ? txType : 'PURCHASE';
    const cents = Math.round(Number(amountCents || 0));
    if (!Number.isFinite(cents) || cents <= 0) {
      res.status(400).json({ error: 'Positive amountCents is required' });
      return;
    }
    const id = `vtx_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const cleanDate = (txDate || now.slice(0, 10)).slice(0, 10);
    const method: PaymentMethod =
      paymentMethod === 'UPI' || paymentMethod === 'CARD' || paymentMethod === 'ONLINE' ? paymentMethod : 'CASH';

    db.prepare(
      `INSERT INTO vendor_transactions (id, vendor_id, tx_type, amount_cents, payment_method, reference, notes, tx_date, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Admin', ?)`
    ).run(id, vendorId, validType, cents, method, (reference || '').trim(), (notes || '').trim(), cleanDate, now);

    res.status(201).json({
      transaction: {
        id,
        vendorId,
        txType: validType,
        amountCents: cents,
        paymentMethod: method,
        reference: (reference || '').trim(),
        notes: (notes || '').trim(),
        txDate: cleanDate,
        createdBy: 'Admin',
        createdAt: now,
      } satisfies VendorTransaction,
      vendor: hydrateVendor(vendorRow),
    });
  });

  router.use('/system', createSystemRouter(db));

  return router;
}
