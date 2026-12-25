// Bagian berat yang tidak ikut kode utama, supaya Tanciku lebih cepat terbuka:
// grafik (Chart.js) dan pembuat PDF (jsPDF). Service worker tetap menyimpan semuanya untuk offline.
import { lazy } from 'react';
import LoadFailed from './components/ui/LoadFailed';

const RETRY_DELAY = 800;

// Dicoba sekali lagi sebelum menyerah: sinyal HP sering putus sebentar
export const withRetry = (importer, delay = RETRY_DELAY) => () =>
  importer().catch(() => new Promise((resolve) => { setTimeout(resolve, delay); }).then(importer));

const importers = {
  LineChart: withRetry(() => import('./components/dashboard/LineChart')),
  DonutChart: withRetry(() => import('./components/dashboard/DonutChart')),
  Statistics: withRetry(() => import('./pages/Statistics')),
};

const lazyPart = (importer) => lazy(() => importer().catch(() => ({ default: LoadFailed })));

export const LineChart = lazyPart(importers.LineChart);
export const DonutChart = lazyPart(importers.DonutChart);
export const Statistics = lazyPart(importers.Statistics);

/** Muat di latar setelah aplikasi tampil, supaya membuka Statistik terasa langsung. */
export const preloadParts = () => {
  Object.values(importers).forEach((load) => { load().catch(() => {}); });
};

export const loadPdfExporter = withRetry(() => import('./utils/exportPDF').then((m) => m.exportPDF));
