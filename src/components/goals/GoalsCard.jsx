import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { HIDDEN_AMOUNT, useHideBalance } from '../../hooks/useHideBalance';
import { formatCurrency } from '../../utils/formatCurrency';
import { goalHint, goalProgress } from '../../utils/goals';
import GoalDetailModal from './GoalDetailModal';
import GoalFormModal from './GoalFormModal';
import GoalMeter from './GoalMeter';
import './Goals.css';

// Target tabungan di Beranda. Uang yang ditabung diperlakukan seperti saldo: ikut tersembunyi
// bila "sembunyikan saldo" aktif.
const GoalsCard = () => {
  const { goals, today } = useTransactions();
  const [hidden] = useHideBalance();
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null); // 'new' atau target yang diedit

  const money = (value) => (hidden ? HIDDEN_AMOUNT : formatCurrency(value));
  const opened = goals.find((g) => g.id === openId);

  return (
    <>
      {goals.length === 0 ? (
        <button type="button" className="goals-empty" onClick={() => setForm('new')}>
          <span className="material-symbols-outlined" aria-hidden="true">savings</span>
          <span>Buat target tabungan</span>
        </button>
      ) : (
        <section className="ui-card" aria-labelledby="goals-title">
          <div className="goals-head">
            <h2 id="goals-title" className="ui-section-title">Target tabungan</h2>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm goals-head__add" onClick={() => setForm('new')}>
              <span className="material-symbols-outlined">add</span>
              <span>Tambah</span>
            </button>
          </div>
          <ul className="goal-list">
            {goals.map((goal) => {
              const progress = goalProgress(goal, today);
              return (
                <li key={goal.id}>
                  <button type="button" className="goal-row" onClick={() => setOpenId(goal.id)}>
                    <span className="goal-row__top">
                      <span className="goal-row__label">{goal.label}</span>
                      <span className="goal-row__percent ui-amount">{progress.percent}%</span>
                    </span>
                    <GoalMeter progress={progress} />
                    <span className="goal-row__sums ui-amount">{money(progress.saved)} dari {formatCurrency(goal.target)}</span>
                    <span className={`goal-row__hint ${progress.done ? 'text-income' : ''}`}>{goalHint(goal, progress, money)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {opened && !form && (
        <GoalDetailModal goal={opened} money={money} onEdit={() => setForm(opened)} onClose={() => setOpenId(null)} />
      )}
      {form && <GoalFormModal goal={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </>
  );
};

export default GoalsCard;
