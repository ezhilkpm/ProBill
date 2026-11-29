import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

export function initDatabase(dbPath: string = 'restaurant-billing.db'): DatabaseSync {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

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
    "ALTER TABLE bill_settings ADD COLUMN map_location TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN web_logo_url TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN app_logo_url TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE bill_settings ADD COLUMN background_logo_url TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE bill_settings ADD COLUMN setup_completed INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE bill_settings ADD COLUMN enable_staff_alert_tone INTEGER NOT NULL DEFAULT 1;',
    'ALTER TABLE bill_settings ADD COLUMN enable_staff_vibration INTEGER NOT NULL DEFAULT 1;',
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
    "ALTER TABLE staff_users ADD COLUMN bank_account TEXT NOT NULL DEFAULT '';",
    'ALTER TABLE staff_users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;',
    "ALTER TABLE menu_items ADD COLUMN kitchen_station TEXT NOT NULL DEFAULT 'Main Kitchen';",
    'ALTER TABLE order_items ADD COLUMN preparing_at TEXT;',
    'ALTER TABLE order_items ADD COLUMN served_at TEXT;',
    'ALTER TABLE orders ADD COLUMN delivered_at TEXT;',
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  seedDatabase(db);

  const stationMap: Array<[string, string]> = [
    ['mi_1', 'Tandoor & Grill'],
    ['mi_2', 'Tandoor & Grill'],
    ['mi_3', 'Main Kitchen'],
    ['mi_4', 'Main Kitchen'],
    ['mi_5', 'Tandoor & Grill'],
    ['mi_6', 'Main Kitchen'],
    ['mi_7', 'Beverage Bar'],
    ['mi_8', 'Beverage Bar'],
    ['mi_9', 'Dessert Counter'],
  ];
  const updStn = db.prepare(
    "UPDATE menu_items SET kitchen_station = ? WHERE id = ? AND (kitchen_station IS NULL OR kitchen_station = '' OR kitchen_station = 'Main Kitchen')"
  );
  for (const [id, stn] of stationMap) {
    if (stn !== 'Main Kitchen') updStn.run(stn, id);
  }

  seedStockAndRecipes(db);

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

  // Backfill Tamil names for seeded items if empty
  const tamilMap: Array<[string, string]> = [
    ['mi_1', 'பன்னீர் டிக்கா பிளாட்டர்'],
    ['mi_2', 'தந்தூரி சிக்கன் விங்ஸ்'],
    ['mi_3', 'ஹைதராபாத் வெஜ் தம் பிரியாணி'],
    ['mi_4', 'பட்டர் சிக்கன் & சீரக சாதம்'],
    ['mi_5', 'பூண்டு வெண்ணெய் நான்'],
    ['mi_6', 'மார்கெரிட்டா பீட்சா'],
    ['mi_7', 'எலுமிச்சை புதினா கூலர்'],
    ['mi_8', 'தென்னிந்திய ஃபில்டர் காபி'],
    ['mi_9', 'சூடான குலாப் ஜாமூன் & ஐஸ்கிரீம்'],
  ];
  const updateTa = db.prepare("UPDATE menu_items SET name_ta = ? WHERE id = ? AND (name_ta IS NULL OR name_ta = '')");
  for (const [id, nameTa] of tamilMap) {
    updateTa.run(nameTa, id);
  }
  return db;
}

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
    { id: 'mcat_starters', name: 'Starters', slug: 'starters', sort: 1 },
    { id: 'mcat_mains', name: 'Mains & Biryani', slug: 'mains', sort: 2 },
    { id: 'mcat_breads', name: 'Breads & Pizza', slug: 'breads', sort: 3 },
    { id: 'mcat_bev', name: 'Beverages', slug: 'beverages', sort: 4 },
    { id: 'mcat_des', name: 'Desserts', slug: 'desserts', sort: 5 },
  ];
  const insertCat = db.prepare(
    'INSERT INTO menu_categories (id, name, slug, sort_order) VALUES (?, ?, ?, ?)'
  );
  for (const c of categories) {
    insertCat.run(c.id, c.name, c.slug, c.sort);
  }

  const menu = [
    {
      id: 'mi_1',
      cat: 'mcat_starters',
      name: 'Paneer Tikka Platter',
      desc: 'Char-grilled cottage cheese marinated in spiced yogurt with mint chutney.',
      img: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600',
      price: 29900,
      tax: 500,
      veg: 1,
      mods: ['Extra Mint Chutney', 'Less Spicy'],
    },
    {
      id: 'mi_2',
      cat: 'mcat_starters',
      name: 'Smoked Tandoori Chicken Wings',
      desc: '6pc clay-oven roasted wings tossed in honey-chili glaze.',
      img: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600',
      price: 34900,
      tax: 500,
      veg: 0,
      mods: ['Mild', 'Medium', 'Extra Spicy'],
    },
    {
      id: 'mi_3',
      cat: 'mcat_mains',
      name: 'Hyderabadi Veg Dum Biryani',
      desc: 'Fragrant basmati rice slow-cooked with saffron, veggies, and raita.',
      img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600',
      price: 32900,
      tax: 500,
      veg: 1,
      mods: ['Extra Raita', 'No Onion'],
    },
    {
      id: 'mi_4',
      cat: 'mcat_mains',
      name: 'Butter Chicken & Jeera Rice',
      desc: 'Classic velvety tomato-fenugreek chicken curry with cumin basmati.',
      img: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600',
      price: 42900,
      tax: 500,
      veg: 0,
      mods: ['Boneless', 'Extra Butter'],
    },
    {
      id: 'mi_5',
      cat: 'mcat_breads',
      name: 'Garlic Butter Naan Basket',
      desc: '2pc tandoor-baked soft naan brushed with roasted garlic butter.',
      img: 'https://images.unsplash.com/photo-1626074353765-517a681e40be?w=600',
      price: 12900,
      tax: 500,
      veg: 1,
      mods: ['No Garlic', 'Extra Crisp'],
    },
    {
      id: 'mi_6',
      cat: 'mcat_breads',
      name: 'Margherita Wood-Fired Pizza',
      desc: 'San Marzano tomato, fresh mozzarella, basil, and olive oil.',
      img: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=600',
      price: 39900,
      tax: 500,
      veg: 1,
      mods: ['Thin Crust', 'Extra Cheese'],
    },
    {
      id: 'mi_7',
      cat: 'mcat_bev',
      name: 'Fresh Lime & Mint Cooler',
      desc: 'Sparkling nimbu pani infused with crushed mint and black salt.',
      img: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600',
      price: 11900,
      tax: 1200,
      veg: 1,
      mods: ['Sweet & Salted', 'No Sugar'],
    },
    {
      id: 'mi_8',
      cat: 'mcat_bev',
      name: 'South Indian Filter Coffee',
      desc: 'Traditional brass-davara brewed chicory coffee with frothy milk.',
      img: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600',
      price: 9900,
      tax: 1200,
      veg: 1,
      mods: ['Less Sugar', 'Strong'],
    },
    {
      id: 'mi_9',
      cat: 'mcat_des',
      name: 'Warm Gulab Jamun with Ice Cream',
      desc: '2pc golden khoya dumplings in cardamom syrup with vanilla scoop.',
      img: 'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?w=600',
      price: 17900,
      tax: 500,
      veg: 1,
      mods: ['No Ice Cream', 'Extra Syrup'],
    },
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
