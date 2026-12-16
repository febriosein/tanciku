import React, { useEffect, useRef, useState } from 'react';
import { scanReceipt } from '../../ai/receipt';
import { parseTransactionsFromText } from '../../ai/parseText';
import { useAiStatus } from '../../hooks/useAiStatus';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import './AiQuickFill.css';

/**
 * Tombol "Foto struk" & "Suara" di form transaksi baru.
 * Hasil AI hanya MENGISI form — pengguna tetap memeriksa dan menekan Simpan.
 *
 * @param {(draft: object) => void} onFill
 * @param {(text: string) => void} onMultiple - beberapa transaksi terdeteksi → teruskan ke Asisten
 */
const AiQuickFill = ({ wallets, onFill, onMultiple }) => {
  const ai = useAiStatus();
  const [busy, setBusy] = useState(null); // 'scan' | 'voice' | null
  const [notice, setNotice] = useState(null); // { tone, text, action? }
  const fileRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const ensureReady = () => {
    if (ai.ready) return true;
    setNotice({ tone: 'error', text: ai.message });
    return false;
  };

  const run = async (kind, task) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(kind);
    try {
      await task(controller.signal);
    } catch (error) {
      if (error?.code !== 'aborted') setNotice({ tone: 'error', text: error?.message || 'Gagal memproses. Coba lagi.' });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !ensureReady()) return;
    setNotice(null);
    speech.clearError(); // galat suara lama tidak muncul lagi saat struk sedang dibaca
    run('scan', async (signal) => {
      const { draft, merchant, confidence } = await scanReceipt(file, { wallets, signal });
      onFill(draft);
      setNotice(
        confidence === 'low'
          ? { tone: 'warn', text: 'Struk kurang jelas — periksa nominal dan tanggal sebelum menyimpan.' }
          : { tone: 'success', text: `Terisi dari struk${merchant ? ` ${merchant}` : ''}. Periksa lalu simpan.` }
      );
    });
  };

  const handleTranscript = (text) => {
    if (!ensureReady()) return;
    setNotice({ tone: 'info', text: `“${text}”` });
    run('voice', async (signal) => {
      const { drafts, unclear } = await parseTransactionsFromText(text, { wallets, signal });
      if (!drafts.length) {
        setNotice({ tone: 'warn', text: unclear || 'Belum ada transaksi yang jelas. Sebutkan nominalnya, mis. “beli kopi 25 ribu”.' });
        return;
      }
      onFill(drafts[0]);
      if (drafts.length > 1) {
        setNotice({
          tone: 'info',
          text: `Terdeteksi ${drafts.length} transaksi. Yang pertama sudah diisi.`,
          action: { label: 'Catat semua lewat Asisten', onClick: () => onMultiple?.(text) },
        });
      } else {
        setNotice({ tone: 'success', text: `Terisi dari suara: “${text}”. Periksa lalu simpan.` });
      }
    });
  };

  const speech = useSpeechRecognition({ onFinal: handleTranscript });

  const toggleVoice = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    if (!speech.supported) {
      setNotice({ tone: 'error', text: 'Browser ini tidak mendukung input suara. Coba Chrome atau Safari terbaru.' });
      return;
    }
    if (!ensureReady()) return;
    setNotice(null);
    speech.clearError();
    speech.start();
  };

  const scanning = busy === 'scan';
  const parsing = busy === 'voice';

  return (
    <div className="ai-fill">
      <div className="ai-fill__row">
        <button
          type="button"
          className="ai-fill__btn"
          onClick={() => ensureReady() && fileRef.current?.click()}
          disabled={Boolean(busy) || speech.listening}
        >
          <span className={`material-symbols-outlined ${scanning ? 'ai-fill__spin' : ''}`}>
            {scanning ? 'progress_activity' : 'photo_camera'}
          </span>
          <span>{scanning ? 'Membaca struk…' : 'Foto struk'}</span>
        </button>
        <button
          type="button"
          className={`ai-fill__btn ${speech.listening ? 'ai-fill__btn--listening' : ''}`}
          onClick={toggleVoice}
          disabled={Boolean(busy)}
        >
          <span className={`material-symbols-outlined ${parsing ? 'ai-fill__spin' : ''}`}>
            {parsing ? 'progress_activity' : speech.listening ? 'stop_circle' : 'mic'}
          </span>
          <span>{parsing ? 'Memproses…' : speech.listening ? 'Selesai' : 'Suara'}</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFile} />
      </div>

      {speech.listening && (
        <p className="ai-fill__notice ai-fill__notice--info" aria-live="polite">
          <span className="ai-fill__pulse" aria-hidden="true" />
          {speech.interim || 'Mendengarkan… mis. “beli bensin 30 ribu pakai tunai”'}
        </p>
      )}

      {!speech.listening && (notice || speech.error) && (
        <p className={`ai-fill__notice ai-fill__notice--${speech.error && !notice ? 'error' : notice.tone}`} role="status">
          <span>{speech.error && !notice ? speech.error : notice.text}</span>
          {notice?.action && (
            <button type="button" className="ai-fill__link" onClick={notice.action.onClick}>
              {notice.action.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
};

export default AiQuickFill;
