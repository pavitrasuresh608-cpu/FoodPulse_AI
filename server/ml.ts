import {db} from './db.ts';
import {type AnalyticsFilters, queryFilteredOrders, SLA_MINUTES} from './analytics.ts';

const MIN_TRAINING_SAMPLES = 25;

function fitLinearRegressionOLS(X: number[][], y: number[]): {weights: number[]; mae: number; r2: number} {
  const n = X.length;
  const p = X[0].length + 1; // intercept + features
  const Xb = X.map((row) => [1, ...row]);

  // Normal equation (X^T X + ridge) w = X^T y
  const XtX: number[][] = Array.from({length: p}, () => Array(p).fill(0));
  const Xty: number[] = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      Xty[j] += Xb[i][j] * y[i];
      for (let k = 0; k < p; k++) {
        XtX[j][k] += Xb[i][j] * Xb[i][k];
      }
    }
  }

  for (let j = 1; j < p; j++) {
    XtX[j][j] += 1e-4; // light L2 ridge regularization for stability
  }

  // Gaussian elimination with partial pivoting
  const aug = XtX.map((row, i) => [...row, Xty[i]]);
  for (let col = 0; col < p; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < p; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[pivotRow][col])) {
        pivotRow = row;
      }
    }
    [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];

    const pivot = aug[col][col] || 1e-8;
    for (let j = col; j <= p; j++) {
      aug[col][j] /= pivot;
    }
    for (let row = 0; row < p; row++) {
      if (row !== col) {
        const factor = aug[row][col];
        for (let j = col; j <= p; j++) {
          aug[row][j] -= factor * aug[col][j];
        }
      }
    }
  }

  const weights = aug.map((row) => row[p]);
  const meanY = y.reduce((s, v) => s + v, 0) / n;
  let absErr = 0;
  let ssRes = 0;
  let ssTot = 0;

  for (let i = 0; i < n; i++) {
    let pred = 0;
    for (let j = 0; j < p; j++) {
      pred += Xb[i][j] * weights[j];
    }
    const err = y[i] - pred;
    absErr += Math.abs(err);
    ssRes += err * err;
    ssTot += (y[i] - meanY) ** 2;
  }

  return {
    weights,
    mae: Number((absErr / n).toFixed(2)),
    r2: Number((ssTot > 0 ? 1 - ssRes / ssTot : 0).toFixed(3)),
  };
}

export function predictDeliveryDuration(params: {
  restaurant_id: number;
  distance_km: number;
  quantity: number;
  order_hour: number;
  cross_zone: boolean;
}) {
  const rows = queryFilteredOrders({});
  const valid = rows.filter((r) => r.status !== 'Cancelled' && r.delivery_minutes > 0);
  if (valid.length < MIN_TRAINING_SAMPLES) {
    return {
      status: 'insufficient_data',
      message: `At least ${MIN_TRAINING_SAMPLES} completed deliveries are required to train the model (currently ${valid.length}).`,
      sample_count: valid.length,
    };
  }

  const rest = db.prepare('SELECT name, avg_prep_time_min FROM restaurants WHERE id = ?').get(params.restaurant_id) as
    | {name: string; avg_prep_time_min: number}
    | undefined;
  const prepMin = rest ? rest.avg_prep_time_min : 15;

  const X = valid.map((r) => [
    r.distance_km,
    r.restaurant_prep_min,
    r.quantity,
    [13, 14, 19, 20, 21].includes(r.hour) ? 1 : 0,
    r.restaurant_zone !== r.customer_zone ? 1 : 0,
  ]);
  const y = valid.map((r) => r.delivery_minutes);

  const {weights, mae, r2} = fitLinearRegressionOLS(X, y);
  const isPeak = [13, 14, 19, 20, 21].includes(params.order_hour) ? 1 : 0;
  const cross = params.cross_zone ? 1 : 0;

  const rawPred =
    weights[0] +
    weights[1] * params.distance_km +
    weights[2] * prepMin +
    weights[3] * params.quantity +
    weights[4] * isPeak +
    weights[5] * cross;

  const predictedMinutes = Math.max(12, Math.round(rawPred));
  const riskLevel =
    predictedMinutes <= 34 ? 'On-Time' : predictedMinutes <= SLA_MINUTES ? 'Watchlist' : 'High Delay Risk';

  return {
    status: 'ok',
    predicted_minutes: predictedMinutes,
    risk_level: riskLevel,
    sla_minutes: SLA_MINUTES,
    restaurant_name: rest?.name ?? 'Selected Restaurant',
    model_metrics: {
      algorithm: 'Multivariable OLS Linear Regression',
      training_samples: valid.length,
      mae_minutes: mae,
      r2_score: r2,
      coefficients: {
        distance_km: Number(weights[1].toFixed(2)),
        prep_time_min: Number(weights[2].toFixed(2)),
        quantity: Number(weights[3].toFixed(2)),
        peak_hour_impact: Number(weights[4].toFixed(2)),
        cross_zone_impact: Number(weights[5].toFixed(2)),
      },
    },
  };
}

export function getAiInsights(filters: AnalyticsFilters = {}) {
  const rows = queryFilteredOrders(filters);
  if (rows.length < 10) {
    return {
      sufficient_data: false,
      message: `Insufficient filtered records (${rows.length}). Broaden filters or add at least 10 orders for reliable pattern extraction.`,
      model_summary: null,
      delay_hotspots: [],
      popular_predictions: [],
      customer_trends: [],
      demand_by_hour: {labels: [], values: []},
    };
  }

  const valid = rows.filter((r) => r.status !== 'Cancelled' && r.delivery_minutes > 0);
  let modelSummary: Record<string, unknown>;
  if (valid.length >= MIN_TRAINING_SAMPLES) {
    const X = valid.map((r) => [
      r.distance_km,
      r.restaurant_prep_min,
      r.quantity,
      [13, 14, 19, 20, 21].includes(r.hour) ? 1 : 0,
      r.restaurant_zone !== r.customer_zone ? 1 : 0,
    ]);
    const y = valid.map((r) => r.delivery_minutes);
    const {weights, mae, r2} = fitLinearRegressionOLS(X, y);
    modelSummary = {
      trained: true,
      samples: valid.length,
      mae_minutes: mae,
      r2_score: r2,
      peak_penalty_min: Number(weights[4].toFixed(1)),
      per_km_min: Number(weights[1].toFixed(1)),
    };
  } else {
    modelSummary = {
      trained: false,
      samples: valid.length,
      message: `Need at least ${MIN_TRAINING_SAMPLES} completed deliveries in current selection to fit regression model (found ${valid.length}).`,
    };
  }

  const restDelayMap = new Map<string, {orders: number; sumMin: number; delayed: number}>();
  for (const r of valid) {
    const cur = restDelayMap.get(r.restaurant_name) ?? {orders: 0, sumMin: 0, delayed: 0};
    cur.orders += 1;
    cur.sumMin += r.delivery_minutes;
    if (r.delivery_minutes > SLA_MINUTES) cur.delayed += 1;
    restDelayMap.set(r.restaurant_name, cur);
  }

  const delayHotspots = Array.from(restDelayMap.entries())
    .map(([name, v]) => ({
      restaurant_name: name,
      orders: v.orders,
      avg_minutes: Number((v.sumMin / v.orders).toFixed(1)),
      delay_rate: Number(((v.delayed / v.orders) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.delay_rate - a.delay_rate || b.avg_minutes - a.avg_minutes)
    .slice(0, 5);

  const nonCanc = rows.filter((r) => r.status !== 'Cancelled');
  const maxDate = nonCanc.length ? nonCanc.reduce((m, r) => (r.date_only > m ? r.date_only : m), nonCanc[0].date_only) : '';
  const cutoff14 = maxDate ? new Date(new Date(`${maxDate}T00:00:00`).getTime() - 14 * 86400000).toISOString().slice(0, 10) : '';

  const itemStats = new Map<string, {total_qty: number; recent_14d_qty: number; prior_qty: number; revenue: number}>();
  const hourCounts = new Map<number, number>();
  const custOrders = new Map<number, number>();

  for (const r of rows) {
    custOrders.set(r.customer_id, (custOrders.get(r.customer_id) ?? 0) + 1);
  }

  for (const r of nonCanc) {
    hourCounts.set(r.hour, (hourCounts.get(r.hour) ?? 0) + 1);
    const cur = itemStats.get(r.food_item) ?? {total_qty: 0, recent_14d_qty: 0, prior_qty: 0, revenue: 0};
    cur.total_qty += r.quantity;
    if (r.date_only >= cutoff14) cur.recent_14d_qty += r.quantity;
    else cur.prior_qty += r.quantity;
    cur.revenue += r.total_amount;
    itemStats.set(r.food_item, cur);
  }

  const popularPredictions = Array.from(itemStats.entries())
    .map(([food_item, v]) => ({food_item, ...v, revenue: Number(v.revenue.toFixed(2))}))
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 6);

  const sortedHours = Array.from(hourCounts.keys()).sort((a, b) => a - b);
  const demandLabels = sortedHours.map((h) => `${String(h).padStart(2, '0')}:00`);
  const demandValues = sortedHours.map((h) => hourCounts.get(h) ?? 0);

  const repeatShare = custOrders.size
    ? Number(((Array.from(custOrders.values()).filter((c) => c >= 2).length / custOrders.size) * 100).toFixed(1))
    : 0;
  let peakHour = '19:00';
  if (demandValues.length) {
    const maxIdx = demandValues.indexOf(Math.max(...demandValues));
    peakHour = demandLabels[maxIdx] ?? '19:00';
  }
  const topDish = popularPredictions[0]?.food_item ?? 'N/A';

  return {
    sufficient_data: true,
    model_summary: modelSummary,
    delay_hotspots: delayHotspots,
    popular_predictions: popularPredictions,
    customer_trends: [
      `Repeat ordering accounts for ${repeatShare}% of active customers in the selected dataset.`,
      `Peak order velocity concentrates around ${peakHour} across evening dinner windows.`,
      `${topDish} leads historical item demand and revenue contribution.`,
    ],
    demand_by_hour: {labels: demandLabels, values: demandValues},
  };
}
