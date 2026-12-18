import {db} from './db.ts';

export const SLA_MINUTES = 40;

export interface AnalyticsFilters {
  date_from?: string;
  date_to?: string;
  restaurant_id?: string;
  category?: string;
  customer_id?: string;
  status?: string;
  payment_method?: string;
  q?: string;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  customer_id: number;
  customer_name: string;
  customer_zone: string;
  restaurant_id: number;
  restaurant_name: string;
  restaurant_prep_min: number;
  restaurant_zone: string;
  food_item_id: number | null;
  food_item: string;
  category: string;
  quantity: number;
  order_date: string;
  date_only: string;
  month_str: string;
  hour: number;
  status: string;
  total_amount: number;
  delivery_minutes: number;
  estimated_minutes: number;
  distance_km: number;
  is_delayed: boolean;
  delay_reason: string | null;
  payment_method: string;
  payment_status: string;
  customer_rating: number | null;
  is_demo: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_DISPLAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function queryFilteredOrders(filters: AnalyticsFilters = {}): OrderRecord[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters.date_from) {
    conditions.push('substr(o.order_date, 1, 10) >= ?');
    params.push(filters.date_from);
  }
  if (filters.date_to) {
    conditions.push('substr(o.order_date, 1, 10) <= ?');
    params.push(filters.date_to);
  }
  if (filters.restaurant_id && /^\d+$/.test(filters.restaurant_id)) {
    conditions.push('o.restaurant_id = ?');
    params.push(Number(filters.restaurant_id));
  }
  if (filters.customer_id && /^\d+$/.test(filters.customer_id)) {
    conditions.push('o.customer_id = ?');
    params.push(Number(filters.customer_id));
  }
  if (filters.status && filters.status !== 'All') {
    conditions.push('o.status = ?');
    params.push(filters.status);
  }
  if (filters.payment_method && filters.payment_method !== 'All') {
    conditions.push('p.payment_method = ?');
    params.push(filters.payment_method);
  }
  if (filters.category && filters.category !== 'All') {
    conditions.push('fi.category = ?');
    params.push(filters.category);
  }
  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(o.order_code) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(r.name) LIKE ? OR LOWER(COALESCE(fi.name, \'\')) LIKE ?)',
    );
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      o.id,
      o.order_code,
      o.customer_id,
      c.name AS customer_name,
      c.city_zone AS customer_zone,
      o.restaurant_id,
      r.name AS restaurant_name,
      r.avg_prep_time_min AS restaurant_prep_min,
      r.city_zone AS restaurant_zone,
      oi.food_item_id,
      COALESCE(fi.name, 'Mixed Items') AS food_item,
      COALESCE(fi.category, 'General') AS category,
      COALESCE(oi.quantity, 1) AS quantity,
      o.order_date,
      o.status,
      o.total_amount,
      COALESCE(d.actual_minutes, 0) AS delivery_minutes,
      COALESCE(d.estimated_minutes, 30) AS estimated_minutes,
      COALESCE(d.distance_km, 3.0) AS distance_km,
      COALESCE(d.is_delayed, 0) AS is_delayed,
      d.delay_reason,
      COALESCE(p.payment_method, 'UPI') AS payment_method,
      COALESCE(p.payment_status, 'Paid') AS payment_status,
      o.customer_rating,
      o.is_demo
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    JOIN restaurants r ON r.id = o.restaurant_id
    LEFT JOIN order_items oi ON oi.id = (
      SELECT id FROM order_items WHERE order_id = o.id ORDER BY id ASC LIMIT 1
    )
    LEFT JOIN food_items fi ON fi.id = oi.food_item_id
    LEFT JOIN delivery_details d ON d.order_id = o.id
    LEFT JOIN payments p ON p.order_id = o.id
    ${whereClause}
    ORDER BY o.order_date DESC, o.id DESC
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((row) => {
    const orderDate = String(row.order_date);
    const hourPart = Number(orderDate.slice(11, 13)) || 12;
    return {
      id: Number(row.id),
      order_code: String(row.order_code),
      customer_id: Number(row.customer_id),
      customer_name: String(row.customer_name),
      customer_zone: String(row.customer_zone),
      restaurant_id: Number(row.restaurant_id),
      restaurant_name: String(row.restaurant_name),
      restaurant_prep_min: Number(row.restaurant_prep_min),
      restaurant_zone: String(row.restaurant_zone),
      food_item_id: row.food_item_id != null ? Number(row.food_item_id) : null,
      food_item: String(row.food_item),
      category: String(row.category),
      quantity: Number(row.quantity),
      order_date: orderDate,
      date_only: orderDate.slice(0, 10),
      month_str: orderDate.slice(0, 7),
      hour: hourPart,
      status: String(row.status),
      total_amount: Number(row.total_amount),
      delivery_minutes: Number(row.delivery_minutes),
      estimated_minutes: Number(row.estimated_minutes),
      distance_km: Number(row.distance_km),
      is_delayed: Boolean(row.is_delayed),
      delay_reason: row.delay_reason != null ? String(row.delay_reason) : null,
      payment_method: String(row.payment_method),
      payment_status: String(row.payment_status),
      customer_rating: row.customer_rating != null ? Number(row.customer_rating) : null,
      is_demo: Boolean(row.is_demo),
    };
  });
}

function getWeekdayName(dateOnly: string): string {
  const dt = new Date(`${dateOnly}T12:00:00`);
  return WEEKDAYS[dt.getDay()] ?? 'Mon';
}

export function computeOverviewMetrics(filters: AnalyticsFilters = {}) {
  const rows = queryFilteredOrders(filters);
  const activeRestRow = db.prepare('SELECT COUNT(*) AS cnt FROM restaurants WHERE is_active = 1').get() as {cnt: number};

  const nonCancelled = rows.filter((r) => r.status !== 'Cancelled');
  const delivered = rows.filter((r) => r.status === 'Delivered');
  const cancelled = rows.filter((r) => r.status === 'Cancelled');
  const validDel = rows.filter((r) => r.status !== 'Cancelled' && r.delivery_minutes > 0);

  const totalRevenue = Number(nonCancelled.reduce((s, r) => s + r.total_amount, 0).toFixed(2));
  const avgDel = validDel.length
    ? Number((validDel.reduce((s, r) => s + r.delivery_minutes, 0) / validDel.length).toFixed(1))
    : 0;
  const onTimePct = validDel.length
    ? Number(((validDel.filter((r) => r.delivery_minutes <= SLA_MINUTES).length / validDel.length) * 100).toFixed(1))
    : 0;
  const rated = rows.filter((r) => r.customer_rating != null);
  const avgRating = rated.length
    ? Number((rated.reduce((s, r) => s + Number(r.customer_rating), 0) / rated.length).toFixed(2))
    : 0;

  const revByDate = new Map<string, number>();
  for (const r of nonCancelled) {
    revByDate.set(r.date_only, (revByDate.get(r.date_only) ?? 0) + r.total_amount);
  }
  const sortedDates = Array.from(revByDate.keys()).sort().slice(-21);

  const dayMap = new Map<string, number>(WEEKDAY_DISPLAY_ORDER.map((d) => [d, 0]));
  for (const r of rows) {
    const wd = getWeekdayName(r.date_only);
    dayMap.set(wd, (dayMap.get(wd) ?? 0) + 1);
  }

  const statusMap = new Map<string, number>();
  for (const r of rows) {
    statusMap.set(r.status, (statusMap.get(r.status) ?? 0) + 1);
  }

  const catMap = new Map<string, number>();
  for (const r of nonCancelled) {
    catMap.set(r.category, (catMap.get(r.category) ?? 0) + r.quantity);
  }
  const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);

  return {
    kpis: {
      total_orders: rows.length,
      total_revenue: totalRevenue,
      avg_delivery_time: avgDel,
      completed_orders: delivered.length,
      cancelled_orders: cancelled.length,
      active_restaurants: activeRestRow.cnt,
      avg_rating: avgRating,
      on_time_pct: onTimePct,
    },
    revenue_trend: {
      labels: sortedDates,
      values: sortedDates.map((d) => Number((revByDate.get(d) ?? 0).toFixed(2))),
    },
    orders_by_day: {
      labels: WEEKDAY_DISPLAY_ORDER,
      values: WEEKDAY_DISPLAY_ORDER.map((d) => dayMap.get(d) ?? 0),
    },
    status_breakdown: {
      labels: Array.from(statusMap.keys()),
      values: Array.from(statusMap.values()),
    },
    popular_categories: {
      labels: sortedCats.map((c) => c[0]),
      values: sortedCats.map((c) => c[1]),
    },
    recent_orders: rows.slice(0, 12),
  };
}

export function computeDeliveryAnalysis(filters: AnalyticsFilters = {}) {
  const rows = queryFilteredOrders(filters);
  const valid = rows.filter((r) => r.status !== 'Cancelled' && r.delivery_minutes > 0);
  if (!valid.length) {
    return {
      summary: {avg_delivery_time: 0, fastest_delivery: 0, slowest_delivery: 0, on_time_pct: 0, delayed_orders: 0, total_evaluated: 0},
      restaurant_comparison: {labels: [], values: []},
      day_performance: {labels: WEEKDAY_DISPLAY_ORDER, values: WEEKDAY_DISPLAY_ORDER.map(() => 0)},
      distribution: {labels: ['<=20 min', '21-30 min', '31-40 min', '41-50 min', '50+ min'], values: [0, 0, 0, 0, 0]},
      trend: {labels: [], values: []},
      delayed_list: [],
    };
  }

  const mins = valid.map((r) => r.delivery_minutes);
  const delayed = valid.filter((r) => r.delivery_minutes > SLA_MINUTES);

  const restAgg = new Map<string, {sum: number; cnt: number}>();
  const dayAgg = new Map<string, {sum: number; cnt: number}>();
  const trendAgg = new Map<string, {sum: number; cnt: number}>();
  const distBuckets = [0, 0, 0, 0, 0];

  for (const r of valid) {
    const curR = restAgg.get(r.restaurant_name) ?? {sum: 0, cnt: 0};
    curR.sum += r.delivery_minutes;
    curR.cnt += 1;
    restAgg.set(r.restaurant_name, curR);

    const wd = getWeekdayName(r.date_only);
    const curD = dayAgg.get(wd) ?? {sum: 0, cnt: 0};
    curD.sum += r.delivery_minutes;
    curD.cnt += 1;
    dayAgg.set(wd, curD);

    const curT = trendAgg.get(r.date_only) ?? {sum: 0, cnt: 0};
    curT.sum += r.delivery_minutes;
    curT.cnt += 1;
    trendAgg.set(r.date_only, curT);

    if (r.delivery_minutes <= 20) distBuckets[0]++;
    else if (r.delivery_minutes <= 30) distBuckets[1]++;
    else if (r.delivery_minutes <= 40) distBuckets[2]++;
    else if (r.delivery_minutes <= 50) distBuckets[3]++;
    else distBuckets[4]++;
  }

  const restSorted = Array.from(restAgg.entries())
    .map(([name, v]) => [name, Number((v.sum / v.cnt).toFixed(1))] as const)
    .sort((a, b) => a[1] - b[1]);

  const trendDates = Array.from(trendAgg.keys()).sort().slice(-20);

  return {
    summary: {
      avg_delivery_time: Number((mins.reduce((a, b) => a + b, 0) / mins.length).toFixed(1)),
      fastest_delivery: Math.min(...mins),
      slowest_delivery: Math.max(...mins),
      on_time_pct: Number(((valid.filter((r) => r.delivery_minutes <= SLA_MINUTES).length / valid.length) * 100).toFixed(1)),
      delayed_orders: delayed.length,
      total_evaluated: valid.length,
    },
    restaurant_comparison: {
      labels: restSorted.map((x) => x[0]),
      values: restSorted.map((x) => x[1]),
    },
    day_performance: {
      labels: WEEKDAY_DISPLAY_ORDER,
      values: WEEKDAY_DISPLAY_ORDER.map((d) => {
        const x = dayAgg.get(d);
        return x && x.cnt ? Number((x.sum / x.cnt).toFixed(1)) : 0;
      }),
    },
    distribution: {
      labels: ['<=20 min', '21-30 min', '31-40 min', '41-50 min', '50+ min'],
      values: distBuckets,
    },
    trend: {
      labels: trendDates,
      values: trendDates.map((d) => {
        const x = trendAgg.get(d)!;
        return Number((x.sum / x.cnt).toFixed(1));
      }),
    },
    delayed_list: delayed.slice(0, 15).map((r) => ({
      order_code: r.order_code,
      restaurant_name: r.restaurant_name,
      customer_name: r.customer_name,
      actual_minutes: r.delivery_minutes,
      estimated_minutes: r.estimated_minutes,
      distance_km: r.distance_km,
      delay_reason: r.delay_reason ?? 'Traffic / Prep Variance',
      date_str: r.date_only,
    })),
  };
}

export function computeCustomerAnalytics(filters: AnalyticsFilters = {}) {
  const allCustomers = db.prepare('SELECT * FROM customers ORDER BY name ASC').all() as Array<{
    id: number;
    name: string;
    email: string;
    phone: string;
    city_zone: string;
    joined_date: string;
    is_demo: number;
  }>;
  const rows = queryFilteredOrders(filters);
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const newCustomers = allCustomers.filter((c) => c.joined_date >= cutoff).length;

  const custMap = new Map<
    number,
    {
      customer_id: number;
      name: string;
      zone: string;
      total_orders: number;
      total_spent: number;
      rating_sum: number;
      rating_cnt: number;
      last_order: string;
    }
  >();

  for (const r of rows) {
    const cur = custMap.get(r.customer_id) ?? {
      customer_id: r.customer_id,
      name: r.customer_name,
      zone: r.customer_zone,
      total_orders: 0,
      total_spent: 0,
      rating_sum: 0,
      rating_cnt: 0,
      last_order: r.date_only,
    };
    cur.total_orders += 1;
    if (r.status !== 'Cancelled') cur.total_spent += r.total_amount;
    if (r.customer_rating != null) {
      cur.rating_sum += r.customer_rating;
      cur.rating_cnt += 1;
    }
    if (r.date_only > cur.last_order) cur.last_order = r.date_only;
    custMap.set(r.customer_id, cur);
  }

  const segCounts: Record<string, number> = {
    'VIP Champions': 0,
    'Loyal Repeat': 0,
    Occasional: 0,
    'New / Single-Order': 0,
  };

  const customerRows = Array.from(custMap.values())
    .map((c) => {
      const segment =
        c.total_orders >= 8 && c.total_spent >= 2000
          ? 'VIP Champions'
          : c.total_orders >= 4
            ? 'Loyal Repeat'
            : c.total_orders >= 2
              ? 'Occasional'
              : 'New / Single-Order';
      segCounts[segment] += 1;
      return {
        customer_id: c.customer_id,
        name: c.name,
        zone: c.zone,
        total_orders: c.total_orders,
        total_spent: Number(c.total_spent.toFixed(2)),
        avg_order_value: c.total_orders ? Number((c.total_spent / c.total_orders).toFixed(2)) : 0,
        avg_rating: c.rating_cnt ? Number((c.rating_sum / c.rating_cnt).toFixed(2)) : null,
        last_order: c.last_order,
        segment,
      };
    })
    .sort((a, b) => b.total_spent - a.total_spent || b.total_orders - a.total_orders);

  const repeatCustomers = customerRows.filter((c) => c.total_orders >= 2).length;
  const avgFreq = customerRows.length
    ? Number((customerRows.reduce((s, c) => s + c.total_orders, 0) / customerRows.length).toFixed(2))
    : 0;
  const avgSpending = customerRows.length
    ? Number((customerRows.reduce((s, c) => s + c.total_spent, 0) / customerRows.length).toFixed(2))
    : 0;
  const rated = rows.filter((r) => r.customer_rating != null);
  const avgRating = rated.length
    ? Number((rated.reduce((s, r) => s + Number(r.customer_rating), 0) / rated.length).toFixed(2))
    : 0;

  return {
    summary: {
      total_customers: allCustomers.length,
      new_customers: newCustomers,
      repeat_customers: repeatCustomers,
      avg_order_frequency: avgFreq,
      avg_spending: avgSpending,
      avg_rating: avgRating,
    },
    segments: {
      labels: Object.keys(segCounts),
      values: Object.values(segCounts),
    },
    customer_rows: customerRows,
    all_customers: allCustomers,
  };
}

export function computeRestaurantPerformance(filters: AnalyticsFilters = {}) {
  const restaurants = db.prepare('SELECT * FROM restaurants ORDER BY name ASC').all() as Array<{
    id: number;
    name: string;
    cuisine_type: string;
    city_zone: string;
    avg_prep_time_min: number;
    rating: number;
    is_active: number;
    is_demo: number;
  }>;
  const rows = queryFilteredOrders(filters);

  const perfRows = [];
  for (const rest of restaurants) {
    const rdf = rows.filter((r) => r.restaurant_id === rest.id);
    if (!rdf.length) continue;
    const nonCanc = rdf.filter((r) => r.status !== 'Cancelled');
    const validDel = rdf.filter((r) => r.status !== 'Cancelled' && r.delivery_minutes > 0);
    const cancCount = rdf.filter((r) => r.status === 'Cancelled').length;
    const revenue = Number(nonCanc.reduce((s, r) => s + r.total_amount, 0).toFixed(2));
    const avgDel = validDel.length
      ? Number((validDel.reduce((s, r) => s + r.delivery_minutes, 0) / validDel.length).toFixed(1))
      : 0;
    const onTimePct = validDel.length
      ? Number(((validDel.filter((r) => r.delivery_minutes <= SLA_MINUTES).length / validDel.length) * 100).toFixed(1))
      : 0;
    const rated = rdf.filter((r) => r.customer_rating != null);
    const avgRating = rated.length
      ? Number((rated.reduce((s, r) => s + Number(r.customer_rating), 0) / rated.length).toFixed(2))
      : rest.rating;
    const cancRate = Number(((cancCount / rdf.length) * 100).toFixed(1));
    const score = Number(
      Math.max(0, Math.min(100, (avgRating / 5) * 45 + (onTimePct / 100) * 35 + Math.max(0, 20 - cancRate))).toFixed(1),
    );

    perfRows.push({
      id: rest.id,
      name: rest.name,
      cuisine_type: rest.cuisine_type,
      city_zone: rest.city_zone,
      avg_prep_time_min: rest.avg_prep_time_min,
      total_orders: rdf.length,
      total_revenue: revenue,
      avg_delivery_time: avgDel,
      on_time_pct: onTimePct,
      rating: avgRating,
      cancellation_rate: cancRate,
      is_active: Boolean(rest.is_active),
      performance_score: score,
    });
  }

  perfRows.sort((a, b) => b.total_revenue - a.total_revenue || b.rating - a.rating);
  const foodItems = db
    .prepare(
      'SELECT fi.*, r.name AS restaurant_name FROM food_items fi JOIN restaurants r ON r.id = fi.restaurant_id ORDER BY fi.name ASC',
    )
    .all();

  return {
    performance: {
      restaurants: perfRows,
      charts: {
        labels: perfRows.map((r) => r.name),
        orders: perfRows.map((r) => r.total_orders),
        revenue: perfRows.map((r) => r.total_revenue),
        avg_delivery: perfRows.map((r) => r.avg_delivery_time),
      },
    },
    restaurants,
    food_items: foodItems,
  };
}

export function computeFoodAnalysis(filters: AnalyticsFilters = {}) {
  const rows = queryFilteredOrders(filters).filter((r) => r.status !== 'Cancelled');
  if (!rows.length) {
    return {
      top_10: [],
      least_ordered: [],
      categories: {labels: [], quantities: [], revenue: []},
      monthly_trends: {months: [], series: []},
    };
  }

  const itemMap = new Map<
    string,
    {name: string; category: string; orders_count: number; quantity_sold: number; revenue: number; rating_sum: number; rating_cnt: number}
  >();
  const catMap = new Map<string, {quantity: number; revenue: number}>();
  const monthSet = new Set<string>();

  for (const r of rows) {
    monthSet.add(r.month_str);
    const key = `${r.food_item}::${r.category}`;
    const cur = itemMap.get(key) ?? {
      name: r.food_item,
      category: r.category,
      orders_count: 0,
      quantity_sold: 0,
      revenue: 0,
      rating_sum: 0,
      rating_cnt: 0,
    };
    cur.orders_count += 1;
    cur.quantity_sold += r.quantity;
    cur.revenue += r.total_amount;
    if (r.customer_rating != null) {
      cur.rating_sum += r.customer_rating;
      cur.rating_cnt += 1;
    }
    itemMap.set(key, cur);

    const cCur = catMap.get(r.category) ?? {quantity: 0, revenue: 0};
    cCur.quantity += r.quantity;
    cCur.revenue += r.total_amount;
    catMap.set(r.category, cCur);
  }

  const sortedItems = Array.from(itemMap.values())
    .sort((a, b) => b.quantity_sold - a.quantity_sold || b.revenue - a.revenue)
    .map((item, idx) => ({
      rank: idx + 1,
      name: item.name,
      category: item.category,
      orders_count: item.orders_count,
      quantity_sold: item.quantity_sold,
      revenue: Number(item.revenue.toFixed(2)),
      avg_rating: item.rating_cnt ? Number((item.rating_sum / item.rating_cnt).toFixed(2)) : 4.4,
    }));

  const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1].quantity - a[1].quantity);
  const months = Array.from(monthSet).sort();
  const top4 = sortedItems.slice(0, 4).map((i) => i.name);

  const series = top4.map((dish) => ({
    name: dish,
    values: months.map((m) =>
      rows.filter((r) => r.food_item === dish && r.month_str === m).reduce((s, r) => s + r.quantity, 0),
    ),
  }));

  return {
    top_10: sortedItems.slice(0, 10),
    least_ordered: sortedItems.length > 5 ? sortedItems.slice(-5).reverse() : sortedItems,
    categories: {
      labels: sortedCats.map((c) => c[0]),
      quantities: sortedCats.map((c) => c[1].quantity),
      revenue: sortedCats.map((c) => Number(c[1].revenue.toFixed(2))),
    },
    monthly_trends: {months, series},
  };
}

export function computeRevenueAnalytics(filters: AnalyticsFilters = {}) {
  const nonCanc = queryFilteredOrders(filters).filter((r) => r.status !== 'Cancelled');
  if (!nonCanc.length) {
    return {
      summary: {total_revenue: 0, daily_revenue: 0, weekly_revenue: 0, monthly_revenue: 0, avg_order_value: 0},
      daily_series: {labels: [], values: []},
      restaurant_revenue: {labels: [], values: []},
      category_revenue: {labels: [], values: []},
      payment_methods: {labels: [], revenue: [], counts: []},
    };
  }

  const maxDate = nonCanc.reduce((m, r) => (r.date_only > m ? r.date_only : m), nonCanc[0].date_only);
  const maxTime = new Date(`${maxDate}T23:59:59`).getTime();
  const dayAgo = new Date(maxTime - 1 * 86400000).toISOString().slice(0, 10);
  const weekAgo = new Date(maxTime - 7 * 86400000).toISOString().slice(0, 10);
  const monthAgo = new Date(maxTime - 30 * 86400000).toISOString().slice(0, 10);

  const totalRev = nonCanc.reduce((s, r) => s + r.total_amount, 0);
  const dailyRev = nonCanc.filter((r) => r.date_only >= dayAgo).reduce((s, r) => s + r.total_amount, 0);
  const weeklyRev = nonCanc.filter((r) => r.date_only >= weekAgo).reduce((s, r) => s + r.total_amount, 0);
  const monthlyRev = nonCanc.filter((r) => r.date_only >= monthAgo).reduce((s, r) => s + r.total_amount, 0);

  const dailyMap = new Map<string, number>();
  const restMap = new Map<string, number>();
  const catMap = new Map<string, number>();
  const payMap = new Map<string, {rev: number; cnt: number}>();

  for (const r of nonCanc) {
    dailyMap.set(r.date_only, (dailyMap.get(r.date_only) ?? 0) + r.total_amount);
    restMap.set(r.restaurant_name, (restMap.get(r.restaurant_name) ?? 0) + r.total_amount);
    catMap.set(r.category, (catMap.get(r.category) ?? 0) + r.total_amount);
    const pm = payMap.get(r.payment_method) ?? {rev: 0, cnt: 0};
    pm.rev += r.total_amount;
    pm.cnt += 1;
    payMap.set(r.payment_method, pm);
  }

  const dailyDates = Array.from(dailyMap.keys()).sort().slice(-30);
  const restSorted = Array.from(restMap.entries()).sort((a, b) => b[1] - a[1]);
  const catSorted = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
  const paySorted = Array.from(payMap.entries()).sort((a, b) => b[1].rev - a[1].rev);

  return {
    summary: {
      total_revenue: Number(totalRev.toFixed(2)),
      daily_revenue: Number(dailyRev.toFixed(2)),
      weekly_revenue: Number(weeklyRev.toFixed(2)),
      monthly_revenue: Number(monthlyRev.toFixed(2)),
      avg_order_value: Number((totalRev / nonCanc.length).toFixed(2)),
    },
    daily_series: {
      labels: dailyDates,
      values: dailyDates.map((d) => Number((dailyMap.get(d) ?? 0).toFixed(2))),
    },
    restaurant_revenue: {
      labels: restSorted.map((x) => x[0]),
      values: restSorted.map((x) => Number(x[1].toFixed(2))),
    },
    category_revenue: {
      labels: catSorted.map((x) => x[0]),
      values: catSorted.map((x) => Number(x[1].toFixed(2))),
    },
    payment_methods: {
      labels: paySorted.map((x) => x[0]),
      revenue: paySorted.map((x) => Number(x[1].rev.toFixed(2))),
      counts: paySorted.map((x) => x[1].cnt),
    },
  };
}
