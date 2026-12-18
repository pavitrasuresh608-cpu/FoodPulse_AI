from datetime import datetime
from flask import Blueprint, render_template, request, jsonify
from database.db import db
from database.models import (
    Order,
    OrderItem,
    DeliveryDetail,
    Payment,
    Customer,
    Restaurant,
    FoodItem,
)
from services.analytics_service import get_filtered_orders_df, SLA_MINUTES
from .auth import login_required
from .dashboard import extract_filters

orders_bp = Blueprint("orders", __name__)

VALID_STATUSES = [
    "Pending",
    "Confirmed",
    "Preparing",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
]


@orders_bp.route("/orders")
@login_required
def orders_page():
    restaurants = Restaurant.query.order_by(Restaurant.name).all()
    customers = Customer.query.order_by(Customer.name).all()
    food_items = FoodItem.query.order_by(FoodItem.name).all()
    return render_template(
        "orders.html",
        active_page="orders",
        restaurants=restaurants,
        customers=customers,
        food_items=food_items,
        statuses=VALID_STATUSES,
    )


@orders_bp.route("/api/orders", methods=["GET"])
@login_required
def list_orders():
    filters = extract_filters(request.args)
    df = get_filtered_orders_df(filters)
    records = []
    for _, r in df.iterrows():
        records.append(
            {
                "id": int(r["id"]),
                "order_code": r["order_code"],
                "customer_id": int(r["customer_id"]),
                "customer_name": r["customer_name"],
                "restaurant_id": int(r["restaurant_id"]),
                "restaurant_name": r["restaurant_name"],
                "food_item_id": int(r["food_item_id"]) if r["food_item_id"] else None,
                "food_item": r["food_item"],
                "category": r["category"],
                "quantity": int(r["quantity"]),
                "order_date": r["order_date"].strftime("%Y-%m-%d %H:%M"),
                "date_only": r["date_str"],
                "status": r["status"],
                "total_amount": round(float(r["total_amount"]), 2),
                "delivery_minutes": int(r["delivery_minutes"]),
                "payment_method": r["payment_method"],
                "is_delayed": bool(r["is_delayed"]),
                "is_demo": bool(r["is_demo"]),
            }
        )
    return jsonify({"orders": records, "count": len(records)})


@orders_bp.route("/api/orders", methods=["POST"])
@login_required
def create_order():
    data = request.get_json(silent=True) or {}
    try:
        customer_id = int(data.get("customer_id", 0))
        restaurant_id = int(data.get("restaurant_id", 0))
        food_item_id = int(data.get("food_item_id", 0))
        quantity = int(data.get("quantity", 1))
        delivery_minutes = int(data.get("delivery_minutes", 30))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid numeric input for order fields."}), 400

    status = (data.get("status") or "Pending").strip()
    payment_method = (data.get("payment_method") or "UPI").strip()
    order_date_raw = (data.get("order_date") or "").strip()

    if status not in VALID_STATUSES:
        return jsonify({"error": "Invalid order status."}), 400
    if quantity < 1 or quantity > 50:
        return jsonify({"error": "Quantity must be between 1 and 50."}), 400
    if delivery_minutes < 0 or delivery_minutes > 240:
        return jsonify({"error": "Delivery time must be between 0 and 240 minutes."}), 400

    customer = Customer.query.get(customer_id)
    restaurant = Restaurant.query.get(restaurant_id)
    food_item = FoodItem.query.get(food_item_id)
    if not customer or not restaurant or not food_item:
        return jsonify({"error": "Selected customer, restaurant, or food item does not exist."}), 404

    order_dt = datetime.now()
    if order_date_raw:
        try:
            order_dt = datetime.strptime(order_date_raw, "%Y-%m-%d")
        except ValueError:
            try:
                order_dt = datetime.strptime(order_date_raw, "%Y-%m-%dT%H:%M")
            except ValueError:
                return jsonify({"error": "Invalid order date format."}), 400

    custom_price = data.get("price")
    unit_price = float(custom_price) if custom_price not in (None, "") else float(food_item.price)
    if unit_price <= 0:
        return jsonify({"error": "Unit price must be greater than zero."}), 400

    total_amount = round(unit_price * quantity, 2)
    next_num = (db.session.query(db.func.max(Order.id)).scalar() or 0) + 1001
    order_code = f"FP-{next_num}"

    order = Order(
        order_code=order_code,
        customer_id=customer.id,
        restaurant_id=restaurant.id,
        order_date=order_dt,
        status=status,
        total_amount=total_amount,
        customer_rating=4.6 if status == "Delivered" else None,
        notes=data.get("notes", ""),
        is_demo=False,
    )
    db.session.add(order)
    db.session.flush()

    oi = OrderItem(
        order_id=order.id,
        food_item_id=food_item.id,
        quantity=quantity,
        unit_price=unit_price,
        subtotal=total_amount,
    )
    dd = DeliveryDetail(
        order_id=order.id,
        estimated_minutes=35,
        actual_minutes=0 if status == "Cancelled" else delivery_minutes,
        distance_km=4.0,
        delivery_partner="Arun K.",
        is_delayed=(delivery_minutes > SLA_MINUTES and status != "Cancelled"),
        delay_reason="Route Variance" if delivery_minutes > SLA_MINUTES else None,
    )
    pm = Payment(
        order_id=order.id,
        payment_method=payment_method,
        amount=total_amount,
        payment_status="Refunded" if status == "Cancelled" else ("Paid" if status == "Delivered" else "Pending"),
        paid_at=order_dt if status == "Delivered" else None,
    )
    db.session.add_all([oi, dd, pm])
    db.session.commit()

    return jsonify({"message": f"Order {order_code} created successfully.", "order": order.to_dict()}), 201


@orders_bp.route("/api/orders/<int:order_id>", methods=["PUT", "PATCH"])
@login_required
def update_order(order_id):
    order = Order.query.get_or_404(order_id)
    data = request.get_json(silent=True) or {}

    if "status" in data:
        new_status = (data["status"] or "").strip()
        if new_status not in VALID_STATUSES:
            return jsonify({"error": "Invalid order status."}), 400
        order.status = new_status
        if order.payment:
            order.payment.payment_status = "Refunded" if new_status == "Cancelled" else ("Paid" if new_status == "Delivered" else "Pending")
        if new_status == "Delivered" and order.customer_rating is None:
            order.customer_rating = 4.5

    if "delivery_minutes" in data and order.delivery:
        try:
            dm = int(data["delivery_minutes"])
            if dm < 0 or dm > 240:
                return jsonify({"error": "Delivery minutes must be 0-240."}), 400
            order.delivery.actual_minutes = dm
            order.delivery.is_delayed = dm > SLA_MINUTES and order.status != "Cancelled"
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid delivery_minutes value."}), 400

    if "payment_method" in data and order.payment:
        order.payment.payment_method = (data["payment_method"] or "UPI").strip()

    if "quantity" in data and order.items:
        try:
            qty = int(data["quantity"])
            if qty < 1 or qty > 50:
                return jsonify({"error": "Quantity must be 1-50."}), 400
            item = order.items[0]
            item.quantity = qty
            item.subtotal = round(item.unit_price * qty, 2)
            order.total_amount = item.subtotal
            if order.payment:
                order.payment.amount = item.subtotal
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid quantity."}), 400

    db.session.commit()
    return jsonify({"message": f"Order {order.order_code} updated.", "order": order.to_dict()})


@orders_bp.route("/api/orders/<int:order_id>", methods=["DELETE"])
@login_required
def delete_order(order_id):
    order = Order.query.get_or_404(order_id)
    code = order.order_code
    db.session.delete(order)
    db.session.commit()
    return jsonify({"message": f"Order {code} deleted."})
