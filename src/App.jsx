import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { TransactionProvider } from './context/TransactionContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import MobileTopBar from './components/layout/MobileTopBar';
import Sidebar from './components/layout/Sidebar';
import BottomNav from './components/layout/BottomNav';
import ScrollToTop from './components/layout/ScrollToTop';
import OfflineBanner from './components/ui/OfflineBanner';
import DataLoadNotice from './components/ui/DataLoadNotice';
import BudgetWatcher from './components/budget/BudgetWatcher';
import RecurringRunner from './components/recurring/RecurringRunner';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import { Statistics, preloadParts } from './lazyParts';
import Settings from './pages/Settings';
import Assistant from './pages/Assistant';
import AssistantProvider from './ai/assistant/AssistantProvider';
import Onboarding from './pages/Onboarding';
import ErrorBoundary from './components/ui/ErrorBoundary';

// Cek apakah pengguna sudah pernah mengatur nama (tanpa context)
const checkIsFirstTime = () => {
  try {
    const raw = localStorage.getItem('tanciku_profile');
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    return !parsed?.name || parsed.name.trim() === '';
  } catch {
    return true;
  }
};

const AppContent = () => {
  const [isFirstTime, setIsFirstTime] = useState(checkIsFirstTime);

  useEffect(() => {
    const timer = setTimeout(preloadParts, 1500);
    return () => clearTimeout(timer);
  }, []);

  // Layar onboarding untuk pengguna baru
  if (isFirstTime) {
    return (
      <ThemeProvider>
        <ToastProvider>
          <TransactionProvider>
            <Onboarding onComplete={() => setIsFirstTime(false)} />
          </TransactionProvider>
        </ToastProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <ToastProvider>
        <TransactionProvider>
          <BrowserRouter>
            {/* Asisten AI hidup di tingkat aplikasi agar percakapan tidak terputus saat pindah halaman */}
            <AssistantProvider>
            <div className="app-shell">
              {/* Harus sebelum <Routes>: efeknya jalan lebih dulu daripada halaman yang dibuka */}
              <ScrollToTop />
              <OfflineBanner />
              <DataLoadNotice />
              <BudgetWatcher />
              <RecurringRunner />
              <MobileTopBar />
              
              {/* Sidebar hanya untuk desktop; di mobile navigasi ada di nav bar bawah */}
              <Sidebar />

              <main className="app-main">
                <div className="app-content">
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route path="/statistics" element={<Suspense fallback={null}><Statistics /></Suspense>} />
                    <Route path="/assistant" element={<Assistant />} />
                    <Route path="/settings" element={<Settings />} />
                  </Routes>
                </div>
              </main>

              <BottomNav />
            </div>
            </AssistantProvider>
          </BrowserRouter>
        </TransactionProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

// Pengaman: error apa pun menampilkan layar pemulihan, bukan layar putih
const App = () => (
  <ErrorBoundary>
    <AppContent />
  </ErrorBoundary>
);

export default App;
