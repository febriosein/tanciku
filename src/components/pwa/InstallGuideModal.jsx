import React, { useState } from 'react';
import Modal from '../ui/Modal';
import './InstallGuideModal.css';

const STEPS = {
  android: [
    {
      title: 'Buka menu browser',
      text: (
        <>Ketuk <strong>⋮</strong> di pojok kanan atas Chrome atau Samsung Internet.</>
      ),
    },
    {
      title: 'Pilih “Tambahkan ke layar utama”',
      text: <>Atau <strong>“Instal aplikasi”</strong>, tergantung browser.</>,
    },
    {
      title: 'Ketuk “Instal”',
      text: 'Ikon Tanciku akan muncul di layar utama HP.',
    },
  ],
  ios: [
    {
      title: 'Buka di Safari',
      text: 'Gunakan browser Safari bawaan iPhone atau iPad.',
    },
    {
      title: 'Ketuk tombol Bagikan',
      text: (
        <>
          Ikon <span className="material-symbols-outlined install-inline-icon" aria-hidden="true">ios_share</span>
          di bilah bawah Safari.
        </>
      ),
    },
    {
      title: 'Pilih “Tambah ke Layar Utama”',
      text: 'Gulir menu ke bawah bila belum terlihat.',
    },
    {
      title: 'Ketuk “Tambah”',
      text: 'Tanciku terbuka layar penuh, tanpa address bar.',
    },
  ],
};

const InstallGuideModal = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState('android');

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Pasang di Layar Utama">
      <div className="install-guide">
        <div className="ui-segmented install-guide__tabs" role="tablist" aria-label="Pilih perangkat">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'android'}
            className={`ui-segmented__item ${activeTab === 'android' ? 'ui-segmented__item--active' : ''}`}
            onClick={() => setActiveTab('android')}
          >
            <span className="material-symbols-outlined">android</span>
            <span>Android</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ios'}
            className={`ui-segmented__item ${activeTab === 'ios' ? 'ui-segmented__item--active' : ''}`}
            onClick={() => setActiveTab('ios')}
          >
            <span className="material-symbols-outlined">phone_iphone</span>
            <span>iPhone / iPad</span>
          </button>
        </div>

        <ol className="install-steps" role="tabpanel">
          {STEPS[activeTab].map((step, i) => (
            <li key={`${activeTab}-${i}`} className="install-step">
              <span className="install-step__num ui-amount">{i + 1}</span>
              <div className="install-step__body">
                <p className="install-step__title">{step.title}</p>
                <p className="install-step__text">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <button type="button" className="ui-btn ui-btn--primary ui-btn--block" onClick={onClose}>
          Mengerti
        </button>
      </div>
    </Modal>
  );
};

export default InstallGuideModal;
