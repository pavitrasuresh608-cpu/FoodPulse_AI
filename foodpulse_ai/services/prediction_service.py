import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from database.models import Restaurant
from .analytics_service import get_filtered_orders_df, SLA_MINUTES

MIN_TRAINING_SAMPLES = 25


def _build_training_dataset(df):
    valid = df[(df["status"] != "Cancelled") & (df["delivery_minutes"] > 0)].copy()
    if len(valid) < MIN_TRAINING_SAMPLES:
        return None, None, len(valid)

    valid["is_peak"] = valid["hour"].isin([13, 14, 19, 20, 21]).astype(int)
    valid["cross_zone"] = (valid["restaurant_zone"] != valid["customer_zone"]).astype(int)

    feature_cols = ["distance_km", "restaurant_prep_min", "quantity", "is_peak", "cross_zone"]
    X = valid[feature_cols].astype(float)
    y = valid["delivery_minutes"].astype(float)
    return X, y, len(valid)


def predict_delivery_duration(restaurant_id, distance_km, quantity=1, order_hour=19, cross_zone=False):
    """Train a Scikit-learn LinearRegression model on live SQLite order records and predict ETA."""
    df = get_filtered_orders_df({})
    X, y, sample_count = _build_training_dataset(df)

    if X is None:
        return {
            "status": "insufficient_data",
            "message": f"At least {MIN_TRAINING_SAMPLES} completed deliveries are needed to train the model (currently {sample_count}).",
            "sample_count": sample_count,
        }

    restaurant = Restaurant.query.get(restaurant_id)
    prep_min = float(restaurant.avg_prep_time_min) if restaurant else 15.0

    model = LinearRegression()
    model.fit(X, y)
    preds = model.predict(X)
    mae = round(float(mean_absolute_error(y, preds)), 2)
    r2 = round(float(r2_score(y, preds)), 3)

    is_peak = 1 if int(order_hour) in (13, 14, 19, 20, 21) else 0
    x_input = np.array([[float(distance_km), prep_min, float(quantity), float(is_peak), float(1 if cross_zone else 0)]])
    predicted_min = max(12, int(round(float(model.predict(x_input)[0]))))

    risk_level = "On-Time" if predicted_min <= 34 else ("Watchlist" if predicted_min <= SLA_MINUTES else "High Delay Risk")

    return {
        "status": "ok",
        "predicted_minutes": predicted_min,
        "risk_level": risk_level,
        "sla_minutes": SLA_MINUTES,
        "model_metrics": {
            "algorithm": "Scikit-learn LinearRegression",
            "training_samples": sample_count,
            "mae_minutes": mae,
            "r2_score": r2,
            "coefficients": {
                "distance_km": round(float(model.coef_[0]), 2),
                "prep_time_min": round(float(model.coef_[1]), 2),
                "quantity": round(float(model.coef_[2]), 2),
                "peak_hour_impact": round(float(model.coef_[3]), 2),
                "cross_zone_impact": round(float(model.coef_[4]), 2),
            },
        },
        "restaurant_name": restaurant.name if restaurant else "Selected Restaurant",
    }


def get_ai_insights(filters=None):
    """Generate explainable ML insights: model health, delay hotspots, top items, customer & demand trends."""
    df = get_filtered_orders_df(filters)
    valid = df[(df["status"] != "Cancelled") & (df["delivery_minutes"] > 0)].copy()

    if len(df) < 10:
        return {
            "sufficient_data": False,
            "message": f"Insufficient filtered data ({len(df)} records). Add or broaden filters to at least 10 orders for reliable pattern analysis.",
            "model_summary": None,
            "delay_hotspots": [],
            "popular_predictions": [],
            "customer_trends": [],
            "demand_by_hour": {"labels": [], "values": []},
        }

    # Train/evaluate model on available filtered or global records
    X, y, sample_count = _build_training_dataset(df)
    model_summary = None
    if X is not None:
        model = LinearRegression().fit(X, y)
        preds = model.predict(X)
        model_summary = {
            "trained": True,
            "samples": sample_count,
            "mae_minutes": round(float(mean_absolute_error(y, preds)), 2),
            "r2_score": round(float(r2_score(y, preds)), 3),
            "peak_penalty_min": round(float(model.coef_[3]), 1),
            "per_km_min": round(float(model.coef_[0]), 1),
        }
    else:
        model_summary = {
            "trained": False,
            "samples": sample_count,
            "message": f"Need at least {MIN_TRAINING_SAMPLES} completed deliveries in current selection to train regression model (found {sample_count}).",
        }

    # Restaurants with higher delivery delays
    delay_hotspots = []
    if not valid.empty:
        rest_delay = (
            valid.groupby("restaurant_name")
            .agg(
                orders=("id", "count"),
                avg_minutes=("delivery_minutes", "mean"),
                delayed_count=("delivery_minutes", lambda s: int((s > SLA_MINUTES).sum())),
            )
            .reset_index()
        )
        rest_delay["delay_rate"] = (rest_delay["delayed_count"] / rest_delay["orders"] * 100).round(1)
        rest_delay = rest_delay.sort_values(by=["delay_rate", "avg_minutes"], ascending=False)
        for _, r in rest_delay.head(5).iterrows():
            delay_hotspots.append(
                {
                    "restaurant_name": r["restaurant_name"],
                    "orders": int(r["orders"]),
                    "avg_minutes": round(float(r["avg_minutes"]), 1),
                    "delay_rate": float(r["delay_rate"]),
                }
            )

    # Popular food item momentum (recent 14d vs prior)
    non_canc = df[df["status"] != "Cancelled"]
    popular_predictions = []
    if not non_canc.empty:
        max_dt = non_canc["order_date"].max()
        cutoff = max_dt - pd.Timedelta(days=14)
        for item_name, grp in non_canc.groupby("food_item"):
            recent_qty = int(grp[grp["order_date"] >= cutoff]["quantity"].sum())
            older_qty = int(grp[grp["order_date"] < cutoff]["quantity"].sum())
            total_qty = int(grp["quantity"].sum())
            rev = round(float(grp["total_amount"].sum()), 2)
            popular_predictions.append(
                {
                    "food_item": item_name,
                    "total_qty": total_qty,
                    "recent_14d_qty": recent_qty,
                    "prior_qty": older_qty,
                    "revenue": rev,
                }
            )
        popular_predictions.sort(key=lambda x: x["total_qty"], reverse=True)

    # Hourly demand curve
    hourly = non_canc.groupby("hour")["id"].count().sort_index()
    demand_labels = [f"{int(h):02d}:00" for h in hourly.index]
    demand_values = [int(v) for v in hourly.values]

    # Customer ordering insights
    cust_counts = df.groupby("customer_id")["id"].count()
    repeat_share = round(float((cust_counts >= 2).mean() * 100), 1) if len(cust_counts) > 0 else 0.0
    peak_hour_label = demand_labels[int(np.argmax(demand_values))] if demand_values else "19:00"
    top_item_name = popular_predictions[0]["food_item"] if popular_predictions else "N/A"

    customer_trends = [
        f"Repeat ordering accounts for {repeat_share}% of active customers in the current dataset.",
        f"Peak demand concentrates around {peak_hour_label} with highest order volume across dinner & lunch windows.",
        f"{top_item_name} leads historical order velocity and revenue contribution.",
    ]

    return {
        "sufficient_data": True,
        "model_summary": model_summary,
        "delay_hotspots": delay_hotspots,
        "popular_predictions": popular_predictions[:6],
        "customer_trends": customer_trends,
        "demand_by_hour": {
            "labels": demand_labels,
            "values": demand_values,
        },
    }
