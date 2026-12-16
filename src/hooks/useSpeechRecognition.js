import { useCallback, useEffect, useRef, useState } from 'react';

// Pengenalan suara bawaan browser (Chrome/Edge/Android, Safari iOS 14.5+).
// Model AI Deploy tidak menerima audio, jadi suara diubah ke teks di perangkat dulu.
const getRecognitionClass = () =>
  typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;

export const isSpeechSupported = () => Boolean(getRecognitionClass());

const ERROR_TEXT = {
  'not-allowed': 'Izin mikrofon ditolak. Aktifkan izin mikrofon untuk situs ini.',
  'service-not-allowed': 'Input suara tidak diizinkan di browser ini.',
  'no-speech': 'Tidak ada suara yang terdengar. Coba lagi.',
  'audio-capture': 'Mikrofon tidak ditemukan.',
  network: 'Input suara butuh koneksi internet.',
  aborted: null,
};

/**
 * @param {object} opts
 * @param {(text: string) => void} opts.onFinal - dipanggil dengan teks akhir saat selesai bicara
 */
export const useSpeechRecognition = ({ lang = 'id-ID', onFinal } = {}) => {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);
  const recognitionRef = useRef(null);
  const onFinalRef = useRef(onFinal);
  const mountedRef = useRef(true);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Recognition = getRecognitionClass();
    if (!Recognition) {
      setError('Browser ini tidak mendukung input suara. Coba Chrome atau Safari terbaru.');
      return;
    }
    // Ketukan kedua sebelum mikrofon benar-benar aktif (mis. saat izin mikrofon muncul)
    // diabaikan, supaya tidak ada dua perekam sekaligus yang tidak bisa dihentikan.
    // Perekam lama yang macet (tidak pernah mulai/berakhir) dibuang setelah beberapa detik.
    if (recognitionRef.current) {
      if (Date.now() - recognitionRef.current.startedAt < 5000) return;
      recognitionRef.current.cancel();
      recognitionRef.current = null;
    }

    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    let finalText = '';
    let lastHeard = '';
    let cancelled = false; // dibatalkan (tutup layar / abort): teks tidak diproses

    recognition.onstart = () => {
      setListening(true);
      setError(null);
      setInterim('');
    };
    recognition.onresult = (event) => {
      let finals = '';
      let interimText = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finals += transcript;
        else interimText += transcript;
      }
      finalText = finals;
      lastHeard = `${finals} ${interimText}`.trim();
      setInterim(lastHeard);
    };
    recognition.onerror = (event) => {
      if (event.error === 'aborted') cancelled = true;
      const message = ERROR_TEXT[event.error];
      if (message !== null) setError(message || 'Input suara gagal. Coba lagi.');
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (!mountedRef.current || cancelled) return;
      setListening(false);
      setInterim('');
      // Sebagian browser berhenti tanpa hasil "final": pakai teks terakhir yang sudah tampil
      const text = (finalText || lastHeard).trim();
      if (text) onFinalRef.current?.(text);
    };
    recognition.cancel = () => {
      cancelled = true;
      recognition.abort();
    };

    recognition.startedAt = Date.now();
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setError('Input suara gagal dimulai. Coba lagi.');
    }
  }, [lang]);

  // Keluar dari layar: hentikan perekaman tanpa memproses atau mengirim teksnya
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recognitionRef.current?.cancel();
      recognitionRef.current = null;
    };
  }, []);

  return {
    supported: isSpeechSupported(),
    listening,
    interim,
    error,
    start,
    stop,
    clearError: () => setError(null),
  };
};
