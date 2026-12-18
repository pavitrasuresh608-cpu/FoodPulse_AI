import {useEffect, useState, type FormEvent} from 'react';
import {History, Plus, Trash2, X} from 'lucide-react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {GlobalFilters, OrderRecord} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface CustomerRow {
  customer_id: number;
  name: string;
  zone: string;
  total_orders: number;
  total_spent: number;
  avg_order_value: number;
  avg_rating: number | null;
  last_order: string;
  segment: string;
}

interface CustomersResponse {
  summary: {
    total_customers: number;
    new_customers: number;
    repeat_customers: number;
    avg_order_frequency: number;
    avg_spending: number;
    avg_rating: number;
  };
  segments: {labels: string[]; values: number[]};
  customer_rows: CustomerRow[];
}

export function CustomersModule({
  token,
  filters,
  refreshTick,
  onDataMutated,
  onNotify,
}: {
  token: string;
  filters: GlobalFilters;
  refreshTick: number;
  onDataMutated: () => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}) {
  const [data, setData] = useState<CustomersResponse | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [zone, setZone] = useState('Indiranagar');
  const [historyCust, setHistoryCust] = useState<CustomerRow | null>(null);
  const [historyOrders, setHistoryOrders] = useState<OrderRecord[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<CustomersResponse>(`/api/customers${buildFilterQuery(filters)}`, token)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load customers', 'error'));
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{message: string}>('/api/customers', token, {
        method: 'POST',
        body: JSON.stringify({name, email, phone, city_zone: zone}),
      });
      onNotify(res.message, 'success');
      setShowAdd(false);
      setName('');
      setEmail('');
      setPhone('');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add customer', 'error');
    }
  }

  async function handleDeleteCustomer(id: number) {
    try {
      const res = await apiRequest<{message: string}>(`/api/customers/${id}`, token, {method: 'DELETE'});
      onNotify(res.message, 'info');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function openHistory(c: CustomerRow) {
    setHistoryCust(c);
    try {
      const res = await apiRequest<{orders: OrderRecord[]}>(`/api/customers/${c.customer_id}/orders`, token);
      setHistoryOrders(res.orders);
    } catch {
      setHistoryOrders([]);
    }
  }

  if (!data) {
    return <div className="glass-surface rounded-xl p-8 text-center text-sm text-slate-400">Loading customer analytics...</div>;
  }
  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Customer Analytics & Management</h1>
          <p className="text-xs text-slate-400 mt-1">
            Segmentation by order frequency & spend with full customer-wise order history
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Customers</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{s.total_customers}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">New (30d)</p>
          <p className="text-2xl font-bold font-mono-num text-sky-400 mt-1">{s.new_customers}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Repeat Buyers</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-400 mt-1">{s.repeat_customers}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Frequency</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{s.avg_order_frequency}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Spending</p>
          <p className="text-2xl font-bold font-mono-num text-[#F97316] mt-1">{formatINR(s.avg_spending)}</p>
        </div>
        <div className="glass-surface rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Rating</p>
          <p className="text-2xl font-bold font-mono-num text-amber-400 mt-1">{s.avg_rating} / 5</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="glass-surface rounded-xl p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white mb-4">Customer Segmentation</h2>
          <ChartCanvas type="doughnut" labels={data.segments.labels} values={data.segments.values} />
        </div>

        <div className="glass-surface rounded-xl p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold text-white mb-4">Active Customers Leaderboard</h2>
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="pb-3 pr-3">Customer</th>
                  <th className="pb-3 pr-3">Segment</th>
                  <th className="pb-3 pr-3 text-right">Orders</th>
                  <th className="pb-3 pr-3 text-right">Spent</th>
                  <th className="pb-3 pr-3 text-right">Avg Spend</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.customer_rows.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-white">{c.name}</div>
                      <div className="text-xs text-slate-400">{c.zone} · Last {c.last_order}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs font-medium text-[#F97316]">{c.segment}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{c.total_orders}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-white">{formatINR(c.total_spent)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-slate-300">{formatINR(c.avg_order_value)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openHistory(c)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                        title="Order history"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomer(c.customer_id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                        title="Delete customer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Add Customer</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="space-y-4">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Customer full name"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="text"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="City zone"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2 text-xs font-semibold text-white cursor-pointer">
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-2xl rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-white">{historyCust.name} — Order History</h2>
                <p className="text-xs text-slate-400">
                  {historyCust.zone} · {historyCust.segment} · {historyOrders.length} orders
                </p>
              </div>
              <button type="button" onClick={() => setHistoryCust(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="pb-2">Order</th>
                    <th className="pb-2">Restaurant</th>
                    <th className="pb-2">Dish</th>
                    <th className="pb-2 text-right">Amount</th>
                    <th className="pb-2 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {historyOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2 font-mono-num text-xs text-white">{o.order_code}</td>
                      <td className="py-2 text-slate-300">{o.restaurant_name}</td>
                      <td className="py-2 text-slate-200">{o.food_item}</td>
                      <td className="py-2 text-right font-mono-num text-white">{formatINR(o.total_amount)}</td>
                      <td className="py-2 text-right font-mono-num text-xs text-slate-400">{o.date_only}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
