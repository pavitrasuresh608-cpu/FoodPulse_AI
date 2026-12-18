from flask import Blueprint, render_template, request, jsonify, flash, redirect, url_for
from database.models import Restaurant, Customer, FoodItem, Order
from services.analytics_service import compute_overview_metrics
from .auth import login_required

dashboard_bp = Blueprint("dashboard", __name__)


def extract_filters(args):
    return {
        "date_from": args.get("date_from", "").strip(),
        "date_to": args.get("date_to", "").strip(),
        "restaurant_id": args.get("restaurant_id", "").strip(),
        "category": args.get("category", "All").strip(),
        "customer_id": args.get("customer_id", "").strip(),
        "status": args.get("status", "All").strip(),
        "payment_method": args.get("payment_method", "All").strip(),
        "q": args.get("q", "").strip(),
    }


@dashboard_bp.route("/")
def landing():
    overview = compute_overview_metrics({})
    return render_template("index.html", kpis=overview["kpis"])


@dashboard_bp.route("/contact", methods=["POST"])
def contact_submit():
    name = (request.form.get("name") or "").strip()
    email = (request.form.get("email") or "").strip()
    message = (request.form.get("message") or "").strip()
    if not name or "@" not in email or not message:
        flash("Please enter your name, a valid email, and a message.", "danger")
        return redirect(url_for("dashboard.landing") + "#contact")
    flash(f"Thank you, {name}. Your inquiry has been recorded.", "success")
    return redirect(url_for("dashboard.landing") + "#contact")


@dashboard_bp.route("/dashboard")
@login_required
def overview():
    return render_template("dashboard.html", active_page="dashboard")


@dashboard_bp.route("/api/filter-options")
@login_required
def filter_options():
    restaurants = [{"id": r.id, "name": r.name} for r in Restaurant.query.order_by(Restaurant.name).all()]
    customers = [{"id": c.id, "name": c.name} for c in Customer.query.order_by(Customer.name).all()]
    categories = sorted({fi.category for fi in FoodItem.query.all()})
    statuses = ["Pending", "Confirmed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"]
    payment_methods = ["UPI", "Credit Card", "Debit Card", "Cash on Delivery", "Wallet"]
    return jsonify(
        {
            "restaurants": restaurants,
            "customers": customers,
            "categories": categories,
            "statuses": statuses,
            "payment_methods": payment_methods,
            "total_records": Order.query.count(),
        }
    )
