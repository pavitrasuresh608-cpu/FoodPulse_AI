import {useEffect, useState} from 'react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {GlobalFilters} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface RevenueResponse {
  summary: {
    total_revenue: number;
    daily_revenue: number;
    weekly_revenue: number;
    monthly_revenue: number;
    avg_order_value: number;
  };
  daily_series: {labels: string[]; values: number[]};
  restaurant_revenue: {labels: string[]; values: number[]};
  category_revenue: {labels: string[]; values: number[]};
  payment_methods: {labels: string[]; revenue: number[]; counts: number[]};
}

export function RevenueModule({token, filters, refreshTick}: {token: string; filters: GlobalFilters; refreshTick: number}) {
  const [data, setData] = useState<RevenueResponse | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<RevenueResponse>(`/api/analytics/revenue${buildFilterQuery(filters)}`, token).then((res) => {
      if (active) setData(res);
    });
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  if (!data) {
    return <div className="glass-surface rounded-xl p-8 text-center text-sm text-slate-400">Calculating revenue analytics...</div>;
  }
  const s = data.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Revenue & Financial Analytics</h1>
        <p className="text-xs text-slate-400 mt-1">
          Daily, weekly, and monthly revenue windows with payment method and category comparisons
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Revenue</p>
          <p className="text-2xl font-bold font-mono-num text-[#F97316] mt-1">{formatINR(s.total_revenue)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Daily (24h)</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{formatINR(s.daily_revenue)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Weekly (7d)</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{formatINR(s.weekly_revenue)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Monthly (30d)</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{formatINR(s.monthly_revenue)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-400">Avg Order Value</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-400 mt-1">{formatINR(s.avg_order_value)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Daily Revenue Trend</h2>
          <ChartCanvas type="line" labels={data.daily_series.labels} values={data.daily_series.values} datasetLabel="Revenue (₹)" />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Payment Method Revenue Share</h2>
          <ChartCanvas type="doughnut" labels={data.payment_methods.labels} values={data.payment_methods.revenue} />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Restaurant-Wise Revenue (₹)</h2>
          <ChartCanvas
            type="bar"
            labels={data.restaurant_revenue.labels}
            values={data.restaurant_revenue.values}
            datasetLabel="Revenue (₹)"
            color="#8B5CF6"
          />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Category-Wise Revenue (₹)</h2>
          <ChartCanvas
            type="bar"
            labels={data.category_revenue.labels}
            values={data.category_revenue.values}
            datasetLabel="Revenue (₹)"
            color="#FB7185"
          />
        </div>
      </div>
    </div>
  );
}
