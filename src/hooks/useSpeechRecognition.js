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
  const finalTextRef = useRef('');
  const onFinalRef = useRef(onFinal);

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
    recognitionRef.current?.abort();

    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    finalTextRef.current = '';

    recognition.onstart = () => {
      setListening(true);
      setError(null);
      setInterim('');
    };
    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript;
        else interimText += transcript;
      }
      finalTextRef.current = finalText;
      setInterim((finalText + ' ' + interimText).trim());
    };
    recognition.onerror = (event) => {
      const message = ERROR_TEXT[event.error];
      if (message !== null) setError(message || 'Input suara gagal. Coba lagi.');
    };
    recognition.onend = () => {
      setListening(false);
      const text = finalTextRef.current.trim();
      setInterim('');
      recognitionRef.current = null;
      if (text) onFinalRef.current?.(text);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError('Input suara gagal dimulai. Coba lagi.');
    }
  }, [lang]);

  useEffect(() => () => recognitionRef.current?.abort(), []);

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
