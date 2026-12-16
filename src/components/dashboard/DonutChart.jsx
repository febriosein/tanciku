import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { useTransactions } from '../../context/TransactionContext';
import { useTheme } from '../../context/ThemeContext';
import { getCategoryById } from '../../utils/categories';
import { formatCurrency, formatCompact } from '../../utils/formatCurrency';
import { getChartTheme } from '../../utils/chartTheme';
import EmptyState from '../ui/EmptyState';
import './DonutChart.css';

ChartJS.register(ArcElement, Tooltip, Legend);

const DonutChart = () => {
  const { filteredTransactions } = useTransactions();
  const { isDark } = useTheme();
  const theme = getChartTheme(isDark);

  const expenses = filteredTransactions.filter((t) => t.type === 'expense');

  const categoryTotals = expenses.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount;
    return acc;
  }, {});

  const sorted = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((s, [, v]) => s + v, 0);

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon="donut_large"
        title="Belum ada pengeluaran"
        description="Pengeluaran periode ini akan tampil di sini."
      />
    );
  }

  const categories = sorted.map(([id]) => getCategoryById(id));

  const chartData = {
    labels: categories.map((c) => c.label),
    datasets: [
      {
        data: sorted.map(([, v]) => v),
        backgroundColor: categories.map((c) => c.color),
        borderColor: theme.surface,
        borderWidth: 3,
        hoverOffset: 4,
      },
    ],
  };

  const options = {
    cutout: '74%',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...theme.tooltip,
        callbacks: {
          label: (ctx) => ` ${formatCurrency(ctx.raw)} (${((ctx.raw / total) * 100).toFixed(1)}%)`,
        },
      },
    },
  };

  return (
    <div className="donut-chart">
      <div className="donut-chart__canvas">
        <Doughnut data={chartData} options={options} />
        <div className="donut-chart__center">
          <span className="donut-chart__center-label">Total</span>
          <span className="donut-chart__center-value ui-amount">{formatCompact(total)}</span>
        </div>
      </div>

      <ul className="donut-chart__legend">
        {sorted.slice(0, 5).map(([id, value], i) => {
          const cat = categories[i];
          const pct = Math.round((value / total) * 100);
          return (
            <li key={id} className="donut-chart__legend-item">
              <span className="donut-chart__dot" style={{ background: cat.color }} />
              <span className="donut-chart__legend-label">{cat.label}</span>
              <span className="donut-chart__legend-pct ui-amount">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default DonutChart;
