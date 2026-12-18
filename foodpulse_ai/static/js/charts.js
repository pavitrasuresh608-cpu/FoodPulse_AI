window.FoodPulseCharts = (function () {
  const instances = {};

  const palette = {
    orange: "#f97316",
    coral: "#fb7185",
    purple: "#8b5cf6",
    emerald: "#10b981",
    sky: "#38bdf8",
    amber: "#f59e0b",
    grid: "rgba(148, 163, 184, 0.12)",
    text: "#94a3b8",
  };

  function destroyIfExists(canvasId) {
    if (instances[canvasId]) {
      instances[canvasId].destroy();
      delete instances[canvasId];
    }
  }

  function renderLine(canvasId, labels, values, label, color = palette.orange) {
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroyIfExists(canvasId);
    const ctx = el.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, "rgba(249, 115, 22, 0.32)");
    gradient.addColorStop(1, "rgba(249, 115, 22, 0.0)");

    instances[canvasId] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label,
            data: values,
            borderColor: color,
            backgroundColor: gradient,
            fill: true,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#e2e8f0" } } },
        scales: {
          x: { grid: { color: palette.grid }, ticks: { color: palette.text, maxTicksLimit: 8 } },
          y: { grid: { color: palette.grid }, ticks: { color: palette.text }, beginAtZero: true },
        },
      },
    });
  }

  function renderBar(canvasId, labels, values, label, color = palette.purple) {
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroyIfExists(canvasId);
    instances[canvasId] = new Chart(el.getContext("2d"), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label,
            data: values,
            backgroundColor: color,
            borderRadius: 6,
            maxBarThickness: 38,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#e2e8f0" } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: palette.text } },
          y: { grid: { color: palette.grid }, ticks: { color: palette.text }, beginAtZero: true },
        },
      },
    });
  }

  function renderDoughnut(canvasId, labels, values) {
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroyIfExists(canvasId);
    const colors = [palette.emerald, palette.orange, palette.purple, palette.coral, palette.sky, palette.amber];
    instances[canvasId] = new Chart(el.getContext("2d"), {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: labels.map((_, idx) => colors[idx % colors.length]),
            borderColor: "#0b1120",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "64%",
        plugins: {
          legend: { position: "bottom", labels: { color: "#e2e8f0", boxWidth: 12, padding: 12 } },
        },
      },
    });
  }

  function renderMultiLine(canvasId, labels, series) {
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroyIfExists(canvasId);
    const colors = [palette.orange, palette.coral, palette.purple, palette.emerald];
    instances[canvasId] = new Chart(el.getContext("2d"), {
      type: "line",
      data: {
        labels,
        datasets: series.map((s, idx) => ({
          label: s.name,
          data: s.values,
          borderColor: colors[idx % colors.length],
          backgroundColor: "transparent",
          tension: 0.3,
          pointRadius: 3,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#e2e8f0" } } },
        scales: {
          x: { grid: { color: palette.grid }, ticks: { color: palette.text } },
          y: { grid: { color: palette.grid }, ticks: { color: palette.text }, beginAtZero: true },
        },
      },
    });
  }

  return { renderLine, renderBar, renderDoughnut, renderMultiLine, palette };
})();
