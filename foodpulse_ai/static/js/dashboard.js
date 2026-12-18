window.FoodPulseUI = (function () {
  function showToast(message, type = "success") {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const alert = document.createElement("div");
    alert.className = `alert alert-${type === "error" ? "danger" : type} shadow-sm border-0 mb-0 py-2 px-3`;
    alert.textContent = message;
    stack.appendChild(alert);
    setTimeout(() => alert.remove(), 3800);
  }

  function formatINR(value) {
    return "₹" + Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  }

  function statusClass(status) {
    const map = {
      "Delivered": "status-delivered",
      "Cancelled": "status-cancelled",
      "Out for Delivery": "status-out",
      "Preparing": "status-preparing",
      "Confirmed": "status-confirmed",
      "Pending": "status-pending",
    };
    return map[status] || "status-pending";
  }

  return { showToast, formatINR, statusClass };
})();
