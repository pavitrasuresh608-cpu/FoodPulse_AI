import {useEffect, useState, type FormEvent} from 'react';
import {Pencil, Plus, Trash2, X} from 'lucide-react';
import {apiRequest, buildFilterQuery, formatINR} from '../../api';
import type {FilterOptions, GlobalFilters, OrderRecord} from '../../types';

interface OrdersModuleProps {
  token: string;
  filters: GlobalFilters;
  filterOptions: FilterOptions | null;
  refreshTick: number;
  onDataMutated: () => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

interface FoodOption {
  id: number;
  restaurant_id: number;
  restaurant_name: string;
  name: string;
  price: number;
}

const STATUS_OPTIONS = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'];
const PAYMENT_OPTIONS = ['UPI', 'Credit Card', 'Debit Card', 'Cash on Delivery', 'Wallet'];

export function OrdersModule({
  token,
  filters,
  filterOptions,
  refreshTick,
  onDataMutated,
  onNotify,
}: OrdersModuleProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [foodItems, setFoodItems] = useState<FoodOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);

  // Create form state
  const [customerId, setCustomerId] = useState('');
  const [restaurantId, setRestaurantId] = useState('');
  const [foodItemId, setFoodItemId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [deliveryMinutes, setDeliveryMinutes] = useState('28');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [status, setStatus] = useState('Pending');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));

  // Edit form state
  const [editQty, setEditQty] = useState('1');
  const [editDelMin, setEditDelMin] = useState('30');
  const [editStatus, setEditStatus] = useState('Pending');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{orders: OrderRecord[]}>(`/api/orders${buildFilterQuery(filters)}`, token),
      apiRequest<{food_items: FoodOption[]}>('/api/restaurants', token),
    ])
      .then(([ordRes, restRes]) => {
        if (!active) return;
        setOrders(ordRes.orders);
        setFoodItems(restRes.food_items);
        if (!customerId && filterOptions?.customers.length) {
          setCustomerId(String(filterOptions.customers[0].id));
        }
        if (!restaurantId && filterOptions?.restaurants.length) {
          setRestaurantId(String(filterOptions.restaurants[0].id));
        }
        if (!foodItemId && restRes.food_items.length) {
          setFoodItemId(String(restRes.food_items[0].id));
        }
      })
      .catch((err) => {
        onNotify(err instanceof Error ? err.message : 'Failed to load orders', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, filters, refreshTick, filterOptions]);

  async function handleCreateOrder(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{message: string}>('/api/orders', token, {
        method: 'POST',
        body: JSON.stringify({
          customer_id: Number(customerId),
          restaurant_id: Number(restaurantId),
          food_item_id: Number(foodItemId),
          quantity: Number(quantity),
          delivery_minutes: Number(deliveryMinutes),
          payment_method: paymentMethod,
          status,
          order_date: orderDate,
        }),
      });
      onNotify(res.message, 'success');
      setShowCreate(false);
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create order', 'error');
    }
  }

  async function handleQuickStatus(orderId: number, newStatus: string) {
    try {
      const res = await apiRequest<{message: string}>(`/api/orders/${orderId}`, token, {
        method: 'PUT',
        body: JSON.stringify({status: newStatus}),
      });
      onNotify(res.message, 'success');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingOrder) return;
    try {
      const res = await apiRequest<{message: string}>(`/api/orders/${editingOrder.id}`, token, {
        method: 'PUT',
        body: JSON.stringify({
          quantity: Number(editQty),
          delivery_minutes: Number(editDelMin),
          status: editStatus,
        }),
      });
      onNotify(res.message, 'success');
      setEditingOrder(null);
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function handleDelete(orderId: number) {
    try {
      const res = await apiRequest<{message: string}>(`/api/orders/${orderId}`, token, {
        method: 'DELETE',
      });
      onNotify(res.message, 'info');
      onDataMutated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Order Management</h1>
          <p className="text-xs text-slate-400 mt-1">
            {orders.length} orders matching active filters · Full SQLite CRUD
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Order</span>
        </button>
      </div>

      <div className="glass-surface rounded-xl p-5">
        {loading && orders.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">Loading order ledger...</div>
        ) : orders.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-400">No orders match the current filter criteria.</p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-white hover:border-[#F97316] cursor-pointer"
            >
              Create First Order
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="pb-3 pr-3">Order ID</th>
                  <th className="pb-3 pr-3">Customer</th>
                  <th className="pb-3 pr-3">Restaurant</th>
                  <th className="pb-3 pr-3">Food Item</th>
                  <th className="pb-3 pr-3 text-right">Qty</th>
                  <th className="pb-3 pr-3 text-right">Total</th>
                  <th className="pb-3 pr-3">Date</th>
                  <th className="pb-3 pr-3 text-right">Delivery</th>
                  <th className="pb-3 pr-3">Payment</th>
                  <th className="pb-3 pr-3">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 pr-3 font-mono-num text-xs font-semibold text-white whitespace-nowrap">
                      {o.order_code}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">{o.customer_name}</td>
                    <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">{o.restaurant_name}</td>
                    <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">{o.food_item}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{o.quantity}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-white">{formatINR(o.total_amount)}</td>
                    <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-400 whitespace-nowrap">{o.date_only}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-slate-300 whitespace-nowrap">
                      {o.delivery_minutes ? `${o.delivery_minutes}m` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-400 whitespace-nowrap">{o.payment_method}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        value={o.status}
                        aria-label={`Update status for ${o.order_code}`}
                        onChange={(e) => handleQuickStatus(o.id, e.target.value)}
                        className="rounded-md border border-slate-700 bg-slate-900/90 px-2 py-1 text-xs text-white focus:border-[#F97316] focus:outline-none"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(o);
                            setEditQty(String(o.quantity));
                            setEditDelMin(String(o.delivery_minutes || 30));
                            setEditStatus(o.status);
                          }}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                          title="Edit order"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(o.id)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                          title="Delete order"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Order Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-lg rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Add New Order</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Customer</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    {filterOptions?.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Restaurant</label>
                  <select
                    required
                    value={restaurantId}
                    onChange={(e) => {
                      const rid = e.target.value;
                      setRestaurantId(rid);
                      const match = foodItems.find((f) => String(f.restaurant_id) === rid);
                      if (match) setFoodItemId(String(match.id));
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    {filterOptions?.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Food Item</label>
                <select
                  required
                  value={foodItemId}
                  onChange={(e) => setFoodItemId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                >
                  {foodItems.map((fi) => (
                    <option key={fi.id} value={fi.id}>
                      {fi.name} — ₹{fi.price} ({fi.restaurant_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Delivery (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    required
                    value={deliveryMinutes}
                    onChange={(e) => setDeliveryMinutes(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Order Date</label>
                  <input
                    type="date"
                    required
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    {PAYMENT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Initial Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Save Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-surface-elevated w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Edit Order {editingOrder.order_code}</h2>
              <button type="button" onClick={() => setEditingOrder(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Delivery Time (minutes)</label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  required
                  value={editDelMin}
                  onChange={(e) => setEditDelMin(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Update Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
