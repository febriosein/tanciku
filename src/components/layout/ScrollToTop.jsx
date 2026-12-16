import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Gulir ke paling atas SEKETIKA (tanpa animasi). html memakai scroll-behavior: smooth, jadi gaya itu
// dimatikan sebentar dan dibaca ulang (memaksa browser menghitung ulang gaya) sebelum menggulir —
// tanpa itu gulir ini ikut "halus" dan kalah oleh animasi gulir halaman sebelumnya.
const scrollToTopInstant = () => {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  void window.getComputedStyle(root).scrollBehavior;
  window.scrollTo(0, 0);
  root.style.scrollBehavior = previous;
};

// Setiap pindah halaman, halaman baru dibuka dari paling atas. Tanpa ini, posisi gulir halaman
// sebelumnya terbawa (mis. Asisten yang selalu di paling bawah → Beranda ikut tampil paling bawah).
// Asisten mengatur gulirnya sendiri (langsung ke pesan terakhir), jadi dilewati.
const ScrollToTop = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (pathname === '/assistant') return;
    scrollToTopInstant();
  }, [pathname]);

  return null;
};

export default ScrollToTop;
