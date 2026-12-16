import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import TransactionModal from '../transactions/TransactionModal';
import { NAV_ITEMS } from './navItems';
import './BottomNav.css';

const NavItem = ({ to, label, icon, end }) => (
  <NavLink
    to={to}
    end={end}
    className={({ isActive }) =>
      `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`
    }
  >
    <span className="material-symbols-outlined bottom-nav__icon">{icon}</span>
    <span className="bottom-nav__label">{label}</span>
  </NavLink>
);

const BottomNav = () => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const mobileItems = NAV_ITEMS.filter((item) => item.mobile);
  const [left, right] = [mobileItems.slice(0, 2), mobileItems.slice(2, 4)];

  return (
    <>
      <nav className="bottom-nav" aria-label="Navigasi utama">
        {left.map((item) => <NavItem key={item.to} {...item} />)}

        <div className="bottom-nav__fab-slot">
          <button
            type="button"
            className="bottom-nav__fab"
            onClick={() => setIsAddOpen(true)}
            aria-label="Tambah transaksi"
          >
            <span className="material-symbols-outlined">add</span>
          </button>
        </div>

        {right.map((item) => <NavItem key={item.to} {...item} />)}
      </nav>

      <TransactionModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
    </>
  );
};

export default BottomNav;
