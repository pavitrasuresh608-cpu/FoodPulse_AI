from .auth import auth_bp
from .dashboard import dashboard_bp
from .orders import orders_bp
from .customers import customers_bp
from .restaurants import restaurants_bp
from .analytics import analytics_bp
from .reports import reports_bp


def register_blueprints(app):
    app.register_blueprint(auth_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(orders_bp)
    app.register_blueprint(customers_bp)
    app.register_blueprint(restaurants_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(reports_bp)
