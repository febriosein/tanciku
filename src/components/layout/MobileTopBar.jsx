import React from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import './MobileTopBar.css';

const MobileTopBar = ({ onOpenSidebar }) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="mobile-top-bar">
      <div className="mobile-top-bar__brand">
        <img src="/favicon.png" alt="" className="mobile-top-bar__logo" />
        <span className="mobile-top-bar__title">Tanciku</span>
      </div>
      <div className="mobile-top-bar__actions">
        <button
          type="button"
          className="ui-icon-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
        >
          <span className="material-symbols-outlined">
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
        <Link to="/settings" className="ui-icon-btn" aria-label="Pengaturan">
          <span className="material-symbols-outlined">settings</span>
        </Link>
        <button
          type="button"
          className="ui-icon-btn"
          onClick={onOpenSidebar}
          aria-label="Buka menu"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
      </div>
    </header>
  );
};

export default MobileTopBar;
