import crypto from 'node:crypto';
import path from 'node:path';
import express, {type Request, type Response, type NextFunction} from 'express';
import dotenv from 'dotenv';
import {db, initDatabase, seedDemoData} from './server/db.ts';
import {
  type AnalyticsFilters,
  computeCustomerAnalytics,
  computeDeliveryAnalysis,
  computeFoodAnalysis,
  computeOverviewMetrics,
  computeRestaurantPerformance,
  computeRevenueAnalytics,
  queryFilteredOrders,
  SLA_MINUTES,
} from './server/analytics.ts';
import {getAiInsights, predictDeliveryDuration} from './server/ml.ts';

dotenv.config();

initDatabase();
seedDemoData(false);

const app = express();
app.use(express.json({limit: '8mb'}));

const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const VALID_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'];

interface AuthPayload {
  userId: number;
  username: string;
  fullName: string;
  role: string;
  exp: number;
}

interface AuthedRequest extends Request {
  user?: AuthPayload;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function signToken(payload: AuthPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): AuthPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as AuthPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({error: 'Authentication required. Please sign in.'});
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({error: 'Invalid or expired session token.'});
    return;
  }
  req.user = payload;
  next();
}

function extractFilters(query: Request['query']): AnalyticsFilters {
  const str = (key: string) => (typeof query[key] === 'string' ? query[key]!.trim() : '');
  return {
    date_from: str('date_from'),
    date_to: str('date_to'),
    restaurant_id: str('restaurant_id'),
    category: str('category') || 'All',
    customer_id: str('customer_id'),
    status: str('status') || 'All',
    payment_method: str('payment_method') || 'All',
    q: str('q'),
  };
}

// Public status & landing KPIs
app.get('/api/public/overview', (_req, res) => {
  const overview = computeOverviewMetrics({});
  const userCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as {cnt: number}).cnt;
  res.json({kpis: overview.kpis, has_users: userCnt > 0});
});

app.post('/api/public/contact', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!name || !email.includes('@') || !message) {
    res.status(400).json({error: 'Please provide your name, a valid email, and a message.'});
    return;
  }
  res.json({message: `Thank you, ${name}. Your inquiry has been received.`});
});

// Auth routes
app.get('/api/auth/status', (req: AuthedRequest, res) => {
  const userCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as {cnt: number}).cnt;
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = token ? verifyToken(token) : null;
  res.json({has_users: userCnt > 0, authenticated: Boolean(user), user});
});

app.post('/api/auth/register', (req, res) => {
  const fullName = String(req.body?.full_name || '').trim();
  const username = String(req.body?.username || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!fullName || username.length < 3 || !email.includes('@') || password.length < 6) {
    res.status(400).json({error: 'Full name, username (3+ chars), valid email, and password (6+ chars) are required.'});
    return;
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(username, email) as {id: number} | undefined;
  if (existing) {
    res.status(409).json({error: 'Username or email is already registered.'});
    return;
  }

  const userCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as {cnt: number}).cnt;
  const role = userCount === 0 ? 'admin' : 'analyst';
  const hash = hashPassword(password);
  const created = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO users (username, email, full_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(username, email, fullName, hash, role, created);

  const payload: AuthPayload = {
    userId: Number(result.lastInsertRowid),
    username,
    fullName,
    role,
    exp: Date.now() + 12 * 3600 * 1000,
  };
  const token = signToken(payload);
  res.status(201).json({token, user: payload});
});

app.post('/api/auth/login', (req, res) => {
  const identifier = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) {
    res.status(400).json({error: 'Username/email and password are required.'});
    return;
  }

  const user = db
    .prepare('SELECT id, username, email, full_name, password_hash, role FROM users WHERE username = ? OR email = ?')
    .get(identifier, identifier.toLowerCase()) as
    | {id: number; username: string; email: string; full_name: string; password_hash: string; role: string}
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({error: 'Invalid username or password.'});
    return;
  }

  const payload: AuthPayload = {
    userId: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
    exp: Date.now() + 12 * 3600 * 1000,
  };
  res.json({token: signToken(payload), user: payload});
});

// Protected Filter Options & Analytics
app.get('/api/filter-options', requireAuth, (_req, res) => {
  const restaurants = db.prepare('SELECT id, name FROM restaurants ORDER BY name ASC').all();
  const customers = db.prepare('SELECT id, name FROM customers ORDER BY name ASC').all();
  const categories = (db.prepare('SELECT DISTINCT category FROM food_items ORDER BY category ASC').all() as Array<{category: string}>).map(
    (r) => r.category,
  );
  res.json({
    restaurants,
    customers,
    categories,
    statuses: VALID_STATUSES,
    payment_methods: ['UPI', 'Credit Card', 'Debit Card', 'Cash on Delivery', 'Wallet'],
  });
});

app.get('/api/analytics/overview', requireAuth, (req, res) => {
  res.json(computeOverviewMetrics(extractFilters(req.query)));
});

app.get('/api/analytics/delivery', requireAuth, (req, res) => {
  res.json(computeDeliveryAnalysis(extractFilters(req.query)));
});

app.get('/api/analytics/food', requireAuth, (req, res) => {
  res.json(computeFoodAnalysis(extractFilters(req.query)));
});

app.get('/api/analytics/revenue', requireAuth, (req, res) => {
  res.json(computeRevenueAnalytics(extractFilters(req.query)));
});

app.get('/api/analytics/insights', requireAuth, (req, res) => {
  res.json(getAiInsights(extractFilters(req.query)));
});

app.post('/api/insights/predict', requireAuth, (req, res) => {
  const restaurantId = Number(req.body?.restaurant_id || 1);
  const distanceKm = Number(req.body?.distance_km || 4);
  const quantity = Number(req.body?.quantity || 1);
  const orderHour = Number(req.body?.order_hour ?? 19);
  const crossZone = Boolean(req.body?.cross_zone);

  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 40) {
    res.status(400).json({error: 'Distance must be between 0.1 and 40 km.'});
    return;
  }

  res.json(
    predictDeliveryDuration({
      restaurant_id: restaurantId,
      distance_km: distanceKm,
      quantity: Math.max(1, Math.min(20, quantity)),
      order_hour: Math.max(0, Math.min(23, orderHour)),
      cross_zone: crossZone,
    }),
  );
});

// Orders CRUD
app.get('/api/orders', requireAuth, (req, res) => {
  const orders = queryFilteredOrders(extractFilters(req.query));
  res.json({orders, count: orders.length});
});

app.post('/api/orders', requireAuth, (req, res) => {
  const customerId = Number(req.body?.customer_id);
  const restaurantId = Number(req.body?.restaurant_id);
  const foodItemId = Number(req.body?.food_item_id);
  const quantity = Number(req.body?.quantity || 1);
  const deliveryMinutes = Number(req.body?.delivery_minutes || 30);
  const status = String(req.body?.status || 'Pending').trim();
  const paymentMethod = String(req.body?.payment_method || 'UPI').trim();
  const orderDateRaw = String(req.body?.order_date || '').trim();

  if (!VALID_STATUSES.includes(status)) {
    res.status(400).json({error: 'Invalid order status.'});
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    res.status(400).json({error: 'Quantity must be between 1 and 50.'});
    return;
  }
  if (!Number.isFinite(deliveryMinutes) || deliveryMinutes < 0 || deliveryMinutes > 240) {
    res.status(400).json({error: 'Delivery time must be between 0 and 240 minutes.'});
    return;
  }

  const cust = db.prepare('SELECT id FROM customers WHERE id = ?').get(customerId);
  const rest = db.prepare('SELECT id FROM restaurants WHERE id = ?').get(restaurantId);
  const item = db.prepare('SELECT id, price FROM food_items WHERE id = ?').get(foodItemId) as {id: number; price: number} | undefined;
  if (!cust || !rest || !item) {
    res.status(404).json({error: 'Customer, restaurant, or food item not found.'});
    return;
  }

  const now = new Date();
  const formattedDate = orderDateRaw
    ? `${orderDateRaw.slice(0, 10)} 19:30`
    : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const totalAmount = Number((item.price * quantity).toFixed(2));
  const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS mx FROM orders').get() as {mx: number};
  const orderCode = `FP-${1001 + maxRow.mx}`;

  const orderRes = db
    .prepare(
      'INSERT INTO orders (order_code, customer_id, restaurant_id, order_date, status, total_amount, customer_rating, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
    )
    .run(orderCode, customerId, restaurantId, formattedDate, status, totalAmount, status === 'Delivered' ? 4.6 : null, '');
  const orderId = Number(orderRes.lastInsertRowid);

  db.prepare('INSERT INTO order_items (order_id, food_item_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)').run(
    orderId,
    foodItemId,
    quantity,
    item.price,
    totalAmount,
  );
  const actual = status === 'Cancelled' ? 0 : Math.round(deliveryMinutes);
  const delayed = actual > SLA_MINUTES && status !== 'Cancelled' ? 1 : 0;
  db.prepare(
    'INSERT INTO delivery_details (order_id, estimated_minutes, actual_minutes, distance_km, delivery_partner, is_delayed, delay_reason) VALUES (?, 35, ?, 4.0, ?, ?, ?)',
  ).run(orderId, actual, 'Arun K.', delayed, delayed ? 'Route Variance' : null);
  const payStatus = status === 'Cancelled' ? 'Refunded' : status === 'Delivered' ? 'Paid' : 'Pending';
  db.prepare('INSERT INTO payments (order_id, payment_method, amount, payment_status, paid_at) VALUES (?, ?, ?, ?, ?)').run(
    orderId,
    paymentMethod,
    totalAmount,
    payStatus,
    payStatus === 'Paid' ? formattedDate : null,
  );

  res.status(201).json({message: `Order ${orderCode} created.`, id: orderId, order_code: orderCode});
});

app.put('/api/orders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, order_code, status FROM orders WHERE id = ?').get(id) as
    | {id: number; order_code: string; status: string}
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Order not found.'});
    return;
  }

  if (req.body?.status !== undefined) {
    const newStatus = String(req.body.status).trim();
    if (!VALID_STATUSES.includes(newStatus)) {
      res.status(400).json({error: 'Invalid order status.'});
      return;
    }
    db.prepare('UPDATE orders SET status = ?, customer_rating = COALESCE(customer_rating, ?) WHERE id = ?').run(
      newStatus,
      newStatus === 'Delivered' ? 4.5 : null,
      id,
    );
    const payStatus = newStatus === 'Cancelled' ? 'Refunded' : newStatus === 'Delivered' ? 'Paid' : 'Pending';
    db.prepare('UPDATE payments SET payment_status = ? WHERE order_id = ?').run(payStatus, id);
  }

  if (req.body?.delivery_minutes !== undefined) {
    const dm = Number(req.body.delivery_minutes);
    if (!Number.isFinite(dm) || dm < 0 || dm > 240) {
      res.status(400).json({error: 'Delivery minutes must be 0-240.'});
      return;
    }
    const delayed = dm > SLA_MINUTES ? 1 : 0;
    db.prepare('UPDATE delivery_details SET actual_minutes = ?, is_delayed = ? WHERE order_id = ?').run(Math.round(dm), delayed, id);
  }

  if (req.body?.quantity !== undefined) {
    const qty = Number(req.body.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      res.status(400).json({error: 'Quantity must be 1-50.'});
      return;
    }
    const oi = db.prepare('SELECT id, unit_price FROM order_items WHERE order_id = ? LIMIT 1').get(id) as
      | {id: number; unit_price: number}
      | undefined;
    if (oi) {
      const subtotal = Number((oi.unit_price * qty).toFixed(2));
      db.prepare('UPDATE order_items SET quantity = ?, subtotal = ? WHERE id = ?').run(qty, subtotal, oi.id);
      db.prepare('UPDATE orders SET total_amount = ? WHERE id = ?').run(subtotal, id);
      db.prepare('UPDATE payments SET amount = ? WHERE order_id = ?').run(subtotal, id);
    }
  }

  res.json({message: `Order ${existing.order_code} updated.`});
});

app.delete('/api/orders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT order_code FROM orders WHERE id = ?').get(id) as {order_code: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Order not found.'});
    return;
  }
  db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  res.json({message: `Order ${existing.order_code} deleted.`});
});

// Customers Analytics & CRUD
app.get('/api/customers', requireAuth, (req, res) => {
  res.json(computeCustomerAnalytics(extractFilters(req.query)));
});

app.post('/api/customers', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const zone = String(req.body?.city_zone || 'Central').trim();

  if (!name || !email.includes('@') || phone.length < 7) {
    res.status(400).json({error: 'Valid name, email, and phone are required.'});
    return;
  }
  if (db.prepare('SELECT id FROM customers WHERE email = ?').get(email)) {
    res.status(409).json({error: 'Customer email already exists.'});
    return;
  }
  const joined = new Date().toISOString().slice(0, 10);
  const result = db
    .prepare('INSERT INTO customers (name, email, phone, city_zone, joined_date, is_demo) VALUES (?, ?, ?, ?, ?, 0)')
    .run(name, email, phone, zone, joined);
  res.status(201).json({message: `Customer ${name} added.`, id: Number(result.lastInsertRowid)});
});

app.get('/api/customers/:id/orders', requireAuth, (req, res) => {
  const cid = String(req.params.id);
  const orders = queryFilteredOrders({customer_id: cid});
  res.json({orders});
});

app.delete('/api/customers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT name FROM customers WHERE id = ?').get(id) as {name: string} | undefined;
  if (!row) {
    res.status(404).json({error: 'Customer not found.'});
    return;
  }
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  res.json({message: `Customer ${row.name} removed.`});
});

// Restaurants & Menu CRUD
app.get('/api/restaurants', requireAuth, (req, res) => {
  res.json(computeRestaurantPerformance(extractFilters(req.query)));
});

app.post('/api/restaurants', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const cuisine = String(req.body?.cuisine_type || '').trim();
  const zone = String(req.body?.city_zone || 'Central').trim();
  const prep = Math.max(5, Math.min(60, Number(req.body?.avg_prep_time_min || 15)));
  if (!name || !cuisine) {
    res.status(400).json({error: 'Restaurant name and cuisine type are required.'});
    return;
  }
  if (db.prepare('SELECT id FROM restaurants WHERE name = ?').get(name)) {
    res.status(409).json({error: 'Restaurant already exists.'});
    return;
  }
  const result = db
    .prepare('INSERT INTO restaurants (name, cuisine_type, city_zone, avg_prep_time_min, rating, is_active, is_demo) VALUES (?, ?, ?, ?, 4.4, 1, 0)')
    .run(name, cuisine, zone, prep);
  res.status(201).json({message: `Restaurant ${name} added.`, id: Number(result.lastInsertRowid)});
});

app.delete('/api/restaurants/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT name FROM restaurants WHERE id = ?').get(id) as {name: string} | undefined;
  if (!row) {
    res.status(404).json({error: 'Restaurant not found.'});
    return;
  }
  db.prepare('DELETE FROM restaurants WHERE id = ?').run(id);
  res.json({message: `Restaurant ${row.name} removed.`});
});

app.post('/api/food-items', requireAuth, (req, res) => {
  const restId = Number(req.body?.restaurant_id);
  const name = String(req.body?.name || '').trim();
  const category = String(req.body?.category || '').trim();
  const price = Number(req.body?.price);
  const isVeg = req.body?.is_veg !== false ? 1 : 0;

  if (!restId || !name || !category || !Number.isFinite(price) || price <= 0) {
    res.status(400).json({error: 'Valid restaurant, name, category, and positive price are required.'});
    return;
  }
  if (!db.prepare('SELECT id FROM restaurants WHERE id = ?').get(restId)) {
    res.status(404).json({error: 'Restaurant not found.'});
    return;
  }
  const result = db
    .prepare('INSERT INTO food_items (restaurant_id, name, category, price, is_veg, is_available, is_demo) VALUES (?, ?, ?, ?, ?, 1, 0)')
    .run(restId, name, category, Number(price.toFixed(2)), isVeg);
  res.status(201).json({message: `Menu item ${name} added.`, id: Number(result.lastInsertRowid)});
});

app.delete('/api/food-items/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT name FROM food_items WHERE id = ?').get(id) as {name: string} | undefined;
  if (!row) {
    res.status(404).json({error: 'Food item not found.'});
    return;
  }
  db.prepare('DELETE FROM food_items WHERE id = ?').run(id);
  res.json({message: `Food item ${row.name} removed.`});
});

// CSV Import & Export
function parseCsvLines(csvText: string): string[][] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  });
}

const REQUIRED_CSV_COLS = [
  'customer_name',
  'restaurant_name',
  'food_item',
  'quantity',
  'price',
  'order_date',
  'delivery_minutes',
  'payment_method',
  'status',
];

app.post('/api/reports/upload-csv', requireAuth, (req, res) => {
  const csvText = String(req.body?.csv_text || '');
  if (!csvText.trim()) {
    res.status(400).json({error: 'Uploaded CSV content is empty.'});
    return;
  }
  const rows = parseCsvLines(csvText);
  if (rows.length < 2) {
    res.status(400).json({error: 'CSV must contain a header row and at least one data row.'});
    return;
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const missing = REQUIRED_CSV_COLS.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    res.status(400).json({error: `Missing required CSV columns: ${missing.join(', ')}`});
    return;
  }

  const idxOf = (col: string) => headers.indexOf(col);
  let imported = 0;
  const errors: string[] = [];

  db.exec('BEGIN TRANSACTION;');
  try {
    for (let rIdx = 1; rIdx < rows.length; rIdx++) {
      const cols = rows[rIdx];
      const custName = (cols[idxOf('customer_name')] || '').trim();
      const restName = (cols[idxOf('restaurant_name')] || '').trim();
      const itemName = (cols[idxOf('food_item')] || '').trim();
      const qty = Number(cols[idxOf('quantity')]);
      const price = Number(cols[idxOf('price')]);
      const delMin = Number(cols[idxOf('delivery_minutes')]);
      const payMethod = (cols[idxOf('payment_method')] || 'UPI').trim();
      let status = (cols[idxOf('status')] || 'Delivered').trim();
      const orderDateRaw = (cols[idxOf('order_date')] || '').trim();
      const catIdx = idxOf('category');
      const category = catIdx >= 0 && cols[catIdx] ? cols[catIdx].trim() : 'General';

      if (!custName || !restName || !itemName || !Number.isInteger(qty) || qty < 1 || !Number.isFinite(price) || price <= 0) {
        errors.push(`Row ${rIdx}: Invalid customer, restaurant, item, quantity, or price.`);
        continue;
      }
      if (!VALID_STATUSES.includes(status)) status = 'Delivered';
      const parsedDate = orderDateRaw.length >= 10 ? `${orderDateRaw.slice(0, 10)} 19:30` : new Date().toISOString().slice(0, 16).replace('T', ' ');

      let cust = db.prepare('SELECT id FROM customers WHERE name = ?').get(custName) as {id: number} | undefined;
      if (!cust) {
        const slug = custName.toLowerCase().replace(/[^a-z0-9]+/g, '.');
        const cRes = db
          .prepare('INSERT INTO customers (name, email, phone, city_zone, joined_date, is_demo) VALUES (?, ?, ?, ?, ?, 0)')
          .run(custName, `${slug}.${rIdx}.${Date.now()}@imported.foodpulse.local`, '+91 9000000000', 'Central', parsedDate.slice(0, 10));
        cust = {id: Number(cRes.lastInsertRowid)};
      }

      let rest = db.prepare('SELECT id FROM restaurants WHERE name = ?').get(restName) as {id: number} | undefined;
      if (!rest) {
        const rRes = db
          .prepare('INSERT INTO restaurants (name, cuisine_type, city_zone, avg_prep_time_min, rating, is_active, is_demo) VALUES (?, ?, ?, 15, 4.3, 1, 0)')
          .run(restName, category, 'Central');
        rest = {id: Number(rRes.lastInsertRowid)};
      }

      let fi = db.prepare('SELECT id FROM food_items WHERE name = ? AND restaurant_id = ?').get(itemName, rest.id) as
        | {id: number}
        | undefined;
      if (!fi) {
        const fRes = db
          .prepare('INSERT INTO food_items (restaurant_id, name, category, price, is_veg, is_available, is_demo) VALUES (?, ?, ?, ?, 1, 1, 0)')
          .run(rest.id, itemName, category, Number(price.toFixed(2)));
        fi = {id: Number(fRes.lastInsertRowid)};
      }

      const subtotal = Number((price * qty).toFixed(2));
      const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS mx FROM orders').get() as {mx: number};
      const code = `FP-CSV-${1001 + maxRow.mx}`;
      const oRes = db
        .prepare(
          'INSERT INTO orders (order_code, customer_id, restaurant_id, order_date, status, total_amount, customer_rating, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        )
        .run(code, cust.id, rest.id, parsedDate, status, subtotal, status === 'Delivered' ? 4.5 : null, 'Imported via CSV');
      const orderId = Number(oRes.lastInsertRowid);

      db.prepare('INSERT INTO order_items (order_id, food_item_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)').run(
        orderId,
        fi.id,
        qty,
        price,
        subtotal,
      );
      const actual = status === 'Cancelled' ? 0 : Math.max(5, Math.round(Number.isFinite(delMin) ? delMin : 30));
      const delayed = actual > SLA_MINUTES && status !== 'Cancelled' ? 1 : 0;
      db.prepare(
        'INSERT INTO delivery_details (order_id, estimated_minutes, actual_minutes, distance_km, delivery_partner, is_delayed, delay_reason) VALUES (?, 35, ?, 4.2, ?, ?, ?)',
      ).run(orderId, actual, 'Imported Dispatch', delayed, delayed ? 'CSV Imported' : null);
      db.prepare('INSERT INTO payments (order_id, payment_method, amount, payment_status, paid_at) VALUES (?, ?, ?, ?, ?)').run(
        orderId,
        payMethod,
        subtotal,
        status === 'Delivered' ? 'Paid' : 'Pending',
        status === 'Delivered' ? parsedDate : null,
      );
      imported += 1;
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({error: `Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`});
    return;
  }

  res.json({
    message: `Imported ${imported} order records into SQLite.`,
    imported_count: imported,
    error_count: errors.length,
    errors: errors.slice(0, 8),
  });
});

function toCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function sendCsvResponse(res: Response, filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csv = [headers.join(','), ...rows.map((r) => r.map(toCsvCell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}

app.get('/api/reports/export/orders', requireAuth, (req, res) => {
  const orders = queryFilteredOrders(extractFilters(req.query));
  sendCsvResponse(
    res,
    'foodpulse_orders_export.csv',
    ['order_code', 'customer_name', 'restaurant_name', 'food_item', 'category', 'quantity', 'total_amount', 'order_date', 'status', 'delivery_minutes', 'payment_method'],
    orders.map((o) => [
      o.order_code,
      o.customer_name,
      o.restaurant_name,
      o.food_item,
      o.category,
      o.quantity,
      o.total_amount,
      o.order_date,
      o.status,
      o.delivery_minutes,
      o.payment_method,
    ]),
  );
});

app.get('/api/reports/export/restaurants', requireAuth, (req, res) => {
  const data = computeRestaurantPerformance(extractFilters(req.query));
  sendCsvResponse(
    res,
    'foodpulse_restaurant_performance.csv',
    ['name', 'cuisine_type', 'city_zone', 'total_orders', 'total_revenue', 'avg_prep_time_min', 'avg_delivery_time', 'on_time_pct', 'rating', 'cancellation_rate'],
    data.performance.restaurants.map((r) => [
      r.name,
      r.cuisine_type,
      r.city_zone,
      r.total_orders,
      r.total_revenue,
      r.avg_prep_time_min,
      r.avg_delivery_time,
      r.on_time_pct,
      r.rating,
      r.cancellation_rate,
    ]),
  );
});

app.get('/api/reports/export/delivery', requireAuth, (req, res) => {
  const data = computeDeliveryAnalysis(extractFilters(req.query));
  sendCsvResponse(
    res,
    'foodpulse_delivery_analysis.csv',
    ['order_code', 'restaurant_name', 'customer_name', 'actual_minutes', 'estimated_minutes', 'distance_km', 'delay_reason', 'date_str'],
    data.delayed_list.map((d) => [
      d.order_code,
      d.restaurant_name,
      d.customer_name,
      d.actual_minutes,
      d.estimated_minutes,
      d.distance_km,
      d.delay_reason,
      d.date_str,
    ]),
  );
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FoodPulse AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
