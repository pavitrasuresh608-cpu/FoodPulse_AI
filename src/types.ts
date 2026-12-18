export type ModuleId =
  | 'overview'
  | 'orders'
  | 'delivery'
  | 'customers'
  | 'restaurants'
  | 'food_analysis'
  | 'revenue'
  | 'insights'
  | 'reports';

export interface AuthUser {
  userId: number;
  username: string;
  fullName: string;
  role: string;
}

export interface GlobalFilters {
  date_from: string;
  date_to: string;
  restaurant_id: string;
  category: string;
  customer_id: string;
  status: string;
  payment_method: string;
  q: string;
}

export interface FilterOptions {
  restaurants: Array<{id: number; name: string}>;
  customers: Array<{id: number; name: string}>;
  categories: string[];
  statuses: string[];
  payment_methods: string[];
}

export interface OverviewKpis {
  total_orders: number;
  total_revenue: number;
  avg_delivery_time: number;
  completed_orders: number;
  cancelled_orders: number;
  active_restaurants: number;
  avg_rating: number;
  on_time_pct: number;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  customer_id: number;
  customer_name: string;
  restaurant_id: number;
  restaurant_name: string;
  food_item_id: number | null;
  food_item: string;
  category: string;
  quantity: number;
  order_date: string;
  date_only: string;
  status: string;
  total_amount: number;
  delivery_minutes: number;
  estimated_minutes: number;
  distance_km: number;
  is_delayed: boolean;
  payment_method: string;
  customer_rating: number | null;
  is_demo: boolean;
}

export interface ToastItem {
  id: number;
  message: string;
  kind: 'success' | 'error' | 'info';
}
