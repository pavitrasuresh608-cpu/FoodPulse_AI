import {useEffect, useState} from 'react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {GlobalFilters, OrderRecord, OverviewKpis} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface OverviewResponse {
  kpis: OverviewKpis;
  revenue_trend: {labels: string[]; values: number[]};
  orders_by_day: {labels: string[]; values: number[]};
  status_breakdown: {labels: string[]; values: number[]};
  popular_categories: {labels: string[]; values: number[]};
  recent_orders: OrderRecord[];
}

interface OverviewModuleProps {
  token: string;
  filters: GlobalFilters;
  refreshTick: number;
  onNavigateOrders: () => void;
}

export function statusTextColor(status: string): string {
  switch (status) {
    case 'Delivered':
      return 'text-emerald-400';
    case 'Cancelled':
      return 'text-rose-400';
    case 'Out for Delivery':
      return 'text-violet-400';
    case 'Preparing':
      return 'text-amber-400';
    case 'Confirmed':
      return 'text-sky-400';
    default:
      return 'text-slate-400';
  }
}

export function OverviewModule({token, filters, refreshTick, onNavigateOrders}: OverviewModuleProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<OverviewResponse>(`/api/analytics/overview${buildFilterQuery(filters)}`, token)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview metrics');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({length: 8}).map((_, i) => (
            <div key={i} className="glass-surface rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-surface rounded-xl p-6 text-sm text-rose-300 border border-rose-500/30">{error}</div>
    );
  }

  if (!data) return null;
  const k = data.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Overview Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Live SQLite metrics · Demo & recorded orders synchronized with active filters
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateOrders}
          className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
        >
          Manage Orders
        </button>
      </div>

      {/* 8 Core KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Orders</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1.5">{k.total_orders}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Revenue</p>
          <p className="text-2xl font-bold font-mono-num text-[#F97316] mt-1.5">{formatINR(k.total_revenue)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Delivery Time</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1.5">{k.avg_delivery_time} min</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">On-Time Delivery</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-400 mt-1.5">{k.on_time_pct}%</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Completed Orders</p>
          <p className="text-xl font-bold font-mono-num text-white mt-1.5">{k.completed_orders}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Cancelled Orders</p>
          <p className="text-xl font-bold font-mono-num text-rose-400 mt-1.5">{k.cancelled_orders}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Active Restaurants</p>
          <p className="text-xl font-bold font-mono-num text-white mt-1.5">{k.active_restaurants}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Customer Rating</p>
          <p className="text-xl font-bold font-mono-num text-amber-400 mt-1.5">{k.avg_rating} / 5.0</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="glass-surface rounded-xl p-5 lg:col-span-8">
          <h2 className="text-sm font-semibold text-white mb-4">Revenue Trend (Daily)</h2>
          <ChartCanvas
            type="line"
            labels={data.revenue_trend.labels}
            values={data.revenue_trend.values}
            datasetLabel="Revenue (₹)"
            color="#F97316"
          />
        </div>
        <div className="glass-surface rounded-xl p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-white mb-4">Order Status Distribution</h2>
          <ChartCanvas
            type="doughnut"
            labels={data.status_breakdown.labels}
            values={data.status_breakdown.values}
          />
        </div>
        <div className="glass-surface rounded-xl p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-white mb-4">Orders by Day of Week</h2>
          <ChartCanvas
            type="bar"
            labels={data.orders_by_day.labels}
            values={data.orders_by_day.values}
            datasetLabel="Orders"
            color="#8B5CF6"
          />
        </div>
        <div className="glass-surface rounded-xl p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-white mb-4">Popular Food Categories</h2>
          <ChartCanvas
            type="bar"
            labels={data.popular_categories.labels}
            values={data.popular_categories.values}
            datasetLabel="Units Sold"
            color="#FB7185"
          />
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="glass-surface rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white">Recent Orders</h2>
          <button
            type="button"
            onClick={onNavigateOrders}
            className="text-xs font-medium text-[#F97316] hover:underline cursor-pointer"
          >
            Open full order table
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="pb-3 pr-4">Order ID</th>
                <th className="pb-3 pr-4">Customer</th>
                <th className="pb-3 pr-4">Restaurant</th>
                <th className="pb-3 pr-4">Food Item</th>
                <th className="pb-3 pr-4 text-right">Qty</th>
                <th className="pb-3 pr-4 text-right">Amount</th>
                <th className="pb-3 pr-4 text-right">Delivery</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.recent_orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No orders match your selected filters.
                  </td>
                </tr>
              ) : (
                data.recent_orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 pr-4 font-mono-num text-xs font-semibold text-white">{o.order_code}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{o.customer_name}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{o.restaurant_name}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{o.food_item}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-slate-200">{o.quantity}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-white">{formatINR(o.total_amount)}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-slate-300">
                      {o.delivery_minutes ? `${o.delivery_minutes} min` : '—'}
                    </td>
                    <td className={`py-2.5 text-xs font-semibold ${statusTextColor(o.status)}`}>{o.status}</td>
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
