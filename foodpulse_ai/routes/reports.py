import io
import os
from datetime import datetime
import pandas as pd
from flask import Blueprint, render_template, request, jsonify, send_file, current_app
from werkzeug.utils import secure_filename
from database.db import db
from database.models import (
    Customer,
    Restaurant,
    FoodItem,
    Order,
    OrderItem,
    DeliveryDetail,
    Payment,
)
from services.analytics_service import (
    get_filtered_orders_df,
    compute_restaurant_performance,
    compute_delivery_analysis,
    SLA_MINUTES,
)
from .auth import login_required
from .dashboard import extract_filters

reports_bp = Blueprint("reports", __name__)

REQUIRED_CSV_COLUMNS = {
    "customer_name",
    "restaurant_name",
    "food_item",
    "quantity",
    "price",
    "order_date",
    "delivery_minutes",
    "payment_method",
    "status",
}


@reports_bp.route("/reports")
@login_required
def reports_page():
    return render_template("reports.html", active_page="reports")


@reports_bp.route("/api/reports/upload-csv", methods=["POST"])
@login_required
def upload_csv():
    if "file" not in request.files:
        return jsonify({"error": "No CSV file provided."}), 400

    file = request.files["file"]
    if not file.filename or not file.filename.lower().endswith(".csv"):
        return jsonify({"error": "Please upload a valid .csv file."}), 400

    filename = secure_filename(file.filename)
    upload_dir = os.path.realpath(current_app.config["UPLOAD_FOLDER"])
    os.makedirs(upload_dir, exist_ok=True)
    save_path = os.path.realpath(os.path.join(upload_dir, f"{datetime.now().strftime('%Y%m%d%H%M%S')}_{filename}"))
    if not save_path.startswith(upload_dir + os.sep):
        return jsonify({"error": "Invalid file path."}), 400

    file.save(save_path)

    try:
        df = pd.read_csv(save_path)
    except Exception as exc:
        return jsonify({"error": f"Unable to parse CSV file: {exc}"}), 400

    df.columns = [str(c).strip().lower() for c in df.columns]
    missing = REQUIRED_CSV_COLUMNS - set(df.columns)
    if missing:
        return jsonify(
            {
                "error": f"Missing required CSV columns: {', '.join(sorted(missing))}",
                "required_columns": sorted(REQUIRED_CSV_COLUMNS),
            }
        ), 400

    if df.empty:
        return jsonify({"error": "Uploaded CSV file contains no rows."}), 400

    imported = 0
    errors = []
    valid_statuses = {"Pending", "Confirmed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"}

    for idx, row in df.iterrows():
        try:
            cust_name = str(row["customer_name"]).strip()
            rest_name = str(row["restaurant_name"]).strip()
            item_name = str(row["food_item"]).strip()
            qty = int(row["quantity"])
            price = float(row["price"])
            del_min = int(row["delivery_minutes"])
            pay_method = str(row["payment_method"]).strip() or "UPI"
            status = str(row["status"]).strip() or "Delivered"
            category = str(row.get("category", "General")).strip() or "General"

            if not cust_name or not rest_name or not item_name or qty < 1 or price <= 0:
                raise ValueError("Invalid name, quantity, or price")
            if status not in valid_statuses:
                status = "Delivered"

            order_dt = pd.to_datetime(row["order_date"]).to_pydatetime()

            customer = Customer.query.filter_by(name=cust_name).first()
            if not customer:
                slug = "".join(ch if ch.isalnum() else "." for ch in cust_name.lower()).strip(".")
                customer = Customer(
                    name=cust_name,
                    email=f"{slug}.{idx}@imported.foodpulse.local",
                    phone="+91 9000000000",
                    city_zone="Central",
                    is_demo=False,
                )
                db.session.add(customer)
                db.session.flush()

            restaurant = Restaurant.query.filter_by(name=rest_name).first()
            if not restaurant:
                restaurant = Restaurant(
                    name=rest_name,
                    cuisine_type=category,
                    city_zone="Central",
                    avg_prep_time_min=15,
                    rating=4.3,
                    is_active=True,
                    is_demo=False,
                )
                db.session.add(restaurant)
                db.session.flush()

            food_item = FoodItem.query.filter_by(name=item_name, restaurant_id=restaurant.id).first()
            if not food_item:
                food_item = FoodItem(
                    restaurant_id=restaurant.id,
                    name=item_name,
                    category=category,
                    price=round(price, 2),
                    is_veg=True,
                    is_available=True,
                    is_demo=False,
                )
                db.session.add(food_item)
                db.session.flush()

            total = round(price * qty, 2)
            next_num = (db.session.query(db.func.max(Order.id)).scalar() or 0) + 1001 + imported
            order = Order(
                order_code=f"FP-CSV-{next_num}",
                customer_id=customer.id,
                restaurant_id=restaurant.id,
                order_date=order_dt,
                status=status,
                total_amount=total,
                customer_rating=4.5 if status == "Delivered" else None,
                notes="Imported via CSV",
                is_demo=False,
            )
            db.session.add(order)
            db.session.flush()

            db.session.add(
                OrderItem(
                    order_id=order.id,
                    food_item_id=food_item.id,
                    quantity=qty,
                    unit_price=price,
                    subtotal=total,
                )
            )
            db.session.add(
                DeliveryDetail(
                    order_id=order.id,
                    estimated_minutes=35,
                    actual_minutes=0 if status == "Cancelled" else del_min,
                    distance_km=4.2,
                    delivery_partner="Imported Dispatch",
                    is_delayed=(del_min > SLA_MINUTES and status != "Cancelled"),
                    delay_reason="CSV Imported" if del_min > SLA_MINUTES else None,
                )
            )
            db.session.add(
                Payment(
                    order_id=order.id,
                    payment_method=pay_method,
                    amount=total,
                    payment_status="Paid" if status == "Delivered" else "Pending",
                    paid_at=order_dt if status == "Delivered" else None,
                )
            )
            imported += 1
        except Exception as row_err:
            errors.append(f"Row {idx + 1}: {row_err}")

    db.session.commit()
    return jsonify(
        {
            "message": f"Successfully imported {imported} order records into SQLite.",
            "imported_count": imported,
            "error_count": len(errors),
            "errors": errors[:10],
        }
    )


def _send_csv_dataframe(df, filename):
    export_dir = os.path.realpath(current_app.config["EXPORT_FOLDER"])
    os.makedirs(export_dir, exist_ok=True)
    safe_name = secure_filename(filename)
    export_path = os.path.realpath(os.path.join(export_dir, safe_name))
    if export_path.startswith(export_dir + os.sep):
        df.to_csv(export_path, index=False)

    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return send_file(buf, mimetype="text/csv", as_attachment=True, download_name=safe_name)


@reports_bp.route("/api/reports/export/orders")
@login_required
def export_orders_csv():
    df = get_filtered_orders_df(extract_filters(request.args))
    export_cols = [
        "order_code", "customer_name", "restaurant_name", "food_item", "category",
        "quantity", "total_amount", "date_str", "status", "delivery_minutes",
        "payment_method", "customer_rating",
    ]
    out = df[export_cols] if not df.empty else pd.DataFrame(columns=export_cols)
    return _send_csv_dataframe(out, "foodpulse_orders_export.csv")


@reports_bp.route("/api/reports/export/restaurants")
@login_required
def export_restaurants_csv():
    perf = compute_restaurant_performance(extract_filters(request.args))
    df = pd.DataFrame(perf["restaurants"])
    return _send_csv_dataframe(df, "foodpulse_restaurant_performance.csv")


@reports_bp.route("/api/reports/export/delivery")
@login_required
def export_delivery_csv():
    analysis = compute_delivery_analysis(extract_filters(request.args))
    df = pd.DataFrame(analysis["delayed_list"])
    return _send_csv_dataframe(df, "foodpulse_delivery_analysis.csv")
