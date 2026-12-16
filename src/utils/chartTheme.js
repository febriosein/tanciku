// Warna Chart.js yang selaras dengan token di global.css
export const getChartTheme = (isDark) => ({
  income: isDark ? '#34d399' : '#059669',
  expense: isDark ? '#fb7185' : '#e11d48',
  surface: isDark ? '#131a17' : '#ffffff',
  grid: isDark ? 'rgba(235, 241, 238, 0.06)' : '#edf1ef',
  tick: isDark ? '#9eaca5' : '#8d9a94',
  tooltip: {
    backgroundColor: isDark ? '#25302b' : '#12201a',
    titleColor: '#f6f9f7',
    bodyColor: '#d3dbd7',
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
