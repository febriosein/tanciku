import React, { useDeferredValue, useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { todayISO, daysAgoISO, parseISODate } from '../../utils/formatDate';
import { formatCurrency } from '../../utils/formatCurrency';
import TransactionItem from './TransactionItem';
import TransactionModal from './TransactionModal';
import EmptyState from '../ui/EmptyState';
import './TransactionList.css';

const TransactionList = ({
  limit,
  isSelectionMode = false,
  selectedIds = [],
  onToggleSelect,
  onDuplicate,
}) => {
  const { filteredTransactions: latestFiltered, filter } = useTransactions();
  // Daftar dirender ulang dengan prioritas rendah: mengetik di kolom pencarian tetap lancar
  // walau ada ribuan transaksi
  const filteredTransactions = useDeferredValue(latestFiltered);
  const [modalOpen, setModalOpen] = useState(false);

  // Daftar lengkap mengikuti urutan pilihan pengguna (sudah diurutkan di context).
  // Daftar ringkas (limit, mis. "Transaksi terbaru") selalu urut tanggal terbaru.
  const ordered = limit
    ? [...filteredTransactions].sort((a, b) => new Date(b.date) - new Date(a.date))
    : filteredTransactions;

  const displayed = limit ? ordered.slice(0, limit) : ordered;

  if (displayed.length === 0) {
    return (
      <>
        <EmptyState
          title="Belum ada transaksi"
          description="Ubah filter atau catat transaksi baru."
          actionLabel="Catat transaksi"
          onAction={() => setModalOpen(true)}
        />
        <TransactionModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
        />
      </>
    );
  }

  const renderItem = (t, showDate = false) => (
    <TransactionItem
      key={t.id}
      transaction={t}
      isSelectionMode={isSelectionMode}
      isSelected={selectedIds.includes(t.id)}
      onToggleSelect={onToggleSelect}
      onDuplicate={onDuplicate}
      showDate={showDate}
    />
  );

  // Urut nominal: daftar rata (tanpa grup tanggal) agar urutannya benar,
  // tanggal ditampilkan di tiap baris
  if (!limit && String(filter?.sortBy || '').startsWith('amount')) {
    return (
      <div className="transaction-list">
        <section className="transaction-group">
          <div className="transaction-group__items">
            {displayed.map((t) => renderItem(t, true))}
          </div>
        </section>
      </div>
    );
  }

  // Kelompokkan per tanggal (urutan grup mengikuti urutan daftar)
  const groups = displayed.reduce((acc, t) => {
    const date = t.date;
    if (!acc[date]) acc[date] = [];
    acc[date].push(t);
    return acc;
  }, {});

  const today = todayISO();
  const yesterday = daysAgoISO(1);

  return (
    <div className="transaction-list">
      {Object.entries(groups).map(([date, items]) => {
        const d = parseISODate(date);
        let dayPrefix = '';
        if (date === today) {
          dayPrefix = 'Hari ini';
        } else if (date === yesterday) {
          dayPrefix = 'Kemarin';
        }

        const dateFormatted = d.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
        });

        const dayExpense = items
          .filter((t) => t.type === 'expense')
          .reduce((sum, t) => sum + t.amount, 0);

        const dayIncome = items
          .filter((t) => t.type === 'income')
          .reduce((sum, t) => sum + t.amount, 0);

        return (
          <section key={date} className="transaction-group">
            <header className="transaction-group__header">
              <span className="transaction-group__date">
                {dayPrefix && <strong>{dayPrefix}</strong>}
                {dayPrefix && <span aria-hidden="true"> · </span>}
                {dateFormatted}
              </span>

              <span className="transaction-group__subtotals ui-amount">
                {dayIncome > 0 && (
                  <span className="day-subtotal day-subtotal--income">
                    +{formatCurrency(dayIncome)}
                  </span>
                )}
                {dayExpense > 0 && (
                  <span className="day-subtotal day-subtotal--expense">
                    -{formatCurrency(dayExpense)}
                  </span>
                )}
              </span>
            </header>

            <div className="transaction-group__items">
              {items.map((t) => renderItem(t))}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default TransactionList;
