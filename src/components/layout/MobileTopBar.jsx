import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import './MobileTopBar.css';

// Bilah atas mobile: navigasi utama ada di nav bar bawah, jadi di sini hanya tema & Pengaturan
const MobileTopBar = () => {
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
        <NavLink
          to="/settings"
          className={({ isActive }) => `ui-icon-btn ${isActive ? 'mobile-top-bar__link--active' : ''}`}
          aria-label="Pengaturan"
        >
          <span className="material-symbols-outlined">settings</span>
        </NavLink>
      </div>
    </header>
  );
};

export default MobileTopBar;
