window.FoodPulseFilters = (function () {
  function getQueryString() {
    const form = document.getElementById("globalFilterForm");
    if (!form) return "";
    const params = new URLSearchParams();
    const fields = ["date_from", "date_to", "restaurant_id", "category", "customer_id", "status", "payment_method", "q"];
    fields.forEach((name) => {
      const el = form.querySelector(`[name="${name}"]`);
      if (el && el.value && el.value !== "All") {
        params.set(name, el.value.trim());
      }
    });
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }

  async function populateFilterOptions() {
    const form = document.getElementById("globalFilterForm");
    if (!form) return;
    try {
      const res = await fetch("/api/filter-options");
      if (!res.ok) return;
      const data = await res.json();

      const restSel = form.querySelector('[name="restaurant_id"]');
      if (restSel && restSel.options.length <= 1) {
        data.restaurants.forEach((r) => {
          const opt = document.createElement("option");
          opt.value = r.id;
          opt.textContent = r.name;
          restSel.appendChild(opt);
        });
      }

      const catSel = form.querySelector('[name="category"]');
      if (catSel && catSel.options.length <= 1) {
        data.categories.forEach((c) => {
          const opt = document.createElement("option");
          opt.value = c;
          opt.textContent = c;
          catSel.appendChild(opt);
        });
      }

      const custSel = form.querySelector('[name="customer_id"]');
      if (custSel && custSel.options.length <= 1) {
        data.customers.forEach((c) => {
          const opt = document.createElement("option");
          opt.value = c.id;
          opt.textContent = c.name;
          custSel.appendChild(opt);
        });
      }
    } catch (err) {
      console.error("Failed loading filter options", err);
    }
  }

  function bindGlobalFilterBar(onChangeCallback) {
    const form = document.getElementById("globalFilterForm");
    if (!form) return;
    populateFilterOptions();

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (typeof onChangeCallback === "function") onChangeCallback();
    });

    form.querySelectorAll("select, input[type='date']").forEach((el) => {
      el.addEventListener("change", () => {
        if (typeof onChangeCallback === "function") onChangeCallback();
      });
    });

    const resetBtn = document.getElementById("resetFiltersBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        form.reset();
        if (typeof onChangeCallback === "function") onChangeCallback();
      });
    }
  }

  return { getQueryString, bindGlobalFilterBar };
})();
