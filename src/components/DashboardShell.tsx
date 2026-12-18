import {useEffect, useState, type FormEvent} from 'react';
import {
  BarChart3,
  BrainCircuit,
  FileSpreadsheet,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Search,
  Store,
  Truck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {apiRequest} from '../api';
import type {AuthUser, FilterOptions, GlobalFilters, ModuleId} from '../types';
import {CustomersModule} from './modules/CustomersModule';
import {DeliveryModule} from './modules/DeliveryModule';
import {FoodItemsModule} from './modules/FoodItemsModule';
import {InsightsModule} from './modules/InsightsModule';
import {OrdersModule} from './modules/OrdersModule';
import {OverviewModule} from './modules/OverviewModule';
import {ReportsModule} from './modules/ReportsModule';
import {RestaurantsModule} from './modules/RestaurantsModule';
import {RevenueModule} from './modules/RevenueModule';

interface DashboardShellProps {
  token: string;
  user: AuthUser;
  onSignOut: () => void;
  onBackToLanding: () => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

const INITIAL_FILTERS: GlobalFilters = {
  date_from: '',
  date_to: '',
  restaurant_id: '',
  category: 'All',
  customer_id: '',
  status: 'All',
  payment_method: 'All',
  q: '',
};

const NAV_ITEMS: Array<{id: ModuleId; label: string; icon: typeof LayoutDashboard}> = [
  {id: 'overview', label: 'Overview', icon: LayoutDashboard},
  {id: 'orders', label: 'Order Management', icon: Receipt},
  {id: 'delivery', label: 'Delivery Analysis', icon: Truck},
  {id: 'customers', label: 'Customer Analytics', icon: Users},
  {id: 'restaurants', label: 'Restaurants & Menu', icon: Store},
  {id: 'food_analysis', label: 'Popular Food Items', icon: Utensils},
  {id: 'revenue', label: 'Revenue Analytics', icon: IndianRupee},
  {id: 'insights', label: 'AI Insights', icon: BrainCircuit},
  {id: 'reports', label: 'Import & Reports', icon: FileSpreadsheet},
];

export function DashboardShell({
  token,
  user,
  onSignOut,
  onBackToLanding,
  onNotify,
}: DashboardShellProps) {
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [draftFilters, setDraftFilters] = useState<GlobalFilters>(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<GlobalFilters>(INITIAL_FILTERS);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    apiRequest<FilterOptions>('/api/filter-options', token)
      .then((res) => setFilterOptions(res))
      .catch(() => {});
  }, [token, refreshTick]);

  function handleApplyFilters(e: FormEvent) {
    e.preventDefault();
    setAppliedFilters({...draftFilters});
  }

  function handleResetFilters() {
    setDraftFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
  }

  function triggerMutationRefresh() {
    setRefreshTick((t) => t + 1);
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden flex items-center justify-between border-b border-slate-800 bg-[#0B1120] px-4 py-3 sticky top-0 z-40">
        <button type="button" onClick={onBackToLanding} className="flex items-center gap-2 font-bold text-white cursor-pointer">
          <BarChart3 className="h-5 w-5 text-[#F97316]" />
          <span>FoodPulse AI</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="rounded-lg border border-slate-800 p-2 text-slate-300 cursor-pointer"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-slate-800/80 bg-[#0B1120] p-4 z-30`}
      >
        <button
          type="button"
          onClick={onBackToLanding}
          className="hidden lg:flex items-center gap-2.5 px-2.5 py-2 mb-6 text-left cursor-pointer"
        >
          <BarChart3 className="h-5 w-5 text-[#F97316]" />
          <span className="text-lg font-bold tracking-tight text-white">FoodPulse AI</span>
        </button>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveModule(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F97316]/15 text-white'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#F97316]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 pt-4 border-t border-slate-800/80 space-y-3">
          <div className="flex items-center gap-2.5 px-2">
            <img
              src="/src/assets/images/avatar_admin_lead_1797572956289.jpg"
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover border border-slate-700"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
              <p className="text-[11px] text-slate-400 capitalize">{user.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 py-2 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Global Smart Search & Filters */}
        <section className="glass-surface rounded-xl p-4">
          <form onSubmit={handleApplyFilters} className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">From Date</label>
              <input
                type="date"
                value={draftFilters.date_from}
                onChange={(e) => setDraftFilters((f) => ({...f, date_from: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">To Date</label>
              <input
                type="date"
                value={draftFilters.date_to}
                onChange={(e) => setDraftFilters((f) => ({...f, date_to: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Restaurant</label>
              <select
                value={draftFilters.restaurant_id}
                onChange={(e) => setDraftFilters((f) => ({...f, restaurant_id: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">All Restaurants</option>
                {filterOptions?.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Category</label>
              <select
                value={draftFilters.category}
                onChange={(e) => setDraftFilters((f) => ({...f, category: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="All">All Categories</option>
                {filterOptions?.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Customer</label>
              <select
                value={draftFilters.customer_id}
                onChange={(e) => setDraftFilters((f) => ({...f, customer_id: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">All Customers</option>
                {filterOptions?.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Order Status</label>
              <select
                value={draftFilters.status}
                onChange={(e) => setDraftFilters((f) => ({...f, status: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="All">All Statuses</option>
                {filterOptions?.statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Payment</label>
              <select
                value={draftFilters.payment_method}
                onChange={(e) => setDraftFilters((f) => ({...f, payment_method: e.target.value}))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="All">All Methods</option>
                {filterOptions?.payment_methods.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 sm:col-span-4 xl:col-span-1 flex gap-1.5">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            </div>
            <div className="col-span-2 sm:col-span-4 xl:col-span-8 relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={draftFilters.q}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftFilters((f) => ({...f, q: val}));
                  setAppliedFilters((f) => ({...f, q: val}));
                }}
                placeholder="Global search by order ID (e.g., FP-1001), customer name, restaurant, or food item..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 pl-9 pr-3 py-1.5 text-xs text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </form>
        </section>

        {/* Active Module Viewport */}
        {activeModule === 'overview' && (
          <OverviewModule
            token={token}
            filters={appliedFilters}
            refreshTick={refreshTick}
            onNavigateOrders={() => setActiveModule('orders')}
          />
        )}
        {activeModule === 'orders' && (
          <OrdersModule
            token={token}
            filters={appliedFilters}
            filterOptions={filterOptions}
            refreshTick={refreshTick}
            onDataMutated={triggerMutationRefresh}
            onNotify={onNotify}
          />
        )}
        {activeModule === 'delivery' && (
          <DeliveryModule token={token} filters={appliedFilters} refreshTick={refreshTick} />
        )}
        {activeModule === 'customers' && (
          <CustomersModule
            token={token}
            filters={appliedFilters}
            refreshTick={refreshTick}
            onDataMutated={triggerMutationRefresh}
            onNotify={onNotify}
          />
        )}
        {activeModule === 'restaurants' && (
          <RestaurantsModule
            token={token}
            filters={appliedFilters}
            refreshTick={refreshTick}
            onDataMutated={triggerMutationRefresh}
            onNotify={onNotify}
          />
        )}
        {activeModule === 'food_analysis' && (
          <FoodItemsModule token={token} filters={appliedFilters} refreshTick={refreshTick} />
        )}
        {activeModule === 'revenue' && (
          <RevenueModule token={token} filters={appliedFilters} refreshTick={refreshTick} />
        )}
        {activeModule === 'insights' && (
          <InsightsModule
            token={token}
            filters={appliedFilters}
            filterOptions={filterOptions}
            refreshTick={refreshTick}
          />
        )}
        {activeModule === 'reports' && (
          <ReportsModule
            token={token}
            filters={appliedFilters}
            onDataMutated={triggerMutationRefresh}
            onNotify={onNotify}
          />
        )}
      </main>
    </div>
  );
}
