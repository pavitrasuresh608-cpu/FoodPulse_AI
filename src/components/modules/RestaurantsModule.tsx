import {useEffect, useState, type FormEvent} from 'react';
import {Plus, Trash2, X} from 'lucide-react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {GlobalFilters} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface RestaurantPerf {
  id: number;
  name: string;
  cuisine_type: string;
  city_zone: string;
  avg_prep_time_min: number;
  total_orders: number;
  total_revenue: number;
  avg_delivery_time: number;
  on_time_pct: number;
  rating: number;
  cancellation_rate: number;
  performance_score: number;
}

interface RestaurantsResponse {
  performance: {
    restaurants: RestaurantPerf[];
    charts: {labels: string[]; orders: number[]; revenue: number[]; avg_delivery: number[]};
  };
  restaurants: Array<{id: number; name: string; cuisine_type: string; city_zone: string}>;
  food_items: Array<{id: number; restaurant_id: number; restaurant_name: string; name: string; category: string; price: number; is_veg: number}>;
}

export function RestaurantsModule({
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
  const [data, setData] = useState<RestaurantsResponse | null>(null);
  const [showAddRest, setShowAddRest] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);

  const [restName, setRestName] = useState('');
  const [cuisine, setCuisine] = useState('South Indian');
  const [zone, setZone] = useState('Indiranagar');
  const [prepMin, setPrepMin] = useState('15');

  const [itemRestId, setItemRestId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('South Indian');
  const [itemPrice, setItemPrice] = useState('160');

  useEffect(() => {
    let active = true;
    apiRequest<RestaurantsResponse>(`/api/restaurants${buildFilterQuery(filters)}`, token)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!itemRestId && res.restaurants.length) {
          setItemRestId(String(res.restaurants[0].id));
        }
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load restaurants', 'error'));
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  async function handleAddRestaurant(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{message: string}>('/api/restaurants', token, {
        method: 'POST',
        body: JSON.stringify({name: restName, cuisine_type: cuisine, city_zone: zone, avg_prep_time_min: Number(prepMin)}),
      });
      onNotify(res.message, 'success');
      setShowAddRest(false);
      setRestName('');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add restaurant', 'error');
    }
  }

  async function handleAddFoodItem(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{message: string}>('/api/food-items', token, {
        method: 'POST',
        body: JSON.stringify({restaurant_id: Number(itemRestId), name: itemName, category: itemCategory, price: Number(itemPrice)}),
      });
      onNotify(res.message, 'success');
      setShowAddItem(false);
      setItemName('');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add food item', 'error');
    }
  }

  async function handleDeleteItem(id: number) {
    try {
      const res = await apiRequest<{message: string}>(`/api/food-items/${id}`, token, {method: 'DELETE'});
      onNotify(res.message, 'info');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  if (!data) {
    return <div className="glass-surface rounded-xl p-8 text-center text-sm text-slate-400">Loading restaurant performance...</div>;
  }

  const ranked = data.performance.restaurants;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Restaurant Performance & Menu Catalog</h1>
          <p className="text-xs text-slate-400 mt-1">
            Rankings by revenue, prep time, delivery SLA, rating, and cancellation rate
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAddItem(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-white hover:border-slate-500 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Food Item</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddRest(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Restaurant</span>
          </button>
        </div>
      </div>

      {/* Ranking Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ranked.map((r, idx) => (
          <div key={r.id} className="glass-surface rounded-xl p-4 flex flex-col justify-between">
            <div>
              <p className="text-xs text-[#F97316] font-medium">
                Rank #{idx + 1} · {r.cuisine_type}
              </p>
              <h3 className="text-base font-bold text-white mt-1 mb-3">{r.name}</h3>
            </div>
            <div className="space-y-1.5 text-xs border-t border-slate-800/80 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-400">Revenue</span>
                <span className="font-mono-num text-white font-semibold">{formatINR(r.total_revenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Orders · Rating</span>
                <span className="font-mono-num text-slate-200">{r.total_orders} · {r.rating} ★</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Prep · Delivery</span>
                <span className="font-mono-num text-slate-200">{r.avg_prep_time_min}m · {r.avg_delivery_time}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cancellation Rate</span>
                <span className="font-mono-num text-rose-400">{r.cancellation_rate}%</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Revenue by Restaurant (₹)</h2>
          <ChartCanvas
            type="bar"
            labels={data.performance.charts.labels}
            values={data.performance.charts.revenue}
            datasetLabel="Revenue (₹)"
            color="#F97316"
          />
        </div>
        <div className="glass-surface rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Order Volume by Restaurant</h2>
          <ChartCanvas
            type="bar"
            labels={data.performance.charts.labels}
            values={data.performance.charts.orders}
            datasetLabel="Orders"
            color="#8B5CF6"
          />
        </div>
      </div>

      {/* Menu Catalog Management */}
      <div className="glass-surface rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Menu Food Items ({data.food_items.length})</h2>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="pb-2.5 pr-4">Dish Name</th>
                <th className="pb-2.5 pr-4">Restaurant</th>
                <th className="pb-2.5 pr-4">Category</th>
                <th className="pb-2.5 pr-4 text-right">Price</th>
                <th className="pb-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.food_items.map((fi) => (
                <tr key={fi.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-4 text-white font-medium">{fi.name}</td>
                  <td className="py-2 pr-4 text-slate-400">{fi.restaurant_name}</td>
                  <td className="py-2 pr-4 text-xs text-slate-300">{fi.category}</td>
                  <td className="py-2 pr-4 text-right font-mono-num text-white">{formatINR(fi.price)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(fi.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                      title="Delete food item"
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

      {showAddRest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Add Restaurant</h2>
              <button type="button" onClick={() => setShowAddRest(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddRestaurant} className="space-y-4">
              <input type="text" required value={restName} onChange={(e) => setRestName(e.target.value)} placeholder="Restaurant name" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <input type="text" required value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Cuisine type" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <input type="text" required value={zone} onChange={(e) => setZone(e.target.value)} placeholder="City zone" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <input type="number" min={5} max={60} required value={prepMin} onChange={(e) => setPrepMin(e.target.value)} placeholder="Avg prep minutes" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddRest(false)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">Cancel</button>
                <button type="submit" className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2 text-xs font-semibold text-white cursor-pointer">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Add Food Item</h2>
              <button type="button" onClick={() => setShowAddItem(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddFoodItem} className="space-y-4">
              <select value={itemRestId} onChange={(e) => setItemRestId(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white">
                {data.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <input type="text" required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Dish name (e.g., Masala Dosa)" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <input type="text" required value={itemCategory} onChange={(e) => setItemCategory(e.target.value)} placeholder="Category (e.g., South Indian)" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <input type="number" min={1} step="0.01" required value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Price in ₹" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddItem(false)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">Cancel</button>
                <button type="submit" className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2 text-xs font-semibold text-white cursor-pointer">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
