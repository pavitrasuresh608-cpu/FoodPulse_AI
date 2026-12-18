from flask import Blueprint, render_template, request, jsonify
from database.db import db
from database.models import Restaurant, FoodItem
from services.analytics_service import compute_restaurant_performance
from .auth import login_required
from .dashboard import extract_filters

restaurants_bp = Blueprint("restaurants", __name__)


@restaurants_bp.route("/restaurants")
@login_required
def restaurants_page():
    return render_template("restaurants.html", active_page="restaurants")


@restaurants_bp.route("/api/restaurants", methods=["GET"])
@login_required
def list_restaurants():
    filters = extract_filters(request.args)
    perf = compute_restaurant_performance(filters)
    all_items = [fi.to_dict() for fi in FoodItem.query.order_by(FoodItem.name).all()]
    all_restaurants = [r.to_dict() for r in Restaurant.query.order_by(Restaurant.name).all()]
    return jsonify(
        {
            "performance": perf,
            "restaurants": all_restaurants,
            "food_items": all_items,
        }
    )


@restaurants_bp.route("/api/restaurants", methods=["POST"])
@login_required
def create_restaurant():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    cuisine = (data.get("cuisine_type") or "").strip()
    zone = (data.get("city_zone") or "Central").strip()
    try:
        prep = int(data.get("avg_prep_time_min", 15))
        rating = float(data.get("rating", 4.3))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid preparation time or rating."}), 400

    if not name or not cuisine:
        return jsonify({"error": "Restaurant name and cuisine type are required."}), 400
    if Restaurant.query.filter_by(name=name).first():
        return jsonify({"error": "Restaurant already exists."}), 409

    r = Restaurant(
        name=name,
        cuisine_type=cuisine,
        city_zone=zone,
        avg_prep_time_min=max(5, min(60, prep)),
        rating=max(1.0, min(5.0, rating)),
        is_active=True,
        is_demo=False,
    )
    db.session.add(r)
    db.session.commit()
    return jsonify({"message": f"Restaurant {name} added.", "restaurant": r.to_dict()}), 201


@restaurants_bp.route("/api/restaurants/<int:rest_id>", methods=["DELETE"])
@login_required
def delete_restaurant(rest_id):
    rest = Restaurant.query.get_or_404(rest_id)
    name = rest.name
    db.session.delete(rest)
    db.session.commit()
    return jsonify({"message": f"Restaurant {name} deleted."})


@restaurants_bp.route("/api/food-items", methods=["POST"])
@login_required
def create_food_item():
    data = request.get_json(silent=True) or {}
    try:
        rest_id = int(data.get("restaurant_id", 0))
        price = float(data.get("price", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid restaurant or price."}), 400

    name = (data.get("name") or "").strip()
    category = (data.get("category") or "").strip()
    is_veg = bool(data.get("is_veg", True))

    if not name or not category or price <= 0 or not Restaurant.query.get(rest_id):
        return jsonify({"error": "Valid restaurant, name, category, and positive price are required."}), 400

    fi = FoodItem(
        restaurant_id=rest_id,
        name=name,
        category=category,
        price=round(price, 2),
        is_veg=is_veg,
        is_available=True,
        is_demo=False,
    )
    db.session.add(fi)
    db.session.commit()
    return jsonify({"message": f"Menu item {name} added.", "food_item": fi.to_dict()}), 201


@restaurants_bp.route("/api/food-items/<int:item_id>", methods=["DELETE"])
@login_required
def delete_food_item(item_id):
    fi = FoodItem.query.get_or_404(item_id)
    name = fi.name
    db.session.delete(fi)
    db.session.commit()
    return jsonify({"message": f"Food item {name} removed."})
