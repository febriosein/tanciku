// Warna Chart.js yang selaras dengan token di global.css
export const getChartTheme = (isDark) => ({
  income: isDark ? '#34d399' : '#059669',
  expense: isDark ? '#fb7185' : '#e11d48',
  surface: isDark ? '#14171c' : '#ffffff',
  grid: isDark ? 'rgba(255, 255, 255, 0.06)' : '#eef0f3',
  tick: isDark ? '#9aa3b2' : '#94a3b8',
  tooltip: {
    backgroundColor: isDark ? '#2a2f37' : '#18181b',
    titleColor: '#fafafa',
    bodyColor: '#d4d4d8',
    borderColor: 'transparent',
    borderWidth: 0,
    padding: 10,
    cornerRadius: 10,
    boxPadding: 4,
    usePointStyle: true,
    titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: '600' },
    bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
  },
  font: { family: 'Plus Jakarta Sans', size: 11, weight: '500' },
});
