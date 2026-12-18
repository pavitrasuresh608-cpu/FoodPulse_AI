import os
from flask import Flask, jsonify, render_template
from config import Config
from database.db import init_db
from database.seed import seed_sample_data
from routes import register_blueprints


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)
    os.makedirs(app.config["EXPORT_FOLDER"], exist_ok=True)

    init_db(app)
    with app.app_context():
        seed_sample_data(force=False)

    register_blueprints(app)

    @app.errorhandler(404)
    def not_found(error):
        return render_template("login.html", has_users=True), 404

    @app.errorhandler(500)
    def server_error(error):
        return jsonify({"error": "Internal server error occurred."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
