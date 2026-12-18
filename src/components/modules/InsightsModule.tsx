import {useEffect, useState, type FormEvent} from 'react';
import {BrainCircuit} from 'lucide-react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {FilterOptions, GlobalFilters} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface InsightsResponse {
  sufficient_data: boolean;
  message?: string;
  model_summary: {
    trained: boolean;
    samples: number;
    mae_minutes?: number;
    r2_score?: number;
    peak_penalty_min?: number;
    per_km_min?: number;
    message?: string;
  } | null;
  delay_hotspots: Array<{restaurant_name: string; orders: number; avg_minutes: number; delay_rate: number}>;
  popular_predictions: Array<{food_item: string; total_qty: number; recent_14d_qty: number; prior_qty: number; revenue: number}>;
  customer_trends: string[];
  demand_by_hour: {labels: string[]; values: number[]};
}

interface PredictionResult {
  status: string;
  message?: string;
  predicted_minutes?: number;
  risk_level?: string;
  sla_minutes?: number;
  restaurant_name?: string;
  model_metrics?: {
    algorithm: string;
    training_samples: number;
    mae_minutes: number;
    r2_score: number;
    coefficients: {
      distance_km: number;
      prep_time_min: number;
      quantity: number;
      peak_hour_impact: number;
      cross_zone_impact: number;
    };
  };
}

export function InsightsModule({
  token,
  filters,
  filterOptions,
  refreshTick,
}: {
  token: string;
  filters: GlobalFilters;
  filterOptions: FilterOptions | null;
  refreshTick: number;
}) {
  const [data, setData] = useState<InsightsResponse | null>(null);
  const [restId, setRestId] = useState('');
  const [distanceKm, setDistanceKm] = useState('4.5');
  const [quantity, setQuantity] = useState('2');
  const [orderHour, setOrderHour] = useState('20');
  const [crossZone, setCrossZone] = useState(false);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<InsightsResponse>(`/api/analytics/insights${buildFilterQuery(filters)}`, token).then((res) => {
      if (active) setData(res);
    });
    if (!restId && filterOptions?.restaurants.length) {
      setRestId(String(filterOptions.restaurants[0].id));
    }
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick, filterOptions]);

  async function handlePredict(e: FormEvent) {
    e.preventDefault();
    setPredicting(true);
    try {
      const res = await apiRequest<PredictionResult>('/api/insights/predict', token, {
        method: 'POST',
        body: JSON.stringify({
          restaurant_id: Number(restId || 1),
          distance_km: Number(distanceKm),
          quantity: Number(quantity),
          order_hour: Number(orderHour),
          cross_zone: crossZone,
        }),
      });
      setPrediction(res);
    } finally {
      setPredicting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">AI-Based Insights & Delivery Predictor</h1>
        <p className="text-xs text-slate-400 mt-1">
          Explainable multivariable linear regression trained directly on real SQLite delivery history
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="glass-surface rounded-xl p-5 lg:col-span-5">
          <div className="flex items-center gap-2 mb-4">
            <BrainCircuit className="h-4 w-4 text-[#F97316]" />
            <h2 className="text-sm font-semibold text-white">Predict Expected Delivery Duration</h2>
          </div>

          <form onSubmit={handlePredict} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Restaurant</label>
              <select
                value={restId}
                onChange={(e) => setRestId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {filterOptions?.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Distance (km)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={30}
                  required
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Hour (0–23)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  required
                  value={orderHour}
                  onChange={(e) => setOrderHour(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={crossZone}
                onChange={(e) => setCrossZone(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900"
              />
              <span>Cross-zone delivery route</span>
            </label>
            <button
              type="submit"
              disabled={predicting}
              className="w-full rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
            >
              {predicting ? 'Fitting regression model...' : 'Predict Delivery Duration'}
            </button>
          </form>

          {prediction && (
            <div className="mt-4 pt-4 border-t border-slate-800/80">
              {prediction.status === 'insufficient_data' ? (
                <p className="text-xs text-amber-300">{prediction.message}</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-xs text-slate-400">Expected ETA · {prediction.restaurant_name}</p>
                      <p className="text-3xl font-bold font-mono-num text-white mt-0.5">
                        {prediction.predicted_minutes} min
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-[#F97316]">{prediction.risk_level}</p>
                      <p className="text-xs font-mono-num text-slate-400">
                        MAE ±{prediction.model_metrics?.mae_minutes}m · R² {prediction.model_metrics?.r2_score}
                      </p>
                    </div>
                  </div>
                  {prediction.model_metrics && (
                    <p className="text-xs text-slate-400">
                      Learned weights ({prediction.model_metrics.training_samples} samples): +
                      {prediction.model_metrics.coefficients.distance_km}m/km · +
                      {prediction.model_metrics.coefficients.peak_hour_impact}m peak · +
                      {prediction.model_metrics.coefficients.cross_zone_impact}m cross-zone
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="glass-surface rounded-xl p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold text-white mb-4">Hourly Order Demand Distribution</h2>
          {data && !data.sufficient_data ? (
            <div className="py-16 text-center text-sm text-amber-300">{data.message}</div>
          ) : (
            <ChartCanvas
              type="bar"
              labels={data?.demand_by_hour.labels ?? []}
              values={data?.demand_by_hour.values ?? []}
              datasetLabel="Orders"
              color="#F97316"
            />
          )}
        </div>
      </div>

      {data && data.sufficient_data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="glass-surface rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-3">Restaurants With Higher Delays</h2>
            <div className="divide-y divide-slate-800/70">
              {data.delay_hotspots.map((h) => (
                <div key={h.restaurant_name} className="py-2.5 flex justify-between text-xs">
                  <div>
                    <p className="text-white font-medium">{h.restaurant_name}</p>
                    <p className="text-slate-400">{h.orders} deliveries</p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-amber-400">{h.avg_minutes} min avg</p>
                    <p className="text-rose-400">{h.delay_rate}% delayed</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-3">Top Dish Demand Velocity</h2>
            <div className="divide-y divide-slate-800/70">
              {data.popular_predictions.map((p) => (
                <div key={p.food_item} className="py-2.5 flex justify-between text-xs">
                  <div>
                    <p className="text-white font-medium">{p.food_item}</p>
                    <p className="text-slate-400">14d: {p.recent_14d_qty} units · Prior: {p.prior_qty}</p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-white">{p.total_qty} sold</p>
                    <p className="text-[#F97316]">{formatINR(p.revenue)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-3">Customer & Model Diagnostics</h2>
            <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
              {data.customer_trends.map((t, i) => (
                <li key={i} className="pb-2.5 border-b border-slate-800/70 last:border-0">
                  {t}
                </li>
              ))}
              {data.model_summary && (
                <li className="text-slate-400 pt-1">
                  {data.model_summary.trained
                    ? `Regression fit on ${data.model_summary.samples} deliveries: MAE ±${data.model_summary.mae_minutes} min, R² = ${data.model_summary.r2_score}.`
                    : data.model_summary.message}
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
