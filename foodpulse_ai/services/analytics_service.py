from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from sqlalchemy.orm import joinedload
from database.models import (
    Order,
    OrderItem,
    Restaurant,
    Customer,
    FoodItem,
)

SLA_MINUTES = 40


def get_filtered_orders_df(filters=None):
    """Query orders from SQLite via SQLAlchemy and build a clean Pandas DataFrame."""
    filters = filters or {}
    query = Order.query.options(
        joinedload(Order.customer),
        joinedload(Order.restaurant),
        joinedload(Order.delivery),
        joinedload(Order.payment),
        joinedload(Order.items).joinedload(OrderItem.food_item),
    )

    date_from = filters.get("date_from")
    date_to = filters.get("date_to")
    restaurant_id = filters.get("restaurant_id")
    customer_id = filters.get("customer_id")
    status = filters.get("status")
    payment_method = filters.get("payment_method")
    category = filters.get("category")
    search = (filters.get("q") or "").strip().lower()

    if date_from:
        try:
            dt_from = datetime.strptime(date_from, "%Y-%m-%d")
            query = query.filter(Order.order_date >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.strptime(date_to, "%Y-%m-%d") + timedelta(days=1)
            query = query.filter(Order.order_date < dt_to)
        except ValueError:
            pass
    if restaurant_id and str(restaurant_id).isdigit():
        query = query.filter(Order.restaurant_id == int(restaurant_id))
    if customer_id and str(customer_id).isdigit():
        query = query.filter(Order.customer_id == int(customer_id))
    if status and status != "All":
        query = query.filter(Order.status == status)

    orders = query.order_by(Order.order_date.desc()).all()

    rows = []
    for o in orders:
        primary_item = o.items[0] if o.items else None
        food_name = primary_item.food_item.name if primary_item and primary_item.food_item else "Mixed Items"
        food_cat = primary_item.food_item.category if primary_item and primary_item.food_item else "General"
        qty = sum(i.quantity for i in o.items) if o.items else 0
        pay_method = o.payment.payment_method if o.payment else "UPI"
        pay_status = o.payment.payment_status if o.payment else "Paid"
        actual_min = o.delivery.actual_minutes if o.delivery else 0
        est_min = o.delivery.estimated_minutes if o.delivery else 30
        dist_km = o.delivery.distance_km if o.delivery else 3.0
        is_delayed = bool(o.delivery.is_delayed) if o.delivery else False
        delay_reason = o.delivery.delay_reason if o.delivery else None

        if payment_method and payment_method != "All" and pay_method != payment_method:
            continue
        if category and category != "All" and food_cat != category:
            continue
        if search:
            haystack = f"{o.order_code} {o.customer.name if o.customer else ''} {o.restaurant.name if o.restaurant else ''} {food_name}".lower()
            if search not in haystack:
                continue

        rows.append(
            {
                "id": o.id,
                "order_code": o.order_code,
                "customer_id": o.customer_id,
                "customer_name": o.customer.name if o.customer else "Unknown",
                "customer_zone": o.customer.city_zone if o.customer else "Central",
                "restaurant_id": o.restaurant_id,
                "restaurant_name": o.restaurant.name if o.restaurant else "Unknown",
                "restaurant_prep_min": o.restaurant.avg_prep_time_min if o.restaurant else 15,
                "restaurant_zone": o.restaurant.city_zone if o.restaurant else "Central",
                "food_item_id": primary_item.food_item_id if primary_item else None,
                "food_item": food_name,
                "category": food_cat,
                "quantity": qty,
                "order_date": o.order_date,
                "date_str": o.order_date.strftime("%Y-%m-%d"),
                "month_str": o.order_date.strftime("%Y-%m"),
                "weekday": o.order_date.strftime("%a"),
                "hour": o.order_date.hour,
                "status": o.status,
                "total_amount": float(o.total_amount),
                "delivery_minutes": int(actual_min),
                "estimated_minutes": int(est_min),
                "distance_km": float(dist_km),
                "is_delayed": is_delayed,
                "delay_reason": delay_reason,
                "payment_method": pay_method,
                "payment_status": pay_status,
                "customer_rating": float(o.customer_rating) if o.customer_rating is not None else np.nan,
                "is_demo": o.is_demo,
            }
        )

    if not rows:
        return pd.DataFrame(
            columns=[
                "id", "order_code", "customer_id", "customer_name", "customer_zone",
                "restaurant_id", "restaurant_name", "restaurant_prep_min", "restaurant_zone",
                "food_item_id", "food_item", "category", "quantity", "order_date",
                "date_str", "month_str", "weekday", "hour", "status", "total_amount",
                "delivery_minutes", "estimated_minutes", "distance_km", "is_delayed",
                "delay_reason", "payment_method", "payment_status", "customer_rating", "is_demo",
            ]
        )

    df = pd.DataFrame(rows)
    df["order_date"] = pd.to_datetime(df["order_date"])
    return df


def compute_overview_metrics(filters=None):
    df = get_filtered_orders_df(filters)
    active_restaurants = Restaurant.query.filter_by(is_active=True).count()

    if df.empty:
        return {
            "kpis": {
                "total_orders": 0,
                "total_revenue": 0.0,
                "avg_delivery_time": 0.0,
                "completed_orders": 0,
                "cancelled_orders": 0,
                "active_restaurants": active_restaurants,
                "avg_rating": 0.0,
                "on_time_pct": 0.0,
            },
            "revenue_trend": {"labels": [], "values": []},
            "orders_by_day": {"labels": [], "values": []},
            "status_breakdown": {"labels": [], "values": []},
            "popular_categories": {"labels": [], "values": []},
            "recent_orders": [],
        }

    non_cancelled = df[df["status"] != "Cancelled"]
    delivered = df[df["status"] == "Delivered"]
    cancelled = df[df["status"] == "Cancelled"]
    valid_delivery = df[(df["status"] != "Cancelled") & (df["delivery_minutes"] > 0)]

    total_revenue = round(float(non_cancelled["total_amount"].sum()), 2)
    avg_del = round(float(valid_delivery["delivery_minutes"].mean()), 1) if not valid_delivery.empty else 0.0
    on_time_pct = (
        round(float((valid_delivery["delivery_minutes"] <= SLA_MINUTES).mean() * 100), 1)
        if not valid_delivery.empty
        else 0.0
    )
    ratings = df["customer_rating"].dropna()
    avg_rating = round(float(ratings.mean()), 2) if not ratings.empty else 0.0

    # Daily revenue trend (last 21 active dates)
    rev_daily = (
        non_cancelled.groupby("date_str")["total_amount"]
        .sum()
        .sort_index()
        .tail(21)
    )

    weekday_order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    orders_day = df.groupby("weekday")["id"].count().reindex(weekday_order, fill_value=0)

    status_counts = df["status"].value_counts()
    cat_counts = non_cancelled.groupby("category")["quantity"].sum().sort_values(ascending=False)

    recent = []
    for _, row in df.head(12).iterrows():
        recent.append(
            {
                "id": int(row["id"]),
                "order_code": row["order_code"],
                "customer_name": row["customer_name"],
                "restaurant_name": row["restaurant_name"],
                "food_item": row["food_item"],
                "quantity": int(row["quantity"]),
                "total_amount": round(float(row["total_amount"]), 2),
                "delivery_minutes": int(row["delivery_minutes"]),
                "status": row["status"],
                "payment_method": row["payment_method"],
                "date_str": row["order_date"].strftime("%Y-%m-%d %H:%M"),
            }
        )

    return {
        "kpis": {
            "total_orders": int(len(df)),
            "total_revenue": total_revenue,
            "avg_delivery_time": avg_del,
            "completed_orders": int(len(delivered)),
            "cancelled_orders": int(len(cancelled)),
            "active_restaurants": active_restaurants,
            "avg_rating": avg_rating,
            "on_time_pct": on_time_pct,
        },
        "revenue_trend": {
            "labels": list(rev_daily.index),
            "values": [round(float(v), 2) for v in rev_daily.values],
        },
        "orders_by_day": {
            "labels": list(orders_day.index),
            "values": [int(v) for v in orders_day.values],
        },
        "status_breakdown": {
            "labels": list(status_counts.index),
            "values": [int(v) for v in status_counts.values],
        },
        "popular_categories": {
            "labels": list(cat_counts.index),
            "values": [int(v) for v in cat_counts.values],
        },
        "recent_orders": recent,
    }


def compute_delivery_analysis(filters=None):
    df = get_filtered_orders_df(filters)
    valid = df[(df["status"] != "Cancelled") & (df["delivery_minutes"] > 0)]

    if valid.empty:
        return {
            "summary": {
                "avg_delivery_time": 0.0,
                "fastest_delivery": 0,
                "slowest_delivery": 0,
                "on_time_pct": 0.0,
                "delayed_orders": 0,
                "total_evaluated": 0,
            },
            "restaurant_comparison": {"labels": [], "values": []},
            "day_performance": {"labels": [], "values": []},
            "distribution": {"labels": [], "values": []},
            "trend": {"labels": [], "values": []},
            "delayed_list": [],
        }

    avg_del = round(float(valid["delivery_minutes"].mean()), 1)
    fastest = int(valid["delivery_minutes"].min())
    slowest = int(valid["delivery_minutes"].max())
    delayed_df = valid[valid["delivery_minutes"] > SLA_MINUTES]
    on_time_pct = round(float((valid["delivery_minutes"] <= SLA_MINUTES).mean() * 100), 1)

    rest_comp = valid.groupby("restaurant_name")["delivery_minutes"].mean().sort_values()
    weekday_order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    day_perf = valid.groupby("weekday")["delivery_minutes"].mean().reindex(weekday_order).fillna(0)

    bins = [0, 20, 30, 40, 50, 120]
    bin_labels = ["<=20 min", "21-30 min", "31-40 min", "41-50 min", "50+ min"]
    dist_counts = pd.cut(valid["delivery_minutes"], bins=bins, labels=bin_labels).value_counts().reindex(bin_labels, fill_value=0)

    trend = valid.groupby("date_str")["delivery_minutes"].mean().sort_index().tail(20)

    delayed_list = []
    for _, r in delayed_df.head(15).iterrows():
        delayed_list.append(
            {
                "order_code": r["order_code"],
                "restaurant_name": r["restaurant_name"],
                "customer_name": r["customer_name"],
                "actual_minutes": int(r["delivery_minutes"]),
                "estimated_minutes": int(r["estimated_minutes"]),
                "distance_km": round(float(r["distance_km"]), 1),
                "delay_reason": r["delay_reason"] or "Traffic / Prep Variance",
                "date_str": r["date_str"],
            }
        )

    return {
        "summary": {
            "avg_delivery_time": avg_del,
            "fastest_delivery": fastest,
            "slowest_delivery": slowest,
            "on_time_pct": on_time_pct,
            "delayed_orders": int(len(delayed_df)),
            "total_evaluated": int(len(valid)),
        },
        "restaurant_comparison": {
            "labels": list(rest_comp.index),
            "values": [round(float(v), 1) for v in rest_comp.values],
        },
        "day_performance": {
            "labels": list(day_perf.index),
            "values": [round(float(v), 1) for v in day_perf.values],
        },
        "distribution": {
            "labels": list(dist_counts.index),
            "values": [int(v) for v in dist_counts.values],
        },
        "trend": {
            "labels": list(trend.index),
            "values": [round(float(v), 1) for v in trend.values],
        },
        "delayed_list": delayed_list,
    }


def compute_customer_analytics(filters=None):
    all_customers = Customer.query.all()
    df = get_filtered_orders_df(filters)
    thirty_days_ago = datetime.now() - timedelta(days=30)

    new_customers = sum(1 for c in all_customers if c.joined_date and c.joined_date >= thirty_days_ago)

    if df.empty:
        return {
            "summary": {
                "total_customers": len(all_customers),
                "new_customers": new_customers,
                "repeat_customers": 0,
                "avg_order_frequency": 0.0,
                "avg_spending": 0.0,
                "avg_rating": 0.0,
            },
            "segments": {"labels": ["VIP Champions", "Loyal Repeat", "Occasional", "New / At-Risk"], "values": [0, 0, 0, 0]},
            "top_customers": [],
            "customer_rows": [],
        }

    non_cancelled = df[df["status"] != "Cancelled"]
    cust_agg = (
        df.groupby(["customer_id", "customer_name", "customer_zone"])
        .agg(
            total_orders=("id", "count"),
            last_order=("order_date", "max"),
            avg_rating=("customer_rating", "mean"),
        )
        .reset_index()
    )
    spend_agg = non_cancelled.groupby("customer_id")["total_amount"].sum().to_dict()
    cust_agg["total_spent"] = cust_agg["customer_id"].map(lambda cid: round(float(spend_agg.get(cid, 0.0)), 2))
    cust_agg["avg_order_value"] = np.where(
        cust_agg["total_orders"] > 0,
        (cust_agg["total_spent"] / cust_agg["total_orders"]).round(2),
        0.0,
    )

    def classify_segment(row):
        if row["total_orders"] >= 8 and row["total_spent"] >= 2000:
            return "VIP Champions"
        if row["total_orders"] >= 4:
            return "Loyal Repeat"
        if row["total_orders"] >= 2:
            return "Occasional"
        return "New / Single-Order"

    cust_agg["segment"] = cust_agg.apply(classify_segment, axis=1)
    repeat_customers = int((cust_agg["total_orders"] >= 2).sum())
    avg_freq = round(float(cust_agg["total_orders"].mean()), 2)
    avg_spending = round(float(cust_agg["total_spent"].mean()), 2)
    ratings = df["customer_rating"].dropna()
    avg_rating = round(float(ratings.mean()), 2) if not ratings.empty else 0.0

    seg_order = ["VIP Champions", "Loyal Repeat", "Occasional", "New / Single-Order"]
    seg_counts = cust_agg["segment"].value_counts().reindex(seg_order, fill_value=0)

    cust_sorted = cust_agg.sort_values(by=["total_spent", "total_orders"], ascending=False)
    customer_rows = []
    for _, r in cust_sorted.iterrows():
        customer_rows.append(
            {
                "customer_id": int(r["customer_id"]),
                "name": r["customer_name"],
                "zone": r["customer_zone"],
                "total_orders": int(r["total_orders"]),
                "total_spent": float(r["total_spent"]),
                "avg_order_value": float(r["avg_order_value"]),
                "avg_rating": round(float(r["avg_rating"]), 2) if pd.notna(r["avg_rating"]) else None,
                "last_order": r["last_order"].strftime("%Y-%m-%d"),
                "segment": r["segment"],
            }
        )

    return {
        "summary": {
            "total_customers": len(all_customers),
            "new_customers": new_customers,
            "repeat_customers": repeat_customers,
            "avg_order_frequency": avg_freq,
            "avg_spending": avg_spending,
            "avg_rating": avg_rating,
        },
        "segments": {
            "labels": list(seg_counts.index),
            "values": [int(v) for v in seg_counts.values],
        },
        "top_customers": customer_rows[:8],
        "customer_rows": customer_rows,
    }


def compute_restaurant_performance(filters=None):
    restaurants = {r.id: r for r in Restaurant.query.all()}
    df = get_filtered_orders_df(filters)

    if df.empty:
        return {"restaurants": [], "charts": {"labels": [], "orders": [], "revenue": [], "avg_delivery": []}}

    rows = []
    for rid, rest in restaurants.items():
        rdf = df[df["restaurant_id"] == rid]
        if rdf.empty:
            continue
        non_canc = rdf[rdf["status"] != "Cancelled"]
        valid_del = rdf[(rdf["status"] != "Cancelled") & (rdf["delivery_minutes"] > 0)]
        canc_count = int((rdf["status"] == "Cancelled").sum())
        total_orders = int(len(rdf))
        revenue = round(float(non_canc["total_amount"].sum()), 2)
        avg_del = round(float(valid_del["delivery_minutes"].mean()), 1) if not valid_del.empty else 0.0
        on_time_pct = (
            round(float((valid_del["delivery_minutes"] <= SLA_MINUTES).mean() * 100), 1)
            if not valid_del.empty
            else 0.0
        )
        ratings = rdf["customer_rating"].dropna()
        avg_rating = round(float(ratings.mean()), 2) if not ratings.empty else rest.rating
        canc_rate = round((canc_count / total_orders) * 100, 1) if total_orders > 0 else 0.0
        perf_score = round(
            max(0.0, min(100.0, (avg_rating / 5.0) * 45 + (on_time_pct / 100.0) * 35 + max(0, 20 - canc_rate))),
            1,
        )

        rows.append(
            {
                "id": rest.id,
                "name": rest.name,
                "cuisine_type": rest.cuisine_type,
                "city_zone": rest.city_zone,
                "avg_prep_time_min": rest.avg_prep_time_min,
                "total_orders": total_orders,
                "total_revenue": revenue,
                "avg_delivery_time": avg_del,
                "on_time_pct": on_time_pct,
                "rating": avg_rating,
                "cancellation_rate": canc_rate,
                "is_active": rest.is_active,
                "performance_score": perf_score,
            }
        )

    rows.sort(key=lambda x: (x["total_revenue"], x["rating"]), reverse=True)
    return {
        "restaurants": rows,
        "charts": {
            "labels": [r["name"] for r in rows],
            "orders": [r["total_orders"] for r in rows],
            "revenue": [r["total_revenue"] for r in rows],
            "avg_delivery": [r["avg_delivery_time"] for r in rows],
        },
    }


def compute_food_analysis(filters=None):
    df = get_filtered_orders_df(filters)
    non_canc = df[df["status"] != "Cancelled"]

    if non_canc.empty:
        return {
            "top_10": [],
            "least_ordered": [],
            "categories": {"labels": [], "quantities": [], "revenue": []},
            "monthly_trends": {"months": [], "series": []},
        }

    item_agg = (
        non_canc.groupby(["food_item", "category"])
        .agg(
            orders_count=("id", "count"),
            quantity_sold=("quantity", "sum"),
            revenue=("total_amount", "sum"),
            avg_rating=("customer_rating", "mean"),
        )
        .reset_index()
        .sort_values(by=["quantity_sold", "revenue"], ascending=False)
    )

    items_list = []
    for idx, (_, r) in enumerate(item_agg.iterrows(), start=1):
        items_list.append(
            {
                "rank": idx,
                "name": r["food_item"],
                "category": r["category"],
                "orders_count": int(r["orders_count"]),
                "quantity_sold": int(r["quantity_sold"]),
                "revenue": round(float(r["revenue"]), 2),
                "avg_rating": round(float(r["avg_rating"]), 2) if pd.notna(r["avg_rating"]) else 4.4,
            }
        )

    cat_agg = (
        non_canc.groupby("category")
        .agg(quantity=("quantity", "sum"), revenue=("total_amount", "sum"))
        .sort_values(by="quantity", ascending=False)
    )

    # Monthly popularity trend for top 4 items
    top_4_names = [i["name"] for i in items_list[:4]]
    months = sorted(non_canc["month_str"].unique())
    monthly_series = []
    for item_name in top_4_names:
        sub = non_canc[non_canc["food_item"] == item_name]
        counts = sub.groupby("month_str")["quantity"].sum().reindex(months, fill_value=0)
        monthly_series.append({"name": item_name, "values": [int(v) for v in counts.values]})

    return {
        "top_10": items_list[:10],
        "least_ordered": list(reversed(items_list[-5:])) if len(items_list) > 5 else items_list,
        "categories": {
            "labels": list(cat_agg.index),
            "quantities": [int(v) for v in cat_agg["quantity"].values],
            "revenue": [round(float(v), 2) for v in cat_agg["revenue"].values],
        },
        "monthly_trends": {
            "months": months,
            "series": monthly_series,
        },
    }


def compute_revenue_analytics(filters=None):
    df = get_filtered_orders_df(filters)
    non_canc = df[df["status"] != "Cancelled"]

    if non_canc.empty:
        return {
            "summary": {
                "total_revenue": 0.0,
                "daily_revenue": 0.0,
                "weekly_revenue": 0.0,
                "monthly_revenue": 0.0,
                "avg_order_value": 0.0,
            },
            "daily_series": {"labels": [], "values": []},
            "restaurant_revenue": {"labels": [], "values": []},
            "category_revenue": {"labels": [], "values": []},
            "payment_methods": {"labels": [], "revenue": [], "counts": []},
        }

    now = non_canc["order_date"].max()
    daily_rev = float(non_canc[non_canc["order_date"] >= (now - timedelta(days=1))]["total_amount"].sum())
    weekly_rev = float(non_canc[non_canc["order_date"] >= (now - timedelta(days=7))]["total_amount"].sum())
    monthly_rev = float(non_canc[non_canc["order_date"] >= (now - timedelta(days=30))]["total_amount"].sum())
    total_rev = float(non_canc["total_amount"].sum())
    aov = float(non_canc["total_amount"].mean())

    daily = non_canc.groupby("date_str")["total_amount"].sum().sort_index().tail(30)
    rest_rev = non_canc.groupby("restaurant_name")["total_amount"].sum().sort_values(ascending=False)
    cat_rev = non_canc.groupby("category")["total_amount"].sum().sort_values(ascending=False)
    pay_agg = (
        non_canc.groupby("payment_method")
        .agg(revenue=("total_amount", "sum"), count=("id", "count"))
        .sort_values(by="revenue", ascending=False)
    )

    return {
        "summary": {
            "total_revenue": round(total_rev, 2),
            "daily_revenue": round(daily_rev, 2),
            "weekly_revenue": round(weekly_rev, 2),
            "monthly_revenue": round(monthly_rev, 2),
            "avg_order_value": round(aov, 2),
        },
        "daily_series": {
            "labels": list(daily.index),
            "values": [round(float(v), 2) for v in daily.values],
        },
        "restaurant_revenue": {
            "labels": list(rest_rev.index),
            "values": [round(float(v), 2) for v in rest_rev.values],
        },
        "category_revenue": {
            "labels": list(cat_rev.index),
            "values": [round(float(v), 2) for v in cat_rev.values],
        },
        "payment_methods": {
            "labels": list(pay_agg.index),
            "revenue": [round(float(v), 2) for v in pay_agg["revenue"].values],
            "counts": [int(v) for v in pay_agg["count"].values],
        },
    }
