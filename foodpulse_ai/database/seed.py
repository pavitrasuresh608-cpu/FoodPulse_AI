import random
from datetime import datetime, timedelta
from .db import db
from .models import (
    Customer,
    Restaurant,
    FoodItem,
    Order,
    OrderItem,
    DeliveryDetail,
    Payment,
)


def seed_sample_data(force=False):
    """Populate SQLite with 220 realistic Indian food delivery demo orders if empty."""
    if not force and Order.query.count() >= 200:
        return {"seeded": False, "orders": Order.query.count()}

    if force:
        Payment.query.delete()
        DeliveryDetail.query.delete()
        OrderItem.query.delete()
        Order.query.delete()
        FoodItem.query.delete()
        Restaurant.query.delete()
        Customer.query.delete()
        db.session.commit()

    rng = random.Random(42)

    restaurant_specs = [
        ("Dakshina Tiffin House", "South Indian", "Indiranagar", 11, 4.7, True),
        ("Nizam Spice Darbar", "Hyderabadi & Biryani", "Koramangala", 19, 4.6, True),
        ("Punjab Tandoor Kitchen", "North Indian", "HSR Layout", 17, 4.5, True),
        ("Urban Crust Pizzeria", "Italian & Fast Food", "Whitefield", 16, 4.4, True),
        ("Madurai Parotta Corner", "South Indian", "Jayanagar", 13, 4.6, True),
        ("Wok & Bowl Express", "Indo-Chinese", "MG Road", 14, 4.2, True),
        ("Bombay Grill & Sandwiches", "Street Food & Cafe", "Koramangala", 10, 4.3, True),
        ("Saffron Thali Bhavan", "Traditional Indian", "Malleshwaram", 15, 4.8, True),
    ]

    restaurants = []
    for name, cuisine, zone, prep, rating, active in restaurant_specs:
        r = Restaurant(
            name=name,
            cuisine_type=cuisine,
            city_zone=zone,
            avg_prep_time_min=prep,
            rating=rating,
            is_active=active,
            is_demo=True,
        )
        db.session.add(r)
        restaurants.append(r)
    db.session.flush()

    menu_catalog = [
        (0, "Masala Dosa", "South Indian", 130.0, True),
        (0, "Idli", "South Indian", 85.0, True),
        (1, "Biryani", "Biryani & Rice", 290.0, False),
        (1, "Paneer Butter Masala", "North Indian", 260.0, True),
        (2, "Paneer Butter Masala", "North Indian", 250.0, True),
        (2, "Veg Thali", "Thali & Meals", 240.0, True),
        (3, "Pizza", "Fast Food", 340.0, True),
        (3, "Burger", "Fast Food", 180.0, False),
        (4, "Parotta", "South Indian", 120.0, True),
        (4, "Masala Dosa", "South Indian", 125.0, True),
        (5, "Fried Rice", "Indo-Chinese", 210.0, True),
        (5, "Burger", "Fast Food", 175.0, False),
        (6, "Sandwich", "Snacks & Cafe", 145.0, True),
        (6, "Pizza", "Fast Food", 310.0, True),
        (7, "Veg Thali", "Thali & Meals", 275.0, True),
        (7, "Idli", "South Indian", 95.0, True),
    ]

    food_items = []
    for rest_idx, item_name, cat, price, is_veg in menu_catalog:
        fi = FoodItem(
            restaurant_id=restaurants[rest_idx].id,
            name=item_name,
            category=cat,
            price=price,
            is_veg=is_veg,
            is_available=True,
            is_demo=True,
        )
        db.session.add(fi)
        food_items.append(fi)
    db.session.flush()

    customer_names = [
        "Aarav Sharma", "Diya Nair", "Rohan Kulkarni", "Meera Iyer", "Karthik Reddy",
        "Ananya Gupta", "Vikram Menon", "Sneha Joshi", "Siddharth Verma", "Priya Krishnan",
        "Arjun Deshmukh", "Neha Patel", "Rahul Bhat", "Kavya Subramanian", "Aditya Rao",
        "Pooja Malhotra", "Nikhil Hegde", "Divya Shetty", "Pranav Nambiar", "Ishita Chatterjee",
        "Varun Bansal", "Shruti Kulkarni", "Harsha Gowda", "Tanvi Mehta", "Surya Prakash",
        "Lakshmi Narayanan", "Rishabh Tiwari", "Aditi Sengupta", "Manish Agarwal", "Nandini Bose",
        "Deepak Chauhan", "Bhavana Rao", "Gaurav Mishra", "Swati Deshpande", "Kiran Kumar",
    ]
    zones = ["Indiranagar", "Koramangala", "HSR Layout", "Whitefield", "Jayanagar", "MG Road", "Malleshwaram"]
    now = datetime.now()

    customers = []
    for idx, cname in enumerate(customer_names):
        slug = cname.lower().replace(" ", ".")
        joined_offset = 95 if idx < 22 else rng.randint(2, 24)
        c = Customer(
            name=cname,
            email=f"{slug}@demo.foodpulse.local",
            phone=f"+91 98{rng.randint(10000000, 99999999)}",
            city_zone=zones[idx % len(zones)],
            joined_date=now - timedelta(days=joined_offset),
            is_demo=True,
        )
        db.session.add(c)
        customers.append(c)
    db.session.flush()

    payment_methods = ["UPI", "Credit Card", "Debit Card", "Cash on Delivery", "Wallet"]
    payment_weights = [0.46, 0.20, 0.14, 0.12, 0.08]
    delivery_partners = ["Arun K.", "Suresh M.", "Vinay R.", "Imran S.", "Deepak P.", "Naveen B.", "Rakesh T."]
    delay_reasons = ["Peak Evening Traffic", "Heavy Rain Corridor", "Kitchen Prep Surge", "Long Route Distance"]

    # Weighted item demand so Masala Dosa, Biryani, Paneer Butter Masala, Pizza top charts realistically
    item_weights = [18, 10, 22, 13, 14, 12, 16, 11, 11, 9, 13, 8, 10, 7, 12, 8]

    total_orders = 230
    for i in range(total_orders):
        days_ago = rng.randint(0, 89)
        hour = rng.choices(
            [9, 11, 13, 14, 17, 19, 20, 21, 22],
            weights=[5, 7, 16, 10, 7, 18, 20, 12, 5],
        )[0]
        minute = rng.randint(0, 59)
        order_dt = (now - timedelta(days=days_ago)).replace(hour=hour, minute=minute, second=0, microsecond=0)

        # Recent orders can be in-progress; older orders are mostly Delivered or Cancelled
        if days_ago == 0 and hour >= 18:
            status = rng.choices(
                ["Pending", "Confirmed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"],
                weights=[14, 16, 20, 22, 22, 6],
            )[0]
        elif days_ago <= 2:
            status = rng.choices(
                ["Pending", "Confirmed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"],
                weights=[4, 5, 7, 10, 66, 8],
            )[0]
        else:
            status = rng.choices(["Delivered", "Cancelled"], weights=[91, 9])[0]

        # Repeat customers get higher order frequency
        cust_idx = rng.choices(range(len(customers)), weights=[4 if k < 15 else 1 for k in range(len(customers))])[0]
        customer = customers[cust_idx]

        chosen_item = rng.choices(food_items, weights=item_weights)[0]
        restaurant = next(r for r in restaurants if r.id == chosen_item.restaurant_id)
        qty = rng.choices([1, 2, 3, 4], weights=[52, 32, 11, 5])[0]
        subtotal = round(chosen_item.price * qty, 2)

        # Realistic delivery distance and duration influenced by prep time, peak hours, distance
        distance_km = round(rng.uniform(1.4, 9.8), 1)
        peak_penalty = 7 if hour in (13, 19, 20, 21) else 0
        zone_penalty = 4 if restaurant.city_zone != customer.city_zone else 0
        noise = rng.randint(-4, 11)
        actual_min = max(14, int(restaurant.avg_prep_time_min + distance_km * 2.3 + peak_penalty + zone_penalty + noise))
        est_min = max(20, int(restaurant.avg_prep_time_min + distance_km * 2.2 + 5))
        is_delayed = actual_min > 40 and status != "Cancelled"
        delay_reason = rng.choice(delay_reasons) if is_delayed else None

        rating = None
        if status == "Delivered":
            base_rating = 4.8 if not is_delayed else 3.7
            rating = round(min(5.0, max(2.4, base_rating + rng.uniform(-0.5, 0.4))), 1)

        pay_method = rng.choices(payment_methods, weights=payment_weights)[0]
        pay_status = "Refunded" if status == "Cancelled" else ("Pending" if status in ("Pending", "Confirmed") and pay_method == "Cash on Delivery" else "Paid")

        order = Order(
            order_code=f"FP-{1001 + i}",
            customer_id=customer.id,
            restaurant_id=restaurant.id,
            order_date=order_dt,
            status=status,
            total_amount=subtotal,
            customer_rating=rating,
            notes="Demo order generated for analytics showcase",
            is_demo=True,
        )
        db.session.add(order)
        db.session.flush()

        oi = OrderItem(
            order_id=order.id,
            food_item_id=chosen_item.id,
            quantity=qty,
            unit_price=chosen_item.price,
            subtotal=subtotal,
        )
        dd = DeliveryDetail(
            order_id=order.id,
            estimated_minutes=est_min,
            actual_minutes=actual_min if status != "Cancelled" else 0,
            distance_km=distance_km,
            delivery_partner=rng.choice(delivery_partners),
            is_delayed=is_delayed,
            delay_reason=delay_reason,
        )
        pm = Payment(
            order_id=order.id,
            payment_method=pay_method,
            amount=subtotal,
            payment_status=pay_status,
            paid_at=order_dt if pay_status == "Paid" else None,
        )
        db.session.add_all([oi, dd, pm])

    db.session.commit()
    return {"seeded": True, "orders": total_orders}
