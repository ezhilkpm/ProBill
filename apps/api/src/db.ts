import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';
import { isKgOrLitreUnit, isPacketUnit, normalizeQtyForStockUnit } from './utils/units.js';

export function initDatabase(dbPath: string = 'restaurant-billing.db'): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      aadhar_number TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      joining_date TEXT NOT NULL DEFAULT '',
      base_salary_cents INTEGER NOT NULL DEFAULT 0,
      bank_account TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_payroll (
      id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
      pay_month TEXT NOT NULL,
      days_worked INTEGER NOT NULL DEFAULT 30,
      base_salary_cents INTEGER NOT NULL,
      bonus_cents INTEGER NOT NULL DEFAULT 0,
      deductions_cents INTEGER NOT NULL DEFAULT 0,
      net_pay_cents INTEGER NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'UPI',
      status TEXT NOT NULL DEFAULT 'PENDING',
      paid_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_advances (
      id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      notes TEXT NOT NULL DEFAULT '',
      given_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_attendance (
      id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
      work_date TEXT NOT NULL,
      punch_in_at TEXT NOT NULL,
      punch_out_at TEXT,
      marked_by_admin INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_history (
      id TEXT PRIMARY KEY,
      vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL,
      vendor_name TEXT NOT NULL,
      ingredient_id TEXT REFERENCES ingredients(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'KG',
      amount_cents INTEGER NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      paid_cents INTEGER NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      purchase_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_devices (
      id TEXT PRIMARY KEY,
      device_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      app_version TEXT NOT NULL DEFAULT '1.0.0',
      version_code INTEGER NOT NULL DEFAULT 1,
      staff_name TEXT NOT NULL DEFAULT '',
      staff_role TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      last_error TEXT NOT NULL DEFAULT '',
      last_seen_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_error_logs (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'ERROR',
      message TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT '',
      app_version TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dining_tables (
      id TEXT PRIMARY KEY,
      table_number TEXT UNIQUE NOT NULL,
      zone TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS menu_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES menu_categories(id),
      name TEXT NOT NULL,
      name_ta TEXT NOT NULL DEFAULT '',
      kitchen_station TEXT NOT NULL DEFAULT 'Main Kitchen',
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      tax_rate_bps INTEGER NOT NULL DEFAULT 500,
      is_veg INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      modifiers_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS payment_options (
      id TEXT PRIMARY KEY,
      method TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      icon TEXT NOT NULL,
      hint TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      discount_type TEXT NOT NULL,
      value INTEGER NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bill_settings (
      id TEXT PRIMARY KEY,
      restaurant_name TEXT NOT NULL,
      invoice_title TEXT NOT NULL,
      address_line TEXT NOT NULL,
      gstin TEXT NOT NULL,
      footer_text TEXT NOT NULL,
      enable_bill_print INTEGER NOT NULL DEFAULT 1,
      enable_coupons INTEGER NOT NULL DEFAULT 1,
      enable_custom_discount INTEGER NOT NULL DEFAULT 1,
      service_charge_bps INTEGER NOT NULL DEFAULT 0,
      takeaway_packaging_cents INTEGER NOT NULL DEFAULT 0,
      default_tax_rate_bps INTEGER NOT NULL DEFAULT 500,
      print_language TEXT NOT NULL DEFAULT 'en'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      bill_number TEXT UNIQUE NOT NULL,
      token_number TEXT,
      table_id TEXT REFERENCES dining_tables(id),
      order_type TEXT NOT NULL,
      status TEXT NOT NULL,
      subtotal_cents INTEGER NOT NULL DEFAULT 0,
      tax_cents INTEGER NOT NULL DEFAULT 0,
      service_charge_cents INTEGER NOT NULL DEFAULT 0,
      packaging_charge_cents INTEGER NOT NULL DEFAULT 0,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      coupon_code TEXT,
      total_cents INTEGER NOT NULL DEFAULT 0,
      customer_name TEXT,
      customer_phone TEXT,
      customer_gstin TEXT,
      cancel_reason TEXT,
      staff_id TEXT REFERENCES staff_users(id),
      idempotency_key TEXT,
      created_at TEXT NOT NULL,
      kot_sent_at TEXT,
      preparing_at TEXT,
      served_at TEXT,
      billed_at TEXT,
      paid_at TEXT,
      delivered_at TEXT,
      UNIQUE(id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
      item_name TEXT NOT NULL,
      item_name_ta TEXT NOT NULL DEFAULT '',
      unit_price_cents INTEGER NOT NULL,
      tax_rate_bps INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      notes TEXT NOT NULL DEFAULT '',
      kot_sent INTEGER NOT NULL DEFAULT 0,
      kot_status TEXT NOT NULL DEFAULT 'NEW',
      preparing_at TEXT,
      served_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      reference TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      unit TEXT NOT NULL,
      current_qty REAL NOT NULL DEFAULT 0,
      min_stock_qty REAL NOT NULL DEFAULT 0,
      cost_per_unit_cents INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sub_dishes (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      unit_label TEXT NOT NULL DEFAULT '1 portion',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sub_dish_ingredients (
      id TEXT PRIMARY KEY,
      sub_dish_id TEXT NOT NULL REFERENCES sub_dishes(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      qty_per_portion REAL NOT NULL CHECK (qty_per_portion > 0),
      UNIQUE(sub_dish_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS menu_item_sub_dishes (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      sub_dish_id TEXT NOT NULL REFERENCES sub_dishes(id) ON DELETE CASCADE,
      qty_per_main REAL NOT NULL DEFAULT 1 CHECK (qty_per_main > 0),
      UNIQUE(menu_item_id, sub_dish_id)
    );

    CREATE TABLE IF NOT EXISTS pre_orders (
      id TEXT PRIMARY KEY,
      preorder_number TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      primary_phone TEXT NOT NULL,
      secondary_phone TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL,
      delivery_date TEXT NOT NULL,
      delivery_time TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'BOOKED',
      subtotal_cents INTEGER NOT NULL DEFAULT 0,
      tax_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL DEFAULT 0,
      advance_paid_cents INTEGER NOT NULL DEFAULT 0,
      advance_method TEXT NOT NULL DEFAULT 'CASH',
      balance_paid_cents INTEGER NOT NULL DEFAULT 0,
      balance_method TEXT NOT NULL DEFAULT '',
      pre_purchase_done INTEGER NOT NULL DEFAULT 0,
      prep_done INTEGER NOT NULL DEFAULT 0,
      delivered_at TEXT,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pre_order_items (
      id TEXT PRIMARY KEY,
      pre_order_id TEXT NOT NULL REFERENCES pre_orders(id) ON DELETE CASCADE,
      menu_item_id TEXT REFERENCES menu_items(id),
      item_name TEXT NOT NULL,
      unit_price_cents INTEGER NOT NULL DEFAULT 0,
      tax_rate_bps INTEGER NOT NULL DEFAULT 500,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      sub_dishes_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL,
      qty_delta REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_item_ingredients (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      qty_per_portion REAL NOT NULL CHECK (qty_per_portion > 0),
      UNIQUE(menu_item_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS daily_make_plan (
      id TEXT PRIMARY KEY,
      plan_date TEXT NOT NULL,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      target_portions INTEGER NOT NULL DEFAULT 0,
      UNIQUE(plan_date, menu_item_id)
    );

    CREATE TABLE IF NOT EXISTS staff_activity_logs (
      id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      staff_role TEXT NOT NULL,
      action TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'WEB',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kitchen_stations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      printer_name TEXT NOT NULL DEFAULT '',
      prep_target_minutes INTEGER NOT NULL DEFAULT 15,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS system_backups (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      trigger_type TEXT NOT NULL DEFAULT 'MANUAL',
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'READY',
      integrity_ok INTEGER NOT NULL DEFAULT 1,
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backup_settings (
      id TEXT PRIMARY KEY,
      auto_backup_enabled INTEGER NOT NULL DEFAULT 1,
      full_backup_interval_hours INTEGER NOT NULL DEFAULT 12,
      db_backup_interval_hours INTEGER NOT NULL DEFAULT 4,
      retention_count INTEGER NOT NULL DEFAULT 15,
      last_full_backup_at TEXT,
      last_db_backup_at TEXT
    );
    INSERT OR IGNORE INTO backup_settings (id, auto_backup_enabled, full_backup_interval_hours, db_backup_interval_hours, retention_count)
    VALUES ('default', 1, 12, 4, 15);

    CREATE TABLE IF NOT EXISTS print_jobs (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      order_id TEXT NOT NULL,
      printer_mode TEXT NOT NULL,
      printer_ip TEXT NOT NULL DEFAULT '',
      printer_port INTEGER NOT NULL DEFAULT 9100,
      printer_name TEXT NOT NULL DEFAULT '',
      payload_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING',
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS printer_profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'OS_BROWSER',
      ip TEXT NOT NULL DEFAULT '',
      port INTEGER NOT NULL DEFAULT 9100,
      os_printer_name TEXT NOT NULL DEFAULT '',
      paper_width_mm INTEGER NOT NULL DEFAULT 80,
      auto_cut INTEGER NOT NULL DEFAULT 1,
      cash_drawer INTEGER NOT NULL DEFAULT 0,
      assigned_roles_json TEXT NOT NULL DEFAULT '[]',
      assigned_user_ids_json TEXT NOT NULL DEFAULT '[]',
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_expenses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
      payment_method TEXT NOT NULL DEFAULT 'CASH',
      notes TEXT NOT NULL DEFAULT '',
      expense_date TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bill_counters (
      counter_key TEXT PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tv_devices (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      resolution TEXT NOT NULL DEFAULT '4K',
      slide_interval_sec INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tv_ads (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'IMAGE',
      resolution TEXT NOT NULL DEFAULT '4K',
      media_url TEXT NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'UPLOAD',
      duration_sec INTEGER NOT NULL DEFAULT 10,
      device_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS id_card_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      bg_gradient TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      text_color TEXT NOT NULL,
      badge_label TEXT NOT NULL DEFAULT 'AUTHORIZED STAFF',
      layout TEXT NOT NULL DEFAULT 'VERTICAL',
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contact_person TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      alt_phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      payment_terms TEXT NOT NULL DEFAULT 'Cash / UPI',
      upi_or_bank TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vendor_transactions (
      id TEXT PRIMARY KEY,
      vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      tx_type TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
      payment_method TEXT NOT NULL DEFAULT 'CASH',
      reference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      tx_date TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  // Safe migrations for existing DBs
  const migrations = [
    'ALTER TABLE dining_tables ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;',
    'ALTER TABLE bill_settings ADD COLUMN service_charge_bps INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE bill_settings ADD COLUMN takeaway_packaging_cents INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE orders ADD COLUMN service_charge_cents INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE orders ADD COLUMN packaging_charge_cents INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE orders ADD COLUMN customer_name TEXT;',
    'ALTER TABLE orders ADD COLUMN customer_phone TEXT;',
    'ALTER TABLE orders ADD COLUMN customer_gstin TEXT;',
    'ALTER TABLE orders ADD COLUMN cancel_reason TEXT;',
    'ALTER TABLE orders ADD COLUMN kot_sent_at TEXT;',
    'ALTER TABLE orders ADD COLUMN preparing_at TEXT;',
    'ALTER TABLE orders ADD COLUMN served_at TEXT;',
    'ALTER TABLE orders ADD COLUMN billed_at TEXT;',
    'ALTER TABLE orders ADD COLUMN upi_alert_at TEXT;',
    'ALTER TABLE bill_settings ADD COLUMN default_tax_rate_bps INTEGER NOT NULL DEFAULT 500;',
    "ALTER TABLE bill_settings ADD COLUMN print_language TEXT NOT NULL DEFAULT 'en';",
    "ALTER TABLE bill_settings ADD COLUMN upi_vpa TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN upi_merchant_name TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN upi_require_ref INTEGER NOT NULL DEFAULT 0;',
    "ALTER TABLE bill_settings ADD COLUMN card_terminal_mode TEXT NOT NULL DEFAULT 'STANDALONE';",
    'ALTER TABLE bill_settings ADD COLUMN card_require_ref INTEGER NOT NULL DEFAULT 0;',
    "ALTER TABLE bill_settings ADD COLUMN phone TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN stock_min_days INTEGER NOT NULL DEFAULT 1;',
    'ALTER TABLE bill_settings ADD COLUMN stock_max_days INTEGER NOT NULL DEFAULT 10;',
    "ALTER TABLE bill_settings ADD COLUMN map_location TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN web_logo_url TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN app_logo_url TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN background_logo_url TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN setup_completed INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE bill_settings ADD COLUMN enable_staff_alert_tone INTEGER NOT NULL DEFAULT 1;',
    'ALTER TABLE bill_settings ADD COLUMN enable_staff_vibration INTEGER NOT NULL DEFAULT 1;',
    "ALTER TABLE bill_settings ADD COLUMN service_mode TEXT NOT NULL DEFAULT 'WAITER_COLLECT';",
    "ALTER TABLE bill_settings ADD COLUMN printer_mode TEXT NOT NULL DEFAULT 'OS_BROWSER';",
    "ALTER TABLE bill_settings ADD COLUMN printer_ip TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN printer_port INTEGER NOT NULL DEFAULT 9100;',
    "ALTER TABLE bill_settings ADD COLUMN printer_name TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN printer_auto_cut INTEGER NOT NULL DEFAULT 1;',
    'ALTER TABLE bill_settings ADD COLUMN printer_cash_drawer INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE bill_settings ADD COLUMN printer_paper_width_mm INTEGER NOT NULL DEFAULT 80;',
    "ALTER TABLE kitchen_stations ADD COLUMN printer_ip TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE kitchen_stations ADD COLUMN printer_port INTEGER NOT NULL DEFAULT 9100;',
    "ALTER TABLE staff_users ADD COLUMN pin_code TEXT NOT NULL DEFAULT '1234';",
    "ALTER TABLE staff_users ADD COLUMN pattern_code TEXT NOT NULL DEFAULT '1-2-3-6';",
    "ALTER TABLE menu_items ADD COLUMN name_ta TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE order_items ADD COLUMN item_name_ta TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE orders ADD COLUMN token_number TEXT;',
    "ALTER TABLE staff_users ADD COLUMN phone TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE staff_users ADD COLUMN aadhar_number TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE staff_users ADD COLUMN address TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE staff_users ADD COLUMN emergency_contact TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE staff_users ADD COLUMN joining_date TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE staff_users ADD COLUMN base_salary_cents INTEGER NOT NULL DEFAULT 0;',
    "ALTER TABLE staff_users ADD COLUMN salary_type TEXT NOT NULL DEFAULT 'MONTHLY';",
    'ALTER TABLE staff_users ADD COLUMN daily_salary_cents INTEGER NOT NULL DEFAULT 0;',
    "ALTER TABLE staff_users ADD COLUMN bank_account TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE staff_users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;',
    "ALTER TABLE menu_items ADD COLUMN kitchen_station TEXT NOT NULL DEFAULT 'Main Kitchen';",
    'ALTER TABLE order_items ADD COLUMN preparing_at TEXT;',
    'ALTER TABLE order_items ADD COLUMN served_at TEXT;',
    'ALTER TABLE orders ADD COLUMN delivered_at TEXT;',
    "ALTER TABLE ingredients ADD COLUMN preferred_vendor_id TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE ingredients ADD COLUMN daily_usage_override REAL NOT NULL DEFAULT 0;',
    'ALTER TABLE orders ADD COLUMN guest_count INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE orders ADD COLUMN seat_allocations TEXT;',
    'ALTER TABLE sub_dishes ADD COLUMN default_price_cents INTEGER NOT NULL DEFAULT 0;',
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  seedDatabase(db);
  seedSubDishes(db);
  normalizeExistingRecipeUnits(db);

  // One-time replacement of legacy demo menu with Classic Hotel New Menu (only if no orders exist yet)
  const orderCount = (db.prepare('SELECT COUNT(*) as count FROM orders').get() as { count: number }).count;
  const hasLegacyMenu =
    orderCount === 0
      ? (db
          .prepare("SELECT id FROM menu_items WHERE name IN ('Paneer Tikka Platter', 'Warm Gulab Jamun with Ice Cream') LIMIT 1")
          .get() as { id: string } | undefined)
      : undefined;
  if (hasLegacyMenu) {
    db.exec('DELETE FROM menu_item_ingredients; DELETE FROM daily_make_plan; DELETE FROM menu_items; DELETE FROM menu_categories;');
    const insertCat = db.prepare('INSERT INTO menu_categories (id, name, slug, sort_order) VALUES (?, ?, ?, ?)');
    for (const c of CLASSIC_CATEGORIES) {
      insertCat.run(c.id, c.name, c.slug, c.sort);
    }
    const insertItem = db.prepare(
      `INSERT INTO menu_items (id, category_id, name, description, image_url, price_cents, tax_rate_bps, is_veg, is_available, modifiers_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    for (const m of CLASSIC_MENU) {
      insertItem.run(m.id, m.cat, m.name, m.desc, m.img, m.price, m.tax, m.veg, JSON.stringify(m.mods));
    }
  }

  seedStockAndRecipes(db);

  // Seed 10 Sample Staff ID Card Templates if empty
  const tplCount = (db.prepare('SELECT COUNT(*) as count FROM id_card_templates').get() as { count: number }).count;
  if (tplCount === 0) {
    const sampleTemplates = [
      ['tpl_1', '1. Classic Dark Navy', 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', '#f59e0b', '#ffffff', 'OFFICIAL STAFF', 'VERTICAL', 1],
      ['tpl_2', '2. Emerald Bistro', 'linear-gradient(135deg, #064e3b 0%, #047857 100%)', '#34d399', '#ffffff', 'HOSPITALITY TEAM', 'VERTICAL', 0],
      ['tpl_3', '3. Royal Gold Heritage', 'linear-gradient(135deg, #451a03 0%, #78350f 100%)', '#fbbf24', '#fef3c7', 'CLASSIC STAFF', 'VERTICAL', 0],
      ['tpl_4', '4. Minimalist Pearl', 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)', '#0f172a', '#0f172a', 'TEAM MEMBER', 'HORIZONTAL', 0],
      ['tpl_5', '5. Crimson Kitchen', 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%)', '#fde047', '#ffffff', 'CULINARY CREW', 'VERTICAL', 0],
      ['tpl_6', '6. Ocean Teal', 'linear-gradient(135deg, #134e4a 0%, #0f766e 100%)', '#5eead4', '#ffffff', 'SERVICE PARTNER', 'HORIZONTAL', 0],
      ['tpl_7', '7. Sunset Saffron', 'linear-gradient(135deg, #7c2d12 0%, #ea580c 100%)', '#ffedd5', '#ffffff', 'FLOOR STAFF', 'VERTICAL', 0],
      ['tpl_8', '8. Corporate Slate', 'linear-gradient(135deg, #1e293b 0%, #334155 100%)', '#38bdf8', '#f8fafc', 'VERIFIED ID', 'HORIZONTAL', 0],
      ['tpl_9', '9. Royal Purple', 'linear-gradient(135deg, #3b0764 0%, #6b21a8 100%)', '#e879f9', '#ffffff', 'VIP SERVICE', 'VERTICAL', 0],
      ['tpl_10', '10. Midnight Neon', 'linear-gradient(135deg, #09090b 0%, #18181b 100%)', '#22c55e', '#fafafa', 'BISTROPASS', 'HORIZONTAL', 0],
    ] as const;
    const insTpl = db.prepare(
      `INSERT INTO id_card_templates (id, name, bg_gradient, accent_color, text_color, badge_label, layout, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of sampleTemplates) {
      insTpl.run(...t);
    }
  }

  // Backfill staff profile details if empty
  const staffBackfill: Array<[string, string, string, string, string, number, string]> = [
    ['stf_mgr', '9876543210', '4512 8890 1234', 'Indiranagar, Bengaluru', '2025-06-01', 4500000, 'aarav@upi'],
    ['stf_waiter', '9876501122', '5623 7711 4321', 'Koramangala, Bengaluru', '2026-01-15', 1800000, 'maya@upi'],
    ['stf_cashier', '9876503344', '6734 6622 8765', 'HSR Layout, Bengaluru', '2026-02-01', 2200000, 'leo@upi'],
  ];
  const updStaff = db.prepare(
    `UPDATE staff_users
     SET phone = ?, aadhar_number = ?, address = ?, joining_date = ?, base_salary_cents = ?, bank_account = ?
     WHERE id = ? AND (aadhar_number IS NULL OR aadhar_number = '')`
  );
  for (const [id, phone, aadhar, addr, joinDate, sal, bank] of staffBackfill) {
    updStaff.run(phone, aadhar, addr, joinDate, sal, bank, id);
  }
  return db;
}

const CLASSIC_CATEGORIES = [
  { id: 'mcat_meals', name: 'Meals & Biryani', slug: 'meals', sort: 1 },
  { id: 'mcat_rice', name: 'Rice Varieties / Noodles', slug: 'rice-noodles', sort: 2 },
  { id: 'mcat_starters', name: 'Starters', slug: 'starters', sort: 3 },
  { id: 'mcat_gravy', name: 'Gravy Items', slug: 'gravy', sort: 4 },
];

const CLASSIC_MENU = [
  // Meals & Biryani
  { id: 'mi_1', cat: 'mcat_meals', name: 'Meals', desc: 'Classic South Indian full meals.', img: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600', price: 11000, tax: 500, veg: 1, mods: ['Extra Sambar', 'Extra Rasam'] },
  { id: 'mi_2', cat: 'mcat_meals', name: 'Briyani', desc: 'Classic aromatic chicken biryani.', img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600', price: 14000, tax: 500, veg: 0, mods: ['Extra Raita', 'Extra Gravy'] },
  { id: 'mi_3', cat: 'mcat_meals', name: '65 Briyani', desc: 'Biryani topped with crispy Chicken 65.', img: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600', price: 15000, tax: 500, veg: 0, mods: ['Extra Raita', 'Spicy'] },
  { id: 'mi_4', cat: 'mcat_meals', name: 'Kushka', desc: 'Plain fragrant biryani rice.', img: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=600', price: 9000, tax: 500, veg: 1, mods: ['Extra Raita', 'Extra Salna'] },
  { id: 'mi_5', cat: 'mcat_meals', name: 'Egg Extra', desc: 'Boiled egg add-on.', img: 'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?w=600', price: 1500, tax: 500, veg: 0, mods: [] },

  // Rice Varieties / Noodles
  { id: 'mi_6', cat: 'mcat_rice', name: 'Chicken Rice', desc: 'Wok-tossed chicken fried rice.', img: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600', price: 14000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_7', cat: 'mcat_rice', name: 'Egg Rice', desc: 'Street-style egg fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 12000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_8', cat: 'mcat_rice', name: 'Paneer Rice', desc: 'Fried rice with soft paneer cubes.', img: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_9', cat: 'mcat_rice', name: 'Gobi Rice', desc: 'Crispy cauliflower fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_10', cat: 'mcat_rice', name: 'Mushroom Rice', desc: 'Tossed mushroom fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_11', cat: 'mcat_rice', name: 'Veg Rice', desc: 'Classic mixed vegetable fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 11000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_12', cat: 'mcat_rice', name: 'Chicken Noodles', desc: 'Wok-tossed chicken noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 15000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_13', cat: 'mcat_rice', name: 'Egg Noodles', desc: 'Classic egg hakka noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 13000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_14', cat: 'mcat_rice', name: 'Paneer Noodles', desc: 'Tossed noodles with paneer.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_15', cat: 'mcat_rice', name: 'Gobi Noodles', desc: 'Tossed noodles with crispy gobi.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_16', cat: 'mcat_rice', name: 'Mushroom Noodles', desc: 'Tossed noodles with mushroom.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
  { id: 'mi_17', cat: 'mcat_rice', name: 'Veg Noodles', desc: 'Classic mixed vegetable noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 12000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },

  // Starters
  { id: 'mi_18', cat: 'mcat_starters', name: 'Chicken 65', desc: 'Crispy South Indian spiced chicken bites.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 13000, tax: 500, veg: 0, mods: ['Boneless', 'Extra Spicy'] },
  { id: 'mi_19', cat: 'mcat_starters', name: 'Chicken Leg 65', desc: 'Crispy fried spiced chicken drumstick.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 14000, tax: 500, veg: 0, mods: ['Spicy', 'Less Spicy'] },
  { id: 'mi_20', cat: 'mcat_starters', name: 'Chicken Lollipop', desc: 'Crispy fried chicken lollipop.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 16000, tax: 500, veg: 0, mods: ['Extra Spicy'] },
  { id: 'mi_21', cat: 'mcat_starters', name: 'Sauce Lollipop', desc: 'Chicken lollipop tossed in tangy sauce.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 18000, tax: 500, veg: 0, mods: ['Sweet & Spicy'] },
  { id: 'mi_22', cat: 'mcat_starters', name: 'Chilli Chicken', desc: 'Indo-Chinese tossed chilli chicken.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 16000, tax: 500, veg: 0, mods: ['Dry', 'Semi-Gravy'] },
  { id: 'mi_23', cat: 'mcat_starters', name: 'Pepper Chicken', desc: 'Crushed black pepper roasted chicken.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 16000, tax: 500, veg: 0, mods: ['Extra Pepper'] },
  { id: 'mi_24', cat: 'mcat_starters', name: 'Dragon Chicken', desc: 'Crispy chicken strips in fiery dragon sauce.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 18000, tax: 500, veg: 0, mods: ['Spicy'] },
  { id: 'mi_25', cat: 'mcat_starters', name: 'Ginger / Garlic Chicken', desc: 'Aromatic ginger garlic tossed chicken.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 16000, tax: 500, veg: 0, mods: ['Ginger', 'Garlic'] },
  { id: 'mi_26', cat: 'mcat_starters', name: 'Gobi Manchurian', desc: 'Crispy cauliflower in Manchurian sauce.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
  { id: 'mi_27', cat: 'mcat_starters', name: 'Paneer Manchurian', desc: 'Soft paneer tossed in Manchurian sauce.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
  { id: 'mi_28', cat: 'mcat_starters', name: 'Mushroom Manchurian', desc: 'Crispy mushrooms in Manchurian glaze.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
  { id: 'mi_29', cat: 'mcat_starters', name: 'Gobi Pepper Fry', desc: 'Crispy gobi tossed with black pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },
  { id: 'mi_30', cat: 'mcat_starters', name: 'Paneer Pepper Fry', desc: 'Paneer cubes sautéed with black pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },
  { id: 'mi_31', cat: 'mcat_starters', name: 'Mushroom Pepper Fry', desc: 'Mushrooms sautéed with crushed pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },

  // Gravy Items
  { id: 'mi_32', cat: 'mcat_gravy', name: 'Chettinad Pepper Chicken Gravy', desc: 'Spicy Chettinad style pepper chicken gravy.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 16000, tax: 500, veg: 0, mods: ['Spicy', 'Medium'] },
  { id: 'mi_33', cat: 'mcat_gravy', name: 'Butter Chicken', desc: 'Rich creamy tomato butter chicken gravy.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 19000, tax: 500, veg: 0, mods: ['Boneless', 'Extra Butter'] },
  { id: 'mi_34', cat: 'mcat_gravy', name: 'Kadai Chicken', desc: 'Chicken cooked with bell peppers & kadai spices.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 18000, tax: 500, veg: 0, mods: ['Spicy', 'Medium'] },
  { id: 'mi_35', cat: 'mcat_gravy', name: 'Paneer Butter Masala', desc: 'Velvety tomato-cashew gravy with paneer.', img: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600', price: 19000, tax: 500, veg: 1, mods: ['Sweet', 'Medium'] },
  { id: 'mi_36', cat: 'mcat_gravy', name: 'Kadai Paneer', desc: 'Paneer tossed with capsicum and kadai masala.', img: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600', price: 18000, tax: 500, veg: 1, mods: ['Spicy', 'Medium'] },
];

function seedDatabase(db: DatabaseSync): void {
  const payCount = db.prepare('SELECT COUNT(*) as count FROM payment_options').get() as { count: number };
  if (payCount.count === 0) {
    const insertPayOpt = db.prepare(
      'INSERT INTO payment_options (id, method, label, icon, hint, is_enabled) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertPayOpt.run('po_upi', 'UPI', 'UPI / QR', '📱', 'GPay, PhonePe, Paytm');
    insertPayOpt.run('po_cash', 'CASH', 'Cash', '💵', 'Tender & Change');
    insertPayOpt.run('po_card', 'CARD', 'Card', '💳', 'Debit / Credit POS');
    insertPayOpt.run('po_online', 'ONLINE', 'Online', '🌐', 'NetBanking / Link');
  }

  const couponCount = db.prepare('SELECT COUNT(*) as count FROM coupons').get() as { count: number };
  if (couponCount.count === 0) {
    const insertCoupon = db.prepare(
      'INSERT INTO coupons (id, code, discount_type, value, is_enabled) VALUES (?, ?, ?, ?, 1)'
    );
    insertCoupon.run('cpn_1', 'WELCOME10', 'PERCENT', 10);
    insertCoupon.run('cpn_2', 'FESTIVE15', 'PERCENT', 15);
    insertCoupon.run('cpn_3', 'FLAT100', 'FLAT', 10000);
  }

  const billSettingsCount = db.prepare('SELECT COUNT(*) as count FROM bill_settings').get() as { count: number };
  if (billSettingsCount.count === 0) {
    db.prepare(
      `INSERT INTO bill_settings (id, restaurant_name, invoice_title, address_line, gstin, footer_text, enable_bill_print, enable_coupons, enable_custom_discount)
       VALUES ('default', ?, ?, ?, ?, ?, 1, 1, 1)`
    ).run(
      'BistroPOS Restaurant',
      'Tax Invoice / Bill of Supply',
      'MG Road, Bengaluru · Ph: +91 98765 43210',
      'GSTIN: 29AABCU9603R1ZM',
      'Thank you for dining with us! Visit again!'
    );
  }

  const kitchenCount = db.prepare('SELECT COUNT(*) as count FROM kitchen_stations').get() as { count: number };
  if (kitchenCount.count === 0) {
    const insertKitchen = db.prepare(
      'INSERT INTO kitchen_stations (id, name, printer_name, prep_target_minutes, is_active, sort_order) VALUES (?, ?, ?, ?, 1, ?)'
    );
    insertKitchen.run('kit_main', 'Main Kitchen', 'KOT-MAIN', 15, 1);
    insertKitchen.run('kit_tandoor', 'Tandoor & Grill', 'KOT-TANDOOR', 15, 2);
    insertKitchen.run('kit_bev', 'Beverage Bar', 'KOT-BAR', 8, 3);
    insertKitchen.run('kit_des', 'Dessert Counter', 'KOT-DESSERT', 10, 4);
  }

  // Always ensure default Admin user (admin / Admin@123) exists
  const adminExists = db
    .prepare("SELECT id FROM staff_users WHERE LOWER(email) = 'admin'")
    .get() as { id: string } | undefined;
  if (!adminExists) {
    db.prepare(
      `INSERT INTO staff_users (id, email, password_hash, name, role, pin_code, pattern_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'stf_admin',
      'admin',
      hashPassword('Admin@123'),
      'Administrator',
      'MANAGER',
      '1234',
      '1-2-3-6',
      new Date().toISOString()
    );
  }

  const existing = db.prepare('SELECT COUNT(*) as count FROM dining_tables').get() as { count: number };
  if (existing.count > 0) return;

  const now = new Date().toISOString();

  const staff = [
    { id: 'stf_mgr', email: 'manager@bistro-pos.dev', name: 'Aarav Sharma', role: 'MANAGER' },
    { id: 'stf_waiter', email: 'waiter@bistro-pos.dev', name: 'Maya Lin', role: 'WAITER' },
    { id: 'stf_cashier', email: 'cashier@bistro-pos.dev', name: 'Leo Carter', role: 'CASHIER' },
  ];
  const insertStaff = db.prepare(
    'INSERT INTO staff_users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const s of staff) {
    insertStaff.run(s.id, s.email, hashPassword('Demo1234!'), s.name, s.role, now);
  }

  const tables = [
    { id: 'tbl_1', num: 'T1', zone: 'Main Hall', cap: 2 },
    { id: 'tbl_2', num: 'T2', zone: 'Main Hall', cap: 4 },
    { id: 'tbl_3', num: 'T3', zone: 'Main Hall', cap: 4 },
    { id: 'tbl_4', num: 'T4', zone: 'Main Hall', cap: 6 },
    { id: 'tbl_5', num: 'P1', zone: 'Patio', cap: 2 },
    { id: 'tbl_6', num: 'P2', zone: 'Patio', cap: 4 },
    { id: 'tbl_7', num: 'V1', zone: 'VIP Lounge', cap: 8 },
    { id: 'tbl_8', num: 'V2', zone: 'VIP Lounge', cap: 6 },
  ];
  const insertTable = db.prepare(
    'INSERT INTO dining_tables (id, table_number, zone, capacity, status, is_active) VALUES (?, ?, ?, ?, ?, 1)'
  );
  for (const t of tables) {
    insertTable.run(t.id, t.num, t.zone, t.cap, 'AVAILABLE');
  }

  const categories = [
    { id: 'mcat_meals', name: 'Meals & Biryani', slug: 'meals', sort: 1 },
    { id: 'mcat_rice', name: 'Rice Varieties / Noodles', slug: 'rice-noodles', sort: 2 },
    { id: 'mcat_starters', name: 'Starters', slug: 'starters', sort: 3 },
    { id: 'mcat_gravy', name: 'Gravy Items', slug: 'gravy', sort: 4 },
  ];
  const insertCat = db.prepare(
    'INSERT INTO menu_categories (id, name, slug, sort_order) VALUES (?, ?, ?, ?)'
  );
  for (const c of categories) {
    insertCat.run(c.id, c.name, c.slug, c.sort);
  }

  const menu = [
    // Meals & Biryani
    { id: 'mi_1', cat: 'mcat_meals', name: 'Meals', desc: 'Classic South Indian full meals.', img: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600', price: 11000, tax: 500, veg: 1, mods: ['Extra Sambar', 'Extra Rasam'] },
    { id: 'mi_2', cat: 'mcat_meals', name: 'Briyani', desc: 'Classic aromatic chicken biryani.', img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600', price: 14000, tax: 500, veg: 0, mods: ['Extra Raita', 'Extra Gravy'] },
    { id: 'mi_3', cat: 'mcat_meals', name: '65 Briyani', desc: 'Biryani topped with crispy Chicken 65.', img: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600', price: 15000, tax: 500, veg: 0, mods: ['Extra Raita', 'Spicy'] },
    { id: 'mi_4', cat: 'mcat_meals', name: 'Kushka', desc: 'Plain fragrant biryani rice.', img: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=600', price: 9000, tax: 500, veg: 1, mods: ['Extra Raita', 'Extra Salna'] },
    { id: 'mi_5', cat: 'mcat_meals', name: 'Egg Extra', desc: 'Boiled egg add-on.', img: 'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?w=600', price: 1500, tax: 500, veg: 0, mods: [] },

    // Rice Varieties / Noodles
    { id: 'mi_6', cat: 'mcat_rice', name: 'Chicken Rice', desc: 'Wok-tossed chicken fried rice.', img: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600', price: 14000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_7', cat: 'mcat_rice', name: 'Egg Rice', desc: 'Street-style egg fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 12000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_8', cat: 'mcat_rice', name: 'Paneer Rice', desc: 'Fried rice with soft paneer cubes.', img: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_9', cat: 'mcat_rice', name: 'Gobi Rice', desc: 'Crispy cauliflower fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_10', cat: 'mcat_rice', name: 'Mushroom Rice', desc: 'Tossed mushroom fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 15000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_11', cat: 'mcat_rice', name: 'Veg Rice', desc: 'Classic mixed vegetable fried rice.', img: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 11000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_12', cat: 'mcat_rice', name: 'Chicken Noodles', desc: 'Wok-tossed chicken noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 15000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_13', cat: 'mcat_rice', name: 'Egg Noodles', desc: 'Classic egg hakka noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 13000, tax: 500, veg: 0, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_14', cat: 'mcat_rice', name: 'Paneer Noodles', desc: 'Tossed noodles with paneer.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_15', cat: 'mcat_rice', name: 'Gobi Noodles', desc: 'Tossed noodles with crispy gobi.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_16', cat: 'mcat_rice', name: 'Mushroom Noodles', desc: 'Tossed noodles with mushroom.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 16000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },
    { id: 'mi_17', cat: 'mcat_rice', name: 'Veg Noodles', desc: 'Classic mixed vegetable noodles.', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600', price: 12000, tax: 500, veg: 1, mods: ['Schezwan +₹10', 'Less Spicy'] },

    // Starters
    { id: 'mi_18', cat: 'mcat_starters', name: 'Chicken 65', desc: 'Crispy South Indian spiced chicken bites.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 13000, tax: 500, veg: 0, mods: ['Boneless', 'Extra Spicy'] },
    { id: 'mi_19', cat: 'mcat_starters', name: 'Chicken Leg 65', desc: 'Crispy fried spiced chicken drumstick.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 14000, tax: 500, veg: 0, mods: ['Spicy', 'Less Spicy'] },
    { id: 'mi_20', cat: 'mcat_starters', name: 'Chicken Lollipop', desc: 'Crispy fried chicken lollipop.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 16000, tax: 500, veg: 0, mods: ['Extra Spicy'] },
    { id: 'mi_21', cat: 'mcat_starters', name: 'Sauce Lollipop', desc: 'Chicken lollipop tossed in tangy sauce.', img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600', price: 18000, tax: 500, veg: 0, mods: ['Sweet & Spicy'] },
    { id: 'mi_22', cat: 'mcat_starters', name: 'Chilli Chicken', desc: 'Indo-Chinese tossed chilli chicken.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 16000, tax: 500, veg: 0, mods: ['Dry', 'Semi-Gravy'] },
    { id: 'mi_23', cat: 'mcat_starters', name: 'Pepper Chicken', desc: 'Crushed black pepper roasted chicken.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 16000, tax: 500, veg: 0, mods: ['Extra Pepper'] },
    { id: 'mi_24', cat: 'mcat_starters', name: 'Dragon Chicken', desc: 'Crispy chicken strips in fiery dragon sauce.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 18000, tax: 500, veg: 0, mods: ['Spicy'] },
    { id: 'mi_25', cat: 'mcat_starters', name: 'Ginger / Garlic Chicken', desc: 'Aromatic ginger garlic tossed chicken.', img: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600', price: 16000, tax: 500, veg: 0, mods: ['Ginger', 'Garlic'] },
    { id: 'mi_26', cat: 'mcat_starters', name: 'Gobi Manchurian', desc: 'Crispy cauliflower in Manchurian sauce.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
    { id: 'mi_27', cat: 'mcat_starters', name: 'Paneer Manchurian', desc: 'Soft paneer tossed in Manchurian sauce.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
    { id: 'mi_28', cat: 'mcat_starters', name: 'Mushroom Manchurian', desc: 'Crispy mushrooms in Manchurian glaze.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Dry', 'Semi-Gravy'] },
    { id: 'mi_29', cat: 'mcat_starters', name: 'Gobi Pepper Fry', desc: 'Crispy gobi tossed with black pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },
    { id: 'mi_30', cat: 'mcat_starters', name: 'Paneer Pepper Fry', desc: 'Paneer cubes sautéed with black pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },
    { id: 'mi_31', cat: 'mcat_starters', name: 'Mushroom Pepper Fry', desc: 'Mushrooms sautéed with crushed pepper.', img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600', price: 17000, tax: 500, veg: 1, mods: ['Extra Pepper'] },

    // Gravy Items
    { id: 'mi_32', cat: 'mcat_gravy', name: 'Chettinad Pepper Chicken Gravy', desc: 'Spicy Chettinad style pepper chicken gravy.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 16000, tax: 500, veg: 0, mods: ['Spicy', 'Medium'] },
    { id: 'mi_33', cat: 'mcat_gravy', name: 'Butter Chicken', desc: 'Rich creamy tomato butter chicken gravy.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 19000, tax: 500, veg: 0, mods: ['Boneless', 'Extra Butter'] },
    { id: 'mi_34', cat: 'mcat_gravy', name: 'Kadai Chicken', desc: 'Chicken cooked with bell peppers & kadai spices.', img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600', price: 18000, tax: 500, veg: 0, mods: ['Spicy', 'Medium'] },
    { id: 'mi_35', cat: 'mcat_gravy', name: 'Paneer Butter Masala', desc: 'Velvety tomato-cashew gravy with paneer.', img: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600', price: 19000, tax: 500, veg: 1, mods: ['Sweet', 'Medium'] },
    { id: 'mi_36', cat: 'mcat_gravy', name: 'Kadai Paneer', desc: 'Paneer tossed with capsicum and kadai masala.', img: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600', price: 18000, tax: 500, veg: 1, mods: ['Spicy', 'Medium'] },
  ];

  const insertItem = db.prepare(
    `INSERT INTO menu_items (id, category_id, name, description, image_url, price_cents, tax_rate_bps, is_veg, is_available, modifiers_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  for (const m of menu) {
    insertItem.run(m.id, m.cat, m.name, m.desc, m.img, m.price, m.tax, m.veg, JSON.stringify(m.mods));
  }
}

function seedStockAndRecipes(db: DatabaseSync): void {
  const ingCount = db.prepare('SELECT COUNT(*) as c FROM ingredients').get() as { c: number };
  if (ingCount.c > 0) return;

  const ings = [
    ['ing_paneer', 'Paneer (Cottage Cheese)', 'g', 3000, 500, 45],
    ['ing_chicken', 'Chicken Boneless/Wings', 'g', 4000, 800, 32],
    ['ing_rice', 'Basmati Rice', 'g', 10000, 1500, 14],
    ['ing_flour', 'Refined Flour / Maida', 'g', 8000, 1000, 6],
    ['ing_butter', 'Butter & Ghee', 'g', 2500, 400, 60],
    ['ing_cheese', 'Mozzarella Cheese', 'g', 2000, 300, 55],
    ['ing_tomato', 'Tomato Puree & Spices', 'g', 5000, 800, 12],
    ['ing_lemon', 'Fresh Lime & Mint', 'pcs', 80, 15, 500],
    ['ing_coffee', 'Filter Coffee Decoction', 'ml', 3000, 500, 20],
    ['ing_jamun', 'Khoya & Sugar Syrup', 'pcs', 40, 10, 1500],
  ] as const;

  const insIng = db.prepare(
    'INSERT INTO ingredients (id, name, unit, current_qty, min_stock_qty, cost_per_unit_cents) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const [id, name, unit, qty, minQty, cost] of ings) {
    insIng.run(id, name, unit, qty, minQty, cost);
  }

  const recipes: Array<[string, string, number]> = [
    ['mi_1', 'ing_paneer', 180],
    ['mi_1', 'ing_tomato', 60],
    ['mi_2', 'ing_chicken', 220],
    ['mi_2', 'ing_butter', 20],
    ['mi_3', 'ing_rice', 200],
    ['mi_3', 'ing_tomato', 100],
    ['mi_4', 'ing_chicken', 200],
    ['mi_4', 'ing_rice', 180],
    ['mi_4', 'ing_butter', 35],
    ['mi_5', 'ing_flour', 140],
    ['mi_5', 'ing_butter', 25],
    ['mi_6', 'ing_flour', 180],
    ['mi_6', 'ing_cheese', 120],
    ['mi_6', 'ing_tomato', 80],
    ['mi_7', 'ing_lemon', 2],
    ['mi_8', 'ing_coffee', 120],
    ['mi_9', 'ing_jamun', 2],
  ];

  const insRec = db.prepare(
    'INSERT INTO menu_item_ingredients (id, menu_item_id, ingredient_id, qty_per_portion) VALUES (?, ?, ?, ?)'
  );
  recipes.forEach(([mi, ing, qty], idx) => {
    insRec.run(`rec_${idx + 1}`, mi, ing, qty);
  });
}

function seedSubDishes(db: DatabaseSync): void {
  const now = new Date().toISOString();
  // Ensure default pre-order supply sub-dishes exist even on already-seeded DBs
  const supplyDefaults: Array<{ id: string; name: string; unitLabel: string; defaultPriceCents: number }> = [
    { id: 'sd_banana_leaf', name: 'Banana Leaf', unitLabel: '1 leaf', defaultPriceCents: 500 },
    { id: 'sd_water_bottle', name: 'Water Bottle', unitLabel: '1 bottle', defaultPriceCents: 2000 },
    { id: 'sd_table_paper', name: 'Table Paper', unitLabel: '1 sheet', defaultPriceCents: 300 },
  ];
  const insSupply = db.prepare(
    'INSERT OR IGNORE INTO sub_dishes (id, name, unit_label, default_price_cents, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
  );
  for (const s of supplyDefaults) {
    insSupply.run(s.id, s.name, s.unitLabel, s.defaultPriceCents, now);
  }
  db.prepare("UPDATE sub_dishes SET default_price_cents = 500 WHERE id = 'sd_banana_leaf' AND default_price_cents = 0").run();
  db.prepare("UPDATE sub_dishes SET default_price_cents = 2000 WHERE id = 'sd_water_bottle' AND default_price_cents = 0").run();
  db.prepare("UPDATE sub_dishes SET default_price_cents = 300 WHERE id = 'sd_table_paper' AND default_price_cents = 0").run();

  const existing = db.prepare('SELECT COUNT(*) as c FROM sub_dishes').get() as { c: number };
  if (existing.c > 3) return;
  const defaults: Array<{ id: string; name: string; unitLabel: string }> = [
    { id: 'sd_sambar', name: 'Sambar', unitLabel: '1 cup' },
    { id: 'sd_rasam', name: 'Rasam', unitLabel: '1 cup' },
    { id: 'sd_karakulambu', name: 'Karakulambu', unitLabel: '1 cup' },
    { id: 'sd_kootu', name: 'Kootu', unitLabel: '1 cup' },
    { id: 'sd_poriyal', name: 'Poriyal', unitLabel: '1 cup' },
    { id: 'sd_buttermilk', name: 'Buttermilk', unitLabel: '1 glass' },
    { id: 'sd_curd', name: 'Curd', unitLabel: '1 cup' },
    { id: 'sd_appalam', name: 'Appalam', unitLabel: '1 pc' },
    { id: 'sd_water_bottle', name: 'Water Bottle', unitLabel: '1 bottle' },
    { id: 'sd_banana_leaf', name: 'Banana Leaf', unitLabel: '1 leaf' },
    { id: 'sd_raitha', name: 'Raitha', unitLabel: '1 cup' },
    { id: 'sd_katherika', name: 'Katherika Thokku', unitLabel: '1 cup' },
    { id: 'sd_tomato_sauce', name: 'Tomato Sauce', unitLabel: '1 sachet/cup' },
    { id: 'sd_chutney', name: 'Chutney', unitLabel: '1 cup' },
  ];

  const insSd = db.prepare(
    'INSERT OR IGNORE INTO sub_dishes (id, name, unit_label, is_active, created_at) VALUES (?, ?, ?, 1, ?)'
  );
  for (const sd of defaults) {
    insSd.run(sd.id, sd.name, sd.unitLabel, now);
  }

  // Link sub-dishes to matching menu items if they exist
  const menuItems = db.prepare('SELECT id, name FROM menu_items').all() as Array<{ id: string; name: string }>;
  const insLink = db.prepare(
    'INSERT OR IGNORE INTO menu_item_sub_dishes (id, menu_item_id, sub_dish_id, qty_per_main) VALUES (?, ?, ?, 1)'
  );
  for (const item of menuItems) {
    const lower = item.name.toLowerCase();
    const links: string[] = [];
    if (lower.includes('meal') || lower.includes('thali')) {
      links.push(
        'sd_sambar',
        'sd_rasam',
        'sd_karakulambu',
        'sd_kootu',
        'sd_poriyal',
        'sd_buttermilk',
        'sd_curd',
        'sd_appalam',
        'sd_water_bottle',
        'sd_banana_leaf'
      );
    }
    if (lower.includes('biryani') || lower.includes('briyani')) {
      links.push('sd_raitha', 'sd_katherika');
    }
    if (lower.includes('chicken rice') || lower.includes('fried rice') || lower.includes('noodles')) {
      links.push('sd_tomato_sauce');
    }
    if (lower.includes('idli') || lower.includes('dosa') || lower.includes('pongal') || lower.includes('vada')) {
      links.push('sd_chutney', 'sd_sambar');
    }
    for (const sdId of links) {
      insLink.run(`misd_${item.id}_${sdId}`, item.id, sdId);
    }
  }
}

function normalizeExistingRecipeUnits(db: DatabaseSync): void {
  const ings = db.prepare('SELECT id, unit, min_stock_qty FROM ingredients').all() as Array<{
    id: string;
    unit: string;
    min_stock_qty: number;
  }>;
  const updMin = db.prepare('UPDATE ingredients SET min_stock_qty = ? WHERE id = ?');
  for (const ing of ings) {
    if (isKgOrLitreUnit(ing.unit) && Number(ing.min_stock_qty || 0) >= 500) {
      updMin.run(Math.round((Number(ing.min_stock_qty) / 1000) * 100) / 100, ing.id);
    } else if (isPacketUnit(ing.unit) && Number(ing.min_stock_qty || 0) >= 500) {
      updMin.run(Math.round((Number(ing.min_stock_qty) / 100) * 100) / 100, ing.id);
    }
  }

  const mainRecs = db
    .prepare(
      `SELECT mii.id, mii.qty_per_portion, i.unit
       FROM menu_item_ingredients mii
       JOIN ingredients i ON i.id = mii.ingredient_id`
    )
    .all() as Array<{ id: string; qty_per_portion: number; unit: string }>;
  const updMain = db.prepare('UPDATE menu_item_ingredients SET qty_per_portion = ? WHERE id = ?');
  for (const r of mainRecs) {
    const norm = normalizeQtyForStockUnit(r.qty_per_portion, r.unit);
    if (norm !== r.qty_per_portion) updMain.run(norm, r.id);
  }

  const sdRecs = db
    .prepare(
      `SELECT sdi.id, sdi.qty_per_portion, i.unit
       FROM sub_dish_ingredients sdi
       JOIN ingredients i ON i.id = sdi.ingredient_id`
    )
    .all() as Array<{ id: string; qty_per_portion: number; unit: string }>;
  const updSd = db.prepare('UPDATE sub_dish_ingredients SET qty_per_portion = ? WHERE id = ?');
  for (const r of sdRecs) {
    const norm = normalizeQtyForStockUnit(r.qty_per_portion, r.unit);
    if (norm !== r.qty_per_portion) updSd.run(norm, r.id);
  }
}
