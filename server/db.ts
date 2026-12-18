import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, {recursive: true});

const DB_PATH = path.join(DATA_DIR, 'foodpulse_live.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      city_zone TEXT NOT NULL DEFAULT 'Central',
      joined_date TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      cuisine_type TEXT NOT NULL,
      city_zone TEXT NOT NULL,
      avg_prep_time_min INTEGER NOT NULL DEFAULT 15,
      rating REAL NOT NULL DEFAULT 4.4,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS food_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      is_veg INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      order_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      total_amount REAL NOT NULL DEFAULT 0,
      customer_rating REAL,
      notes TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      food_item_id INTEGER NOT NULL REFERENCES food_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      estimated_minutes INTEGER NOT NULL DEFAULT 32,
      actual_minutes INTEGER NOT NULL DEFAULT 30,
      distance_km REAL NOT NULL DEFAULT 3.5,
      delivery_partner TEXT NOT NULL DEFAULT 'Arun K.',
      is_delayed INTEGER NOT NULL DEFAULT 0,
      delay_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      payment_method TEXT NOT NULL DEFAULT 'UPI',
      amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Paid',
      paid_at TEXT
    );
  `);
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, items: T[], weights: number[]): T {
  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function seedDemoData(force = false): {seeded: boolean; orders: number} {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as {cnt: number};
  if (!force && countRow.cnt >= 200) {
    return {seeded: false, orders: countRow.cnt};
  }

  if (force) {
    db.exec(`
      DELETE FROM payments;
      DELETE FROM delivery_details;
      DELETE FROM order_items;
      DELETE FROM orders;
      DELETE FROM food_items;
      DELETE FROM restaurants;
      DELETE FROM customers;
    `);
  }

  const rng = createSeededRng(2026042);
  const now = new Date();

  const restaurantSpecs: Array<[string, string, string, number, number]> = [
    ['Dakshina Tiffin House', 'South Indian', 'Indiranagar', 11, 4.7],
    ['Nizam Spice Darbar', 'Hyderabadi & Biryani', 'Koramangala', 19, 4.6],
    ['Punjab Tandoor Kitchen', 'North Indian', 'HSR Layout', 17, 4.5],
    ['Urban Crust Pizzeria', 'Italian & Fast Food', 'Whitefield', 16, 4.4],
    ['Madurai Parotta Corner', 'South Indian', 'Jayanagar', 13, 4.6],
    ['Wok & Bowl Express', 'Indo-Chinese', 'MG Road', 14, 4.2],
    ['Bombay Grill & Sandwiches', 'Street Food & Cafe', 'Koramangala', 10, 4.3],
    ['Saffron Thali Bhavan', 'Traditional Indian', 'Malleshwaram', 15, 4.8],
  ];

  const insertRest = db.prepare(
    'INSERT INTO restaurants (name, cuisine_type, city_zone, avg_prep_time_min, rating, is_active, is_demo) VALUES (?, ?, ?, ?, ?, 1, 1)',
  );
  const restaurantRows: Array<{id: number; name: string; zone: string; prep: number}> = [];
  for (const [name, cuisine, zone, prep, rating] of restaurantSpecs) {
    const res = insertRest.run(name, cuisine, zone, prep, rating);
    restaurantRows.push({id: Number(res.lastInsertRowid), name, zone, prep});
  }

  const menuCatalog: Array<[number, string, string, number, number]> = [
    [0, 'Masala Dosa', 'South Indian', 130, 1],
    [0, 'Idli', 'South Indian', 85, 1],
    [1, 'Biryani', 'Biryani & Rice', 290, 0],
    [1, 'Paneer Butter Masala', 'North Indian', 260, 1],
    [2, 'Paneer Butter Masala', 'North Indian', 250, 1],
    [2, 'Veg Thali', 'Thali & Meals', 240, 1],
    [3, 'Pizza', 'Fast Food', 340, 1],
    [3, 'Burger', 'Fast Food', 180, 0],
    [4, 'Parotta', 'South Indian', 120, 1],
    [4, 'Masala Dosa', 'South Indian', 125, 1],
    [5, 'Fried Rice', 'Indo-Chinese', 210, 1],
    [5, 'Burger', 'Fast Food', 175, 0],
    [6, 'Sandwich', 'Snacks & Cafe', 145, 1],
    [6, 'Pizza', 'Fast Food', 310, 1],
    [7, 'Veg Thali', 'Thali & Meals', 275, 1],
    [7, 'Idli', 'South Indian', 95, 1],
  ];

  const insertItem = db.prepare(
    'INSERT INTO food_items (restaurant_id, name, category, price, is_veg, is_available, is_demo) VALUES (?, ?, ?, ?, ?, 1, 1)',
  );
  const foodItemRows: Array<{id: number; restaurantId: number; name: string; category: string; price: number}> = [];
  for (const [restIdx, name, cat, price, isVeg] of menuCatalog) {
    const restId = restaurantRows[restIdx].id;
    const res = insertItem.run(restId, name, cat, price, isVeg);
    foodItemRows.push({id: Number(res.lastInsertRowid), restaurantId: restId, name, category: cat, price});
  }

  const customerNames = [
    'Aarav Sharma', 'Diya Nair', 'Rohan Kulkarni', 'Meera Iyer', 'Karthik Reddy',
    'Ananya Gupta', 'Vikram Menon', 'Sneha Joshi', 'Siddharth Verma', 'Priya Krishnan',
    'Arjun Deshmukh', 'Neha Patel', 'Rahul Bhat', 'Kavya Subramanian', 'Aditya Rao',
    'Pooja Malhotra', 'Nikhil Hegde', 'Divya Shetty', 'Pranav Nambiar', 'Ishita Chatterjee',
    'Varun Bansal', 'Shruti Kulkarni', 'Harsha Gowda', 'Tanvi Mehta', 'Surya Prakash',
    'Lakshmi Narayanan', 'Rishabh Tiwari', 'Aditi Sengupta', 'Manish Agarwal', 'Nandini Bose',
    'Deepak Chauhan', 'Bhavana Rao', 'Gaurav Mishra', 'Swati Deshpande', 'Kiran Kumar',
  ];
  const zones = ['Indiranagar', 'Koramangala', 'HSR Layout', 'Whitefield', 'Jayanagar', 'MG Road', 'Malleshwaram'];

  const insertCustomer = db.prepare(
    'INSERT INTO customers (name, email, phone, city_zone, joined_date, is_demo) VALUES (?, ?, ?, ?, ?, 1)',
  );
  const customerRows: Array<{id: number; name: string; zone: string}> = [];
  customerNames.forEach((cname, idx) => {
    const slug = cname.toLowerCase().replace(/\s+/g, '.');
    const offsetDays = idx < 22 ? 95 : Math.floor(2 + rng() * 22);
    const joined = new Date(now.getTime() - offsetDays * 86400000).toISOString().slice(0, 10);
    const zone = zones[idx % zones.length];
    const phone = `+91 98${Math.floor(10000000 + rng() * 89999999)}`;
    const res = insertCustomer.run(cname, `${slug}@demo.foodpulse.local`, phone, zone, joined);
    customerRows.push({id: Number(res.lastInsertRowid), name: cname, zone});
  });

  const paymentMethods = ['UPI', 'Credit Card', 'Debit Card', 'Cash on Delivery', 'Wallet'];
  const paymentWeights = [0.46, 0.2, 0.14, 0.12, 0.08];
  const partners = ['Arun K.', 'Suresh M.', 'Vinay R.', 'Imran S.', 'Deepak P.', 'Naveen B.', 'Rakesh T.'];
  const delayReasons = ['Peak Evening Traffic', 'Heavy Rain Corridor', 'Kitchen Prep Surge', 'Long Route Distance'];
  const itemWeights = [18, 10, 22, 13, 14, 12, 16, 11, 11, 9, 13, 8, 10, 7, 12, 8];
  const hours = [9, 11, 13, 14, 17, 19, 20, 21, 22];
  const hourWeights = [5, 7, 16, 10, 7, 18, 20, 12, 5];

  const insertOrder = db.prepare(
    'INSERT INTO orders (order_code, customer_id, restaurant_id, order_date, status, total_amount, customer_rating, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
  );
  const insertOrderItem = db.prepare(
    'INSERT INTO order_items (order_id, food_item_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)',
  );
  const insertDelivery = db.prepare(
    'INSERT INTO delivery_details (order_id, estimated_minutes, actual_minutes, distance_km, delivery_partner, is_delayed, delay_reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insertPayment = db.prepare(
    'INSERT INTO payments (order_id, payment_method, amount, payment_status, paid_at) VALUES (?, ?, ?, ?, ?)',
  );

  const totalOrders = 230;
  db.exec('BEGIN TRANSACTION;');
  try {
    for (let i = 0; i < totalOrders; i++) {
      const daysAgo = Math.floor(rng() * 90);
      const hour = pickWeighted(rng, hours, hourWeights);
      const minute = Math.floor(rng() * 60);
      const dt = new Date(now.getTime() - daysAgo * 86400000);
      dt.setHours(hour, minute, 0, 0);
      const isoDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

      let status = 'Delivered';
      if (daysAgo === 0 && hour >= 18) {
        status = pickWeighted(
          rng,
          ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'],
          [14, 16, 20, 22, 22, 6],
        );
      } else if (daysAgo <= 2) {
        status = pickWeighted(
          rng,
          ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'],
          [4, 5, 7, 10, 66, 8],
        );
      } else {
        status = rng() < 0.91 ? 'Delivered' : 'Cancelled';
      }

      const custWeights = customerRows.map((_, idx) => (idx < 15 ? 4 : 1));
      const customer = pickWeighted(rng, customerRows, custWeights);
      const item = pickWeighted(rng, foodItemRows, itemWeights);
      const restaurant = restaurantRows.find((r) => r.id === item.restaurantId)!;
      const qty = pickWeighted(rng, [1, 2, 3, 4], [52, 32, 11, 5]);
      const subtotal = Number((item.price * qty).toFixed(2));

      const distanceKm = Number((1.4 + rng() * 8.4).toFixed(1));
      const peakPenalty = [13, 19, 20, 21].includes(hour) ? 7 : 0;
      const zonePenalty = restaurant.zone !== customer.zone ? 4 : 0;
      const noise = Math.floor(rng() * 15) - 4;
      const actualMin = Math.max(14, Math.round(restaurant.prep + distanceKm * 2.3 + peakPenalty + zonePenalty + noise));
      const estMin = Math.max(20, Math.round(restaurant.prep + distanceKm * 2.2 + 5));
      const isDelayed = actualMin > 40 && status !== 'Cancelled' ? 1 : 0;
      const delayReason = isDelayed ? delayReasons[Math.floor(rng() * delayReasons.length)] : null;

      let rating: number | null = null;
      if (status === 'Delivered') {
        const base = isDelayed ? 3.7 : 4.8;
        rating = Number(Math.min(5.0, Math.max(2.4, base + (rng() * 0.9 - 0.5))).toFixed(1));
      }

      const payMethod = pickWeighted(rng, paymentMethods, paymentWeights);
      const payStatus =
        status === 'Cancelled'
          ? 'Refunded'
          : ['Pending', 'Confirmed'].includes(status) && payMethod === 'Cash on Delivery'
            ? 'Pending'
            : 'Paid';

      const orderRes = insertOrder.run(
        `FP-${1001 + i}`,
        customer.id,
        restaurant.id,
        isoDate,
        status,
        subtotal,
        rating,
        'Demo order generated for analytics showcase',
      );
      const orderId = Number(orderRes.lastInsertRowid);

      insertOrderItem.run(orderId, item.id, qty, item.price, subtotal);
      insertDelivery.run(
        orderId,
        estMin,
        status === 'Cancelled' ? 0 : actualMin,
        distanceKm,
        partners[Math.floor(rng() * partners.length)],
        isDelayed,
        delayReason,
      );
      insertPayment.run(orderId, payMethod, subtotal, payStatus, payStatus === 'Paid' ? isoDate : null);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {seeded: true, orders: totalOrders};
}
