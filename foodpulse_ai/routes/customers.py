from flask import Blueprint, render_template, request, jsonify
from database.db import db
from database.models import Customer, Order
from services.analytics_service import compute_customer_analytics
from .auth import login_required
from .dashboard import extract_filters

customers_bp = Blueprint("customers", __name__)


@customers_bp.route("/customers")
@login_required
def customers_page():
    return render_template("customers.html", active_page="customers")


@customers_bp.route("/api/customers", methods=["GET"])
@login_required
def get_customers():
    filters = extract_filters(request.args)
    data = compute_customer_analytics(filters)
    return jsonify(data)


@customers_bp.route("/api/customers", methods=["POST"])
@login_required
def create_customer():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    city_zone = (data.get("city_zone") or "Central").strip()

    if not name or "@" not in email or len(phone) < 7:
        return jsonify({"error": "Valid name, email, and phone number are required."}), 400

    if Customer.query.filter_by(email=email).first():
        return jsonify({"error": "A customer with this email already exists."}), 409

    c = Customer(name=name, email=email, phone=phone, city_zone=city_zone, is_demo=False)
    db.session.add(c)
    db.session.commit()
    return jsonify({"message": f"Customer {name} added.", "customer": c.to_dict()}), 201


@customers_bp.route("/api/customers/<int:customer_id>/orders", methods=["GET"])
@login_required
def customer_orders(customer_id):
    customer = Customer.query.get_or_404(customer_id)
    orders = Order.query.filter_by(customer_id=customer_id).order_by(Order.order_date.desc()).all()
    return jsonify(
        {
            "customer": customer.to_dict(),
            "orders": [o.to_dict() for o in orders],
        }
    )


@customers_bp.route("/api/customers/<int:customer_id>", methods=["DELETE"])
@login_required
def delete_customer(customer_id):
    customer = Customer.query.get_or_404(customer_id)
    name = customer.name
    db.session.delete(customer)
    db.session.commit()
    return jsonify({"message": f"Customer {name} removed."})
