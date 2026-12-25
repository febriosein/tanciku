import React, { useState, useEffect, useRef } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES } from '../../utils/categories';
import { todayISO, parseISODate, formatDate } from '../../utils/formatDate';
import { matchesPeriod, monthLabelOf } from '../../utils/period';
import { evaluateMathExpression, isMathExpression } from '../../utils/calculator';
import { parsePastedAmount } from '../../utils/amountInput';
import { newRule, nextOccurrence } from '../../utils/recurring';
import Modal from '../ui/Modal';
import AiQuickFill from '../ai/AiQuickFill';
import { useNavigate } from 'react-router-dom';
import './TransactionModal.css';

const QUICK_AMOUNTS = [5000, 10000, 20000, 50000, 100000, 500000];
const MAX_INPUT_AMOUNT = 1_000_000_000_000; // Rp 1 triliun
const OPERATORS = [
  { label: '+', value: '+' },
  { label: '−', value: '-' },
  { label: '×', value: '*' },
  { label: '÷', value: '/' },
];

const NOTE_SUGGESTIONS = {
  food: ['Makan Siang', 'Kopi & Snack', 'Makan Malam', 'Belanja Dapur'],
  transport: ['Bensin', 'Gojek / Grab', 'Parkir', 'Tol'],
  shopping: ['Belanja Bulanan', 'Baju & Toko', 'Keperluan Rumah'],
  bills: ['Listrik & Air', 'Pulsa & Data', 'Internet WiFi', 'Sewa / Kos'],
  health: ['Obat & Vitamin', 'Dokter', 'Skincare'],
  entertainment: ['Streaming', 'Bioskop', 'Game', 'Jalan-jalan'],
  salary: ['Gaji Bulanan', 'Bonus', 'THR'],
  freelance: ['Project Client', 'Desain / Code', 'Sampingan'],
  investment: ['Dividen', 'Reksa Dana', 'Saham / Kripto'],
  gift: ['Transfer Masuk', 'Hadiah', 'Angpao'],
  education: ['Buku', 'Kursus Online', 'SPP'],
  other_expense: ['Belanja Lain', 'Keperluan Mendadak'],
  other_income: ['Pendapatan Lain'],
};

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const dayOf = (iso) => Number(iso.slice(8, 10));

const getYesterdayISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDisplayAmount = (val) => {
  if (!val) return '';
  if (isMathExpression(String(val))) return String(val);
  const num = Number(val);
  return isNaN(num) ? String(val) : num.toLocaleString('id-ID');
};

const buildInitialForm = (transaction, isDuplicate, defaultWalletId) => {
  if (transaction) {
    return {
      ...transaction,
      id: isDuplicate ? undefined : transaction.id,
      amount: String(transaction.amount),
      wallet: transaction.wallet || defaultWalletId,
      date: isDuplicate ? todayISO() : (transaction.date || todayISO()),
    };
  }
  return {
    type: 'expense',
    amount: '',
    category: 'food',
    wallet: defaultWalletId,
    date: todayISO(),
    note: '',
    day: dayOf(todayISO()), // hanya dipakai form transaksi berulang
  };
};

/* =============================================
   FORM (dipakai di mobile & desktop)
   Hanya di-mount saat terbuka, jadi state selalu segar.
   ============================================= */
// nextDateFor diisi = form transaksi berulang (tanggal diganti "tiap tanggal berapa")
const TransactionForm = ({ transaction, isDuplicate, wallets, onSubmit, onClose, isMobile, title, nextDateFor = null }) => {
  const isEditing = !!transaction && !isDuplicate;
  const isRule = !!nextDateFor;
  const defaultWalletId = wallets[0]?.id || 'cash';
  const [form, setForm] = useState(() => buildInitialForm(transaction, isDuplicate, defaultWalletId));
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [repeat, setRepeat] = useState(false);
  const amountInputRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => amountInputRef.current?.focus(), isMobile ? 200 : 50);
    return () => clearTimeout(t);
  }, [isMobile]);

  const update = (patch) => setForm((f) => ({ ...f, ...patch }));
  const navigate = useNavigate();

  // Isi form dari hasil AI (foto struk / suara) — pengguna tetap memeriksa lalu menyimpan
  const applyDraft = (draft) => {
    update({
      type: draft.type,
      amount: String(draft.amount),
      category: draft.category,
      wallet: draft.wallet,
      date: draft.date,
      note: draft.note,
    });
    setError('');
    setDateError('');
  };

  // Beberapa transaksi dalam satu ucapan → teruskan ke Asisten untuk dicatat sekaligus
  const handleMultiple = (text) => {
    onClose();
    navigate('/assistant', { state: { prompt: text } });
  };

  const handleTypeChange = (type) => {
    if (type === form.type) return;
    update({ type, category: type === 'income' ? 'salary' : 'food' });
  };

  // Tempel nominal format bank ("Rp150.000,00") → 150000, bukan 15000000
  const handleAmountPaste = (e) => {
    const amount = parsePastedAmount(e.clipboardData?.getData('text'));
    if (amount === null) return;
    e.preventDefault();
    update({ amount });
    if (error) setError('');
  };

  const handleAmountChange = (e) => {
    const sanitized = e.target.value.replace(/[^0-9+\-*/xX÷\s]/g, '');
    update({ amount: sanitized });
    if (error) setError('');
  };

  const handleAddQuickAmount = (val) => {
    const current = String(form.amount || '').trim();
    if (/[+\-*xX/÷]$/.test(current)) {
      // Sudah diakhiri operator (mis. "5000 −"): cukup tambahkan angkanya
      update({ amount: `${current} ${val}` });
    } else if (!isMathExpression(current)) {
      update({ amount: String(Number(current || 0) + val) });
    } else {
      update({ amount: `${current} + ${val}` });
    }
    if (error) setError('');
  };

  const handleAddOperator = (op) => {
    const current = form.amount.trim();
    if (!current) return;
    if (/[+\-*xX/÷]$/.test(current)) {
      update({ amount: `${current.slice(0, -1)} ${op} ` });
    } else {
      update({ amount: `${current} ${op} ` });
    }
    amountInputRef.current?.focus();
  };

  const handleCalculate = () => {
    if (!isMathExpression(String(form.amount))) return;
    const evaluated = evaluateMathExpression(form.amount);
    if (evaluated !== null && evaluated > 0) {
      update({ amount: String(evaluated) });
      setError('');
    } else {
      setError('Hitungan tidak valid');
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    let finalAmount = form.amount;

    if (isMathExpression(String(form.amount))) {
      const calculated = evaluateMathExpression(form.amount);
      if (calculated === null || calculated <= 0) {
        setError('Hitungan tidak valid, periksa kembali nominal');
        amountInputRef.current?.focus();
        return;
      }
      finalAmount = calculated;
    }

    const numAmount = Number(finalAmount);
    if (!numAmount || numAmount <= 0) {
      setError('Masukkan nominal terlebih dahulu');
      amountInputRef.current?.focus();
      return;
    }

    if (numAmount > MAX_INPUT_AMOUNT) {
      setError('Nominal terlalu besar (maksimal Rp 1 triliun)');
      amountInputRef.current?.focus();
      return;
    }

    if (isRule) {
      onSubmit({ ...form, amount: Math.round(numAmount) });
      onClose();
      return;
    }

    // Tanggal wajib & valid (input tanggal bisa dikosongkan dengan Backspace)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date || '')) {
      setDateError('Pilih tanggal transaksi');
      return;
    }

    // Tanggal masa depan tidak dicatat (dibaca ulang saat simpan, kalau lewat tengah malam)
    if (form.date > todayISO()) {
      setDateError('Tanggal tidak boleh melewati hari ini');
      return;
    }

    onSubmit({ ...form, amount: Math.round(numAmount) }, { repeat });
    onClose();
  };

  const categories = CATEGORIES[form.type] || [];
  const suggestions = NOTE_SUGGESTIONS[form.category] || [];
  const todayStr = todayISO();
  const yesterdayStr = getYesterdayISO();
  const isExpression = isMathExpression(String(form.amount));
  const mathPreview = isExpression ? evaluateMathExpression(form.amount) : null;
  const isCustomDate = form.date !== todayStr && form.date !== yesterdayStr;

  let submitLabel = 'Simpan';
  if (isEditing) submitLabel = 'Simpan perubahan';
  if (form.amount && !isExpression) submitLabel += ` · Rp ${formatDisplayAmount(form.amount)}`;

  const fields = (
    <>
      {/* Isi otomatis dengan AI (hanya untuk transaksi baru) */}
      {!transaction && !isRule && (
        <AiQuickFill wallets={wallets} onFill={applyDraft} onMultiple={handleMultiple} />
      )}

      {/* Jenis */}
      <div className="ui-segmented tx-form__type" role="tablist" aria-label="Jenis transaksi">
        <button
          type="button"
          role="tab"
          aria-selected={form.type === 'expense'}
          className={`ui-segmented__item ${form.type === 'expense' ? 'ui-segmented__item--active tx-form__type--expense' : ''}`}
          onClick={() => handleTypeChange('expense')}
        >
          Pengeluaran
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={form.type === 'income'}
          className={`ui-segmented__item ${form.type === 'income' ? 'ui-segmented__item--active tx-form__type--income' : ''}`}
          onClick={() => handleTypeChange('income')}
        >
          Pemasukan
        </button>
      </div>

      {/* Nominal + kalkulator */}
      <div className={`tx-amount tx-amount--${form.type} ${error ? 'tx-amount--error' : ''}`}>
        <label className="sr-only" htmlFor="tx-amount-input">Nominal</label>
        <div className="tx-amount__row">
          <span className="tx-amount__currency">Rp</span>
          <input
            ref={amountInputRef}
            id="tx-amount-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="tx-amount__input ui-amount"
            placeholder="0"
            value={formatDisplayAmount(form.amount)}
            onChange={handleAmountChange}
            onPaste={handleAmountPaste}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (isExpression) handleCalculate();
              else handleSubmit();
            }}
          />
          {form.amount && (
            <button
              type="button"
              className="ui-icon-btn ui-icon-btn--sm"
              onClick={() => { update({ amount: '' }); amountInputRef.current?.focus(); }}
              aria-label="Hapus nominal"
            >
              <span className="material-symbols-outlined">backspace</span>
            </button>
          )}
        </div>

        {mathPreview !== null && (
          <button type="button" className="tx-amount__preview" onClick={handleCalculate}>
            = Rp {mathPreview.toLocaleString('id-ID')}
            <span className="tx-amount__preview-action">Hitung</span>
          </button>
        )}

        {error && <p className="tx-amount__error" role="alert">{error}</p>}

        <div className="tx-amount__tools">
          <div className="tx-amount__chips">
            {QUICK_AMOUNTS.map((val) => (
              <button key={val} type="button" className="tx-chip" onClick={() => handleAddQuickAmount(val)}>
                +{val >= 1000 ? `${val / 1000}rb` : val}
              </button>
            ))}
          </div>
          <div className="tx-amount__ops" aria-label="Kalkulator">
            {OPERATORS.map((op) => (
              <button
                key={op.value}
                type="button"
                className="tx-op"
                onClick={() => handleAddOperator(op.value)}
                aria-label={`Operator ${op.label}`}
              >
                {op.label}
              </button>
            ))}
            {isExpression && (
              <button type="button" className="tx-op tx-op--equal" onClick={handleCalculate} aria-label="Hitung">
                =
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Kategori */}
      <fieldset className="tx-field">
        <legend className="ui-label">Kategori</legend>
        <div className="tx-categories">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`tx-category ${form.category === cat.id ? 'tx-category--active' : ''}`}
              style={{ '--c': cat.color }}
              onClick={() => update({ category: cat.id })}
              aria-pressed={form.category === cat.id}
            >
              <span className="tx-category__icon" aria-hidden="true">{cat.icon}</span>
              <span className="tx-category__label">{cat.label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {/* Dompet */}
      <fieldset className="tx-field">
        <legend className="ui-label">Dompet</legend>
        <div className="tx-wallets">
          {wallets.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`tx-wallet ${form.wallet === w.id ? 'tx-wallet--active' : ''}`}
              style={{ '--w-color': w.color }}
              onClick={() => update({ wallet: w.id })}
              aria-pressed={form.wallet === w.id}
            >
              <span className="material-symbols-outlined tx-wallet__icon" aria-hidden="true">{w.icon}</span>
              <span>{w.label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {/* Tanggal */}
      {isRule ? (
        <div className="tx-field">
          <label className="ui-label" htmlFor="tx-day-select">Dicatat tiap tanggal</label>
          <select
            id="tx-day-select"
            className="ui-select"
            value={form.day}
            onChange={(e) => update({ day: Number(e.target.value) })}
            aria-describedby="tx-day-hint"
          >
            {MONTH_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <p id="tx-day-hint" className="tx-hint">
            Berikutnya {formatDate(nextDateFor(form.day))}.
            {form.day > 28 && ' Di bulan yang lebih pendek, dicatat pada hari terakhirnya.'}
          </p>
        </div>
      ) : (
      <fieldset className="tx-field">
        <legend className="ui-label">Tanggal</legend>
        <div className="tx-dates">
          <button
            type="button"
            className={`tx-chip tx-chip--lg ${form.date === todayStr ? 'tx-chip--active' : ''}`}
            onClick={() => { update({ date: todayStr }); setDateError(''); }}
          >
            Hari ini
          </button>
          <button
            type="button"
            className={`tx-chip tx-chip--lg ${form.date === yesterdayStr ? 'tx-chip--active' : ''}`}
            onClick={() => { update({ date: yesterdayStr }); setDateError(''); }}
          >
            Kemarin
          </button>
          <input
            type="date"
            className={`ui-input tx-dates__input ${isCustomDate && form.date ? 'tx-dates__input--active' : ''} ${dateError ? 'tx-dates__input--error' : ''}`}
            value={form.date}
            max={todayStr}
            required
            onChange={(e) => { update({ date: e.target.value }); setDateError(''); }}
            aria-label="Pilih tanggal"
            aria-invalid={!!dateError}
          />
        </div>
        {dateError && <p className="tx-amount__error" role="alert">{dateError}</p>}

        {!isEditing && (
          <label className="tx-repeat">
            <span className="tx-repeat__text">
              <span className="tx-repeat__label">Ulangi tiap bulan</span>
              {repeat && form.date && (
                <span className="tx-hint">Berikutnya {formatDate(nextOccurrence(dayOf(form.date), todayStr))}</span>
              )}
            </span>
            <input
              type="checkbox"
              role="switch"
              className="ui-switch"
              checked={repeat}
              onChange={(e) => setRepeat(e.target.checked)}
            />
          </label>
        )}
      </fieldset>
      )}

      {/* Catatan */}
      <div className="tx-field">
        <label className="ui-label" htmlFor="tx-note-input">Catatan</label>
        <input
          id="tx-note-input"
          type="text"
          className="ui-input"
          placeholder="Opsional"
          value={form.note}
          onChange={(e) => update({ note: e.target.value })}
          maxLength={100}
        />
        {suggestions.length > 0 && (
          <div className="tx-suggestions">
            {suggestions.map((s) => (
              <button key={s} type="button" className="tx-chip" onClick={() => update({ note: s })}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const submitButton = (
    <button type="submit" className="ui-btn ui-btn--primary ui-btn--lg ui-btn--block tx-form__submit ui-amount">
      {submitLabel}
    </button>
  );

  if (isMobile) {
    return (
      <form className="tx-sheet" onSubmit={handleSubmit} noValidate role="dialog" aria-modal="true" aria-label={title}>
        <header className="tx-sheet__header">
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Tutup">
            <span className="material-symbols-outlined">close</span>
          </button>
          <h2 className="tx-sheet__title">{title}</h2>
          <span className="tx-sheet__spacer" />
        </header>
        <div className="tx-sheet__body tx-form">{fields}</div>
        <div className="tx-sheet__footer">{submitButton}</div>
      </form>
    );
  }

  return (
    <form className="tx-form" onSubmit={handleSubmit} noValidate>
      {fields}
      <div className="tx-form__footer">{submitButton}</div>
    </form>
  );
};

/* Lapisan layar penuh untuk mobile: kunci scroll & tombol Escape */
const MobileSheet = ({ onClose, children }) => {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return children;
};

/* Pembungkus form: layar penuh di mobile, modal di desktop */
export const FormDialog = ({ isOpen, onClose, title, ...formProps }) => {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  // Tampilan (sheet mobile vs modal desktop) hanya ditentukan saat form DIBUKA. Memutar HP ke
  // landscape (iPhone 12–16 lebih dari 768px) tidak boleh mengganti tampilan dan menghapus isian.
  useEffect(() => {
    if (isOpen) return undefined;
    setIsMobile(window.innerWidth < 768);
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [isOpen]);

  if (isMobile) {
    if (!isOpen) return null;
    return (
      <MobileSheet onClose={onClose}>
        <TransactionForm {...formProps} onClose={onClose} title={title} isMobile />
      </MobileSheet>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <TransactionForm {...formProps} onClose={onClose} title={title} isMobile={false} />
    </Modal>
  );
};

const TransactionModal = ({ isOpen, onClose, transaction, isDuplicate = false }) => {
  const { dispatch, wallets, filter, today } = useTransactions();
  const toast = useToast();

  const handleSubmit = ({ day: _day, ...payload }, { repeat = false } = {}) => {
    const isUpdate = transaction && !isDuplicate;
    dispatch({ type: isUpdate ? 'UPDATE_TRANSACTION' : 'ADD_TRANSACTION', payload });
    const message = isUpdate ? 'Transaksi diperbarui' : isDuplicate ? 'Transaksi diduplikat' : 'Transaksi ditambahkan';
    let suffix = '';
    if (repeat) {
      const day = dayOf(payload.date);
      dispatch({ type: 'SAVE_RECURRING', payload: newRule({ ...payload, day }, today) });
      suffix = `, berulang tiap tanggal ${day}`;
    }

    // Kalau tanggalnya di luar periode yang sedang tampil, beri tahu & tawarkan pindah ke bulannya —
    // supaya tidak terlihat seperti angka Pemasukan/Pengeluaran "tidak berubah"
    if (!matchesPeriod(payload.date, filter)) {
      const d = parseISODate(payload.date);
      toast.show({
        type: 'info',
        message: `${message} di ${monthLabelOf(payload.date)}${suffix} — tidak tampil di periode ini`,
        duration: 6000,
        actionText: 'Lihat',
        onAction: () => dispatch({
          type: 'SET_FILTER',
          payload: { mode: 'month', month: d.getMonth(), year: d.getFullYear() },
        }),
      });
    } else {
      toast.success(message + suffix);
    }
  };

  const isEditing = !!transaction && !isDuplicate;
  const title = isDuplicate ? 'Duplikat transaksi' : isEditing ? 'Edit transaksi' : 'Transaksi baru';

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      transaction={transaction}
      isDuplicate={isDuplicate}
      wallets={wallets}
      onSubmit={handleSubmit}
    />
  );
};

export default TransactionModal;
