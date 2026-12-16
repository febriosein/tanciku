import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAssistant } from '../ai/assistant/assistantStore';
import { useAiStatus } from '../hooks/useAiStatus';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import RichText from '../components/ai/RichText';
import './Assistant.css';

const SUGGESTIONS = [
  { icon: 'insights', text: 'Berapa pengeluaranku bulan ini?' },
  { icon: 'add_circle', text: 'Catat makan siang 35 ribu' },
  { icon: 'pie_chart', text: 'Kategori apa yang paling boros bulan ini?' },
  { icon: 'search', text: 'Tampilkan transaksi di atas 500 ribu' },
];

const STATUS = {
  pending: { icon: 'pending', label: 'Menunggu persetujuan' },
  done: { icon: 'check_circle', label: 'Diterapkan' },
  cancelled: { icon: 'block', label: 'Dibatalkan' },
  undone: { icon: 'undo', label: 'Diurungkan' },
  failed: { icon: 'error', label: 'Sebagian gagal' },
  expired: { icon: 'schedule', label: 'Kedaluwarsa' },
  stale: { icon: 'info', label: 'Tidak diurungkan — datanya sudah diubah lagi' },
};

const ActionCard = ({ item, busy, canUndo, onConfirm, onCancel, onUndo }) => {
  const status = STATUS[item.status] || STATUS.pending;
  return (
    <div className={`ai-action ai-action--${item.status} ${item.danger ? 'ai-action--danger' : ''}`}>
      <div className="ai-action__status">
        <span className="material-symbols-outlined">{status.icon}</span>
        {status.label}
      </div>

      {item.groups.map((group, i) => (
        <div className="ai-action__group" key={i}>
          <p className="ai-action__title">
            <span className="material-symbols-outlined">{group.icon || 'bolt'}</span>
            {group.title}
          </p>
          <ul className="ai-action__lines">
            {group.lines.map((line, j) => <li key={j}>{line}</li>)}
          </ul>
        </div>
      ))}

      {item.status === 'pending' && (
        <div className="ai-action__buttons">
          <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onCancel} disabled={busy}>
            Batal
          </button>
          <button
            type="button"
            className={`ui-btn ui-btn--sm ${item.danger ? 'ui-btn--danger' : 'ui-btn--primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            Setujui
          </button>
        </div>
      )}

      {(item.status === 'done' || item.status === 'failed') && canUndo && (
        <div className="ai-action__buttons">
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={onUndo}>
            <span className="material-symbols-outlined">undo</span>
            Urungkan
          </button>
        </div>
      )}
    </div>
  );
};

const Composer = ({ disabled, busy, onSend, onStop }) => {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);
  const textRef = useRef(null);

  const speech = useSpeechRecognition({
    // Selesai bicara → langsung dikirim ke asisten
    onFinal: (spoken) => onSend({ text: spoken }),
  });

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const clearFile = () => {
    setFile(null);
    setPreview(null);
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (busy || disabled || (!text.trim() && !file)) return;
    const sentText = text;
    setText('');
    clearFile();
    // Tidak terkirim (mis. foto gagal dibuka): kembalikan teks yang sudah diketik
    const sent = await onSend({ text: sentText, file });
    if (sent === false && sentText.trim()) setText((current) => current || sentText);
  };

  const onPick = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  const canSend = Boolean(text.trim() || file);

  return (
    <form className="ai-composer" onSubmit={submit}>
      {speech.listening && (
        <div className="ai-composer__live" aria-live="polite">
          <span className="ai-composer__pulse" aria-hidden="true" />
          {speech.interim || 'Mendengarkan… silakan bicara'}
        </div>
      )}
      {speech.error && !speech.listening && <div className="ai-composer__error">{speech.error}</div>}

      {preview && (
        <div className="ai-composer__attachment">
          <img src={preview} alt="Foto struk yang dilampirkan" />
          <span>Foto struk</span>
          <button type="button" className="ui-icon-btn ui-icon-btn--sm" onClick={clearFile} aria-label="Hapus lampiran">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      <div className="ai-composer__row">
        <button
          type="button"
          className="ui-icon-btn"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || busy}
          aria-label="Lampirkan foto struk"
          title="Foto struk"
        >
          <span className="material-symbols-outlined">add_photo_alternate</span>
        </button>

        <textarea
          ref={textRef}
          className="ai-composer__input"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Tanya atau beri perintah…"
          aria-label="Pesan untuk asisten"
          disabled={disabled}
        />

        {busy ? (
          <button type="button" className="ai-composer__send ai-composer__send--stop" onClick={onStop} aria-label="Hentikan">
            <span className="material-symbols-outlined">stop</span>
          </button>
        ) : canSend ? (
          <button type="submit" className="ai-composer__send" disabled={disabled} aria-label="Kirim">
            <span className="material-symbols-outlined">arrow_upward</span>
          </button>
        ) : (
          <button
            type="button"
            className={`ai-composer__send ai-composer__send--mic ${speech.listening ? 'is-listening' : ''}`}
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
            disabled={disabled || !speech.supported}
            aria-label={speech.listening ? 'Berhenti merekam' : 'Bicara'}
            title={speech.supported ? 'Bicara' : 'Browser ini tidak mendukung input suara'}
          >
            <span className="material-symbols-outlined">{speech.listening ? 'stop' : 'mic'}</span>
          </button>
        )}
      </div>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
    </form>
  );
};

const Assistant = () => {
  const { items, busy, send, confirm, cancel, undo, canUndo, stop, retry, reset } = useAssistant();
  const ai = useAiStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const threadRef = useRef(null);
  // true = tampilan "menempel" di dasar chat; false bila pengguna sedang membaca ke atas
  const stickRef = useRef(true);

  // Kalimat yang diteruskan dari form transaksi (mis. hasil suara berisi beberapa transaksi)
  // (menunggu bila asisten masih menjawab pesan lain, supaya kalimatnya tidak hilang)
  const forwarded = location.state?.prompt;
  useEffect(() => {
    if (!forwarded || !ai.ready || busy) return;
    navigate(location.pathname, { replace: true, state: null });
    send({ text: forwarded });
  }, [forwarded, ai.ready, busy, navigate, location.pathname, send]);

  // Gulir ke dasar HALAMAN (bukan ke akhir daftar pesan), supaya pesan terakhir berada
  // tepat di atas kolom pesan & nav bar, tidak tertutup olehnya
  const scrollToBottom = (behavior) => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  };

  // Saat Asisten dibuka: langsung di paling bawah, tanpa animasi
  // ('instant', bukan 'auto': html memakai scroll-behavior: smooth sehingga 'auto' tetap beranimasi)
  useLayoutEffect(() => {
    stickRef.current = true;
    scrollToBottom('instant');
    const frame = requestAnimationFrame(() => scrollToBottom('instant'));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Pesan baru / AI mulai atau selesai menjawab: ikut ke bawah.
  // Tidak dijalankan saat halaman baru dibuka (sudah di bawah lewat efek di atas): animasi gulir
  // yang masih berjalan bisa terbawa ke halaman lain bila pengguna cepat pindah halaman.
  const itemsSeenRef = useRef(null);
  useEffect(() => {
    const key = `${items.length}:${busy}`;
    if (itemsSeenRef.current === null) {
      itemsSeenRef.current = key;
      return;
    }
    if (itemsSeenRef.current === key) return;
    itemsSeenRef.current = key;
    stickRef.current = true;
    scrollToBottom('smooth');
  }, [items.length, busy]);

  // Lacak apakah pengguna menggulir ke atas untuk membaca riwayat
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const distance = document.documentElement.scrollHeight - (y + window.innerHeight);
      if (distance < 80) stickRef.current = true;
      else if (y < lastY) stickRef.current = false; // hanya gulir ke atas oleh pengguna
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Tinggi chat berubah (foto dimuat, kartu aksi berubah, teks dirender): tetap di bawah
  useEffect(() => {
    const el = threadRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      if (stickRef.current) scrollToBottom('instant');
    });
    // border-box: ikut terpicu saat padding bawah berubah (kolom pesan membesar / keyboard)
    observer.observe(el, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  // Di mobile kolom pesan berposisi tetap (menyatu dengan nav bar), jadi tingginya diukur
  // untuk memberi ruang di bawah chat (lihat --composer-h di Assistant.css)
  const composerRef = useRef(null);
  const [composerH, setComposerH] = useState(64);
  useEffect(() => {
    const el = composerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setComposerH(Math.round(el.getBoundingClientRect().height)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keyboard di HP: tinggi bagian layar yang tertutup keyboard, agar kolom pesan naik di atasnya
  const [kbOffset, setKbOffset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      setKbOffset(covered > 80 ? Math.round(covered) : 0);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  const lastItem = items[items.length - 1];

  return (
    <div
      className={`assistant ${kbOffset ? 'assistant--keyboard' : ''}`}
      style={{ '--composer-h': `${composerH}px`, '--kb-offset': `${kbOffset}px` }}
    >
      <header className="page-header assistant__header">
        <div className="page-header__titles">
          <h1 className="page-header__title">Asisten</h1>
          <p className="page-header__subtitle">Tanya, catat, dan atur keuanganmu</p>
        </div>
        {items.length > 0 && (
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={reset} disabled={busy}>
            <span className="material-symbols-outlined">edit_square</span>
            <span>Chat baru</span>
          </button>
        )}
      </header>

      {!ai.ready && ai.reason !== 'loading' && (
        <div className="assistant__notice" role="status">
          <span className="material-symbols-outlined">info</span>
          <span>{ai.message}</span>
          {ai.reason === 'no_key' && <Link to="/settings">Atur</Link>}
        </div>
      )}

      <div className="assistant__thread" ref={threadRef}>
        {items.length === 0 ? (
          <div className="assistant__intro">
            <div className="assistant__intro-icon">
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <p className="assistant__intro-title">Ada yang bisa dibantu?</p>
            <div className="assistant__suggestions">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.text}
                  type="button"
                  className="assistant__suggestion"
                  onClick={() => send({ text: s.text })}
                  disabled={!ai.ready || busy}
                >
                  <span className="material-symbols-outlined">{s.icon}</span>
                  {s.text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          items.map((item) => {
            if (item.role === 'user') {
              return (
                <div key={item.id} className="ai-msg ai-msg--user">
                  {item.thumb && <img className="ai-msg__thumb" src={item.thumb} alt="Foto struk" />}
                  {item.text && <p>{item.text}</p>}
                </div>
              );
            }
            if (item.role === 'assistant') {
              return (
                <div key={item.id} className="ai-msg ai-msg--assistant">
                  <RichText text={item.text} />
                </div>
              );
            }
            if (item.role === 'event') {
              return (
                <div key={item.id} className="ai-event">
                  <span className="material-symbols-outlined">{item.icon || 'bolt'}</span>
                  {item.text}
                </div>
              );
            }
            if (item.role === 'action') {
              return (
                <ActionCard
                  key={item.id}
                  item={item}
                  busy={busy}
                  canUndo={canUndo(item.id)}
                  onConfirm={() => confirm(item.id)}
                  onCancel={() => cancel(item.id)}
                  onUndo={() => undo(item.id)}
                />
              );
            }
            if (item.role === 'notice') {
              return (
                <div key={item.id} className="ai-event ai-event--notice">
                  <span className="material-symbols-outlined">stop_circle</span>
                  {item.text}
                  {item === lastItem && !busy && (
                    <button type="button" className="ai-event__action" onClick={retry}>
                      Coba lagi
                    </button>
                  )}
                </div>
              );
            }
            return (
              <div key={item.id} className="ai-error" role="alert">
                <span className="material-symbols-outlined">error</span>
                <span>{item.text}</span>
                {item === lastItem && !busy && item.retry !== false && (
                  <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={retry}>
                    Coba lagi
                  </button>
                )}
              </div>
            );
          })
        )}

        {busy && (
          <div className="ai-typing" aria-label="Asisten sedang mengetik">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      <div className="assistant__composer-wrap" ref={composerRef}>
        <Composer disabled={!ai.ready} busy={busy} onSend={send} onStop={stop} />
      </div>
    </div>
  );
};

export default Assistant;
