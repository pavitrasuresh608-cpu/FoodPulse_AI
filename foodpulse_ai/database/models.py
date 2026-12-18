from datetime import datetime, timezone
from .db import db


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(30), nullable=False, default="admin")
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)

    def to_dict(self):
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "full_name": self.full_name,
            "role": self.role,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Customer(db.Model):
    __tablename__ = "customers"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    email = db.Column(db.String(140), unique=True, nullable=False)
    phone = db.Column(db.String(25), nullable=False)
    city_zone = db.Column(db.String(80), nullable=False, default="Central")
    joined_date = db.Column(db.DateTime, nullable=False, default=utc_now)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)

    orders = db.relationship("Order", back_populates="customer", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "city_zone": self.city_zone,
            "joined_date": self.joined_date.strftime("%Y-%m-%d") if self.joined_date else None,
            "is_demo": self.is_demo,
        }


class Restaurant(db.Model):
    __tablename__ = "restaurants"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(140), unique=True, nullable=False, index=True)
    cuisine_type = db.Column(db.String(80), nullable=False)
    city_zone = db.Column(db.String(80), nullable=False)
    avg_prep_time_min = db.Column(db.Integer, nullable=False, default=15)
    rating = db.Column(db.Float, nullable=False, default=4.3)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)

    food_items = db.relationship("FoodItem", back_populates="restaurant", cascade="all, delete-orphan")
    orders = db.relationship("Order", back_populates="restaurant", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "cuisine_type": self.cuisine_type,
            "city_zone": self.city_zone,
            "avg_prep_time_min": self.avg_prep_time_min,
            "rating": round(self.rating, 2),
            "is_active": self.is_active,
            "is_demo": self.is_demo,
        }


class FoodItem(db.Model):
    __tablename__ = "food_items"

    id = db.Column(db.Integer, primary_key=True)
    restaurant_id = db.Column(db.Integer, db.ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    category = db.Column(db.String(80), nullable=False, index=True)
    price = db.Column(db.Float, nullable=False)
    is_veg = db.Column(db.Boolean, nullable=False, default=True)
    is_available = db.Column(db.Boolean, nullable=False, default=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)

    restaurant = db.relationship("Restaurant", back_populates="food_items")
    order_items = db.relationship("OrderItem", back_populates="food_item", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "restaurant_id": self.restaurant_id,
            "restaurant_name": self.restaurant.name if self.restaurant else None,
            "name": self.name,
            "category": self.category,
            "price": round(self.price, 2),
            "is_veg": self.is_veg,
            "is_available": self.is_available,
            "is_demo": self.is_demo,
        }


class Order(db.Model):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)
    order_code = db.Column(db.String(30), unique=True, nullable=False, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = db.Column(db.Integer, db.ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True)
    order_date = db.Column(db.DateTime, nullable=False, default=utc_now, index=True)
    status = db.Column(db.String(30), nullable=False, default="Pending", index=True)
    total_amount = db.Column(db.Float, nullable=False, default=0.0)
    customer_rating = db.Column(db.Float, nullable=True)
    notes = db.Column(db.String(255), nullable=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)

    customer = db.relationship("Customer", back_populates="orders")
    restaurant = db.relationship("Restaurant", back_populates="orders")
    items = db.relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    delivery = db.relationship("DeliveryDetail", back_populates="order", uselist=False, cascade="all, delete-orphan")
    payment = db.relationship("Payment", back_populates="order", uselist=False, cascade="all, delete-orphan")

    def to_dict(self):
        primary_item = self.items[0] if self.items else None
        return {
            "id": self.id,
            "order_code": self.order_code,
            "customer_id": self.customer_id,
            "customer_name": self.customer.name if self.customer else "Unknown",
            "restaurant_id": self.restaurant_id,
            "restaurant_name": self.restaurant.name if self.restaurant else "Unknown",
            "food_item_id": primary_item.food_item_id if primary_item else None,
            "food_item": primary_item.food_item.name if primary_item and primary_item.food_item else "Mixed Items",
            "category": primary_item.food_item.category if primary_item and primary_item.food_item else "General",
            "quantity": sum(i.quantity for i in self.items) if self.items else 0,
            "order_date": self.order_date.strftime("%Y-%m-%d %H:%M") if self.order_date else None,
            "status": self.status,
            "total_amount": round(self.total_amount, 2),
            "delivery_minutes": self.delivery.actual_minutes if self.delivery else None,
            "estimated_minutes": self.delivery.estimated_minutes if self.delivery else None,
            "distance_km": round(self.delivery.distance_km, 1) if self.delivery else None,
            "is_delayed": self.delivery.is_delayed if self.delivery else False,
            "payment_method": self.payment.payment_method if self.payment else "UPI",
            "payment_status": self.payment.payment_status if self.payment else "Pending",
            "customer_rating": self.customer_rating,
            "is_demo": self.is_demo,
        }


class OrderItem(db.Model):
    __tablename__ = "order_items"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.Integer, db.ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False, index=True)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    unit_price = db.Column(db.Float, nullable=False)
    subtotal = db.Column(db.Float, nullable=False)

    order = db.relationship("Order", back_populates="items")
    food_item = db.relationship("FoodItem", back_populates="order_items")


class DeliveryDetail(db.Model):
    __tablename__ = "delivery_details"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), unique=True, nullable=False)
    estimated_minutes = db.Column(db.Integer, nullable=False, default=32)
    actual_minutes = db.Column(db.Integer, nullable=False, default=30)
    distance_km = db.Column(db.Float, nullable=False, default=3.5)
    delivery_partner = db.Column(db.String(100), nullable=False, default="Arun K.")
    is_delayed = db.Column(db.Boolean, nullable=False, default=False)
    delay_reason = db.Column(db.String(150), nullable=True)

    order = db.relationship("Order", back_populates="delivery")


class Payment(db.Model):
    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), unique=True, nullable=False)
    payment_method = db.Column(db.String(40), nullable=False, default="UPI")
    amount = db.Column(db.Float, nullable=False, default=0.0)
    payment_status = db.Column(db.String(30), nullable=False, default="Paid")
    paid_at = db.Column(db.DateTime, nullable=True)

    order = db.relationship("Order", back_populates="payment")
