import {localRecords} from './local-records.mjs';
/* LiveOS · Финансы — полноценный экран личного учёта.
 * Хранилище: localStorage ключ liveos.ledger.v1 (начинается с пустого списка счетов).
 * Денежные суммы хранятся целыми числами в минимальных единицах (тетри / центы).
 */

import { EXAMPLE_ACCOUNT_ID, isLedgerExample, ledgerExamples } from './ledger-examples.mjs';

const STORAGE_KEY = 'liveos.ledger.v1';
const STYLE_ID = 'liveos-ledger-style';
const BASE = 'GEL';

const CURRENCY_SYMBOLS = {
  GEL: '₾', USD: '$', EUR: '€', GBP: '£', RUB: '₽', TRY: '₺', AMD: '֏',
  AZN: '₼', UAH: '₴', KZT: '₸', PLN: 'zł', JPY: '¥', CNY: '¥', CHF: '₣',
};
const DEFAULT_CATEGORIES = [
  { id: 'cat_food', name: 'Продукты', kind: 'expense' },
  { id: 'cat_cafe', name: 'Кафе и рестораны', kind: 'expense' },
  { id: 'cat_transport', name: 'Транспорт', kind: 'expense' },
  { id: 'cat_home', name: 'Жильё', kind: 'expense' },
  { id: 'cat_health', name: 'Здоровье', kind: 'expense' },
  { id: 'cat_fun', name: 'Развлечения', kind: 'expense' },
  { id: 'cat_other_expense', name: 'Прочее', kind: 'expense' },
  { id: 'cat_salary', name: 'Зарплата', kind: 'income' },
  { id: 'cat_freelance', name: 'Подработка', kind: 'income' },
  { id: 'cat_gift', name: 'Подарки', kind: 'income' },
  { id: 'cat_other_income', name: 'Прочие доходы', kind: 'income' },
];
const PALETTE = ['#b06aff', '#ff888d', '#62e5aa', '#ffd36e', '#6cb8ff', '#ff9f5a', '#8f7bff', '#54d6d0', '#e979c7', '#9bd16b', '#f2a65a', '#7aa6ff'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WEEKDAYS_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WEEKDAY_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

let store = null;
let activeRoot = null;
let toastTimer = null;
let ui = createUi();

function createUi() {
  return {
    view: 'overview', period: 'month', anchor: todayISO(), txType: 'expense', recurringType: 'expense',
    editingTx: null, editingAccount: null, editingCurrency: null, editingCategory: null,
    editingRule: null, editingRecurring: null, editingBudget: null, toast: null,
  };
}

/* ------------------------------------------------------------------ утилиты */

function pad2(n) { return String(n).padStart(2, '0'); }
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function isoFromDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseISO(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const y = Number(value.slice(0, 4));
  const m = Number(value.slice(5, 7));
  const d = Number(value.slice(8, 10));
  if (m < 1 || m > 12) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}
function isValidISODate(value) { return parseISO(value) !== null; }
function addDays(iso, days) {
  const d = parseISO(iso) || new Date();
  d.setDate(d.getDate() + days);
  return isoFromDate(d);
}
function daysInMonth(year, month1) { return new Date(year, month1, 0).getDate(); }
function monthKey(iso) { return String(iso).slice(0, 7); }

function formatDateShort(iso) {
  const d = parseISO(iso);
  if (!d) return String(iso || '');
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function formatDayShort(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
}
function formatDateLong(iso) {
  const d = parseISO(iso);
  if (!d) return String(iso || '');
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}, ${WEEKDAYS_FULL[d.getDay()]}`;
}
function formatMonthLabel(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return `${MONTHS_NOM[d.getMonth()]} ${d.getFullYear()}`;
}
function formatRangeLabel(start, end) {
  const a = parseISO(start);
  const b = parseISO(end);
  if (!a || !b) return '';
  if (start === end) return formatDateLong(start);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()}–${b.getDate()} ${MONTHS_GEN[a.getMonth()]} ${a.getFullYear()}`;
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()} ${MONTHS_GEN[a.getMonth()]} – ${b.getDate()} ${MONTHS_GEN[b.getMonth()]} ${a.getFullYear()}`;
  }
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

function uid(prefix) {
  let random;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') random = crypto.randomUUID();
  } catch (_) { /* fallback ниже */ }
  if (!random) random = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

function symbolOf(code) { return CURRENCY_SYMBOLS[code] || code || '?'; }

function formatMoney(minor, code) {
  const safe = Number.isSafeInteger(minor) ? minor : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const text = (abs / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? '−' : ''}${text} ${symbolOf(code)}`;
}
function formatGel(minor) { return formatMoney(minor, 'GEL'); }
function shortGel(tetri) {
  const v = Math.abs(Number(tetri) || 0) / 100;
  const sign = (Number(tetri) || 0) < 0 ? '−' : '';
  if (v >= 1000000) return `${sign}${(v / 1000000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн ₾`;
  if (v >= 1000) return `${sign}${(v / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} тыс. ₾`;
  return `${sign}${v.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₾`;
}
function formatRate(rate) {
  return Number(rate).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}
function displayCode(s) {
  const code = s && typeof s.displayCurrency === 'string' ? s.displayCurrency : BASE;
  if (code === BASE) return BASE;
  return currencyRate(s, code) == null ? BASE : code;
}
function toDisplayMinor(s, gelMinor) {
  const safe = Number.isSafeInteger(gelMinor) ? gelMinor : 0;
  const code = displayCode(s);
  if (code === BASE) return safe;
  const rate = currencyRate(s, code);
  if (rate == null) return safe;
  const result = Math.round(safe / rate);
  return Number.isSafeInteger(result) ? result : safe;
}
function formatDisplay(s, gelMinor) {
  return formatMoney(toDisplayMinor(s, gelMinor), displayCode(s));
}
function shortDisplay(s, gelMinor) {
  const code = displayCode(s);
  const minor = toDisplayMinor(s, gelMinor);
  const v = Math.abs(minor) / 100;
  const sign = minor < 0 ? '−' : '';
  const sym = symbolOf(code);
  if (v >= 1000000) return `${sign}${(v / 1000000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн ${sym}`;
  if (v >= 1000) return `${sign}${(v / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} тыс. ${sym}`;
  return `${sign}${v.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ${sym}`;
}
function minorToInput(minor) {
  const safe = Number.isSafeInteger(minor) ? minor : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  return `${neg ? '-' : ''}${Math.floor(abs / 100)},${pad2(abs % 100)}`;
}
function parseMoney(value, allowNegative = false) {
  let str = String(value == null ? '' : value).trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(str)) return null;
  if (str.startsWith('-') && !allowNegative) return null;
  const neg = str.startsWith('-');
  if (neg) str = str.slice(1);
  const parts = str.split('.');
  const whole = Number(parts[0]);
  const frac = Number(((parts[1] || '') + '00').slice(0, 2));
  const minor = whole * 100 + frac;
  if (!Number.isSafeInteger(minor)) return null;
  return neg && minor !== 0 ? -minor : minor;
}
function parseRate(value) {
  const str = String(value == null ? '' : value).trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(str)) return null;
  const n = Number(str);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function validRate(value) {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function roundGel(amountMinor, rate) {
  const r = validRate(rate);
  if (!Number.isSafeInteger(amountMinor) || r == null) return null;
  const result = Math.round(amountMinor * r);
  return Number.isSafeInteger(result) ? result : null;
}

/* --------------------------------------------------------------- хранилище */

function initialData() {
  return {
    version: 1,
    displayCurrency: BASE,
    currencies: [{ code: BASE, name: 'Грузинский лари', rate: 1 }],
    accounts: [],
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    transactions: [],
    budgets: [],
    recurring: [],
    recurringPosts: {},
    rules: [],
  };
}

function normalizeCurrencies(list) {
  const out = [{ code: BASE, name: 'Грузинский лари', rate: 1 }];
  if (Array.isArray(list)) {
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const code = String(item.code || '').trim().toUpperCase();
      if (code === BASE || !/^[A-Z]{3}$/.test(code) || out.some(c => c.code === code)) continue;
      const rate = validRate(item.rate);
      if (rate == null) continue; // отсутствующий/некорректный курс никогда не считается равным 1
      out.push({ code, name: String(item.name || code).trim().slice(0, 50) || code, rate });
    }
  }
  return out;
}

function normalizeData(raw) {
  const base = initialData();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base };

  s.currencies = normalizeCurrencies(Array.isArray(raw.currencies) ? raw.currencies : base.currencies);
  const display = String(raw.displayCurrency || BASE).trim().toUpperCase();
  s.displayCurrency = display === BASE || s.currencies.some(c => c.code === display && validRate(c.rate) != null)
    ? display : BASE;

  const seenAccounts = new Set();
  s.accounts = (Array.isArray(raw.accounts) ? raw.accounts : []).filter(a => a && typeof a === 'object').map(a => {
    const id = String(a.id || '').trim();
    if (!id || seenAccounts.has(id)) return null;
    seenAccounts.add(id);
    return {
      id,
      name: String(a.name || 'Счёт').trim().slice(0, 60) || 'Счёт',
      currency: String(a.currency || BASE).trim().toUpperCase(),
      opening: Number.isSafeInteger(a.opening) ? a.opening : 0,
      excluded: Boolean(a.excluded),
      savings: Boolean(a.savings),
      createdAt: Number.isFinite(a.createdAt) ? a.createdAt : Date.now(),
    };
  }).filter(Boolean);

  if (Array.isArray(raw.categories)) {
    const seenCats = new Set();
    s.categories = raw.categories.filter(c => c && typeof c === 'object').map(c => {
      const id = String(c.id || '').trim();
      const kind = c.kind === 'income' ? 'income' : (c.kind === 'expense' ? 'expense' : null);
      if (!id || !kind || seenCats.has(id)) return null;
      seenCats.add(id);
      return { id, name: String(c.name || '').trim().slice(0, 40) || 'Без названия', kind };
    }).filter(Boolean);
  }

  const seenTx = new Set();
  s.transactions = (Array.isArray(raw.transactions) ? raw.transactions : []).filter(t => t && typeof t === 'object').map(t => {
    const id = String(t.id || '').trim();
    if (!id || seenTx.has(id)) return null;
    if (t.type !== 'income' && t.type !== 'expense' && t.type !== 'transfer') return null;
    if (!Number.isSafeInteger(t.amount) || t.amount <= 0 || !isValidISODate(t.date)) return null;
    seenTx.add(id);
    const tx = {
      id,
      type: t.type,
      amount: t.amount,
      date: t.date,
      note: typeof t.note === 'string' ? t.note.slice(0, 120) : '',
      createdAt: Number.isFinite(t.createdAt) ? t.createdAt : Date.now(),
    };
    if (typeof t.from === 'string' && t.from) tx.from = t.from;
    if (typeof t.to === 'string' && t.to) tx.to = t.to;
    if (typeof t.category === 'string' && t.category) tx.category = t.category;
    if (Number.isSafeInteger(t.toAmount) && t.toAmount > 0) tx.toAmount = t.toAmount;
    const rate = validRate(t.rate);
    if (rate != null) tx.rate = rate;
    const rateTo = validRate(t.rateTo);
    if (rateTo != null) tx.rateTo = rateTo;
    if (Number.isSafeInteger(t.gelAmount) && t.gelAmount >= 0) tx.gelAmount = t.gelAmount;
    if (Number.isSafeInteger(t.toGelAmount) && t.toGelAmount >= 0) tx.toGelAmount = t.toGelAmount;
    if (t.savings) tx.savings = true;
    if (typeof t.recurringId === 'string' && t.recurringId) tx.recurringId = t.recurringId;
    if (isValidISODate(t.occurrenceDate)) tx.occurrenceDate = t.occurrenceDate;
    return tx;
  }).filter(Boolean);

  const seenBudgets = new Set();
  s.budgets = (Array.isArray(raw.budgets) ? raw.budgets : []).filter(b => b && typeof b === 'object').map(b => {
    const id = String(b.id || '').trim();
    const month = String(b.month || '');
    const categoryId = String(b.categoryId || '');
    if (!id || !/^\d{4}-\d{2}$/.test(month) || !categoryId || !Number.isSafeInteger(b.amount) || b.amount <= 0) return null;
    const key = `${month}|${categoryId}`;
    if (seenBudgets.has(key)) return null;
    seenBudgets.add(key);
    return { id, month, categoryId, amount: b.amount };
  }).filter(Boolean);

  s.recurring = (Array.isArray(raw.recurring) ? raw.recurring : []).filter(r => r && typeof r === 'object').map(r => {
    const id = String(r.id || '').trim();
    if (!id || !Number.isSafeInteger(r.amount) || r.amount <= 0) return null;
    const type = r.type === 'income' || r.type === 'transfer' || r.type === 'savings' ? r.type : (r.type === 'expense' ? 'expense' : null);
    if (!type) return null;
    const day = Number(r.day);
    if (!Number.isInteger(day) || day < 1 || day > 31) return null;
    if (!isValidISODate(r.startDate)) return null;
    const tpl = {
      id,
      title: String(r.title || 'Регулярный платёж').trim().slice(0, 60) || 'Регулярный платёж',
      type, amount: r.amount, day, startDate: r.startDate,
      note: typeof r.note === 'string' ? r.note.slice(0, 120) : '',
      active: r.active !== false,
      createdAt: Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
    };
    if (typeof r.from === 'string' && r.from) tpl.from = r.from;
    if (typeof r.to === 'string' && r.to) tpl.to = r.to;
    if (typeof r.category === 'string' && r.category) tpl.category = r.category;
    if (Number.isSafeInteger(r.toAmount) && r.toAmount > 0) tpl.toAmount = r.toAmount;
    return tpl;
  }).filter(Boolean);

  s.recurringPosts = {};
  if (raw.recurringPosts && typeof raw.recurringPosts === 'object' && !Array.isArray(raw.recurringPosts)) {
    for (const [key, value] of Object.entries(raw.recurringPosts)) {
      if (typeof value === 'string' && value) s.recurringPosts[key] = value;
    }
  }

  const seenRules = new Set();
  s.rules = (Array.isArray(raw.rules) ? raw.rules : []).filter(r => r && typeof r === 'object').map(r => {
    const id = String(r.id || '').trim();
    const pattern = String(r.pattern || '').trim().slice(0, 60);
    const categoryId = String(r.categoryId || '');
    if (!id || !pattern || !categoryId || seenRules.has(id)) return null;
    seenRules.add(id);
    return { id, pattern, categoryId };
  }).filter(Boolean);

  return s;
}

const records = localRecords(STORAGE_KEY, initialData, normalizeData);

function persist() {
  try {
    records.write(store);
    return true;
  } catch (error) {
    store = records.read();
    showToast(error.message, 'error');
    render();
    return false;
  }
}

/* ------------------------------------------------------------- вычисления */

function categoryById(s, id) { return s.categories.find(c => c.id === id) || null; }
function categoryName(s, id) {
  const c = categoryById(s, id);
  return c ? c.name : 'Без категории';
}
function accountById(s, id) { return s.accounts.find(a => a.id === id) || null; }
function accountName(s, id) {
  const a = accountById(s, id);
  return a ? a.name : 'Удалённый счёт';
}
function currencyByName(s, code) { return s.currencies.find(c => c.code === code) || null; }
function currencyRate(s, code) {
  if (code === BASE) return 1;
  const c = currencyByName(s, code);
  return c ? validRate(c.rate) : null;
}

function accountBalances(s) {
  const map = {};
  for (const a of s.accounts) map[a.id] = Number.isSafeInteger(a.opening) ? a.opening : 0;
  for (const tx of s.transactions) {
    const amount = Number.isSafeInteger(tx.amount) && tx.amount > 0 ? tx.amount : 0;
    if (!amount) continue;
    if (tx.type === 'income') {
      if (tx.to && map[tx.to] != null) map[tx.to] += amount;
    } else if (tx.type === 'expense') {
      if (tx.from && map[tx.from] != null) map[tx.from] -= amount;
    } else if (tx.type === 'transfer') {
      if (tx.from && map[tx.from] != null) map[tx.from] -= amount;
      const received = Number.isSafeInteger(tx.toAmount) && tx.toAmount > 0 ? tx.toAmount : amount;
      if (tx.to && map[tx.to] != null) map[tx.to] += received;
    }
  }
  return map;
}

function txGel(tx) {
  if (Number.isSafeInteger(tx.gelAmount) && tx.gelAmount >= 0) return tx.gelAmount;
  return roundGel(tx.amount, validRate(tx.rate));
}

function computeTotals(s) {
  let income = 0;
  let expense = 0;
  let total = 0;
  for (const tx of s.transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const gel = txGel(tx);
    if (gel == null) continue; // без зафиксированного курса не выдумываем значение
    if (tx.type === 'income') income += gel; else expense += gel;
  }
  const balances = accountBalances(s);
  for (const acc of s.accounts) {
    if (acc.excluded) continue;
    const rate = currencyRate(s, acc.currency);
    if (rate == null) continue; // никогда не подставляем курс по умолчанию
    const gel = roundGel(balances[acc.id] || 0, rate);
    if (gel != null) total += gel;
  }
  return { income, expense, total };
}

function expenseSegments(s, range) {
  const byCategory = new Map();
  for (const tx of s.transactions) {
    if (tx.type !== 'expense' || (range && !inRange(tx, range))) continue;
    const gel = txGel(tx);
    if (gel == null || gel <= 0) continue;
    const key = tx.category || '__none';
    byCategory.set(key, (byCategory.get(key) || 0) + gel);
  }
  return [...byCategory.entries()].map(([id, amount]) => ({ id, name: categoryName(s, id), amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** Публичные итоги для обзорного экрана: в валюте отображения, целые минорные единицы. */
export function totals() {
  const s = localRecords(STORAGE_KEY, initialData, normalizeData).read();
  const t = computeTotals(s);
  const code = displayCode(s);
  return {
    income: toDisplayMinor(s, t.income),
    expense: toDisplayMinor(s, t.expense),
    total: toDisplayMinor(s, t.total),
    currency: code,
    expenses: expenseSegments(s).map(({name, amount}, i) => ({
      name, amount: toDisplayMinor(s, amount), share: amount / t.expense,
      color: PALETTE[i % PALETTE.length],
    })),
  };
}

/* ------------------------------------------------------------------- даты */

function rangeFor(anchor, period) {
  if (period === 'day') return { start: anchor, end: anchor };
  if (period === 'week') {
    const d = parseISO(anchor) || new Date();
    const offset = (d.getDay() + 6) % 7; // неделя с понедельника
    const start = addDays(anchor, -offset);
    return { start, end: addDays(start, 6) };
  }
  const d = parseISO(anchor) || new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  return { start: isoFromDate(new Date(y, m, 1)), end: isoFromDate(new Date(y, m + 1, 0)) };
}

function shiftAnchor(anchor, period, dir) {
  if (period === 'day') return addDays(anchor, dir);
  if (period === 'week') return addDays(anchor, 7 * dir);
  const d = parseISO(anchor) || new Date();
  const y = d.getFullYear();
  const m = d.getMonth() + dir;
  const target = new Date(y, m, 1);
  const ty = target.getFullYear();
  const tm = target.getMonth();
  const day = Math.min(d.getDate(), daysInMonth(ty, tm + 1));
  return isoFromDate(new Date(ty, tm, day));
}

function inRange(tx, range) {
  return typeof tx.date === 'string' && tx.date >= range.start && tx.date <= range.end;
}

function periodTotals(s, range) {
  let income = 0;
  let expense = 0;
  for (const tx of s.transactions) {
    if (!inRange(tx, range)) continue;
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const gel = txGel(tx);
    if (gel == null) continue;
    if (tx.type === 'income') income += gel; else expense += gel;
  }
  return { income, expense, net: income - expense };
}

/* ---------------------------------------------------------- правила и текст */

function matchRule(s, text, kind) {
  const hay = String(text || '').toLocaleLowerCase('ru-RU');
  if (!hay) return '';
  for (const rule of s.rules) {
    const pattern = String(rule.pattern || '').trim().toLocaleLowerCase('ru-RU');
    if (!pattern) continue;
    const cat = categoryById(s, rule.categoryId);
    if (!cat || cat.kind !== kind) continue;
    if (hay.includes(pattern)) return cat.id;
  }
  return '';
}

function oldBaseRate(oldTx, s, currency) {
  if (!oldTx) return null;
  const oldBase = accountById(s, oldTx.type === 'income' ? oldTx.to : oldTx.from);
  if (oldBase && oldBase.currency === currency) return validRate(oldTx.rate);
  return null;
}
function oldDestRate(oldTx, s, currency) {
  if (!oldTx || oldTx.type !== 'transfer') return null;
  const oldDest = accountById(s, oldTx.to);
  if (oldDest && oldDest.currency === currency) return validRate(oldTx.rateTo != null ? oldTx.rateTo : oldTx.rate);
  return null;
}

/* --------------------------------------------------------------- DOM helper */

function appendChildren(parent, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) appendChildren(parent, child);
    else if (child.nodeType) parent.appendChild(child);
    else parent.appendChild(document.createTextNode(String(child)));
  }
}

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  const p = props || {};
  appendChildren(node, children);
  if (p.class != null) node.className = p.class;
  if (p.text != null) node.textContent = p.text;
  for (const [key, value] of Object.entries(p)) {
    if (key === 'class' || key === 'text' || value == null || value === false) continue;
    if (key === 'style' && typeof value === 'object') { Object.assign(node.style, value); continue; }
    if (key === 'dataset' && typeof value === 'object') { Object.assign(node.dataset, value); continue; }
    if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
      continue;
    }
    if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected' || key === 'required' || key === 'hidden' || key === 'multiple') {
      node[key] = value;
      continue;
    }
    if (key === 'maxLength') { node.maxLength = value; continue; }
    if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null) continue;
      if (key === 'text') node.textContent = String(value);
      else node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) { for (const c of child) if (c) node.appendChild(c); }
    else if (child.nodeType) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  }
  return node;
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);
}

function showToast(text, kind = 'ok') {
  ui.toast = { text, kind };
  if (!activeRoot) return;
  const node = activeRoot.querySelector('.lg-toast');
  if (node) {
    node.textContent = text;
    node.className = `lg-toast ${kind}`;
    node.hidden = false;
  }
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast = null;
    if (activeRoot) {
      const t = activeRoot.querySelector('.lg-toast');
      if (t) t.hidden = true;
    }
  }, 6500);
}

function scrollToSelector(selector) {
  if (!activeRoot) return;
  const node = activeRoot.querySelector(selector);
  if (node && typeof node.scrollIntoView === 'function') {
    try { node.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { /* ignore */ }
  }
}

/* --------------------------------------------------------------- управление */

function rerender(scrollSelector) {
  render();
  if (scrollSelector) scrollToSelector(scrollSelector);
}

export function mount(root) {
  if (typeof root === 'string') root = document.querySelector(root);
  if (!root || !root.nodeType) throw new TypeError('mount(root): требуется DOM-элемент');
  activeRoot = root;
  store = records.read();
  ui = createUi();
  injectStyles();
  render();
}

function render(opts = {}) {
  if (!activeRoot) return;
  const y = !opts.keepScroll && typeof window !== 'undefined' ? window.scrollY : 0;
  const s = store || initialData();
  const content = !s.accounts.length
    ? buildOnboarding(s)
    : ui.view === 'budgets'
      ? buildBudgetsView(s)
      : ui.view === 'manage'
        ? buildManageView(s)
        : buildOverview(s);
  const app = h('div', { class: 'lg-app' },
    buildHead(s),
    buildToastNode(),
    buildExampleControls(s),
    content,
  );
  activeRoot.replaceChildren(app);
  if (y && typeof window !== 'undefined') {
    try { window.scrollTo(0, y); } catch (_) { /* ignore */ }
  }
  if (opts.scrollSelector) scrollToSelector(opts.scrollSelector);
}

function buildToastNode() {
  const node = h('div', {
    class: `lg-toast ${ui.toast ? ui.toast.kind : 'ok'}`,
    role: 'status', 'aria-live': 'polite', hidden: !ui.toast,
  }, ui.toast ? ui.toast.text : '');
  return node;
}

const VIEWS = [
  ['overview', 'Обзор'], ['budgets', 'Бюджеты'], ['manage', 'Управление'],
];

function buildHead(s) {
  const nav = s.accounts.length
    ? h('nav', { class: 'lg-nav', 'aria-label': 'Разделы финансов' },
      VIEWS.map(([id, label]) => h('button', {
        class: `lg-tab${ui.view === id ? ' is-active' : ''}`, type: 'button',
        'aria-pressed': ui.view === id ? 'true' : 'false',
        onclick: () => { ui.view = id; render(); },
      }, label)))
    : null;
  const dc = displayCode(s);
  const head = h('div', { class: 'lg-head' },
    h('div', null,
      h('h1', null, 'Финансы'),
      h('p', null, 'Личный учёт доходов, расходов, счетов и бюджетов')),
    h('div', { class: 'lg-tags' },
      h('span', { class: 'lg-tag' }, dc === BASE ? 'GEL · тетри' : `${dc} · учёт в GEL`),
      h('span', { class: 'lg-tag' }, s.accounts.length ? `Счетов: ${s.accounts.length}` : 'Новый профиль'),
    ));
  return [head, nav];
}

/* ------------------------------------------------------------- онбординг */

function buildOnboarding(s) {
  return h('div', { class: 'lg-onboard' },
    h('article', { class: 'lg-panel lg-welcome' },
      h('h2', null, 'Начните с первого счёта'),
      h('p', { class: 'lg-muted' }, 'Профиль пуст: операции, бюджеты и регулярные платежи появятся после добавления счёта. Начальный остаток сразу войдёт в баланс счёта, а отметка «не учитывать в чистом капитале» исключит счёт только из итогового капитала.'),
      h('div', { class: 'lg-feature-chips' },
        h('span', { class: 'lg-chip' }, 'Доходы и расходы'),
        h('span', { class: 'lg-chip' }, 'Переводы и накопления'),
        h('span', { class: 'lg-chip' }, 'Бюджеты по категориям'),
        h('span', { class: 'lg-chip' }, 'Регулярные платежи'),
        h('span', { class: 'lg-chip' }, 'Правила категоризации'),
        h('span', { class: 'lg-chip' }, 'Валюты и курсы к GEL'),
      )),
    h('article', { class: 'lg-panel' },
      h('h2', null, 'Добавить первый счёт'),
      buildAccountForm(s, true)),
    h('details', { class: 'lg-panel lg-details' },
      h('summary', null, 'Валюты и курсы к GEL'),
      buildCurrencyManager(s)),
  );
}

/* ---------------------------------------------------------------- счета */

function buildAccountForm(s, onboarding = false) {
  const editing = ui.editingAccount ? accountById(s, ui.editingAccount) : null;
  if (ui.editingAccount && !editing) ui.editingAccount = null;

  const nameInput = h('input', { type: 'text', placeholder: 'Например, Карта или Наличные', maxlength: 60, required: true, value: editing ? editing.name : '', autocomplete: 'off' });
  const currencySelect = h('select', { 'aria-label': 'Валюта счёта' },
    s.currencies.map(c => h('option', { value: c.code }, `${c.code} · ${c.name}`)));
  if (editing) {
    if (!s.currencies.some(c => c.code === editing.currency)) {
      currencySelect.appendChild(h('option', { value: editing.currency }, `${editing.currency} · курс не задан`));
    }
    currencySelect.value = editing.currency;
  } else {
    currencySelect.value = s.currencies.some(c => c.code === BASE) ? BASE : (s.currencies[0] ? s.currencies[0].code : BASE);
  }
  const inUse = editing ? accountInUse(s, editing.id) : false;
  if (inUse) currencySelect.disabled = true;

  const openingInput = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', value: editing ? minorToInput(editing.opening) : '', autocomplete: 'off' });
  const excludedInput = h('input', { type: 'checkbox', checked: editing ? editing.excluded : false });
  const savingsInput = h('input', { type: 'checkbox', checked: editing ? editing.savings : false });
  const msg = h('output', { class: 'lg-msg', role: 'alert' });

  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    const name = nameInput.value.trim();
    if (!name) { msg.textContent = 'Введите название счёта.'; nameInput.focus(); return; }
    if (name.length > 60) { msg.textContent = 'Название счёта слишком длинное.'; return; }
    const currency = currencySelect.value;
    if (currencyRate(s, currency) == null) {
      msg.textContent = `Для валюты ${currency} не задан положительный курс к GEL. Добавьте курс в разделе «Валюты».`;
      return;
    }
    const openingRaw = openingInput.value.trim();
    const opening = parseMoney(openingRaw === '' ? '0' : openingRaw, true);
    if (opening == null) { msg.textContent = 'Введите корректный начальный остаток (до 2 знаков после запятой).'; return; }
    if (editing) {
      if (accountInUse(s, editing.id) && currency !== editing.currency) {
        msg.textContent = 'Нельзя сменить валюту счёта, по которому уже есть операции или шаблоны.'; return;
      }
      editing.name = name;
      editing.currency = currency;
      editing.opening = opening;
      editing.excluded = excludedInput.checked;
      editing.savings = savingsInput.checked;
      ui.editingAccount = null;
      if (!persist()) return;
      showToast('Счёт обновлён.');
      render();
    } else {
      const acc = {
        id: uid('acc'), name, currency, opening,
        excluded: excludedInput.checked, savings: savingsInput.checked, createdAt: Date.now(),
      };
      s.accounts.push(acc);
      if (!persist()) return;
      ui.editingAccount = null;
      showToast(onboarding ? 'Счёт добавлен. Теперь доступны операции, бюджеты и аналитика.' : 'Счёт добавлен.');
      render();
    }
  } },
    h('label', { class: 'lg-field' }, h('span', null, 'Название счёта'), nameInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Валюта'), currencySelect),
    h('label', { class: 'lg-field' }, h('span', null, editing ? `Начальный остаток, ${symbolOf(editing.currency)}` : 'Начальный остаток (можно 0)'), openingInput),
    h('label', { class: 'lg-field lg-check' }, excludedInput, h('span', null, 'Не учитывать в чистом капитале')),
    h('label', { class: 'lg-field lg-check' }, savingsInput, h('span', null, 'Накопительный счёт')),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, onboarding ? 'Добавить счёт' : (editing ? 'Сохранить счёт' : 'Добавить счёт')),
      editing ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingAccount = null; render(); } }, 'Отмена') : null),
    inUse ? h('p', { class: 'lg-hint' }, 'По счёту уже есть операции или шаблоны, поэтому валюту менять нельзя. Название, начальный остаток и флаги доступны для изменения.') : null,
    h('p', { class: 'lg-hint' }, 'Курс валюты применяется к текущей оценке счёта в чистом капитале. У проведённых операций курс фиксируется навсегда.'),
    msg,
  );
  return form;
}

function accountInUse(s, id) {
  return s.transactions.some(t => t.from === id || t.to === id)
    || s.recurring.some(t => t.from === id || t.to === id);
}

function buildAccountsPanel(s) {
  const balances = accountBalances(s);
  const list = h('div', { class: 'lg-list' });
  if (!s.accounts.length) {
    list.appendChild(h('p', { class: 'lg-empty' }, 'Счетов пока нет.'));
  }
  for (const acc of s.accounts) {
    const bal = balances[acc.id] || 0;
    const rate = currencyRate(s, acc.currency);
    const gel = rate == null ? null : roundGel(bal, rate);
    const tags = h('div', { class: 'lg-tags' },
      h('span', { class: 'lg-tag' }, acc.currency),
      acc.savings ? h('span', { class: 'lg-tag ok' }, 'Накопительный') : null,
      acc.excluded ? h('span', { class: 'lg-tag warn' }, 'Вне капитала') : null,
      rate == null ? h('span', { class: 'lg-tag warn' }, 'Курс не задан') : null,
    );
    list.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, acc.name),
        tags,
        h('div', { class: 'lg-row-sub' }, `Начальный остаток: ${formatMoney(acc.opening, acc.currency)}`)),
      h('div', { class: 'lg-row-side' },
        h('span', { class: 'lg-amount' }, formatMoney(bal, acc.currency)),
        h('span', { class: 'lg-amount-sub' }, gel != null
          ? (acc.excluded ? `≈ ${formatGel(gel)} · не входит в капитал` : `≈ ${formatGel(gel)} по текущему курсу`)
          : `Курс ${acc.currency} к GEL не задан — счёт не оценивается`),
        h('div', { class: 'lg-row-actions' },
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingAccount = acc.id; rerender('#lg-accounts'); } }, 'Изменить'),
          h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteAccount(s, acc.id) }, 'Удалить'))),
    ));
  }

  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Счета'),
      h('span', { class: 'lg-tag' }, `${s.accounts.length} шт.`)),
    h('p', { class: 'lg-muted lg-small' }, 'Баланс счёта включает начальный остаток и все проведённые операции в валюте счёта. Итоговый капитал считается в GEL по текущим явно заданным курсам.'),
    list,
    h('div', { class: 'lg-form-card' },
      h('h3', { class: 'lg-form-title' }, ui.editingAccount ? 'Изменить счёт' : 'Новый счёт'),
      buildAccountForm(s)),
  );
}

function deleteAccount(s, id) {
  if (accountInUse(s, id)) {
    showToast('Нельзя удалить счёт: к нему привязаны операции или регулярные шаблоны.', 'error');
    return;
  }
  s.accounts = s.accounts.filter(a => a.id !== id);
  if (ui.editingAccount === id) ui.editingAccount = null;
  if (!persist()) return;
  showToast('Счёт удалён.');
  render();
}

/* --------------------------------------------------------------- валюты */

function buildCurrencyManager(s) {
  const editingCode = ui.editingCurrency;
  const edited = editingCode ? currencyByName(s, editingCode) : null;
  if (editingCode && (!edited || editingCode === BASE)) ui.editingCurrency = null;

  const list = h('div', { class: 'lg-list' });
  for (const cur of s.currencies) {
    const isBase = cur.code === BASE;
    list.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, `${cur.code} · ${cur.name}`),
        h('div', { class: 'lg-row-sub' }, isBase ? 'Базовая валюта, курс всегда 1 ₾' : `1 ${cur.code} = ${formatRate(cur.rate)} ₾ (явный курс к GEL)`)),
      h('div', { class: 'lg-row-side' },
        h('div', { class: 'lg-row-actions' },
          isBase ? h('span', { class: 'lg-tag' }, 'GEL = 1 ₾') : [
            h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingCurrency = cur.code; rerender('#lg-currencies'); } }, 'Изменить курс'),
            h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteCurrency(s, cur.code) }, 'Удалить'),
          ])),
    ));
  }

  const editing = ui.editingCurrency ? currencyByName(s, ui.editingCurrency) : null;
  const codeInput = h('input', { type: 'text', placeholder: 'USD', maxlength: 3, required: true, value: editing ? editing.code : '', autocomplete: 'off', 'aria-label': 'Код валюты' });
  if (editing) codeInput.disabled = true;
  const nameInput = h('input', { type: 'text', placeholder: 'Название валюты', maxlength: 50, value: editing ? editing.name : '', autocomplete: 'off' });
  const rateInput = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Например, 2,70', required: true, value: editing ? String(editing.rate).replace('.', ',') : '', autocomplete: 'off' });
  const msg = h('output', { class: 'lg-msg', role: 'alert' });

  const commonCodes = ['USD', 'EUR', 'GBP', 'RUB', 'TRY', 'AMD', 'AZN', 'UAH', 'KZT', 'CHF', 'CAD', 'JPY', 'PLN', 'CNY'];
  const names = new Intl.DisplayNames(['ru'], { type: 'currency' });
  const picker = h('select', { 'aria-label': 'Выбрать валюту' },
    h('option', { value: '' }, 'Выберите валюту'),
    commonCodes.filter(code => !s.currencies.some(currency => currency.code === code))
      .map(code => h('option', { value: code }, `${code} · ${names.of(code)}`)));
  let requestNumber = 0;
  const loadRate = async () => {
    const code = codeInput.value.trim().toUpperCase();
    const request = ++requestNumber;
    if (!/^[A-Z]{3}$/.test(code) || code === BASE) return;
    msg.textContent = 'Загружаем курс…';
    try {
      const response = await fetch(`https://api.frankfurter.dev/v2/rate/${code}/GEL`,
        { signal: AbortSignal.timeout(7000), credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error();
      const quote = await response.json();
      if (request !== requestNumber || code !== codeInput.value.trim().toUpperCase()) return;
      if (quote.base !== code || quote.quote !== BASE || !Number.isFinite(quote.rate) || quote.rate <= 0) throw new Error();
      rateInput.value = String(quote.rate);
      msg.textContent = `Справочный курс Frankfurter за ${quote.date}. Сохраните, чтобы применить.`;
    } catch {
      if (request === requestNumber) msg.textContent = 'Курс пока недоступен. Повторите запрос или введите курс вручную.';
    }
  };
  picker.addEventListener('change', () => {
    if (!picker.value) return;
    codeInput.value = picker.value;
    nameInput.value = names.of(picker.value);
    rateInput.value = '';
    loadRate();
  });
  codeInput.addEventListener('input', () => { requestNumber++; });
  rateInput.addEventListener('input', () => { requestNumber++; msg.textContent = ''; });

  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    if (editing) {
      const rate = parseRate(rateInput.value);
      if (rate == null) { msg.textContent = 'Введите положительный курс больше нуля (например, 2,70).'; return; }
      editing.rate = rate;
      if (nameInput.value.trim()) editing.name = nameInput.value.trim().slice(0, 50);
      ui.editingCurrency = null;
      if (!persist()) return;
      showToast('Курс обновлён. Прошлые операции сохраняют зафиксированный курс, новые проводятся по новому.');
      render();
    } else {
      const code = codeInput.value.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) { msg.textContent = 'Код валюты — три латинские буквы, например USD.'; return; }
      if (code === BASE) { msg.textContent = 'Базовая валюта GEL уже существует и всегда равна 1 ₾.'; return; }
      if (s.currencies.some(c => c.code === code)) { msg.textContent = `Валюта ${code} уже добавлена.`; return; }
      const rate = parseRate(rateInput.value);
      if (rate == null) { msg.textContent = 'Укажите явный положительный курс к GEL (например, 2,70). Без курса валюта не добавляется.'; return; }
      const name = nameInput.value.trim().slice(0, 50) || code;
      s.currencies.push({ code, name, rate });
      if (!persist()) return;
      ui.editingCurrency = null;
      showToast(`Валюта ${code} добавлена: 1 ${code} = ${formatRate(rate)} ₾.`);
      render();
    }
  } },
    editing ? null : h('label', { class: 'lg-field' }, h('span', null, 'Выбрать валюту'), picker),
    h('button', { type: 'button', class: 'lg-btn-ghost', onclick: loadRate }, 'Подставить курс'),
    h('label', { class: 'lg-field' }, h('span', null, 'Код'), codeInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Название'), nameInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Курс к GEL: сколько ₾ за 1 единицу'), rateInput),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, editing ? 'Сохранить курс' : 'Добавить валюту'),
      editing ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingCurrency = null; render(); } }, 'Отмена') : null),
    h('p', { class: 'lg-hint' }, 'Курс обязан быть явным положительным числом. Недостающий курс никогда не заменяется единицей: счёт с такой валютой не оценивается, а операция не проводится.'),
    msg,
  );

  const displaySelect = h('select', { 'aria-label': 'Валюта отображения' },
    s.currencies.map(c => h('option', { value: c.code }, `${c.code} · ${c.name}`)));
  displaySelect.value = displayCode(s);
  displaySelect.addEventListener('change', () => {
    const next = displaySelect.value;
    if (next !== BASE && currencyRate(s, next) == null) {
      showToast(`Курс ${next} к GEL не задан — отображение остаётся в GEL.`, 'error');
      render();
      return;
    }
    s.displayCurrency = next;
    if (!persist()) return;
    showToast(next === BASE ? 'Итоги снова показываются в GEL.' : `Итоги показываются в ${next} по курсу к GEL. Учёт остаётся в GEL.`);
    render();
  });
  const displayCard = h('div', { class: 'lg-form-card' },
    h('h3', { class: 'lg-form-title' }, 'Валюта отображения'),
    h('label', { class: 'lg-field' }, h('span', null, 'Показывать итоги в'), displaySelect),
    h('p', { class: 'lg-hint' }, 'Пересчёт GEL-итогов по известному положительному курсу. Базой учёта остаётся GEL, история операций, валюты счетов и лимиты бюджетов не меняются.'));
  return h('div', null,
    displayCard,
    list,
    h('div', { class: 'lg-form-card' },
      h('h3', { class: 'lg-form-title' }, editing ? `Курс ${editing.code}` : 'Добавить валюту'),
      form));
}

function deleteCurrency(s, code) {
  if (code === BASE) { showToast('Базовую валюту GEL удалить нельзя.', 'error'); return; }
  if (s.accounts.some(a => a.currency === code)) {
    showToast(`Валюта ${code} используется счётом. Сначала смените валюту или удалите счёт.`, 'error');
    return;
  }
  s.currencies = s.currencies.filter(c => c.code !== code);
  if (s.displayCurrency === code) s.displayCurrency = BASE;
  if (ui.editingCurrency === code) ui.editingCurrency = null;
  if (!persist()) return;
  showToast(`Валюта ${code} удалена. Прошлые операции по ней сохраняют зафиксированные суммы в GEL.`);
  render();
}

/* --------------------------------------------------- ядро формы операции */

function buildOpCore(s, initial, oldTx) {
  const refs = { autoSelected: null, categoryKind: null };
  const typeSelect = h('select', { 'aria-label': 'Тип операции' },
    h('option', { value: 'expense' }, 'Расход'),
    h('option', { value: 'income' }, 'Доход'),
    h('option', { value: 'transfer' }, 'Перевод'),
    h('option', { value: 'savings' }, 'Накопление'));
  typeSelect.value = initial.type;

  const accountSelect = h('select', { 'aria-label': 'Счёт' },
    s.accounts.map(a => h('option', { value: a.id }, `${a.name} · ${a.currency}`)));
  if (initial.accountId && s.accounts.some(a => a.id === initial.accountId)) accountSelect.value = initial.accountId;

  const accountLabel = h('span', null, 'Счёт');
  const categorySelect = h('select', { 'aria-label': 'Категория' });
  const toSelect = h('select', { 'aria-label': 'Счёт зачисления' });
  const amountInput = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', required: true, autocomplete: 'off', value: initial.amount || '', 'aria-label': 'Сумма' });
  const amountLabel = h('span', null, 'Сумма');
  const toAmountInput = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off', value: initial.toAmount || '', 'aria-label': 'Сумма зачисления' });
  const toAmountLabel = h('span', null, 'Сумма зачисления');
  const noteInput = h('input', { type: 'text', placeholder: 'Комментарий (например, кофе с собой)', maxlength: 120, value: initial.note || '', autocomplete: 'off', 'aria-label': 'Комментарий' });
  const hint = h('p', { class: 'lg-hint' });

  const accountWrap = h('label', { class: 'lg-field' }, accountLabel, accountSelect);
  const categoryWrap = h('label', { class: 'lg-field' }, h('span', null, 'Категория'), categorySelect);
  const toWrap = h('label', { class: 'lg-field' }, h('span', null, 'Счёт зачисления'), toSelect);
  const amountWrap = h('label', { class: 'lg-field' }, amountLabel, amountInput);
  const toAmountWrap = h('label', { class: 'lg-field' }, toAmountLabel, toAmountInput);
  const noteWrap = h('label', { class: 'lg-field' }, h('span', null, 'Комментарий'), noteInput);

  function fillCategories(kind, selected) {
    categorySelect.replaceChildren();
    categorySelect.appendChild(h('option', { value: '' }, s.rules.length ? 'По правилу или выберите' : 'Выберите категорию'));
    for (const cat of s.categories.filter(c => c.kind === kind)) {
      categorySelect.appendChild(h('option', { value: cat.id }, cat.name));
    }
    categorySelect.value = selected && s.categories.some(c => c.id === selected && c.kind === kind) ? selected : '';
    refs.categoryKind = kind;
  }

  function fillDestinations(allowed, preferred) {
    toSelect.replaceChildren();
    if (!allowed.length) {
      toSelect.appendChild(h('option', { value: '' }, initial.type === 'savings' || typeSelect.value === 'savings' ? '— нет накопительных счетов —' : '— нет доступных счетов —'));
      return;
    }
    for (const a of allowed) toSelect.appendChild(h('option', { value: a.id }, `${a.name} · ${a.currency}`));
    const baseId = accountSelect.value;
    let next = preferred && allowed.some(a => a.id === preferred) && preferred !== baseId ? preferred : '';
    if (!next) next = (allowed.find(a => a.id !== baseId) || allowed[0]).id;
    toSelect.value = next;
  }

  function updateHint() {
    const type = typeSelect.value;
    const baseAcc = accountById(s, accountSelect.value);
    const isTransfer = type === 'transfer' || type === 'savings';
    const dst = isTransfer ? accountById(s, toSelect.value) : null;
    let text = '';
    let err = false;
    if (!baseAcc) {
      text = 'Выберите счёт.';
      err = true;
    } else {
      const frozen = oldBaseRate(oldTx, s, baseAcc.currency);
      const rate = frozen != null ? frozen : currencyRate(s, baseAcc.currency);
      if (rate == null) {
        text = `Курс ${baseAcc.currency} к GEL не задан. Добавьте явный положительный курс в разделе «Валюты» — операция недоступна.`;
        err = true;
      } else {
        text = `${frozen != null ? 'Зафиксированный курс' : 'Курс'}: 1 ${baseAcc.currency} = ${formatRate(rate)} ₾`;
        const amt = parseMoney(amountInput.value, false);
        if (amt != null && amt > 0) {
          const gel = roundGel(amt, rate);
          if (gel != null) text += ` · сумма к GEL: ${formatGel(gel)}`;
        }
        if (isTransfer && dst && baseAcc.currency !== dst.currency) {
          const fr2 = oldDestRate(oldTx, s, dst.currency);
          const rate2 = fr2 != null ? fr2 : currencyRate(s, dst.currency);
          if (rate2 == null) {
            text += ` · курс ${dst.currency} к GEL не задан — зачисление недоступно`;
            err = true;
          } else {
            text += ` · ${fr2 != null ? 'зафиксированный ' : ''}курс 1 ${dst.currency} = ${formatRate(rate2)} ₾`;
            const amt2 = parseMoney(toAmountInput.value, false);
            if (amt2 != null && amt2 > 0) {
              const gel2 = roundGel(amt2, rate2);
              if (gel2 != null) text += ` · зачисление ≈ ${formatGel(gel2)}`;
            }
          }
        }
      }
    }
    hint.textContent = text;
    hint.classList.toggle('lg-error-text', err);
  }

  function configure(opts = {}) {
    const type = typeSelect.value;
    const isIncome = type === 'income';
    const isTransfer = type === 'transfer' || type === 'savings';
    const baseAcc = accountById(s, accountSelect.value);

    accountLabel.textContent = isIncome ? 'Счёт зачисления' : 'Счёт списания';

    const catVisible = type === 'income' || type === 'expense';
    categoryWrap.hidden = !catVisible;
    if (catVisible) {
      const kind = type;
      if (opts.resetCategory || refs.categoryKind !== kind) {
        fillCategories(kind, opts.keepCategory || '');
        refs.autoSelected = null;
      }
    }

    toWrap.hidden = !isTransfer;
    if (isTransfer) {
      const allowed = type === 'savings' ? s.accounts.filter(a => a.savings) : s.accounts.slice();
      let preferred = opts.resetTo ? '' : toSelect.value;
      if (!preferred && initial.toId) preferred = initial.toId;
      fillDestinations(allowed, preferred);
    }

    const dst = isTransfer ? accountById(s, toSelect.value) : null;
    const cross = Boolean(isTransfer && baseAcc && dst && baseAcc.currency !== dst.currency);
    toAmountWrap.hidden = !cross;
    toAmountInput.required = cross;
    if (cross && dst) toAmountLabel.textContent = `Сумма зачисления, ${symbolOf(dst.currency)}`;

    amountLabel.textContent = `Сумма, ${baseAcc ? symbolOf(baseAcc.currency) : '—'}`;
    updateHint();
  }

  refs.typeSelect = typeSelect;
  refs.accountSelect = accountSelect;
  refs.categorySelect = categorySelect;
  refs.toSelect = toSelect;
  refs.amountInput = amountInput;
  refs.toAmountInput = toAmountInput;
  refs.noteInput = noteInput;

  function collect(ruleText = '') {
    const fail = (error) => ({ ok: false, error });
    const type = typeSelect.value;
    const baseAcc = accountById(s, accountSelect.value);
    if (!baseAcc) return fail('Выберите счёт.');
    const amount = parseMoney(amountInput.value, false);
    if (amount == null || amount <= 0) return fail('Введите положительную сумму (до 2 знаков после запятой).');

    let category = null;
    let from = null;
    let to = null;
    let toAmount = null;
    let rate = null;
    let rateTo = null;
    let gelAmount = null;
    let toGelAmount = null;

    if (type === 'income' || type === 'expense') {
      category = categorySelect.value;
      if (!category) category = matchRule(s, `${ruleText} ${noteInput.value}`, type);
      const cat = categoryById(s, category);
      if (!cat || cat.kind !== type) {
        return fail(s.rules.length
          ? 'Выберите категорию или добавьте правило, чтобы она определилась по комментарию.'
          : 'Выберите категорию.');
      }
      const frozen = oldBaseRate(oldTx, s, baseAcc.currency);
      const baseRate = frozen != null ? frozen : currencyRate(s, baseAcc.currency);
      if (baseRate == null) return fail(`Курс ${baseAcc.currency} к GEL не задан. Добавьте положительный курс в разделе «Валюты».`);
      rate = baseRate;
      gelAmount = roundGel(amount, rate);
      if (gelAmount == null) return fail('Сумма слишком велика.');
      if (type === 'income') to = baseAcc.id; else from = baseAcc.id;
    } else {
      const dst = accountById(s, toSelect.value);
      if (!dst) {
        return fail(type === 'savings'
          ? 'Нет доступного накопительного счёта. Отметьте счёт как накопительный в разделе «Счета».'
          : 'Выберите счёт зачисления.');
      }
      if (dst.id === baseAcc.id) return fail('Счёт списания и счёт зачисления должны различаться.');
      if (type === 'savings' && !dst.savings) return fail('Для накопления выберите накопительный счёт.');
      const frozen = oldBaseRate(oldTx, s, baseAcc.currency);
      const baseRate = frozen != null ? frozen : currencyRate(s, baseAcc.currency);
      if (baseRate == null) return fail(`Курс ${baseAcc.currency} к GEL не задан. Добавьте положительный курс в разделе «Валюты».`);
      rate = baseRate;
      if (baseAcc.currency === dst.currency) {
        toAmount = amount;
        rateTo = baseRate;
      } else {
        toAmount = parseMoney(toAmountInput.value, false);
        if (toAmount == null || toAmount <= 0) return fail(`Укажите сумму зачисления в ${dst.currency} (до 2 знаков после запятой).`);
        const fr2 = oldDestRate(oldTx, s, dst.currency);
        const r2 = fr2 != null ? fr2 : currencyRate(s, dst.currency);
        if (r2 == null) return fail(`Курс ${dst.currency} к GEL не задан. Добавьте положительный курс в разделе «Валюты».`);
        rateTo = r2;
      }
      from = baseAcc.id;
      to = dst.id;
      gelAmount = roundGel(amount, rate);
      toGelAmount = roundGel(toAmount, rateTo);
      if (gelAmount == null || toGelAmount == null) return fail('Сумма слишком велика.');
    }

    return {
      ok: true,
      value: {
        uiType: type, type: type === 'income' ? 'income' : (type === 'expense' ? 'expense' : 'transfer'),
        savings: type === 'savings', from, to, category, amount, toAmount,
        rate, rateTo, gelAmount, toGelAmount, note: noteInput.value.trim().slice(0, 120),
      },
    };
  }

  typeSelect.addEventListener('change', () => configure({ resetCategory: true, resetTo: true }));
  accountSelect.addEventListener('change', () => configure({ resetTo: false }));
  toSelect.addEventListener('change', () => configure({}));
  for (const input of [amountInput, toAmountInput]) input.addEventListener('input', updateHint);
  categorySelect.addEventListener('change', () => { refs.autoSelected = null; });
  noteInput.addEventListener('input', () => {
    const type = typeSelect.value;
    if (!(type === 'income' || type === 'expense')) return;
    const match = matchRule(s, noteInput.value, type);
    if (categorySelect.value === '') {
      if (match) { categorySelect.value = match; refs.autoSelected = match; }
    } else if (refs.autoSelected && categorySelect.value === refs.autoSelected) {
      if (match) categorySelect.value = match;
      else { categorySelect.value = ''; refs.autoSelected = null; }
      if (match) refs.autoSelected = match;
    }
  });

  const initialCategory = initial.categoryId || '';
  fillCategories(typeSelect.value === 'income' ? 'income' : 'expense', initialCategory);
  if (initialCategory) refs.categoryKind = typeSelect.value === 'income' ? 'income' : 'expense';
  configure({ keepCategory: initialCategory });

  return {
    refs, configure, collect, hint,
    nodes: [h('label', { class: 'lg-field' }, h('span', null, 'Тип операции'), typeSelect), accountWrap, categoryWrap, toWrap, amountWrap, toAmountWrap, noteWrap],
    noteInput,
  };
}

/* ------------------------------------------------------- форма операции */

function buildTxForm(s) {
  let oldTx = ui.editingTx ? s.transactions.find(t => t.id === ui.editingTx) : null;
  if (ui.editingTx && !oldTx) ui.editingTx = null;

  const initial = oldTx ? {
    type: oldTx.savings && oldTx.type === 'transfer' ? 'savings' : oldTx.type,
    accountId: oldTx.type === 'income' ? oldTx.to : oldTx.from,
    toId: oldTx.type === 'transfer' ? oldTx.to : '',
    categoryId: oldTx.category || '',
    amount: minorToInput(oldTx.amount),
    toAmount: oldTx.type === 'transfer' && oldTx.toAmount != null ? minorToInput(oldTx.toAmount) : '',
    note: oldTx.note || '',
  } : {
    type: ui.txType || 'expense',
    accountId: s.accounts[0] ? s.accounts[0].id : '',
    toId: '', categoryId: '',
    amount: '', toAmount: '', note: '',
  };

  const core = buildOpCore(s, initial, oldTx);
  const dateInput = h('input', { type: 'date', required: true, value: oldTx ? oldTx.date : todayISO(), 'aria-label': 'Дата операции' });
  const dateWrap = h('label', { class: 'lg-field' }, h('span', null, 'Дата'), dateInput);
  const msg = h('output', { class: 'lg-msg', role: 'alert' });

  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    if (!isValidISODate(dateInput.value)) { msg.textContent = 'Укажите корректную дату операции.'; dateInput.focus(); return; }
    const res = core.collect('');
    if (!res.ok) { msg.textContent = res.error; return; }
    const v = res.value;
    const now = Date.now();
    const tx = {
      id: oldTx ? oldTx.id : uid('tx'),
      type: v.type,
      amount: v.amount,
      date: dateInput.value,
      note: v.note,
      rate: v.rate,
      gelAmount: v.gelAmount,
      createdAt: oldTx ? oldTx.createdAt : now,
    };
    if (v.from) tx.from = v.from;
    if (v.to) tx.to = v.to;
    if (v.category) tx.category = v.category;
    if (v.savings) tx.savings = true;
    if (v.type === 'transfer') {
      tx.toAmount = v.toAmount;
      tx.rateTo = v.rateTo;
      tx.toGelAmount = v.toGelAmount;
    }
    if (oldTx && oldTx.recurringId) {
      tx.recurringId = oldTx.recurringId;
      if (oldTx.occurrenceDate) tx.occurrenceDate = oldTx.occurrenceDate;
    }
    if (oldTx) {
      const index = s.transactions.findIndex(t => t.id === oldTx.id);
      if (index >= 0) s.transactions[index] = tx; else s.transactions.push(tx);
    } else {
      s.transactions.push(tx);
    }
    ui.editingTx = null;
    ui.txType = v.uiType;
    if (!persist()) return;
    showToast(oldTx ? 'Операция обновлена. Зафиксированный курс сохранён.' : 'Операция добавлена.');
    render();
  } },
    ...core.nodes,
    dateWrap,
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, oldTx ? 'Сохранить операцию' : 'Добавить операцию'),
      oldTx ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingTx = null; render(); } }, 'Отмена') : null),
    core.hint,
    msg,
  );

  return h('article', { class: 'lg-panel lg-tx-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, oldTx ? 'Изменить операцию' : 'Новая операция'),
      oldTx ? h('span', { class: 'lg-tag warn' }, 'Редактирование · курс зафиксирован') : null),
    form);
}

function deleteTransaction(s, id) {
  s.transactions = s.transactions.filter(t => t.id !== id);
  if (ui.editingTx === id) ui.editingTx = null;
  if (!persist()) return;
  showToast('Операция удалена.');
  render();
}

/* ------------------------------------------------------ таблица операций */

function buildTxTable(s, range) {
  const list = s.transactions
    .map((tx, index) => ({ tx, index }))
    .filter(item => inRange(item.tx, range))
    .sort((a, b) => b.tx.date.localeCompare(a.tx.date) || (b.tx.createdAt || 0) - (a.tx.createdAt || 0) || b.index - a.index);

  const body = [];
  let currentDate = null;
  let groupCount = 0;
  const groups = [];
  for (const item of list) {
    if (item.tx.date !== currentDate) {
      currentDate = item.tx.date;
      groupCount = 0;
      groups.push({ date: currentDate, items: [] });
    }
    groups[groups.length - 1].items.push(item.tx);
  }

  for (const group of groups) {
    const th = h('th', { colspan: 4 },
      h('span', null, formatDateLong(group.date)),
      h('small', null, `${group.items.length} опер.`));
    body.push(h('tr', { class: 'lg-day-row' }, th));
    for (const tx of group.items) body.push(buildTxRow(s, tx));
  }

  const table = list.length ? h('div', { class: 'lg-table-wrap' },
    h('table', { class: 'lg-table' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Операция'),
        h('th', { scope: 'col' }, 'Счёт'),
        h('th', { scope: 'col', class: 'lg-col-amount' }, 'Сумма'),
        h('th', { scope: 'col', class: 'lg-col-actions' }, 'Действия'))),
      h('tbody', null, body))) : h('div', { class: 'lg-empty' },
    'Операций за выбранный период нет. Добавьте операцию в форме слева или измените период.');

  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Операции за период'),
      h('span', { class: 'lg-tag' }, `${list.length} шт.`)),
    table);
}

function buildTxRow(s, tx) {
  const src = tx.from ? accountById(s, tx.from) : null;
  const dst = tx.to ? accountById(s, tx.to) : null;
  const isIncome = tx.type === 'income';
  const isExpense = tx.type === 'expense';
  const isTransfer = tx.type === 'transfer';
  let titleText;
  let metaText;
  let dotColor;
  if (isIncome) {
    titleText = categoryName(s, tx.category);
    metaText = 'Доход';
    dotColor = '#62e5aa';
  } else if (isExpense) {
    titleText = categoryName(s, tx.category);
    metaText = 'Расход';
    dotColor = '#ff888d';
  } else {
    titleText = tx.savings ? 'Накопление' : 'Перевод';
    metaText = `${src ? src.name : 'Удалённый счёт'} → ${dst ? dst.name : 'Удалённый счёт'}`;
    dotColor = '#b06aff';
  }

  const title = h('div', { class: 'lg-op-title' },
    h('span', { class: 'lg-op-dot', style: { background: dotColor } }),
    h('span', null, titleText));
  const metaParts = [metaText];
  const srcCur = src ? src.currency : 'GEL';
  const dstCur = dst ? dst.currency : 'GEL';
  if (isIncome) metaParts.push(dst ? dst.name : 'Удалённый счёт');
  else if (isExpense) metaParts.push(src ? src.name : 'Удалённый счёт');
  const meta = h('div', { class: 'lg-op-meta' }, metaParts.join(' · '));
  const note = tx.note ? h('div', { class: 'lg-op-note' }, tx.note) : null;

  const accountText = isIncome
    ? (dst ? `${dst.name} · ${dst.currency}` : 'Удалённый счёт')
    : isExpense
      ? (src ? `${src.name} · ${src.currency}` : 'Удалённый счёт')
      : `${src ? src.name : '—'} → ${dst ? dst.name : '—'}`;

  const gel = txGel(tx);
  const amountBox = h('div', null);
  if (isIncome) {
    amountBox.appendChild(h('div', { class: 'lg-amount income' }, `+${formatMoney(tx.amount, srcCur)}`));
    if (srcCur !== 'GEL' && gel != null) amountBox.appendChild(h('div', { class: 'lg-amount-sub' }, `≈ ${formatGel(gel)} по курсу проведения`));
  } else if (isExpense) {
    amountBox.appendChild(h('div', { class: 'lg-amount expense' }, `−${formatMoney(tx.amount, srcCur)}`));
    if (srcCur !== 'GEL' && gel != null) amountBox.appendChild(h('div', { class: 'lg-amount-sub' }, `≈ ${formatGel(gel)} по курсу проведения`));
  } else {
    const received = tx.toAmount != null ? tx.toAmount : tx.amount;
    amountBox.appendChild(h('div', { class: 'lg-amount transfer' }, `−${formatMoney(tx.amount, srcCur)}`));
    const subParts = [];
    if (srcCur !== dstCur) subParts.push(`→ +${formatMoney(received, dstCur)}`);
    if (srcCur !== 'GEL' && gel != null) subParts.push(`≈ ${formatGel(gel)} по курсу проведения`);
    if (subParts.length) amountBox.appendChild(h('div', { class: 'lg-amount-sub' }, subParts.join(' · ')));
  }

  return h('tr', null,
    h('td', null, title, meta, note),
    h('td', null, accountText),
    h('td', { class: 'lg-col-amount' }, amountBox),
    h('td', { class: 'lg-col-actions' }, h('div', { class: 'lg-row-actions' },
      h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingTx = tx.id; rerender('.lg-tx-panel'); } }, 'Изменить'),
      h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteTransaction(s, tx.id) }, 'Удалить'))));
}

/* ------------------------------------------------------------- аналитика */

function trendBuckets(s, range) {
  const buckets = [];
  const map = new Map();
  let cursor = range.start;
  let guard = 0;
  while (cursor <= range.end && guard++ < 400) {
    const bucket = { date: cursor, income: 0, expense: 0 };
    buckets.push(bucket);
    map.set(cursor, bucket);
    cursor = addDays(cursor, 1);
  }
  for (const tx of s.transactions) {
    if (!inRange(tx, range) || (tx.type !== 'income' && tx.type !== 'expense')) continue;
    const bucket = map.get(tx.date);
    if (!bucket) continue;
    const gel = txGel(tx);
    if (gel == null) continue;
    bucket[tx.type] += gel;
  }
  return buckets;
}

function buildTrendSvg(s, buckets, period) {
  const W = 640, H = 258, left = 62, right = 18, top = 18, bottom = 38;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const n = buckets.length;
  let max = 0;
  for (const b of buckets) max = Math.max(max, b.income, b.expense);
  const empty = max === 0;
  const scaleMax = empty ? 100 : max;
  const xAt = (i) => n <= 1 ? left + plotW / 2 : left + (plotW * i) / (n - 1);
  const yAt = (v) => top + plotH * (1 - v / scaleMax);

  const root = svgEl('svg', {
    class: 'lg-chart-svg', viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': 'График доходов и расходов за выбранный период', preserveAspectRatio: 'xMidYMid meet',
  });
  root.appendChild(svgEl('title', { text: 'Тренд доходов и расходов' }));

  for (let i = 0; i <= 4; i += 1) {
    const value = scaleMax * (1 - i / 4);
    const y = top + (plotH * i) / 4;
    root.appendChild(svgEl('line', { class: 'lg-grid-line', x1: left, x2: W - right, y1: y, y2: y }));
    root.appendChild(svgEl('text', { class: 'lg-axis-text', x: left - 8, y: y + 4, 'text-anchor': 'end', text: shortDisplay(s, Math.round(value)) }));
  }

  const labelStep = n <= 7 ? 1 : Math.max(1, Math.ceil(n / 6));
  for (let i = 0; i < n; i += 1) {
    if (!(i === 0 || i === n - 1 || i % labelStep === 0)) continue;
    let label = formatDayShort(buckets[i].date);
    if (period === 'week') {
      const d = parseISO(buckets[i].date);
      label = d ? `${WEEKDAY_SHORT[d.getDay()]} ${formatDayShort(buckets[i].date)}` : label;
    }
    root.appendChild(svgEl('text', { class: 'lg-axis-text', x: xAt(i), y: H - 12, 'text-anchor': 'middle', text: label }));
  }

  if (empty) {
    root.appendChild(svgEl('text', { class: 'lg-empty-chart', x: left + plotW / 2, y: top + plotH / 2, 'text-anchor': 'middle', text: 'Нет доходов и расходов за период' }));
    return root;
  }

  const series = [
    { key: 'income', cls: 'lg-line-income', dot: 'lg-dot-income' },
    { key: 'expense', cls: 'lg-line-expense', dot: 'lg-dot-expense' },
  ];
  for (const item of series) {
    if (!buckets.some(b => b[item.key] > 0)) continue;
    const points = buckets.map((b, i) => `${xAt(i).toFixed(2)},${yAt(b[item.key]).toFixed(2)}`);
    root.appendChild(svgEl('polyline', { class: item.cls, points: points.join(' ') }));
    if (n <= 12) {
      buckets.forEach((b, i) => {
        if (!b[item.key]) return;
        const circle = svgEl('circle', { class: item.dot, cx: xAt(i).toFixed(2), cy: yAt(b[item.key]).toFixed(2), r: 3.6 });
        circle.appendChild(svgEl('title', { text: `${item.key === 'income' ? 'Доходы' : 'Расходы'} ${formatDayShort(b.date)}: ${formatDisplay(s, b[item.key])}` }));
        root.appendChild(circle);
      });
    }
  }
  return root;
}

function buildCharts(s, range, period) {
  const buckets = trendBuckets(s, range);
  let incomeSum = 0;
  let expenseSum = 0;
  for (const b of buckets) { incomeSum += b.income; expenseSum += b.expense; }

  const trendPanel = h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Тренд за период'),
      h('div', { class: 'lg-legend-inline' },
        h('span', null, h('span', { class: 'lg-legend-dot', style: { background: '#62e5aa' } }), 'Доходы'),
        h('span', null, h('span', { class: 'lg-legend-dot', style: { background: '#ff888d' } }), 'Расходы'))),
    h('div', { class: 'lg-chart-wrap' }, buildTrendSvg(s, buckets, period)),
    h('div', { class: 'lg-tags' },
      h('span', { class: 'lg-tag ok' }, `Доходы: ${formatDisplay(s, incomeSum)}`),
      h('span', { class: 'lg-tag warn' }, `Расходы: ${formatDisplay(s, expenseSum)}`),
      h('span', { class: 'lg-tag' }, `Сальдо: ${formatDisplay(s, incomeSum - expenseSum)}`)));

  // Донат по расходам (в GEL по зафиксированным курсам)
  const segments = expenseSegments(s, range);
  const expenseTotal = segments.reduce((sum, x) => sum + x.amount, 0);

  const C = 2 * Math.PI * 70;
  const donutSvg = svgEl('svg', {
    class: 'lg-donut-svg', viewBox: '0 0 220 220', role: 'img', 'aria-label': 'Структура расходов по категориям',
  });
  donutSvg.appendChild(svgEl('title', { text: 'Расходы по категориям за период' }));
  donutSvg.appendChild(svgEl('circle', { cx: 110, cy: 110, r: 70, fill: 'none', stroke: '#242333', 'stroke-width': 26 }));
  if (expenseTotal > 0) {
    let offset = 0;
    segments.forEach((segment, index) => {
      const len = (segment.amount / expenseTotal) * C;
      const color = PALETTE[index % PALETTE.length];
      const circle = svgEl('circle', {
        cx: 110, cy: 110, r: 70, fill: 'none', stroke: color, 'stroke-width': 26,
        'stroke-dasharray': `${len.toFixed(3)} ${Math.max(0, C - len).toFixed(3)}`,
        'stroke-dashoffset': (-offset).toFixed(3),
        transform: 'rotate(-90 110 110)',
      });
      circle.appendChild(svgEl('title', { text: `${segment.name}: ${formatDisplay(s, segment.amount)}` }));
      donutSvg.appendChild(circle);
      offset += len;
    });
  }
  donutSvg.appendChild(svgEl('text', { x: 110, y: 105, 'text-anchor': 'middle', class: 'lg-donut-caption', text: expenseTotal > 0 ? 'РАСХОДЫ' : 'НЕТ РАСХОДОВ' }));
  donutSvg.appendChild(svgEl('text', { x: 110, y: 127, 'text-anchor': 'middle', class: 'lg-donut-center', text: shortDisplay(s, expenseTotal) }));

  const legend = h('div', { class: 'lg-donut-legend' });
  if (!segments.length) legend.appendChild(h('p', { class: 'lg-empty', style: { padding: '8px 0' } }, 'Расходов за период нет.'));
  segments.forEach((segment, index) => {
    const percent = expenseTotal > 0 ? Math.round((segment.amount / expenseTotal) * 100) : 0;
    legend.appendChild(h('div', { class: 'lg-legend-row' },
      h('span', { class: 'lg-legend-dot', style: { background: PALETTE[index % PALETTE.length] } }),
      h('span', { class: 'lg-legend-name' }, segment.name),
      h('span', { class: 'lg-legend-amount' }, formatDisplay(s, segment.amount)),
      h('span', { class: 'lg-legend-pct' }, `${percent}%`)));
  });

  const donutPanel = h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Расходы по категориям'),
      h('span', { class: 'lg-tag' }, `донат · ${displayCode(s)}`)),
    h('div', { class: 'lg-donut-layout' }, donutSvg, legend));

  return h('div', { class: 'lg-charts' }, trendPanel, donutPanel);
}

/* ---------------------------------------------------------- блок периода */

function changeExamples(remove) {
  const raw = localStorage.getItem(STORAGE_KEY);
  const next = raw ? normalizeData(JSON.parse(raw)) : initialData();
  if (remove) {
    next.transactions = next.transactions.filter(tx => !isLedgerExample(tx));
  } else {
    const account = next.accounts.find(item => item.id === EXAMPLE_ACCOUNT_ID);
    if (account && (account.currency !== BASE || !account.excluded)) {
      showToast('Счёт примеров должен быть в GEL и исключён из капитала.', 'error');
      render();
      return;
    }
    if (!account) next.accounts.push({
      id: EXAMPLE_ACCOUNT_ID, name: 'Тестовые операции', currency: BASE,
      opening: 0, excluded: true, savings: false, createdAt: Date.now(),
    });
    next.transactions.push(...ledgerExamples(next));
  }
  store = next;
  if (!persist()) return;
  if (remove) {
    showToast('Тестовые операции удалены.');
  } else {
    ui.view = 'overview';
    ui.period = 'month';
    ui.anchor = '2026-11-01';
    showToast('Тестовые операции за октябрь и ноябрь добавлены.');
  }
  render();
}

function buildExampleControls(s) {
  const hasExamples = s.transactions.some(isLedgerExample);
  const canAdd = ledgerExamples(s).length > 0;
  const apply = (remove, prompt) => {
    if (!confirm(prompt)) return;
    try {
      changeExamples(remove);
    } catch {
      showToast('Не удалось прочитать текущие записи. Тестовые операции не изменены.', 'error');
      render();
    }
  };
  return h('div', { class: 'lg-filter-controls' },
    canAdd ? h('button', {
      type: 'button', class: 'lg-btn-ghost lg-btn-sm',
      onclick: () => apply(false, 'Добавить тестовые операции за октябрь и ноябрь 2026? Они появятся в отчётах и синхронизируются с твоим аккаунтом.'),
    }, 'Добавить тестовые операции за октябрь и ноябрь') : null,
    hasExamples ? h('button', {
      type: 'button', class: 'lg-btn-ghost lg-btn-sm',
      onclick: () => apply(true, 'Удалить добавленные тестовые операции за октябрь и ноябрь? Другие записи сохранятся.'),
    }, 'Удалить тестовые операции') : null,
  );
}

function buildPeriodPanel(s, range) {
  const periodButtons = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']];
  const seg = h('div', { class: 'lg-seg', role: 'group', 'aria-label': 'Период' },
    periodButtons.map(([value, label]) => h('button', {
      type: 'button', class: `lg-tab${ui.period === value ? ' is-active' : ''}`, 'aria-pressed': ui.period === value ? 'true' : 'false',
      onclick: () => { ui.period = value; render(); },
    }, label)));

  const dateJump = h('input', {
    type: 'date', class: 'lg-date-jump', value: ui.anchor, 'aria-label': 'Перейти к дате',
    onchange: (e) => {
      if (isValidISODate(e.target.value)) { ui.anchor = e.target.value; render(); }
      else e.target.value = ui.anchor;
    },
  });

  const pt = periodTotals(s, range);
  const count = s.transactions.filter(tx => inRange(tx, range)).length;
  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-filter-box' },
      h('div', { class: 'lg-filter-controls' },
        h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', 'aria-label': 'Предыдущий период', onclick: () => { ui.anchor = shiftAnchor(ui.anchor, ui.period, -1); render(); } }, '‹ Назад'),
        h('span', { class: 'lg-range-label' }, formatRangeLabel(range.start, range.end)),
        h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', 'aria-label': 'Следующий период', onclick: () => { ui.anchor = shiftAnchor(ui.anchor, ui.period, 1); render(); } }, 'Вперёд ›')),
      h('div', { class: 'lg-filter-controls' },
        seg,
        dateJump,
        h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.anchor = todayISO(); render(); } }, 'Сегодня'))),
    h('div', { class: 'lg-period-summary' },
      h('span', { class: 'lg-pill' }, `Операций: ${count}`),
      h('span', { class: 'lg-pill income' }, `Доходы за период: ${formatDisplay(s, pt.income)}`),
      h('span', { class: 'lg-pill expense' }, `Расходы за период: ${formatDisplay(s, pt.expense)}`),
      h('span', { class: 'lg-pill' }, `Сальдо: ${formatDisplay(s, pt.net)}`)),
  );
}

/* --------------------------------------------------------------- бюджеты */

function monthExpenseByCategory(s, month) {
  const map = {};
  for (const tx of s.transactions) {
    if (tx.type !== 'expense' || monthKey(tx.date) !== month) continue;
    const gel = txGel(tx);
    if (gel == null) continue;
    const key = tx.category || '__none';
    map[key] = (map[key] || 0) + gel;
  }
  return map;
}

function buildBudgetsPanel(s) {
  const month = monthKey(ui.anchor);
  const monthLabel = formatMonthLabel(ui.anchor);
  const budgets = s.budgets.filter(b => b.month === month);
  const spent = monthExpenseByCategory(s, month);
  const expenseCats = s.categories.filter(c => c.kind === 'expense');

  const edited = ui.editingBudget ? s.budgets.find(b => b.id === ui.editingBudget) : null;
  if (ui.editingBudget && (!edited || edited.month !== month)) { ui.editingBudget = null; }

  const monthNav = h('div', { class: 'lg-filter-box' },
    h('div', { class: 'lg-filter-controls' },
      h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', 'aria-label': 'Предыдущий месяц', onclick: () => { ui.anchor = shiftAnchor(ui.anchor, 'month', -1); render(); } }, '‹ Назад'),
      h('span', { class: 'lg-range-label' }, monthLabel),
      h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', 'aria-label': 'Следующий месяц', onclick: () => { ui.anchor = shiftAnchor(ui.anchor, 'month', 1); render(); } }, 'Вперёд ›'),
      h('input', {
        type: 'month', class: 'lg-date-jump', value: month, 'aria-label': 'Месяц бюджета',
        onchange: (e) => {
          if (/^\d{4}-\d{2}$/.test(e.target.value)) { ui.anchor = `${e.target.value}-01`; render(); }
        },
      }),
      h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.anchor = todayISO(); render(); } }, 'Текущий месяц')));

  const list = h('div', { class: 'lg-list' });
  if (!budgets.length) {
    list.appendChild(h('div', { class: 'lg-empty' }, `Бюджеты на ${monthLabel} не заданы. Укажите лимит для категории расходов.`));
  }
  let totalBudget = 0;
  let totalSpentBudgeted = 0;
  for (const budget of budgets) {
    const cat = categoryById(s, budget.categoryId);
    if (!cat) continue;
    const used = spent[budget.categoryId] || 0;
    totalBudget += budget.amount;
    totalSpentBudgeted += used;
    const percent = Math.round((used / budget.amount) * 100);
    const left = budget.amount - used;
    const leftPercent = Math.round((Math.max(0, left) / budget.amount) * 100);
    list.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, cat.name),
        h('div', { class: 'lg-row-sub' }, `Израсходовано ${formatDisplay(s, used)} из ${formatDisplay(s, budget.amount)} · ${percent}%`),
        h('div', { class: 'lg-budget-bars' },
          h('div', { class: 'lg-progress-row' },
            h('span', { class: 'lg-bar-label' }, 'Расход'),
            h('progress', { max: budget.amount, value: Math.min(used, budget.amount), 'aria-label': `Израсходовано: ${cat.name}` }),
            h('span', { class: 'lg-pct' }, `${percent}%`)),
          h('div', { class: 'lg-progress-row' },
            h('span', { class: 'lg-bar-label' }, 'Остаток'),
            h('progress', { max: budget.amount, value: Math.max(0, left), 'aria-label': `Осталось: ${cat.name}` }),
            h('span', { class: 'lg-pct' }, `${leftPercent}%`))),
        h('div', { class: 'lg-row-sub', style: { color: left >= 0 ? '#62e5aa' : '#ff888d' } },
          left >= 0 ? `Осталось ${formatDisplay(s, left)}` : `Перерасход ${formatDisplay(s, -left)}`)),
      h('div', { class: 'lg-row-side' },
        h('div', { class: 'lg-row-actions' },
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingBudget = budget.id; rerender('#lg-budgets'); } }, 'Изменить'),
          h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteBudget(s, budget.id) }, 'Удалить')))));
  }

  // Форма бюджета — за явным раскрытием
  const categorySelect = h('select', { 'aria-label': 'Категория бюджета' });
  if (edited && categoryById(s, edited.categoryId)) {
    const cat = categoryById(s, edited.categoryId);
    categorySelect.appendChild(h('option', { value: cat.id }, cat.name));
    categorySelect.value = cat.id;
    categorySelect.disabled = true;
  } else {
    if (!expenseCats.length) categorySelect.appendChild(h('option', { value: '' }, '— нет категорий расходов —'));
    for (const cat of expenseCats) categorySelect.appendChild(h('option', { value: cat.id }, cat.name));
    if (expenseCats.length) categorySelect.value = expenseCats[0].id;
  }
  const amountInput = h('input', {
    type: 'text', inputmode: 'decimal', placeholder: '0,00', required: true, autocomplete: 'off',
    value: edited ? minorToInput(edited.amount) : '', 'aria-label': 'Лимит бюджета на месяц',
  });
  const msg = h('output', { class: 'lg-msg', role: 'alert' });
  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    const amount = parseMoney(amountInput.value, false);
    if (amount == null || amount <= 0) { msg.textContent = 'Введите положительный лимит бюджета (до 2 знаков после запятой).'; return; }
    if (edited) {
      edited.amount = amount;
      ui.editingBudget = null;
      if (!persist()) return;
      showToast('Бюджет обновлён.');
      render();
      return;
    }
    const categoryId = categorySelect.value;
    const cat = categoryById(s, categoryId);
    if (!cat || cat.kind !== 'expense') { msg.textContent = 'Выберите категорию расходов.'; return; }
    const existing = s.budgets.find(b => b.month === month && b.categoryId === categoryId);
    if (existing) {
      existing.amount = amount;
      showToast(`Бюджет на ${cat.name} для ${monthLabel} обновлён.`);
    } else {
      s.budgets.push({ id: uid('bud'), month, categoryId, amount });
      showToast(`Бюджет на ${cat.name} для ${monthLabel} добавлен.`);
    }
    ui.editingBudget = null;
    if (!persist()) return;
    render();
  } },
    h('label', { class: 'lg-field' }, h('span', null, 'Категория расходов'), categorySelect),
    h('label', { class: 'lg-field' }, h('span', null, 'Лимит на месяц, ₾ (GEL)'), amountInput),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, edited ? 'Сохранить бюджет' : 'Установить бюджет'),
      edited ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingBudget = null; render(); } }, 'Отмена') : null),
    h('p', { class: 'lg-hint' }, 'Бюджет задаётся на месяц и категорию расходов в GEL — базовой валюте учёта. Если для категории бюджет уже есть, повторное сохранение обновит сумму. Переводы и накопления расходами не считаются.'),
    msg);

  const editor = h('details', { class: 'lg-form-card lg-details lg-budget-editor', open: Boolean(edited) },
    h('summary', null, edited ? `Изменить лимит: ${categoryName(s, edited.categoryId)}` : 'Настроить лимиты бюджетов'),
    h('h3', { class: 'lg-form-title', style: { marginTop: '4px' } }, edited ? 'Изменить бюджет' : `Бюджет на ${monthLabel}`),
    form);

  const dc = displayCode(s);
  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Бюджеты по категориям'),
      h('span', { class: 'lg-tag' }, `Месяц: ${monthLabel}`)),
    monthNav,
    h('div', { class: 'lg-budget-stats' },
      h('span', { class: 'lg-pill' }, `Бюджетов: ${budgets.length}`),
      h('span', { class: 'lg-pill' }, `Лимит: ${formatDisplay(s, totalBudget)}`),
      h('span', { class: 'lg-pill expense' }, `Израсходовано по бюджетам: ${formatDisplay(s, totalSpentBudgeted)}`),
      dc === BASE ? null : h('span', { class: 'lg-pill' }, `Показано в ${dc} · учёт в GEL`)),
    h('p', { class: 'lg-muted lg-small' }, 'Месяц бюджета переключается кнопками или полем месяца. Столбцы показывают расход и остаток по лимиту; переводы и накопления расходами не считаются.'),
    list,
    editor);
}
function deleteBudget(s, id) {
  s.budgets = s.budgets.filter(b => b.id !== id);
  if (ui.editingBudget === id) ui.editingBudget = null;
  if (!persist()) return;
  showToast('Бюджет удалён.');
  render();
}

/* --------------------------------------------------------- регулярные */

function recurringPosted(s, tplId, date) {
  const key = `${tplId}|${date}`;
  if (Object.prototype.hasOwnProperty.call(s.recurringPosts, key)) return true;
  return s.transactions.some(tx => tx.recurringId === tplId && tx.occurrenceDate === date);
}

function dueOccurrences(s) {
  const today = todayISO();
  const out = [];
  for (const tpl of s.recurring) {
    if (tpl.active === false || !isValidISODate(tpl.startDate)) continue;
    if (tpl.startDate > today) continue;
    let y = Number(tpl.startDate.slice(0, 4));
    let m = Number(tpl.startDate.slice(5, 7));
    const endY = Number(today.slice(0, 4));
    const endM = Number(today.slice(5, 7));
    let guard = 0;
    while ((y < endY || (y === endY && m <= endM)) && guard++ < 600) {
      const d = Math.min(Math.max(1, tpl.day || 1), daysInMonth(y, m));
      const date = `${y}-${pad2(m)}-${pad2(d)}`;
      if (date >= tpl.startDate && date <= today && !recurringPosted(s, tpl.id, date)) {
        out.push({ template: tpl, date, key: `${tpl.id}|${date}` });
      }
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.template.title.localeCompare(b.template.title, 'ru'));
  return out;
}

function nextOccurrence(tpl, today) {
  if (tpl.active === false || !isValidISODate(tpl.startDate)) return null;
  let y; let m;
  if (tpl.startDate > today) {
    y = Number(tpl.startDate.slice(0, 4)); m = Number(tpl.startDate.slice(5, 7));
  } else {
    y = Number(today.slice(0, 4)); m = Number(today.slice(5, 7));
  }
  for (let i = 0; i < 60; i += 1) {
    const d = Math.min(Math.max(1, tpl.day || 1), daysInMonth(y, m));
    const date = `${y}-${pad2(m)}-${pad2(d)}`;
    if (date >= tpl.startDate && date > today) return date;
    // если старт шаблона в будущем, первого числа месяца может быть меньше startDate — переходим к следующему
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return null;
}

function recurringDescription(s, tpl) {
  const typeLabel = tpl.type === 'income' ? 'Доход' : tpl.type === 'expense' ? 'Расход' : tpl.type === 'savings' ? 'Накопление' : 'Перевод';
  const acc = tpl.type === 'income' ? accountName(s, tpl.to) : accountName(s, tpl.from);
  let text = `${typeLabel} · ${acc}`;
  if (tpl.type === 'expense' || tpl.type === 'income') text += ` · ${categoryName(s, tpl.category)}`;
  if (tpl.type === 'transfer' || tpl.type === 'savings') text += ` → ${accountName(s, tpl.to)}`;
  const cur = tpl.type === 'income'
    ? (accountById(s, tpl.to) ? accountById(s, tpl.to).currency : 'GEL')
    : (accountById(s, tpl.from) ? accountById(s, tpl.from).currency : 'GEL');
  text += ` · ${formatMoney(tpl.amount, cur)}`;
  return text;
}

function buildRecurringForm(s) {
  let editing = ui.editingRecurring ? s.recurring.find(r => r.id === ui.editingRecurring) : null;
  if (ui.editingRecurring && !editing) ui.editingRecurring = null;

  const initial = editing ? {
    type: editing.type, accountId: editing.type === 'income' ? editing.to : editing.from,
    toId: editing.type === 'transfer' || editing.type === 'savings' ? editing.to : '',
    categoryId: editing.category || '', amount: minorToInput(editing.amount),
    toAmount: editing.toAmount != null ? minorToInput(editing.toAmount) : '', note: editing.note || '',
  } : {
    type: ui.recurringType || 'expense', accountId: s.accounts[0] ? s.accounts[0].id : '',
    toId: '', categoryId: '', amount: '', toAmount: '', note: '',
  };

  const core = buildOpCore(s, initial, null);
  const titleInput = h('input', { type: 'text', placeholder: 'Например, Аренда квартиры', maxlength: 60, required: true, value: editing ? editing.title : '', autocomplete: 'off' });
  const dayInput = h('input', { type: 'number', min: 1, max: 31, step: 1, required: true, value: editing ? String(editing.day) : String(Math.min(31, new Date().getDate())) });
  const startInput = h('input', { type: 'date', required: true, value: editing ? editing.startDate : todayISO() });
  const activeInput = h('input', { type: 'checkbox', checked: editing ? editing.active !== false : true });
  const msg = h('output', { class: 'lg-msg', role: 'alert' });

  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    const title = titleInput.value.trim();
    if (!title) { msg.textContent = 'Введите название шаблона.'; titleInput.focus(); return; }
    const day = Number(dayInput.value);
    if (!Number.isInteger(day) || day < 1 || day > 31) { msg.textContent = 'День месяца должен быть целым числом от 1 до 31.'; return; }
    if (!isValidISODate(startInput.value)) { msg.textContent = 'Укажите корректную дату начала.'; return; }
    const res = core.collect(title);
    if (!res.ok) { msg.textContent = res.error; return; }
    const v = res.value;
    const tpl = {
      id: editing ? editing.id : uid('rec'),
      title: title.slice(0, 60), type: v.uiType, amount: v.amount, day, startDate: startInput.value,
      note: v.note, active: activeInput.checked, createdAt: editing ? editing.createdAt : Date.now(),
    };
    if (v.from) tpl.from = v.from;
    if (v.to) tpl.to = v.to;
    if (v.category) tpl.category = v.category;
    if (v.toAmount != null) tpl.toAmount = v.toAmount;
    if (editing) {
      const index = s.recurring.findIndex(r => r.id === editing.id);
      if (index >= 0) s.recurring[index] = tpl; else s.recurring.push(tpl);
    } else {
      s.recurring.push(tpl);
    }
    ui.editingRecurring = null;
    ui.recurringType = v.uiType;
    if (!persist()) return;
    showToast(editing ? 'Шаблон обновлён.' : 'Регулярный шаблон создан. Проведение — только вручную.');
    render();
  } },
    h('label', { class: 'lg-field' }, h('span', null, 'Название'), titleInput),
    ...core.nodes,
    h('label', { class: 'lg-field' }, h('span', null, 'День месяца (1–31)'), dayInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Начало действия'), startInput),
    h('label', { class: 'lg-field lg-check' }, activeInput, h('span', null, 'Шаблон активен')),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, editing ? 'Сохранить шаблон' : 'Создать шаблон'),
      editing ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingRecurring = null; render(); } }, 'Отмена') : null),
    core.hint,
    h('p', { class: 'lg-hint' }, 'Если выбранный день больше числа дней в месяце, платёж назначается на последний день месяца. Автоматического списания нет: каждый наступивший платёж проводится отдельной кнопкой, повторное проведение одной и той же даты заблокировано.'),
    msg);

  return h('div', { class: 'lg-form-card' },
    h('h3', { class: 'lg-form-title' }, editing ? 'Изменить регулярный шаблон' : 'Новый регулярный шаблон'),
    form);
}

function postRecurring(s, tpl, date) {
  const key = `${tpl.id}|${date}`;
  if (Object.prototype.hasOwnProperty.call(s.recurringPosts, key) || s.transactions.some(tx => tx.recurringId === tpl.id && tx.occurrenceDate === date)) {
    showToast('Этот платёж за выбранную дату уже проведён — дубликат не создан.', 'error');
    render();
    return;
  }
  if (!isValidISODate(date)) { showToast('Некорректная дата проведения.', 'error'); return; }
  if (!Number.isSafeInteger(tpl.amount) || tpl.amount <= 0) { showToast('Некорректная сумма шаблона.', 'error'); return; }

  const type = tpl.type;
  const baseAcc = accountById(s, type === 'income' ? tpl.to : tpl.from);
  if (!baseAcc) { showToast('Счёт шаблона не найден. Отредактируйте шаблон.', 'error'); return; }
  const baseRate = currencyRate(s, baseAcc.currency);
  if (baseRate == null) { showToast(`Курс ${baseAcc.currency} к GEL не задан. Добавьте положительный курс в разделе «Валюты».`, 'error'); return; }

  let from = null; let to = null; let category = null; let toAmount = null; let rateTo = null;
  if (type === 'income' || type === 'expense') {
    const cat = categoryById(s, tpl.category);
    if (!cat || cat.kind !== type) { showToast('Категория шаблона не найдена. Отредактируйте шаблон.', 'error'); return; }
    category = cat.id;
    if (type === 'income') to = baseAcc.id; else from = baseAcc.id;
  } else {
    const dst = accountById(s, tpl.to);
    if (!dst) { showToast('Счёт зачисления шаблона не найден. Отредактируйте шаблон.', 'error'); return; }
    if (dst.id === baseAcc.id) { showToast('Счёт списания и зачисления должны различаться.', 'error'); return; }
    if (type === 'savings' && !dst.savings) { showToast('Накопительный счёт шаблона не отмечен как накопительный.', 'error'); return; }
    from = baseAcc.id; to = dst.id;
    if (baseAcc.currency === dst.currency) {
      toAmount = tpl.amount; rateTo = baseRate;
    } else {
      if (!Number.isSafeInteger(tpl.toAmount) || tpl.toAmount <= 0) { showToast('В шаблоне не указана сумма зачисления для другой валюты.', 'error'); return; }
      const r2 = currencyRate(s, dst.currency);
      if (r2 == null) { showToast(`Курс ${dst.currency} к GEL не задан. Добавьте положительный курс в разделе «Валюты».`, 'error'); return; }
      toAmount = tpl.toAmount; rateTo = r2;
    }
  }
  const gelAmount = roundGel(tpl.amount, baseRate);
  const toGelAmount = toAmount != null ? roundGel(toAmount, rateTo) : null;
  if (gelAmount == null || (toAmount != null && toGelAmount == null)) { showToast('Сумма слишком велика.', 'error'); return; }

  const tx = {
    id: uid('tx'), type: type === 'income' ? 'income' : (type === 'expense' ? 'expense' : 'transfer'),
    amount: tpl.amount, date, note: tpl.note || '', rate: baseRate, gelAmount,
    createdAt: Date.now(), recurringId: tpl.id, occurrenceDate: date,
  };
  if (from) tx.from = from;
  if (to) tx.to = to;
  if (category) tx.category = category;
  if (type === 'savings') tx.savings = true;
  if (type === 'transfer' || type === 'savings') {
    tx.toAmount = toAmount; tx.rateTo = rateTo; tx.toGelAmount = toGelAmount;
  }
  s.recurringPosts[key] = tx.id;
  s.transactions.push(tx);
  if (!persist()) return;
  showToast(`Проведено: ${tpl.title} за ${formatDateShort(date)}.`);
  render();
}

function buildRecurringPanel(s) {
  const due = dueOccurrences(s);
  const today = todayISO();
  const notPosted = due.map(item => {
    const tpl = item.template;
    return h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, tpl.title),
        h('div', { class: 'lg-row-sub' }, `${recurringDescription(s, tpl)} · дата ${formatDateShort(item.date)}`),
        item.date < today ? h('span', { class: 'lg-tag warn' }, 'просрочено') : h('span', { class: 'lg-tag ok' }, 'к проведению')),
      h('div', { class: 'lg-row-side' },
        h('button', { type: 'button', class: 'lg-btn-sm', onclick: () => postRecurring(s, tpl, item.date) }, 'Провести')));
  });

  const templates = h('div', { class: 'lg-list' });
  if (!s.recurring.length) templates.appendChild(h('div', { class: 'lg-empty' }, 'Регулярных шаблонов пока нет.'));
  for (const tpl of s.recurring) {
    const active = tpl.active !== false;
    const nextDate = active ? nextOccurrence(tpl, today) : null;
    const postedCount = Object.keys(s.recurringPosts).filter(k => k.startsWith(`${tpl.id}|`)).length;
    const subParts = [recurringDescription(s, tpl), `каждый месяц, ${tpl.day}-го числа`, `с ${formatDateShort(tpl.startDate)}`];
    const tags = h('div', { class: 'lg-tags' },
      active ? h('span', { class: 'lg-tag ok' }, 'Активен') : h('span', { class: 'lg-tag warn' }, 'Приостановлен'),
      postedCount ? h('span', { class: 'lg-tag' }, `Проведено: ${postedCount}`) : null,
      active && nextDate ? h('span', { class: 'lg-tag' }, `Следующее: ${formatDateShort(nextDate)}`) : null);
    templates.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, tpl.title),
        h('div', { class: 'lg-row-sub' }, subParts.join(' · ')),
        tags),
      h('div', { class: 'lg-row-side' },
        h('div', { class: 'lg-row-actions' },
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingRecurring = tpl.id; rerender('.lg-recurring-form'); } }, 'Изменить'),
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => toggleRecurring(s, tpl.id) }, active ? 'Приостановить' : 'Возобновить'),
          h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteRecurring(s, tpl.id) }, 'Удалить')))));
  }

  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Регулярные операции'),
      h('span', { class: `lg-tag${due.length ? ' warn' : ''}` }, due.length ? `К проведению: ${due.length}` : 'Нет платежей к проведению')),
    h('div', { class: 'lg-due-box' },
      h('h3', null, 'Наступившие платежи — проведение только вручную'),
      due.length ? due.map(item => notPosted[due.indexOf(item)]) : h('p', { class: 'lg-muted lg-small', style: { margin: 0 } }, 'На сегодня наступивших и непроведённых платежей нет.')),
    h('h3', { class: 'lg-subhead' }, 'Шаблоны'),
    templates,
    h('div', { class: 'lg-recurring-form' }, buildRecurringForm(s)));
}

function toggleRecurring(s, id) {
  const tpl = s.recurring.find(r => r.id === id);
  if (!tpl) return;
  tpl.active = tpl.active === false;
  if (!persist()) return;
  showToast(tpl.active ? 'Шаблон возобновлён.' : 'Шаблон приостановлен: наступившие платежи скрыты до возобновления.');
  render();
}

function deleteRecurring(s, id) {
  s.recurring = s.recurring.filter(r => r.id !== id);
  for (const key of Object.keys(s.recurringPosts)) {
    if (key.startsWith(`${id}|`)) delete s.recurringPosts[key];
  }
  if (ui.editingRecurring === id) ui.editingRecurring = null;
  if (!persist()) return;
  showToast('Шаблон удалён. Уже проведённые операции остались в журнале.');
  render();
}

/* ----------------------------------------------------- категории и правила */

function buildCategoriesPanel(s) {
  const editing = ui.editingCategory ? categoryById(s, ui.editingCategory) : null;
  if (ui.editingCategory && !editing) ui.editingCategory = null;

  const list = h('div', { class: 'lg-list' });
  if (!s.categories.length) list.appendChild(h('div', { class: 'lg-empty' }, 'Категорий пока нет. Добавьте категории доходов и расходов.'));
  for (const cat of s.categories) {
    list.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, cat.name),
        h('div', { class: 'lg-row-sub' }, cat.kind === 'income' ? 'Доход' : 'Расход')),
      h('div', { class: 'lg-row-side' },
        h('div', { class: 'lg-row-actions' },
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingCategory = cat.id; rerender('#lg-categories'); } }, 'Переименовать'),
          h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteCategory(s, cat.id) }, 'Удалить')))));
  }

  const nameInput = h('input', { type: 'text', placeholder: 'Название категории', maxlength: 40, required: true, value: editing ? editing.name : '', autocomplete: 'off' });
  const kindSelect = h('select', { 'aria-label': 'Тип категории' },
    h('option', { value: 'expense' }, 'Расход'),
    h('option', { value: 'income' }, 'Доход'));
  if (editing) { kindSelect.value = editing.kind; kindSelect.disabled = true; } else { kindSelect.value = 'expense'; }
  const msg = h('output', { class: 'lg-msg', role: 'alert' });
  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    const name = nameInput.value.trim();
    if (!name) { msg.textContent = 'Введите название категории.'; return; }
    const kind = editing ? editing.kind : kindSelect.value;
    if (kind !== 'expense' && kind !== 'income') { msg.textContent = 'Выберите тип категории.'; return; }
    if (s.categories.some(c => c.id !== (editing ? editing.id : '') && c.kind === kind && c.name.toLocaleLowerCase('ru-RU') === name.toLocaleLowerCase('ru-RU'))) {
      msg.textContent = 'Категория с таким названием и типом уже существует.'; return;
    }
    if (editing) {
      editing.name = name.slice(0, 40);
      ui.editingCategory = null;
      if (!persist()) return;
      showToast('Категория переименована.');
      render();
    } else {
      s.categories.push({ id: uid('cat'), name: name.slice(0, 40), kind });
      if (!persist()) return;
      ui.editingCategory = null;
      showToast('Категория добавлена.');
      render();
    }
  } },
    h('label', { class: 'lg-field' }, h('span', null, 'Название'), nameInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Тип'), kindSelect),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, editing ? 'Сохранить' : 'Добавить категорию'),
      editing ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingCategory = null; render(); } }, 'Отмена') : null),
    editing ? h('p', { class: 'lg-hint' }, 'Тип категории нельзя изменить, чтобы не нарушить уже существующие операции, бюджеты и правила.') : null,
    msg);

  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Категории'),
      h('span', { class: 'lg-tag' }, `${s.categories.length} шт.`)),
    h('p', { class: 'lg-muted lg-small' }, 'Категории можно переименовывать и добавлять. Удалить категорию, которая используется в операциях, бюджетах, шаблонах или правилах, нельзя.'),
    list,
    h('div', { class: 'lg-form-card' },
      h('h3', { class: 'lg-form-title' }, editing ? 'Переименовать категорию' : 'Новая категория'),
      form));
}

function deleteCategory(s, id) {
  const used = s.transactions.some(t => t.category === id)
    || s.budgets.some(b => b.categoryId === id)
    || s.recurring.some(t => t.category === id)
    || s.rules.some(r => r.categoryId === id);
  if (used) {
    showToast('Нельзя удалить категорию: она используется в операциях, бюджетах, шаблонах или правилах.', 'error');
    return;
  }
  s.categories = s.categories.filter(c => c.id !== id);
  if (ui.editingCategory === id) ui.editingCategory = null;
  if (!persist()) return;
  showToast('Категория удалена.');
  render();
}

function buildRulesPanel(s) {
  const editing = ui.editingRule ? s.rules.find(r => r.id === ui.editingRule) : null;
  if (ui.editingRule && !editing) ui.editingRule = null;

  const list = h('div', { class: 'lg-list' });
  if (!s.rules.length) list.appendChild(h('div', { class: 'lg-empty' }, 'Правил пока нет. Например: шаблон «кофе» → категория «Кафе и рестораны».'));
  s.rules.forEach((rule, index) => {
    list.appendChild(h('div', { class: 'lg-row' },
      h('div', { class: 'lg-row-main' },
        h('div', { class: 'lg-row-title' }, `«${rule.pattern}»`),
        h('div', { class: 'lg-row-sub' }, `→ ${categoryName(s, rule.categoryId)} · приоритет ${index + 1}`)),
      h('div', { class: 'lg-row-side' },
        h('div', { class: 'lg-row-actions' },
          h('button', { type: 'button', class: 'lg-btn-ghost lg-btn-sm', onclick: () => { ui.editingRule = rule.id; rerender('#lg-rules'); } }, 'Изменить'),
          h('button', { type: 'button', class: 'lg-btn-danger lg-btn-sm', onclick: () => deleteRule(s, rule.id) }, 'Удалить')))));
  });

  const patternInput = h('input', { type: 'text', placeholder: 'Например, кофе', maxlength: 60, required: true, value: editing ? editing.pattern : '', autocomplete: 'off' });
  const categorySelect = h('select', { 'aria-label': 'Категория правила' });
  for (const kind of ['expense', 'income']) {
    const cats = s.categories.filter(c => c.kind === kind);
    if (!cats.length) continue;
    const group = h('optgroup', { label: kind === 'expense' ? 'Расходы' : 'Доходы' });
    for (const cat of cats) group.appendChild(h('option', { value: cat.id }, cat.name));
    categorySelect.appendChild(group);
  }
  if (!categorySelect.options.length) categorySelect.appendChild(h('option', { value: '' }, '— нет категорий —'));
  if (editing && s.categories.some(c => c.id === editing.categoryId)) categorySelect.value = editing.categoryId;
  else categorySelect.value = categorySelect.options[0] ? categorySelect.options[0].value : '';

  const msg = h('output', { class: 'lg-msg', role: 'alert' });
  const form = h('form', { class: 'lg-form', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    msg.textContent = '';
    const pattern = patternInput.value.trim().slice(0, 60);
    if (!pattern) { msg.textContent = 'Введите текст или слово для правила.'; return; }
    const cat = categoryById(s, categorySelect.value);
    if (!cat || (cat.kind !== 'expense' && cat.kind !== 'income')) { msg.textContent = 'Выберите категорию дохода или расхода.'; return; }
    if (editing) {
      editing.pattern = pattern;
      editing.categoryId = cat.id;
      ui.editingRule = null;
      if (!persist()) return;
      showToast('Правило обновлено.');
      render();
    } else {
      s.rules.push({ id: uid('rule'), pattern, categoryId: cat.id });
      if (!persist()) return;
      ui.editingRule = null;
      showToast('Правило добавлено. В форме операции оставьте категорию пустой — правило подставит её по комментарию.');
      render();
    }
  } },
    h('label', { class: 'lg-field' }, h('span', null, 'Слово или фраза в комментарии'), patternInput),
    h('label', { class: 'lg-field' }, h('span', null, 'Категория'), categorySelect),
    h('div', { class: 'lg-actions' },
      h('button', { type: 'submit' }, editing ? 'Сохранить правило' : 'Добавить правило'),
      editing ? h('button', { type: 'button', class: 'lg-btn-ghost', onclick: () => { ui.editingRule = null; render(); } }, 'Отмена') : null),
    h('p', { class: 'lg-hint' }, 'Правила проверяются сверху вниз, поиск идёт без учёта регистра по комментарию (и названию шаблона). Срабатывает первое подходящее правило, подходящее по типу операции.'),
    msg);

  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Правила категоризации'),
      h('span', { class: 'lg-tag' }, `${s.rules.length} шт.`)),
    list,
    h('div', { class: 'lg-form-card' },
      h('h3', { class: 'lg-form-title' }, editing ? 'Изменить правило' : 'Новое правило'),
      form));
}

function deleteRule(s, id) {
  s.rules = s.rules.filter(r => r.id !== id);
  if (ui.editingRule === id) ui.editingRule = null;
  if (!persist()) return;
  showToast('Правило удалено.');
  render();
}

/* --------------------------------------------------------------- дашборд */

function buildCurrenciesPanel(s) {
  return h('article', { class: 'lg-panel' },
    h('div', { class: 'lg-panel-head' },
      h('h2', null, 'Валюты и курсы'),
      h('span', { class: 'lg-tag' }, `${s.currencies.length} валют`)),
    h('p', { class: 'lg-muted lg-small' }, 'Курсы задаются явно: сколько GEL дают за 1 единицу валюты. Положительное число обязательно. У проведённых операций курс замораживается, поэтому изменение курса не переписывает историю; текущая оценка счетов использует актуальный курс.'),
    buildCurrencyManager(s));
}

function buildOverview(s) {
  const t = computeTotals(s);
  const range = rangeFor(ui.anchor, ui.period);
  const unvalued = s.accounts.filter(a => !a.excluded && currencyRate(s, a.currency) == null).length;
  const dc = displayCode(s);
  const rate = currencyRate(s, dc);

  const stats = h('div', { class: 'lg-stats lg-section', id: 'lg-overview' },
    h('div', { class: 'card lg-card-total' },
      h('span', { class: 'lg-stat-label' }, 'Капитал'),
      h('b', null, formatDisplay(s, t.total)),
      h('span', { class: 'lg-card-note' }, unvalued
        ? `Не оценено счетов без курса: ${unvalued}. Сумма не включает их.`
        : (dc === BASE
          ? 'Чистый капитал: счета без отметки «вне капитала», в GEL по текущим курсам'
          : `Чистый капитал в ${dc} по курсу ${formatRate(rate)} GEL; учёт в GEL`))),
    h('div', { class: 'card income' },
      h('span', { class: 'lg-stat-label' }, 'Доходы за всё время'),
      h('b', null, formatDisplay(s, t.income)),
      h('span', { class: 'lg-card-note' }, dc === BASE ? 'По зафиксированным курсам проведения' : `GEL по курсам проведения, показано в ${dc}`)),
    h('div', { class: 'card expense' },
      h('span', { class: 'lg-stat-label' }, 'Расходы за всё время'),
      h('b', null, formatDisplay(s, t.expense)),
      h('span', { class: 'lg-card-note' }, dc === BASE ? 'Без переводов и накоплений' : `GEL без переводов и накоплений, показано в ${dc}`)));

  return h('div', null,
    stats,
    h('div', { class: 'lg-section', id: 'lg-analytics' },
      buildPeriodPanel(s, range),
      buildCharts(s, range, ui.period)),
    h('div', { class: 'lg-section', id: 'lg-operations' },
      h('div', { class: 'lg-ops-grid' },
        buildTxForm(s),
        buildTxTable(s, range))));
}

function buildBudgetsView(s) {
  return h('div', { class: 'lg-section', id: 'lg-budgets' }, buildBudgetsPanel(s));
}

function buildManageView(s) {
  return h('div', { class: 'lg-section', id: 'lg-manage' },
    h('article', { class: 'lg-panel' },
      h('h2', null, 'Управление'),
      h('p', { class: 'lg-muted lg-small', style: { margin: '8px 0 0' } }, 'Счета, валюты и валюта отображения, регулярные операции, категории и правила категоризации.')),
    h('div', { class: 'lg-section', id: 'lg-accounts' }, buildAccountsPanel(s)),
    h('div', { class: 'lg-section', id: 'lg-currencies' }, buildCurrenciesPanel(s)),
    h('div', { class: 'lg-section', id: 'lg-recurring' }, buildRecurringPanel(s)),
    h('div', { class: 'lg-section', id: 'lg-categories' }, buildCategoriesPanel(s)),
    h('div', { class: 'lg-section', id: 'lg-rules' }, buildRulesPanel(s)));
}
/* ------------------------------------------------------------------ стили */

const CSS = `
.lg-app{--lg-line:#292836;--lg-line2:#363547;--lg-panel:#11111b;--lg-muted:#aca9bf;--lg-purple:#b06aff;--lg-green:#62e5aa;--lg-red:#ff888d;color:#f5f4fc;padding-bottom:70px}
.lg-app *,.lg-app *::before,.lg-app *::after{box-sizing:border-box}
.lg-app [hidden]{display:none !important}
.lg-app button{width:auto;padding:10px 14px;border:1px solid transparent;border-radius:9px;background:linear-gradient(120deg,#9943ed,#7025ce);color:#fff;font:inherit;font-weight:600;line-height:1.25;cursor:pointer}
.lg-app button:hover{filter:brightness(1.16)}
.lg-app button:focus-visible,.lg-app input:focus-visible,.lg-app select:focus-visible{outline:2px solid #cf9cff;outline-offset:2px}
.lg-app .lg-btn-ghost{background:#191925;border-color:#3b3852;color:#e9e7f7}
.lg-app .lg-btn-ghost:hover{filter:none;border-color:#5a5578;background:#201f2e}
.lg-app .lg-btn-danger{background:#2a1720;border-color:#5e2b38;color:#ff9aa0}
.lg-app .lg-btn-danger:hover{filter:none;background:#361b26;border-color:#813b4d}
.lg-app .lg-btn-sm{padding:6px 10px;font-size:12.5px;border-radius:8px}
.lg-app input,.lg-app select{width:100%;min-width:0;padding:10px 11px;background:#191925;border:1px solid #363547;border-radius:9px;color:#f5f4fc;font:inherit;color-scheme:dark}
.lg-app input::placeholder{color:#77738f}
.lg-app input[type=checkbox]{width:18px;height:18px;padding:0;flex:0 0 auto;accent-color:#a45cff}
.lg-app input:disabled,.lg-app select:disabled{opacity:.55;cursor:not-allowed}
.lg-app .lg-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;padding:22px 0 14px;border-bottom:1px solid #272632}
.lg-app .lg-head h1{margin:0;font-size:clamp(28px,4vw,38px);line-height:1.1}
.lg-app .lg-head p{margin:6px 0 0;color:var(--lg-muted);font-size:13.5px;line-height:1.4}
.lg-app .lg-nav{position:sticky;top:0;z-index:30;display:flex;gap:4px;overflow-x:auto;padding:8px 0;margin-bottom:16px;background:linear-gradient(#090910 72%,rgba(9,9,16,.84));backdrop-filter:blur(10px);scrollbar-width:thin}
.lg-app .lg-tab{background:transparent;border:1px solid transparent;color:#bdb9d6;padding:8px 11px;font-weight:500;font-size:13.5px;white-space:nowrap}
.lg-app .lg-tab:hover{background:#1a1928;color:#fff;filter:none}
.lg-app .lg-seg{display:inline-flex;background:#191925;border:1px solid #343247;border-radius:10px;padding:3px;gap:2px}
.lg-app .lg-seg .lg-tab{padding:7px 12px;border-radius:7px;font-size:13px}
.lg-app .lg-seg .lg-tab.is-active{background:linear-gradient(120deg,#9943ed,#7025ce);color:#fff}
.lg-app .lg-section{margin-bottom:18px;scroll-margin-top:70px;min-width:0}
.lg-app .lg-panel,.lg-app article.lg-panel{padding:20px;background:var(--lg-panel);border:1px solid var(--lg-line);border-radius:16px;margin:0;min-width:0}
.lg-app .lg-panel h2{margin:0;font-size:18px;line-height:1.25}
.lg-app .lg-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.lg-app .lg-muted{color:var(--lg-muted)}
.lg-app .lg-small{font-size:12.5px;line-height:1.45;margin:0 0 12px}
.lg-app .lg-feature-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.lg-app .lg-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;background:#1c1b29;border:1px solid #343247;color:#c8c4dd;font-size:12px;white-space:nowrap}
.lg-app .lg-onboard{display:grid;gap:16px;max-width:780px;margin:16px auto 0}
.lg-app .lg-welcome{background:linear-gradient(135deg,#1c1330,#11111b 62%);border-color:#3b2a5a}
.lg-app .lg-welcome h2{font-size:24px;margin-bottom:10px}
.lg-app .lg-details summary{cursor:pointer;color:#d7c7f7;font-weight:600;padding:2px 0}
.lg-app .lg-details[open] summary{margin-bottom:12px}
.lg-app .lg-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:18px}
.lg-app .lg-stats .card,.lg-app .lg-stats .card:first-child{grid-column:auto;padding:20px;border-radius:16px;border:1px solid #2e2a45;background:linear-gradient(115deg,color-mix(in srgb,currentColor 15%,#10101a),#11111a);color:#cb9fff;min-width:0;margin:0}
.lg-app .lg-stats .card.income{color:#62e5aa}
.lg-app .lg-stats .card.expense{color:#ff888d}
.lg-app .lg-stats .lg-stat-label{display:block;font-size:13px;opacity:.9;color:inherit}
.lg-app .lg-stats .card b{display:block;font-size:clamp(21px,3vw,33px);margin-top:8px;color:inherit;line-height:1.15;overflow-wrap:anywhere}
.lg-app .lg-card-note{display:block;margin-top:7px;font-size:12px;line-height:1.4;color:#aca9bf}
.lg-app .lg-filter-box{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.lg-app .lg-filter-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.lg-app .lg-range-label{font-weight:600;font-size:14px;min-width:min(100%,180px)}
.lg-app .lg-date-jump{width:auto !important;min-width:142px;padding:8px 10px}
.lg-app .lg-period-summary{display:flex;flex-wrap:wrap;gap:8px}
.lg-app .lg-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;background:#191925;border:1px solid #343247;color:#d0cce6;font-size:12.5px;line-height:1.3}
.lg-app .lg-pill.income{color:#62e5aa;border-color:#24523e}
.lg-app .lg-pill.expense{color:#ff9aa0;border-color:#5a2d39}
.lg-app .lg-tag{font-size:11px;padding:2px 7px;border-radius:999px;background:#1d1c2b;border:1px solid #343247;color:#c5c1dc;white-space:nowrap}
.lg-app .lg-tag.warn{color:#ffd36e;border-color:#544425;background:#241f14}
.lg-app .lg-tag.ok{color:#62e5aa;border-color:#24523e;background:#12211b}
.lg-app .lg-tags{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.lg-app .lg-charts{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:16px}
.lg-app .lg-charts .lg-panel{margin-bottom:0}
.lg-app .lg-chart-wrap{width:100%;overflow:hidden}
.lg-app .lg-chart-svg{display:block;width:100%;height:auto;font-family:inherit;margin-bottom:10px}
.lg-app .lg-grid-line{stroke:#29283b;stroke-width:1}
.lg-app .lg-axis-text{fill:#8f8ba6;font-size:11px}
.lg-app .lg-line-income{fill:none;stroke:#62e5aa;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.lg-app .lg-line-expense{fill:none;stroke:#ff888d;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.lg-app .lg-dot-income{fill:#62e5aa}
.lg-app .lg-dot-expense{fill:#ff888d}
.lg-app .lg-empty-chart{fill:#8f8ba6;font-size:13px}
.lg-app .lg-legend-inline{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:#bdb9d6}
.lg-app .lg-legend-dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;flex:0 0 auto}
.lg-app .lg-donut-layout{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.lg-app .lg-donut-svg{width:190px;max-width:100%;height:auto;flex:0 0 auto}
.lg-app .lg-donut-center{fill:#f5f4fc;font-weight:700;font-size:15px}
.lg-app .lg-donut-caption{fill:#aca9bf;font-size:10px;letter-spacing:.04em}
.lg-app .lg-donut-legend{flex:1 1 180px;min-width:0;display:grid;gap:8px;max-height:230px;overflow:auto;padding-right:4px}
.lg-app .lg-legend-row{display:flex;align-items:center;gap:8px;font-size:13px;min-width:0}
.lg-app .lg-legend-name{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.lg-app .lg-legend-amount{white-space:nowrap;color:#dedbf0;font-variant-numeric:tabular-nums}
.lg-app .lg-legend-pct{width:42px;text-align:right;color:#aca9bf;font-size:12px}
.lg-app .lg-ops-grid{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.4fr);gap:16px;align-items:start}
.lg-app .lg-ops-grid .lg-panel{margin-bottom:0}
.lg-app form.lg-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-items:end;margin:0}
.lg-app .lg-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.lg-app .lg-field>span,.lg-app .lg-field>label{font-size:12.5px;color:#b9b5d0;line-height:1.3}
.lg-app .lg-field.lg-check{flex-direction:row;align-items:center;justify-content:flex-start;gap:8px;padding:10px 0 4px}
.lg-app .lg-field.lg-check>span{font-size:13px;color:#d7d4e8;line-height:1.35}
.lg-app .lg-actions{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.lg-app .lg-msg{margin:0;grid-column:1/-1;min-height:0;color:#ff9999;font-size:13px;line-height:1.4;white-space:pre-wrap}
.lg-app .lg-msg:empty{display:none}
.lg-app .lg-hint{grid-column:1/-1;margin:0;font-size:12.5px;line-height:1.45;color:#a9a5c2;background:#151522;border:1px solid #29283a;border-radius:9px;padding:9px 11px}
.lg-app .lg-hint.lg-error-text{color:#ff9ea3;border-color:#4d2934;background:#1e141b}
.lg-app .lg-form-card{background:#0d0d16;border:1px solid #262536;border-radius:12px;padding:14px;margin-top:14px}
.lg-app .lg-form-title{font-size:15px;font-weight:600;margin:0 0 12px}
.lg-app .lg-subhead{font-size:12.5px;text-transform:uppercase;letter-spacing:.05em;color:#9894b0;margin:14px 0 6px;font-weight:600}
.lg-app .lg-list{display:grid;gap:0;margin:0}
.lg-app .lg-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #242332;min-width:0}
.lg-app .lg-row:last-child{border-bottom:0;padding-bottom:0}
.lg-app .lg-row-main{min-width:0;flex:1 1 auto;display:grid;gap:4px}
.lg-app .lg-row-title{font-weight:600;overflow-wrap:anywhere;line-height:1.35}
.lg-app .lg-row-sub{font-size:12.5px;color:#aaa6c2;overflow-wrap:anywhere;line-height:1.4}
.lg-app .lg-row-side{display:flex;flex-direction:column;align-items:flex-end;gap:7px;flex:0 0 auto;max-width:100%}
.lg-app .lg-row-actions{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}
.lg-app .lg-amount{font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.lg-app .lg-amount.income{color:#62e5aa}
.lg-app .lg-amount.expense{color:#ff888d}
.lg-app .lg-amount.transfer{color:#d7c8fa}
.lg-app .lg-amount-sub{font-size:12px;color:#aca9bf;white-space:nowrap;margin-top:2px}
.lg-app .lg-table-wrap{width:100%;overflow-x:auto;border:1px solid #262536;border-radius:12px}
.lg-app .lg-table{width:100%;min-width:680px;border-collapse:collapse;font-size:13.5px}
.lg-app .lg-table th,.lg-app .lg-table td{padding:11px 12px;text-align:left;border-bottom:1px solid #242332;vertical-align:top}
.lg-app .lg-table thead th{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:#9894b0;font-weight:600;background:#151522}
.lg-app .lg-table th.lg-col-amount,.lg-app .lg-table td.lg-col-amount{text-align:right}
.lg-app .lg-table th.lg-col-actions,.lg-app .lg-table td.lg-col-actions{text-align:right;white-space:nowrap}
.lg-app .lg-table tbody tr:last-child td{border-bottom:0}
.lg-app .lg-day-row th{background:#141321;color:#d7c8fa;font-size:12.5px;font-weight:600;padding:10px 12px;border-bottom:1px solid #2a283d;text-transform:none;letter-spacing:0}
.lg-app .lg-day-row small{color:#918da8;font-weight:400;margin-left:8px}
.lg-app .lg-op-title{display:flex;align-items:center;gap:7px;font-weight:600;overflow-wrap:anywhere}
.lg-app .lg-op-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.lg-app .lg-op-meta{font-size:12px;color:#aaa6c2;margin-top:3px;overflow-wrap:anywhere;line-height:1.4}
.lg-app .lg-op-note{font-size:12px;color:#c8c4dc;margin-top:3px;overflow-wrap:anywhere;line-height:1.4}
.lg-app .lg-empty{padding:24px 12px;text-align:center;color:#9d99b4;font-size:13.5px;line-height:1.5}
.lg-app progress{flex:1 1 auto;width:100%;accent-color:#af70fa;height:9px}
.lg-app .lg-progress-row{display:flex;align-items:center;gap:10px;margin:3px 0}
.lg-app .lg-pct{font-size:12px;color:#bdb9d6;min-width:38px;text-align:right}
.lg-app .lg-budget-stats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.lg-app .lg-budget-bars{display:grid;gap:2px;margin:4px 0}
.lg-app .lg-bar-label{font-size:12px;color:#aca9bf;min-width:68px}
.lg-app .lg-budget-editor>summary{cursor:pointer;color:#d7c7f7;font-weight:600;padding:2px 0}
.lg-app .lg-budget-editor[open]>summary{margin-bottom:4px}
.lg-app .lg-due-box{background:#171225;border:1px solid #3d2d5a;border-radius:12px;padding:14px;margin-bottom:6px}
.lg-app .lg-due-box h3{margin:0 0 8px;font-size:14px;color:#d9c6ff;line-height:1.35}
.lg-app .lg-recurring-form{margin-top:0}
.lg-app .lg-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100;max-width:min(560px,92vw);padding:11px 16px;border-radius:12px;background:#221a35;border:1px solid #4b3675;color:#f5f4fc;font-size:13.5px;line-height:1.4;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.lg-app .lg-toast.error{background:#2a1720;border-color:#6a2f3c;color:#ffd7da}
.lg-app .lg-toast.ok{background:#15251f;border-color:#265742;color:#cffff0}
@media(max-width:1040px){
  .lg-app .lg-charts{grid-template-columns:1fr}
  .lg-app .lg-ops-grid{grid-template-columns:1fr}
}
@media(max-width:760px){
  .lg-app .lg-stats{grid-template-columns:1fr}
  .lg-app .lg-stats .card,.lg-app .lg-stats .card:first-child{grid-column:auto}
  .lg-app .lg-head{padding-top:14px}
  .lg-app .lg-panel,.lg-app article.lg-panel{padding:15px}
  .lg-app .lg-row{flex-wrap:wrap}
  .lg-app .lg-row-side{align-items:flex-start;width:100%;flex-direction:row;flex-wrap:wrap;justify-content:space-between}
  .lg-app .lg-row-actions{justify-content:flex-start}
  .lg-app form.lg-form{grid-template-columns:1fr}
  .lg-app .lg-filter-controls{width:100%}
  .lg-app .lg-filter-controls .lg-range-label{flex:1 1 auto}
  .lg-app .lg-date-jump{width:100% !important}
  .lg-app .lg-nav{margin-left:-4px;margin-right:-4px}
  .lg-app .lg-donut-svg{width:150px;margin:0 auto}
  .lg-app .lg-donut-layout{gap:12px}
}
@media(prefers-reduced-motion:reduce){.lg-app *{scroll-behavior:auto !important}}
`;
