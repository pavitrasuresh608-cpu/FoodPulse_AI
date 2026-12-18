import {useEffect, useRef} from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

interface ChartCanvasProps {
  type: 'line' | 'bar' | 'doughnut' | 'multiline';
  labels: string[];
  values?: number[];
  series?: Array<{name: string; values: number[]}>;
  datasetLabel?: string;
  color?: string;
  height?: number;
}

const PALETTE = ['#F97316', '#8B5CF6', '#FB7185', '#10B981', '#38BDF8', '#F59E0B'];

export function ChartCanvas({
  type,
  labels,
  values = [],
  series = [],
  datasetLabel = 'Value',
  color = '#F97316',
  height = 280,
}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    let config: ChartConfiguration<'doughnut'> | ChartConfiguration<'line'> | ChartConfiguration<'bar'>;

    if (type === 'doughnut') {
      const doughnutConfig: ChartConfiguration<'doughnut'> = {
        type: 'doughnut',
        data: {
          labels,
          datasets: [
            {
              data: values,
              backgroundColor: labels.map((_, idx) => PALETTE[idx % PALETTE.length]),
              borderColor: '#0B1120',
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {color: '#CBD5E1', boxWidth: 11, padding: 14, font: {family: 'DM Sans', size: 12}},
            },
          },
        },
      };
      config = doughnutConfig;
    } else if (type === 'multiline') {
      const multiConfig: ChartConfiguration<'line'> = {
        type: 'line',
        data: {
          labels,
          datasets: series.map((s, idx) => ({
            label: s.name,
            data: s.values,
            borderColor: PALETTE[idx % PALETTE.length],
            backgroundColor: 'transparent',
            tension: 0.35,
            pointRadius: 3,
            borderWidth: 2,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {labels: {color: '#CBD5E1', font: {family: 'DM Sans', size: 12}}},
          },
          scales: {
            x: {grid: {color: 'rgba(148,163,184,0.1)'}, ticks: {color: '#94A3B8'}},
            y: {grid: {color: 'rgba(148,163,184,0.1)'}, ticks: {color: '#94A3B8'}, beginAtZero: true},
          },
        },
      };
      config = multiConfig;
    } else if (type === 'line') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(249, 115, 22, 0.32)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0.0)');
      const lineConfig: ChartConfiguration<'line'> = {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: datasetLabel,
              data: values,
              borderColor: color,
              backgroundColor: grad,
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              pointHoverRadius: 5,
              borderWidth: 2.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {labels: {color: '#CBD5E1', font: {family: 'DM Sans', size: 12}}}},
          scales: {
            x: {grid: {color: 'rgba(148,163,184,0.1)'}, ticks: {color: '#94A3B8', maxTicksLimit: 8}},
            y: {grid: {color: 'rgba(148,163,184,0.1)'}, ticks: {color: '#94A3B8'}, beginAtZero: true},
          },
        },
      };
      config = lineConfig;
    } else {
      const barConfig: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: datasetLabel,
              data: values,
              backgroundColor: color,
              borderRadius: 6,
              maxBarThickness: 36,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {labels: {color: '#CBD5E1', font: {family: 'DM Sans', size: 12}}}},
          scales: {
            x: {grid: {display: false}, ticks: {color: '#94A3B8'}},
            y: {grid: {color: 'rgba(148,163,184,0.1)'}, ticks: {color: '#94A3B8'}, beginAtZero: true},
          },
        },
      };
      config = barConfig;
    }

    chartRef.current = new Chart(ctx, config as ChartConfiguration);
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, labels, values, series, datasetLabel, color, height]);

  return (
    <div style={{height: `${height}px`}} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
