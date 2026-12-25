// Status cadangan data & kapan pengingatnya muncul.
// Yang disimpan (kunci tanciku_backup): kapan terakhir dicadangkan, sidik jari datanya saat itu,
// sampai kapan pengingat ditunda, dan seberapa sering pengguna ingin diingatkan.
export const BACKUP_KEY = 'tanciku_backup';
export const BACKUP_EVENT = 'tanciku:backup';

export const BACKUP_INTERVALS = [
  { days: 7, label: 'Mingguan' },
  { days: 30, label: 'Bulanan' },
  { days: 0, label: 'Mati' },
];
const DEFAULT_INTERVAL = 30;
const SNOOZE_DAYS = 7;
// Yang belum pernah mencadangkan diingatkan setelah datanya cukup berarti untuk dilindungi
const FIRST_REMINDER_COUNT = 10;

const DAY_MS = 86_400_000;
const isTime = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

const EMPTY = { at: null, fingerprint: null, snoozeUntil: null, every: DEFAULT_INTERVAL };

export const readBackupInfo = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return EMPTY;
    return {
      at: isTime(raw.at) ? raw.at : null,
      fingerprint: typeof raw.fingerprint === 'string' ? raw.fingerprint : null,
      snoozeUntil: isTime(raw.snoozeUntil) ? raw.snoozeUntil : null,
      every: BACKUP_INTERVALS.some((i) => i.days === raw.every) ? raw.every : DEFAULT_INTERVAL,
    };
  } catch {
    return EMPTY;
  }
};

const write = (patch) => {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ ...readBackupInfo(), ...patch }));
  } catch {
    // penyimpanan penuh: pengingat akan muncul lagi, data tidak terpengaruh
  }
  window.dispatchEvent(new Event(BACKUP_EVENT));
};

export const recordBackup = (fingerprint, now = Date.now()) => write({ at: now, fingerprint, snoozeUntil: null });
export const snoozeBackup = (now = Date.now()) => write({ snoozeUntil: now + SNOOZE_DAYS * DAY_MS });
export const setBackupInterval = (days) => write({ every: days, snoozeUntil: null });

// Sidik jari isi data (FNV-1a), untuk tahu apakah ada yang berubah sejak cadangan terakhir.
// Hanya field yang dibuat pengguna; saldo hasil hitungan tidak ikut.
export const fingerprintOf = ({ transactions, wallets, profile, budgets, recurring, goals }) => {
  const text = JSON.stringify([
    transactions.map((t) => [t.id, t.type, t.amount, t.date, t.category, t.wallet || 'cash', t.note || '']),
    wallets.map((w) => [w.id, w.label, w.icon, w.color, w.initialBalance || 0, Boolean(w.isDefault)]),
    profile?.name || '',
    // Hanya bila ada, supaya cadangan dari sebelum fitur-fitur ini tidak dianggap berubah
    ...(Object.keys(budgets || {}).length ? [budgets] : []),
    ...(recurring?.length ? [{ recurring }] : []),
    ...(goals?.length ? [{ goals }] : []),
  ]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${text.length.toString(36)}-${(hash >>> 0).toString(36)}`;
};

// Selisih hari kalender (waktu setempat): dicadangkan kemarin malam = 1 hari lalu
const startOfDay = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const daysSince = (from, now = Date.now()) =>
  Math.max(0, Math.round((startOfDay(now) - startOfDay(from)) / DAY_MS));

export const lastBackupLabel = (at, now = Date.now()) => {
  if (!at) return null;
  const days = daysSince(at, now);
  if (days === 0) return 'hari ini';
  if (days === 1) return 'kemarin';
  if (days <= 60) return `${days} hari lalu`;
  return new Date(at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const localISO = (ms) => {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Perlukah pengingat tampil sekarang? */
export const isBackupDue = ({ info, transactions, fingerprint, now = Date.now() }) => {
  if (!info.every || !transactions.length) return false;
  // Batas atas: jam perangkat yang sempat salah tidak boleh membungkam pengingat selamanya
  if (info.snoozeUntil && info.snoozeUntil > now && info.snoozeUntil - now <= SNOOZE_DAYS * DAY_MS) return false;

  if (!info.at) {
    const limit = localISO(now - info.every * DAY_MS);
    return transactions.length >= FIRST_REMINDER_COUNT || transactions.some((t) => t.date <= limit);
  }
  return fingerprint !== info.fingerprint && daysSince(info.at, now) >= info.every;
};
