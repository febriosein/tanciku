import React from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { useTransactions } from '../../context/TransactionContext';
import { useTheme } from '../../context/ThemeContext';
import { formatCompact } from '../../utils/formatCurrency';
import { formatMonthShort, parseISODate } from '../../utils/formatDate';
import { getChartTheme } from '../../utils/chartTheme';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const withAlpha = (hex, alpha) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const LineChart = () => {
  const { transactions: all, filter } = useTransactions();
  // Ikut filter dompet yang dipilih di Beranda (seperti kartu ringkasan & daftar terbaru)
  const transactions = filter.wallet && filter.wallet !== 'all'
    ? all.filter((t) => (t.wallet || 'cash') === filter.wallet)
    : all;
  const { isDark } = useTheme();
  const theme = getChartTheme(isDark);

  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { year: d.getFullYear(), month: d.getMonth(), label: formatMonthShort(d.getFullYear(), d.getMonth()) };
  });

  const sumFor = (type) => months.map(({ year, month }) =>
    transactions.filter((t) => {
      const d = parseISODate(t.date);
      return d.getFullYear() === year && d.getMonth() === month && t.type === type;
    }).reduce((s, t) => s + t.amount, 0)
  );

  const dataset = (label, data, color) => ({
    label,
    data,
    borderColor: color,
    backgroundColor: withAlpha(color, isDark ? 0.12 : 0.08),
    borderWidth: 2,
    pointRadius: 0,
    pointHoverRadius: 5,
    pointHoverBackgroundColor: color,
    pointHoverBorderColor: theme.surface,
    pointHoverBorderWidth: 2,
    fill: true,
    tension: 0.35,
  });

  const incomeData = sumFor('income');
  const expenseData = sumFor('expense');
  // Tanpa data, Chart.js memilih sumbu 0–1 sehingga label "Rp 1" muncul berulang
  const hasData = Math.max(...incomeData, ...expenseData) > 0;

  const chartData = {
    labels: months.map((m) => m.label),
    datasets: [
      dataset('Pemasukan', incomeData, theme.income),
      dataset('Pengeluaran', expenseData, theme.expense),
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    // Sedikit ruang kiri: label sumbu Y ("Rp 500 Rb") tidak terpotong bila diukur sebelum font web selesai dimuat
    layout: { padding: { left: 6 } },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...theme.tooltip,
        callbacks: {
          label: (ctx) => ` ${ctx.dataset.label}: ${formatCompact(ctx.raw)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: theme.tick, font: theme.font },
        border: { display: false },
      },
      y: {
        beginAtZero: true,
        ...(hasData ? {} : { suggestedMax: 100_000 }),
        grid: { color: theme.grid },
        ticks: {
          color: theme.tick,
          font: theme.font,
          maxTicksLimit: 5,
          precision: 0,
          callback: (v) => formatCompact(v),
        },
        border: { display: false },
      },
    },
  };

  return (
    <div className="line-chart-wrapper" style={{ position: 'relative', width: '100%', height: '240px' }}>
      <Line data={chartData} options={options} />
    </div>
  );
};

export default LineChart;
