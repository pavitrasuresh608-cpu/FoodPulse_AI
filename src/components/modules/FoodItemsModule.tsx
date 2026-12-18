import {useEffect, useState} from 'react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {GlobalFilters} from '../../types';
import {ChartCanvas} from '../ChartCanvas';

interface FoodItemStat {
  rank: number;
  name: string;
  category: string;
  orders_count: number;
  quantity_sold: number;
  revenue: number;
  avg_rating: number;
}

interface FoodResponse {
  top_10: FoodItemStat[];
  least_ordered: FoodItemStat[];
  categories: {labels: string[]; quantities: number[]; revenue: number[]};
  monthly_trends: {months: string[]; series: Array<{name: string; values: number[]}>};
}

export function FoodItemsModule({token, filters, refreshTick}: {token: string; filters: GlobalFilters; refreshTick: number}) {
  const [data, setData] = useState<FoodResponse | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<FoodResponse>(`/api/analytics/food${buildFilterQuery(filters)}`, token).then((res) => {
      if (active) setData(res);
    });
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick]);

  if (!data) {
    return <div className="glass-surface rounded-xl p-8 text-center text-sm text-slate-400">Analyzing popular food items...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Popular Food Items Analysis</h1>
        <p className="text-xs text-slate-400 mt-1">
          Top 10 leaderboard, category demand distribution, and monthly popularity trends
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="glass-surface rounded-xl p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold text-white mb-4">Top 10 Popular Food Items Leaderboard</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="pb-2.5 pr-3">#</th>
                  <th className="pb-2.5 pr-3">Dish</th>
                  <th className="pb-2.5 pr-3">Category</th>
                  <th className="pb-2.5 pr-3 text-right">Qty Sold</th>
                  <th className="pb-2.5 pr-3 text-right">Revenue</th>
                  <th className="pb-2.5 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.top_10.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">No item data found.</td>
                  </tr>
                ) : (
                  data.top_10.map((item) => (
                    <tr key={item.name} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-mono-num text-xs font-bold text-[#F97316]">{item.rank}</td>
                      <td className="py-2.5 pr-3 font-semibold text-white">{item.name}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-400">{item.category}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">{item.quantity_sold}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-white">{formatINR(item.revenue)}</td>
                      <td className="py-2.5 text-right font-mono-num text-amber-400">{item.avg_rating} ★</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-surface rounded-xl p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white mb-4">Top Food Categories (Units Sold)</h2>
          <ChartCanvas type="doughnut" labels={data.categories.labels} values={data.categories.quantities} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="glass-surface rounded-xl p-5 lg:col-span-8">
          <h2 className="text-sm font-semibold text-white mb-4">Monthly Popularity Trends (Top Dishes)</h2>
          <ChartCanvas type="multiline" labels={data.monthly_trends.months} series={data.monthly_trends.series} />
        </div>

        <div className="glass-surface rounded-xl p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-white mb-4">Least Ordered Items</h2>
          <div className="divide-y divide-slate-800/70">
            {data.least_ordered.map((item) => (
              <div key={item.name} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-white">{item.name}</p>
                  <p className="text-xs text-slate-400">{item.category}</p>
                </div>
                <span className="font-mono-num text-xs text-slate-300">{item.quantity_sold} units</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
