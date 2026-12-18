# FOODPULSE AI — Smart Food Delivery Data Analysis and Management System

FoodPulse AI is a full-stack Python + Flask + SQLite + Pandas + NumPy + Scikit-learn web platform for analyzing food delivery efficiency, order operations, customer segmentation, restaurant performance, popular dishes, and revenue trends.

## Folder Structure

```text
foodpulse_ai/
├── app.py
├── config.py
├── requirements.txt
├── README.md
├── database/
│   ├── __init__.py
│   ├── db.py
│   ├── models.py
│   └── seed.py
├── routes/
│   ├── __init__.py
│   ├── auth.py
│   ├── dashboard.py
│   ├── orders.py
│   ├── customers.py
│   ├── restaurants.py
│   ├── analytics.py
│   └── reports.py
├── services/
│   ├── __init__.py
│   ├── analytics_service.py
│   └── prediction_service.py
├── templates/
│   ├── base.html
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── orders.html
│   ├── customers.html
│   ├── restaurants.html
│   ├── delivery.html
│   ├── food_analysis.html
│   ├── revenue.html
│   ├── insights.html
│   └── reports.html
├── static/
│   ├── css/style.css
│   ├── js/dashboard.js
│   ├── js/charts.js
│   ├── js/filters.js
│   └── images/
├── uploads/
└── exports/
```

## Installation & Execution (VS Code Step-by-Step)

1. **Open Project in VS Code**:
   - Launch VS Code and choose **File -> Open Folder...** -> select the `foodpulse_ai/` folder.
2. **Open Integrated Terminal** (`Ctrl + ~` or **Terminal -> New Terminal**).
3. **Create and Activate a Virtual Environment**:
   - Windows (PowerShell):
     ```powershell
     python -m venv venv
     .\venv\Scripts\Activate.ps1
     ```
   - macOS / Linux:
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```
4. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```
5. **Run the Application**:
   ```bash
   python app.py
   ```
   On first startup, SQLite (`database/foodpulse.db`) is initialized automatically and seeded with **230 realistic demo food delivery orders** across 8 restaurants, 35 customers, and 16 Indian menu items.
6. **Open in Your Browser**:
   - Navigate to `http://127.0.0.1:5000/`
   - Click **Create Admin Account** (or **Explore Dashboard -> Register here**) to create your first Admin credentials and access all protected modules.

## Troubleshooting

- **Port 5000 already in use (macOS AirPlay Receiver)**: Disable AirPlay Receiver in macOS System Settings or run `python -c "from app import app; app.run(port=5001)"`.
- **`pip` or `python` not recognized on Windows**: Reinstall Python 3.10+ with *"Add Python to PATH"* checked, or use `py -m pip install -r requirements.txt` and `py app.py`.
- **PowerShell script execution policy error**: Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` before activating `venv`.
- **Resetting Demo Data**: Delete `database/foodpulse.db` and restart `python app.py` to recreate and reseed all tables cleanly.
