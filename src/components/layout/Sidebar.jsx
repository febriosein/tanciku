import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTransactions } from '../../context/TransactionContext';
import { useTheme } from '../../context/ThemeContext';
import { NAV_ITEMS } from './navItems';
import './Sidebar.css';

// Navigasi samping khusus desktop; di mobile navigasi ada di nav bar bawah
const Sidebar = () => {
  const { profile } = useTransactions();
  const { theme, toggleTheme } = useTheme();
  const userName = profile?.name || 'Pengguna';
  const userInitial = userName.trim().charAt(0).toUpperCase() || 'T';

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <img src="/favicon.png" alt="" className="sidebar__logo" />
        <span className="sidebar__brand-name">Tanciku</span>
      </div>

      <nav className="sidebar__nav" aria-label="Navigasi utama">
        {NAV_ITEMS.map(({ to, label, icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `sidebar__nav-item ${isActive ? 'sidebar__nav-item--active' : ''}`
            }
          >
            <span className="material-symbols-outlined sidebar__nav-icon">{icon}</span>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__avatar" aria-hidden="true">{userInitial}</div>
        <span className="sidebar__user-name">{userName}</span>
        <button
          type="button"
          className="ui-icon-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
          title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
        >
          <span className="material-symbols-outlined">
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
