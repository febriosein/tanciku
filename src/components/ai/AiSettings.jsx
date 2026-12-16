import React, { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { useAiStatus } from '../../hooks/useAiStatus';
import { useAssistant } from '../../ai/assistant/assistantStore';
import { AI_UNAVAILABLE_TEXT } from '../../hooks/useAiStatus';
import { chatCompletion, getStoredKey, setStoredKey, normalizeKey, isValidKey } from '../../ai/client';
import './AiSettings.css';

const maskKey = (key) => (key.length <= 8 ? '••••••' : `••••••••${key.slice(-4)}`);

const STATUS = {
  offline: { tone: 'muted', text: 'Offline — AI butuh internet' },
  loading: { tone: 'muted', text: 'Memeriksa…' },
  no_proxy: { tone: 'warn', text: 'Layanan AI belum tersedia di server ini' },
  no_key: { tone: 'warn', text: 'Belum ada API key' },
};

/** Bagian "Asisten AI" di halaman Pengaturan */
const AiSettings = () => {
  const ai = useAiStatus();
  const toast = useToast();
  const { reset, items } = useAssistant();
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);

  const status = STATUS[ai.reason] || {
    tone: 'ok',
    text: ai.hasKey ? 'Siap · memakai API key di perangkat ini' : 'Siap · memakai API key server',
  };

  const saveKey = (e) => {
    e.preventDefault();
    const key = normalizeKey(keyInput);
    if (key.length < 8) {
      toast.error('API key terlalu pendek');
      return;
    }
    if (!isValidKey(key)) {
      toast.error('API key berisi karakter yang tidak valid. Salin ulang dari dasbor Deploy.');
      return;
    }
    setStoredKey(key);
    setKeyInput('');
    setShowKey(false);
    toast.success('API key disimpan di perangkat ini');
  };

  const removeKey = () => {
    setStoredKey('');
    toast.info('API key dihapus dari perangkat ini');
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      // Cek ulang layanan dulu (mis. tadi gagal karena sinyal hilang)
      const s = await ai.refresh();
      if (!s.proxy) {
        toast.error(AI_UNAVAILABLE_TEXT.no_proxy);
        return;
      }
      if (!s.serverKey && !getStoredKey()) {
        toast.error(AI_UNAVAILABLE_TEXT.no_key);
        return;
      }
      await chatCompletion({
        messages: [{ role: 'user', content: 'Balas hanya dengan kata: ok' }],
        reasoningEffort: 'none',
        maxTokens: 5,
        timeoutMs: 30_000,
      });
      toast.success('Terhubung ke AI');
    } catch (error) {
      toast.error(error?.message || 'Gagal terhubung ke AI');
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="settings-section">
      <h2 className="settings-section__title">Asisten AI</h2>
      <div className="ui-card settings-card settings-card--list">
        <div className="settings-row">
          <div className="ui-icon-tile settings-row__icon">
            <span className="material-symbols-outlined">auto_awesome</span>
          </div>
          <div className="settings-row__text">
            <span className="settings-row__label">Status</span>
            <span className={`settings-row__hint ai-settings__status ai-settings__status--${status.tone}`}>
              {status.text}
            </span>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--secondary ui-btn--sm"
            onClick={testConnection}
            disabled={testing || ai.reason === 'offline' || ai.reason === 'loading'}
          >
            {testing ? 'Mengetes…' : 'Tes koneksi'}
          </button>
        </div>

        <div className="settings-row ai-settings__key-row">
          <div className="ui-icon-tile settings-row__icon">
            <span className="material-symbols-outlined">key</span>
          </div>
          {ai.hasKey ? (
            <>
              <div className="settings-row__text">
                <span className="settings-row__label">API key Deploy</span>
                <span className="settings-row__hint ai-settings__masked">{maskKey(getStoredKey())}</span>
              </div>
              <button type="button" className="ui-btn ui-btn--danger-ghost ui-btn--sm" onClick={removeKey}>
                Hapus
              </button>
            </>
          ) : (
            <form className="ai-settings__key-form" onSubmit={saveKey}>
              <div className="settings-row__text">
                <label className="settings-row__label" htmlFor="ai-key-input">API key Deploy</label>
                <span className="settings-row__hint">
                  {ai.serverKey ? 'Opsional — server sudah punya kunci' : 'Tersimpan hanya di perangkat ini'}
                </span>
              </div>
              <div className="ai-settings__key-input">
                <input
                  id="ai-key-input"
                  type={showKey ? 'text' : 'password'}
                  className="ui-input"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Tempel API key"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="ui-icon-btn ui-icon-btn--sm"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Sembunyikan API key' : 'Tampilkan API key'}
                >
                  <span className="material-symbols-outlined">{showKey ? 'visibility_off' : 'visibility'}</span>
                </button>
                <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm" disabled={!keyInput.trim()}>
                  Simpan
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="settings-row">
          <div className="ui-icon-tile settings-row__icon">
            <span className="material-symbols-outlined">shield_lock</span>
          </div>
          <div className="settings-row__text">
            <span className="settings-row__label">Privasi</span>
            <span className="settings-row__hint ai-settings__wrap">
              Pesan, foto struk, dan data yang diminta asisten dikirim ke Deploy (server di AS) untuk diproses.
              Riwayat chat hanya tersimpan di perangkat ini.
            </span>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm"
            onClick={() => {
              reset();
              toast.info('Riwayat chat dihapus');
            }}
            disabled={!items.length}
          >
            Hapus chat
          </button>
        </div>
      </div>
    </section>
  );
};

export default AiSettings;
