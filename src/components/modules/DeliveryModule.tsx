import {useEffect, useState} from 'react';
import {apiRequest, buildFilterQuery} from '../../api';
import type {GlobalFilters} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface DeliveryResponse {
  summary: {
    avg_delivery_time: number;
    fastest_delivery: number;
    slowest_delivery: number;
    on_time_pct: number;
    delayed_orders: number;
    total_evaluated: number;
  };
  restaurant_comparison: {labels: string[]; values: number[]};
  day_performance: {labels: string[]; values: number[]};
  distribution: {labels: string[]; values: number[]};
  trend: {labels: string[]; values: number[]};
  delayed_list: Array<{
    order_code: string;
    restaurant_name: string;
    customer_name: string;
    actual_minutes: number;
    estimated_minutes: number;
    distance_km: number;
    delay_reason: string;
    date_str: string;
  }>;
}

export function DeliveryModule({token, filters, refreshTick}: {token: string; filters: GlobalFilters; refreshTick: number}) {
  const [data, setData] = useState<DeliveryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<DeliveryResponse>(`/api/analytics/delivery${buildFilterQuery(filters)}`, token)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  if (loading && !data) {
    return <div className="glass-surface rounded-xl p-8 text-center text-sm text-slate-400">Analyzing delivery metrics...</div>;
  }
  if (!data) return null;
  const s = data.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Delivery Time Analysis</h1>
        <p className="text-xs text-slate-400 mt-1">
          Evaluated across {s.total_evaluated} active/completed deliveries · 40-minute SLA benchmark
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Delivery Time</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{s.avg_delivery_time} min</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Fastest Delivery</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-400 mt-1">{s.fastest_delivery} min</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Slowest Delivery</p>
          <p className="text-2xl font-bold font-mono-num text-rose-400 mt-1">{s.slowest_delivery} min</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">On-Time Rate</p>
          <p className="text-2xl font-bold font-mono-num text-[#F97316] mt-1">{s.on_time_pct}%</p>
        </div>
        <div className="glass-surface rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-400">Delayed (&gt;40m)</p>
          <p className="text-2xl font-bold font-mono-num text-rose-400 mt-1">{s.delayed_orders}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Delivery Time Trend (Avg Minutes)</h2>
          <ChartCanvas type="line" labels={data.trend.labels} values={data.trend.values} datasetLabel="Avg Minutes" />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Delivery Duration Distribution</h2>
          <ChartCanvas type="bar" labels={data.distribution.labels} values={data.distribution.values} datasetLabel="Orders" color="#8B5CF6" />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Restaurant-Wise Avg Delivery (min)</h2>
          <ChartCanvas
            type="bar"
            labels={data.restaurant_comparison.labels}
            values={data.restaurant_comparison.values}
            datasetLabel="Avg Minutes"
            color="#F97316"
          />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Performance by Day of Week (min)</h2>
          <ChartCanvas
            type="bar"
            labels={data.day_performance.labels}
            values={data.day_performance.values}
            datasetLabel="Avg Minutes"
            color="#10B981"
          />
        </div>
      </div>

      <div className="glass-surface rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Delayed Orders Breakdown (&gt;40 min)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="pb-3 pr-4">Order ID</th>
                <th className="pb-3 pr-4">Restaurant</th>
                <th className="pb-3 pr-4">Customer</th>
                <th className="pb-3 pr-4 text-right">Actual</th>
                <th className="pb-3 pr-4 text-right">Estimated</th>
                <th className="pb-3 pr-4 text-right">Distance</th>
                <th className="pb-3">Cause</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.delayed_list.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No delayed orders in the current filter window.
                  </td>
                </tr>
              ) : (
                data.delayed_list.map((d) => (
                  <tr key={d.order_code} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono-num text-xs font-semibold text-white">{d.order_code}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{d.restaurant_name}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{d.customer_name}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-rose-400">{d.actual_minutes} min</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-slate-400">{d.estimated_minutes} min</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-slate-300">{d.distance_km} km</td>
                    <td className="py-2.5 text-xs text-slate-400">{d.delay_reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
