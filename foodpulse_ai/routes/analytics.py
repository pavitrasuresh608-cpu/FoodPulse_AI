from flask import Blueprint, render_template, request, jsonify
from database.models import Restaurant
from services.analytics_service import (
    compute_overview_metrics,
    compute_delivery_analysis,
    compute_food_analysis,
    compute_revenue_analytics,
)
from services.prediction_service import get_ai_insights, predict_delivery_duration
from .auth import login_required
from .dashboard import extract_filters

analytics_bp = Blueprint("analytics", __name__)


@analytics_bp.route("/delivery")
@login_required
def delivery_page():
    return render_template("delivery.html", active_page="delivery")


@analytics_bp.route("/food-analysis")
@login_required
def food_analysis_page():
    return render_template("food_analysis.html", active_page="food_analysis")


@analytics_bp.route("/revenue")
@login_required
def revenue_page():
    return render_template("revenue.html", active_page="revenue")


@analytics_bp.route("/insights")
@login_required
def insights_page():
    restaurants = Restaurant.query.order_by(Restaurant.name).all()
    return render_template("insights.html", active_page="insights", restaurants=restaurants)


@analytics_bp.route("/api/analytics/overview")
@login_required
def api_overview():
    return jsonify(compute_overview_metrics(extract_filters(request.args)))


@analytics_bp.route("/api/analytics/delivery")
@login_required
def api_delivery():
    return jsonify(compute_delivery_analysis(extract_filters(request.args)))


@analytics_bp.route("/api/analytics/food")
@login_required
def api_food():
    return jsonify(compute_food_analysis(extract_filters(request.args)))


@analytics_bp.route("/api/analytics/revenue")
@login_required
def api_revenue():
    return jsonify(compute_revenue_analytics(extract_filters(request.args)))


@analytics_bp.route("/api/analytics/insights")
@login_required
def api_insights():
    return jsonify(get_ai_insights(extract_filters(request.args)))


@analytics_bp.route("/api/insights/predict", methods=["POST"])
@login_required
def api_predict_delivery():
    data = request.get_json(silent=True) or {}
    try:
        restaurant_id = int(data.get("restaurant_id", 1))
        distance_km = float(data.get("distance_km", 4.0))
        quantity = int(data.get("quantity", 1))
        order_hour = int(data.get("order_hour", 19))
        cross_zone = bool(data.get("cross_zone", False))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid prediction input parameters."}), 400

    if distance_km <= 0 or distance_km > 40:
        return jsonify({"error": "Distance must be between 0.1 and 40 km."}), 400

    result = predict_delivery_duration(
        restaurant_id=restaurant_id,
        distance_km=distance_km,
        quantity=quantity,
        order_hour=order_hour,
        cross_zone=cross_zone,
    )
    return jsonify(result)
