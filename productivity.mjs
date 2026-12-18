import {localRecords} from './local-records.mjs';
import {icon} from './icons.mjs?v=desktop1'
/* LiveOS · Productivity — standalone vanilla ES module.
 * Storage namespace: liveos.life.v1
 * Public API: mount(root, section, finance?)
 */

const KEY = 'liveos.life.v1';
const SECTIONS = ['overview', 'habits', 'tasks', 'time', 'goals', 'skills'];
const SECTION_META = {
  overview: { icon: '📊', title: 'Обзор', lead: 'Ежедневные действия, недельная динамика, опыт и достижения.' },
  habits: { icon: '🔁', title: 'Привычки', lead: 'Расписание по дням недели, счётчики, история и серии выполнения.' },
  tasks: { icon: '✅', title: 'Задачи', lead: 'Проекты, сроки, приоритеты и повторяющиеся задачи.' },
  time: { icon: '⏱️', title: 'Время', lead: 'Учёт времени, ручные записи и таймер фокуса.' },
  goals: { icon: '🎯', title: 'Цели', lead: 'Прогресс, дедлайны и этапы на пути к результату.' },
  skills: { icon: '🧠', title: 'Навыки', lead: 'Практика навыков и связь с целями и задачами.' },
};
const WEEKDAYS = [
  { n: 1, short: 'Пн', long: 'Понедельник' },
  { n: 2, short: 'Вт', long: 'Вторник' },
  { n: 3, short: 'Ср', long: 'Среда' },
  { n: 4, short: 'Чт', long: 'Четверг' },
  { n: 5, short: 'Пт', long: 'Пятница' },
  { n: 6, short: 'Сб', long: 'Суббота' },
  { n: 7, short: 'Вс', long: 'Воскресенье' },
];
const PRIO = {
  low: { label: 'Низкий', rank: 1 },
  normal: { label: 'Средний', rank: 2 },
  high: { label: 'Высокий', rank: 3 },
};
const REPEAT = { none: 'Не повторять', daily: 'Ежедневно', weekly: 'Еженедельно', monthly: 'Ежемесячно' };
const LEVEL_TITLES = ['Первый шаг', 'В ритме', 'Собранный', 'Продуктивный', 'Мастер фокуса', 'Легенда LiveOS'];
const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const FMT_DM = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const FMT_DMY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const FMT_FULL = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
const FMT_MONEY = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'GEL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FMT_NUM = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const controllers = new WeakMap();

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

const pad2 = n => String(n).padStart(2, '0');
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);
const line = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const uid = (prefix = 'id') => {
  let id = '';
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') id = globalThis.crypto.randomUUID();
  } catch {
    /* randomUUID may be blocked in insecure contexts */
  }
  if (!id) id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${id}`;
};
const normId = (v, prefix) => (typeof v === 'string' && ID_RE.test(v) ? v : uid(prefix));

function ymd(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return ymd(new Date());
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const todayStr = () => ymd(new Date());

function parseYmd(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}
const validYmd = value => parseYmd(value) !== null;

function addDays(value, amount) {
  const d = parseYmd(value);
  if (!d) return value;
  d.setDate(d.getDate() + amount);
  return ymd(d);
}
function addMonths(value, amount) {
  const d = parseYmd(value);
  if (!d) return value;
  const first = new Date(d.getFullYear(), d.getMonth() + amount, 1);
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return ymd(new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), dim)));
}
function dayNumber(value) {
  const d = parseYmd(value);
  return d ? Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) : NaN;
}
const daysBetween = (from, to) => Math.round(dayNumber(to) - dayNumber(from));

function weekDates(today) {
  const d = parseYmd(today) || new Date();
  const offset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
  return Array.from({ length: 7 }, (_, i) => ymd(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
}
function weekdayIndex(date) {
  const d = parseYmd(date);
  if (!d) return null;
  return d.getDay() === 0 ? 7 : d.getDay();
}
function dateLabel(value, withYear = false) {
  const d = parseYmd(value);
  if (!d) return '';
  return (withYear || d.getFullYear() !== new Date().getFullYear() ? FMT_DMY : FMT_DM).format(d);
}
function dateLong() {
  const text = FMT_FULL.format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function hmOfDate(d) {
  return Number.isNaN(d.getTime()) ? '—' : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function timeHM(iso) {
  const d = new Date(iso);
  return hmOfDate(d);
}
function currentTimeHM() {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function localDateFromIso(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : ymd(d);
}
function localDateTimeParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: todayStr(), time: currentTimeHM() };
  return { date: ymd(d), time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` };
}
function isoOrNull(value) {
  if (typeof value !== 'string' || !value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function fmtNum(value) {
  const n = Number(value);
  return FMT_NUM.format(Number.isFinite(n) ? n : 0);
}
function fmtMinutes(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m === 0) return '0 мин';
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${rest} мин`;
  if (!rest) return `${h} ч`;
  return `${h} ч ${rest} мин`;
}
function fmtDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s === 0) return '0 мин';
  if (s < 60) return 'меньше минуты';
  return fmtMinutes(Math.floor(s / 60));
}
function fmtClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}
const FMT_MONEY_CACHE = new Map();
function moneyFormatter(currency) {
  const code = typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) ? currency : 'GEL';
  if (code === 'GEL') return FMT_MONEY;
  let fmt = FMT_MONEY_CACHE.get(code);
  if (!fmt) {
    fmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    FMT_MONEY_CACHE.set(code, fmt);
  }
  return fmt;
}
function fmtMoney(tetri, currency = 'GEL') {
  return moneyFormatter(currency).format(Number(tetri) / 100);
}
function plural(n, one, few, many) {
  const abs = Math.abs(Math.trunc(Number(n) || 0));
  const n100 = abs % 100;
  const n10 = abs % 10;
  if (n100 >= 11 && n100 <= 19) return many;
  if (n10 === 1) return one;
  if (n10 >= 2 && n10 <= 4) return few;
  return many;
}
function optionList(entries, selected) {
  return entries.map(([value, label]) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`).join('');
}
function clampInt(value, min, max, fallback = min) {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
function normalizePositive(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1e12) : fallback;
}
function normalizeNonNegative(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 1e12) : fallback;
}

/* ------------------------------------------------------------------ */
/* State: storage and normalization                                    */
/* ------------------------------------------------------------------ */

function blankState() {
  return { version: 1, habits: [], tasks: [], timeEntries: [], timer: null, goals: [], skills: [] };
}
function normalizeHabit(x) {
  let schedule = Array.isArray(x.schedule)
    ? [...new Set(x.schedule.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b)
    : [];
  if (!schedule.length) schedule = [1, 2, 3, 4, 5, 6, 7];
  const target = clampInt(x.target, 1, 999, 1);
  const history = {};
  if (x.history && typeof x.history === 'object' && !Array.isArray(x.history)) {
    for (const [date, count] of Object.entries(x.history)) {
      if (!validYmd(date)) continue;
      const n = clampInt(count, 0, target, 0);
      if (n > 0) history[date] = n;
    }
  }
  return {
    id: normId(x.id, 'h'),
    name: line(x.name, 80) || 'Привычка',
    schedule,
    target,
    history,
    createdAt: validYmd(x.createdAt) ? x.createdAt : ymd(),
  };
}
function normalizeTask(x) {
  const done = !!x.done;
  return {
    id: normId(x.id, 't'),
    title: line(x.title, 120) || 'Задача',
    project: line(x.project, 60),
    due: validYmd(x.due) ? x.due : '',
    priority: PRIO[x.priority] ? x.priority : 'normal',
    repeat: REPEAT[x.repeat] ? x.repeat : 'none',
    ...(typeof x.nextTaskId === 'string' && ID_RE.test(x.nextTaskId) ? { nextTaskId: x.nextTaskId } : {}),
    done,
    completedAt: done ? isoOrNull(x.completedAt) : null,
    createdAt: isoOrNull(x.createdAt) || new Date().toISOString(),
  };
}
function normalizeTimeEntry(x) {
  return {
    id: normId(x.id, 'e'),
    description: line(x.description, 120) || 'Работа',
    taskId: typeof x.taskId === 'string' && x.taskId ? x.taskId : null,
    startedAt: isoOrNull(x.startedAt) || new Date().toISOString(),
    seconds: clampInt(x.seconds, 1, 86400 * 30, 60),
  };
}
function normalizeTimer(x) {
  if (!x || typeof x !== 'object') return null;
  const startedAt = isoOrNull(x.startedAt);
  if (!startedAt) return null;
  return {
    startedAt,
    description: line(x.description, 120) || 'Фокус-сессия',
    taskId: typeof x.taskId === 'string' && x.taskId ? x.taskId : null,
  };
}
function normalizeGoal(x) {
  const target = normalizePositive(x.target, 100);
  const current = Math.min(target, normalizeNonNegative(x.current, 0));
  const milestones = Array.isArray(x.milestones)
    ? x.milestones.filter(m => m && typeof m === 'object').map(m => ({
        id: normId(m.id, 'm'),
        title: line(m.title, 100) || 'Этап',
        done: !!m.done,
      }))
    : [];
  return {
    id: normId(x.id, 'g'),
    title: line(x.title, 100) || 'Цель',
    description: line(x.description, 300),
    target,
    current,
    unit: line(x.unit, 20) || '%',
    deadline: validYmd(x.deadline) ? x.deadline : '',
    milestones,
    createdAt: validYmd(x.createdAt) ? x.createdAt : ymd(),
  };
}
function normalizeSkill(x) {
  const log = Array.isArray(x.log)
    ? x.log.filter(p => p && typeof p === 'object').map(p => ({
        id: normId(p.id, 'p'),
        date: validYmd(p.date) ? p.date : ymd(),
        minutes: clampInt(p.minutes, 1, 1440, 30),
        note: line(p.note, 160),
      }))
    : [];
  return {
    id: normId(x.id, 's'),
    title: line(x.title, 80) || 'Навык',
    goalId: typeof x.goalId === 'string' && x.goalId ? x.goalId : null,
    taskId: typeof x.taskId === 'string' && x.taskId ? x.taskId : null,
    log,
    createdAt: validYmd(x.createdAt) ? x.createdAt : ymd(),
  };
}
function normalizeState(raw) {
  const out = blankState();
  if (!raw || typeof raw !== 'object') return out;
  const arr = value => (Array.isArray(value) ? value : []);
  out.habits = arr(raw.habits).filter(x => x && typeof x === 'object').map(normalizeHabit);
  out.tasks = arr(raw.tasks).filter(x => x && typeof x === 'object').map(normalizeTask);
  out.timeEntries = arr(raw.timeEntries).filter(x => x && typeof x === 'object').map(normalizeTimeEntry);
  out.timer = normalizeTimer(raw.timer);
  out.goals = arr(raw.goals).filter(x => x && typeof x === 'object').map(normalizeGoal);
  out.skills = arr(raw.skills).filter(x => x && typeof x === 'object').map(normalizeSkill);

  // Drop references to entities that no longer exist.
  const goalIds = new Set(out.goals.map(g => g.id));
  const taskIds = new Set(out.tasks.map(t => t.id));
  if (out.timer) out.timer.taskId = taskIds.has(out.timer.taskId) ? out.timer.taskId : null;
  for (const entry of out.timeEntries) entry.taskId = taskIds.has(entry.taskId) ? entry.taskId : null;
  for (const skill of out.skills) {
    skill.goalId = goalIds.has(skill.goalId) ? skill.goalId : null;
    skill.taskId = taskIds.has(skill.taskId) ? skill.taskId : null;
  }
  return out;
}
/* ------------------------------------------------------------------ */
/* Domain calculations                                                 */
/* ------------------------------------------------------------------ */

const habitDone = (habit, date) => (Number(habit.history?.[date]) || 0) >= habit.target;
const habitActive = (habit, date) => habit.schedule.includes(weekdayIndex(date));
const goalPct = goal => {
  const target = Number(goal.target);
  if (!Number.isFinite(target) || target <= 0) return 0;
  if (Number(goal.current) >= target) return 100;
  return Math.max(0, Math.min(99, Math.round(((Number(goal.current) || 0) / target) * 100)));
};
const goalDone = goal => Number(goal.target) > 0 && Number(goal.current) >= Number(goal.target);

function scheduleLabel(schedule) {
  const s = [...schedule].sort((a, b) => a - b);
  const key = s.join(',');
  if (key === '1,2,3,4,5,6,7') return 'Ежедневно';
  if (key === '1,2,3,4,5') return 'Будни';
  if (key === '6,7') return 'Выходные';
  return s.map(n => WEEKDAYS.find(d => d.n === n)?.short || '').filter(Boolean).join(', ');
}
function habitCurrentStreak(habit, today) {
  let streak = 0;
  let d = today;
  let guard = 0;
  const floor = addDays(today, -3660);
  while (guard++ < 3700 && d >= habit.createdAt && d >= floor) {
    if (habitActive(habit, d)) {
      if (habitDone(habit, d)) streak++;
      else if (d !== today) break;
    }
    d = addDays(d, -1);
  }
  return streak;
}
function habitBestStreak(habit, today) {
  const floor = addDays(today, -3660);
  let d = habit.createdAt > floor ? habit.createdAt : floor;
  let best = 0;
  let current = 0;
  let guard = 0;
  while (d <= today && guard++ < 3700) {
    if (habitActive(habit, d)) {
      if (habitDone(habit, d)) {
        current++;
        if (current > best) best = current;
      } else {
        current = 0;
      }
    }
    d = addDays(d, 1);
  }
  return best;
}
function habitRateInfo(habit, today, days = 30) {
  const start = addDays(today, -(days - 1));
  let d = habit.createdAt > start ? habit.createdAt : start;
  let planned = 0;
  let done = 0;
  let guard = 0;
  while (d <= today && guard++ < days + 3) {
    if (habitActive(habit, d)) {
      planned++;
      if (habitDone(habit, d)) done++;
    }
    d = addDays(d, 1);
  }
  return { planned, done, rate: planned ? Math.round((done / planned) * 100) : 0 };
}
function nextRepeatDue(task, today) {
  const base = validYmd(task.due) ? task.due : today;
  if (task.repeat === 'daily' || task.repeat === 'weekly') {
    const step = task.repeat === 'daily' ? 1 : 7;
    const gap = daysBetween(base, today);
    const n = gap >= 0 ? Math.floor(gap / step) + 1 : 1;
    return addDays(base, n * step);
  }
  if (task.repeat === 'monthly') {
    const b = parseYmd(base);
    const t = parseYmd(today);
    let n = Math.max(1, (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth()));
    let d = addMonths(base, n);
    while (d <= today) {
      n++;
      d = addMonths(base, n);
    }
    while (n > 1 && addMonths(base, n - 1) > today) {
      n--;
      d = addMonths(base, n);
    }
    return d;
  }
  return base;
}
function levelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(Number(xp) || 0));
  let need = 100;
  while (remaining >= need) {
    remaining -= need;
    level++;
    need = 100 + (level - 1) * 50;
  }
  return {
    level,
    inLevel: remaining,
    need,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
  };
}
function goalsSummary(state) {
  let achieved = 0;
  let pctSum = 0;
  let msDone = 0;
  let msTotal = 0;
  for (const g of state.goals) {
    pctSum += goalPct(g);
    if (goalDone(g)) achieved++;
    for (const m of g.milestones) {
      msTotal++;
      if (m.done) msDone++;
    }
  }
  return {
    total: state.goals.length,
    achieved,
    avg: state.goals.length ? Math.round(pctSum / state.goals.length) : 0,
    msDone,
    msTotal,
  };
}
function computeInsights(state, today) {
  const week = weekDates(today);
  const dayStats = new Map(week.map(d => [d, { habits: 0, tasks: 0, focusSec: 0, practiceMin: 0 }]));

  let habitDoneDays = 0;
  let bestCurrent = 0;
  let bestEver = 0;
  for (const h of state.habits) {
    for (const date of Object.keys(h.history)) {
      if (habitDone(h, date)) {
        habitDoneDays++;
        if (dayStats.has(date)) dayStats.get(date).habits++;
      }
    }
    const current = habitCurrentStreak(h, today);
    const best = habitBestStreak(h, today);
    if (current > bestCurrent) bestCurrent = current;
    if (best > bestEver) bestEver = best;
  }

  let tasksDone = 0;
  let tasksDoneToday = 0;
  let tasksOpen = 0;
  let tasksOverdue = 0;
  const tasksByDay = new Map();
  for (const t of state.tasks) {
    if (t.done) {
      tasksDone++;
      const d = t.completedAt ? localDateFromIso(t.completedAt) : null;
      if (d) {
        tasksByDay.set(d, (tasksByDay.get(d) || 0) + 1);
        if (dayStats.has(d)) dayStats.get(d).tasks++;
        if (d === today) tasksDoneToday++;
      }
    } else {
      tasksOpen++;
      if (t.due && t.due < today) tasksOverdue++;
    }
  }
  let maxTasksInDay = 0;
  for (const n of tasksByDay.values()) if (n > maxTasksInDay) maxTasksInDay = n;

  let totalSeconds = 0;
  let todaySeconds = 0;
  let weekSeconds = 0;
  for (const entry of state.timeEntries) {
    const sec = Math.max(0, Math.floor(Number(entry.seconds) || 0));
    if (!sec) continue;
    totalSeconds += sec;
    const d = localDateFromIso(entry.startedAt);
    if (!d) continue;
    if (d === today) todaySeconds += sec;
    if (dayStats.has(d)) {
      dayStats.get(d).focusSec += sec;
      weekSeconds += sec;
    }
  }

  let totalPracticeMin = 0;
  let weekPracticeMin = 0;
  let practiceSessions = 0;
  for (const skill of state.skills) {
    for (const p of skill.log) {
      const mins = Math.max(0, Number(p.minutes) || 0);
      totalPracticeMin += mins;
      practiceSessions++;
      if (dayStats.has(p.date)) {
        dayStats.get(p.date).practiceMin += mins;
        weekPracticeMin += mins;
      }
    }
  }

  let milestonesTotal = 0;
  let milestonesDone = 0;
  let goalsDone = 0;
  for (const g of state.goals) {
    if (goalDone(g)) goalsDone++;
    for (const m of g.milestones) {
      milestonesTotal++;
      if (m.done) milestonesDone++;
    }
  }

  const totalMinutes = Math.floor(totalSeconds / 60);
  const parts = [
    { label: 'Привычки', xp: habitDoneDays * 15 },
    { label: 'Задачи', xp: tasksDone * 20 },
    { label: 'Фокус', xp: Math.floor(totalMinutes / 10) * 5 },
    { label: 'Цели', xp: milestonesDone * 10 + goalsDone * 100 },
    { label: 'Навыки', xp: practiceSessions * 10 + Math.floor(totalPracticeMin / 10) * 5 },
  ].filter(p => p.xp > 0);
  const xp = parts.reduce((sum, p) => sum + p.xp, 0);
  const lvl = levelFromXp(xp);

  const weekly = {
    habits: [...dayStats.values()].reduce((sum, d) => sum + d.habits, 0),
    tasks: [...dayStats.values()].reduce((sum, d) => sum + d.tasks, 0),
    focusMin: Math.floor(weekSeconds / 60),
    practiceMin: weekPracticeMin,
  };

  const achievements = [
    { icon: '🚀', title: 'Первый шаг', desc: 'Отметьте привычку или выполните задачу.', unlocked: habitDoneDays > 0 || tasksDone > 0 },
    { icon: '🔥', title: 'Серия из 3 дней', desc: '3 дня подряд по расписанию привычки.', unlocked: bestEver >= 3 },
    { icon: '⚡', title: 'Неделя силы', desc: 'Серия привычки достигла 7 дней.', unlocked: bestEver >= 7 },
    { icon: '✅', title: 'Три задачи', desc: 'Выполните 3 задачи.', unlocked: tasksDone >= 3 },
    { icon: '🏆', title: 'Три за день', desc: 'Закройте 3 задачи за один день.', unlocked: maxTasksInDay >= 3 },
    { icon: '⏱️', title: 'Час фокуса', desc: 'Наберите 60 минут учтённого времени.', unlocked: totalMinutes >= 60 },
    { icon: '🎧', title: 'Фокус-марафон', desc: 'Наберите 10 часов учтённого времени.', unlocked: totalMinutes >= 600 },
    { icon: '🎯', title: 'Цель достигнута', desc: 'Доведите цель до 100%.', unlocked: goalsDone >= 1 },
    { icon: '🧠', title: 'Час практики', desc: 'Посвятите навыкам 60 минут.', unlocked: totalPracticeMin >= 60 },
    { icon: '🌟', title: 'Уровень 5', desc: 'Достигните 5-го уровня опыта.', unlocked: lvl.level >= 5 },
  ];

  return {
    week,
    dayStats,
    habitDoneDays,
    bestCurrent,
    bestEver,
    tasksDone,
    tasksDoneToday,
    tasksOpen,
    tasksOverdue,
    maxTasksInDay,
    totalSeconds,
    todaySeconds,
    weekSeconds,
    totalMinutes,
    totalPracticeMin,
    weekPracticeMin,
    practiceSessions,
    milestonesTotal,
    milestonesDone,
    goalsDone,
    parts,
    xp,
    ...lvl,
    weekly,
    achievements,
    unlockedCount: achievements.filter(a => a.unlocked).length,
  };
}

/* ------------------------------------------------------------------ */
/* Scoped styles                                                       */
/* ------------------------------------------------------------------ */

const CSS = `
.lif{--l-bg:#0b1120;--l-panel:#111a2e;--l-panel-2:#17223a;--l-input:#0d1628;--l-line:rgba(148,163,184,.16);--l-text:#e8eefb;--l-muted:#94a3b8;--l-accent:#7c9cff;--l-green:#57d6a0;--l-warn:#ffb454;--l-danger:#ff6b7a;--l-radius:16px;box-sizing:border-box;max-width:1180px;margin:0 auto;padding:18px;display:flex;flex-direction:column;gap:16px;color:var(--l-text);font-family:Inter,"Segoe UI",system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-size:14px;line-height:1.45;color-scheme:dark;background:radial-gradient(1100px 480px at 100% -10%,rgba(92,115,255,.18),transparent 60%),radial-gradient(900px 420px at -10% 8%,rgba(87,214,160,.09),transparent 55%),var(--l-bg);border:1px solid rgba(148,163,184,.12);border-radius:22px;box-shadow:0 24px 60px rgba(2,6,23,.35)}
.lif *,.lif *::before,.lif *::after{box-sizing:border-box}
.lif h1,.lif h2,.lif h3,.lif h4,.lif p{margin:0}
.lif h1{font-size:clamp(25px,3vw,33px);line-height:1.15;letter-spacing:-.025em;font-weight:800}
.lif h2{font-size:18px;line-height:1.25;letter-spacing:-.01em;font-weight:750}
.lif h3{font-size:16px;line-height:1.3;font-weight:700}
.lif h4{font-size:14px;font-weight:700}
.lif button,.lif input,.lif select,.lif textarea{font:inherit;color:inherit}
.lif button{cursor:pointer}
.lif button:focus-visible,.lif input:focus-visible,.lif select:focus-visible,.lif textarea:focus-visible,.lif summary:focus-visible{outline:2px solid var(--l-accent);outline-offset:2px}
.lif .lif-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.lif .lif-brand{display:flex;align-items:center;gap:10px;min-width:0}
.lif .lif-logo{width:40px;height:40px;flex:0 0 auto;border-radius:12px;display:grid;place-items:center;font-size:20px;background:linear-gradient(135deg,#7c9cff,#57d6a0);box-shadow:0 8px 24px rgba(92,115,255,.35)}
.lif .lif-brand-name{font-size:18px;font-weight:800;letter-spacing:-.02em;line-height:1.15}
.lif .lif-brand-sub{font-size:12px;color:var(--l-muted)}
.lif .lif-date{font-size:12.5px;color:var(--l-muted);background:rgba(255,255,255,.035);border:1px solid var(--l-line);padding:7px 12px;border-radius:999px;white-space:nowrap}
.lif .lif-nav{display:flex;gap:4px;overflow-x:auto;padding:4px;background:rgba(13,22,40,.82);border:1px solid var(--l-line);border-radius:14px;scrollbar-width:thin}
.lif .lif-nav-btn{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;border:1px solid transparent;background:transparent;color:var(--l-muted);padding:8px 13px;border-radius:10px;font-size:13px;font-weight:650;white-space:nowrap;transition:background .15s,color .15s,border-color .15s}
.lif .lif-nav-btn:hover{color:var(--l-text);background:rgba(255,255,255,.055)}
.lif .lif-nav-btn.is-active{color:#fff;background:linear-gradient(135deg,rgba(124,156,255,.32),rgba(87,214,160,.16));border-color:rgba(124,156,255,.38);box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.lif .lif-notice{padding:10px 14px;border-radius:12px;border:1px solid rgba(87,214,160,.35);background:rgba(87,214,160,.1);color:#b9f3dc;font-size:13.5px}
.lif .lif-notice.is-error{border-color:rgba(255,107,122,.42);background:rgba(255,107,122,.12);color:#ffc0c6}
.lif .lif-page{display:flex;flex-direction:column;gap:16px;min-width:0}
.lif .lif-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px;padding:2px 2px 0}
.lif .lif-eyebrow{margin:0 0 4px;text-transform:uppercase;letter-spacing:.12em;font-size:10.5px;font-weight:750;color:var(--l-accent)}
.lif .lif-lead{margin-top:5px;max-width:72ch;font-size:13.5px;line-height:1.5}
.lif .lif-muted{color:var(--l-muted)}
.lif .lif-small{font-size:12px}
.lif .lif-meta{font-size:12px;line-height:1.45;color:var(--l-muted)}
.lif .card{background:linear-gradient(180deg,rgba(23,34,58,.96),rgba(15,24,44,.97));border:1px solid var(--l-line);border-radius:var(--l-radius);padding:16px;box-shadow:0 12px 32px rgba(2,6,23,.25);min-width:0}
.lif .lif-stack{display:flex;flex-direction:column;gap:14px;min-width:0}
.lif .split{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(270px,.72fr);gap:16px;align-items:start}
.lif .split>*{min-width:0}
.lif .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.lif .lif-between{justify-content:space-between}
.lif .lif-actions{flex-wrap:nowrap;gap:6px;flex:0 0 auto}
.lif .lif-card-head{margin-bottom:12px}
.lif .lif-item-head{align-items:flex-start}
.lif .lif-item-main{flex:1 1 220px;min-width:0}
.lif .lif-item-main h3,.lif .lif-task-text h3,.lif .lif-entry h3{overflow-wrap:anywhere}
.lif .lif-list{display:flex;flex-direction:column;gap:10px}
.lif .lif-group{display:flex;flex-direction:column;gap:9px;min-width:0}
.lif .lif-group-head{padding:0 2px}
.lif .lif-group-head h2{font-size:12px;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-filter-row{gap:6px;margin-bottom:-2px}
.lif .lif-filter{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:999px;border:1px solid var(--l-line);background:transparent;color:var(--l-muted);font-size:12px;font-weight:650;transition:background .15s,color .15s,border-color .15s}
.lif .lif-filter:hover{color:var(--l-text);background:rgba(255,255,255,.04)}
.lif .lif-filter.is-active{background:rgba(124,156,255,.16);border-color:rgba(124,156,255,.5);color:#dbe4ff}
.lif .lif-filter span{font-size:10.5px;opacity:.72}
.lif .lif-filter:disabled{opacity:.4;cursor:not-allowed}
.lif .lif-badge{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:3px 8px;border-radius:999px;border:1px solid transparent;font-size:11.5px;font-weight:650;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lif .lif-badge-neutral{background:rgba(148,163,184,.1);border-color:rgba(148,163,184,.18);color:#c3cee1}
.lif .lif-badge-ok{background:rgba(87,214,160,.12);border-color:rgba(87,214,160,.32);color:#8ceac4}
.lif .lif-badge-warn{background:rgba(255,180,84,.12);border-color:rgba(255,180,84,.32);color:#ffd08a}
.lif .lif-badge-danger{background:rgba(255,107,122,.12);border-color:rgba(255,107,122,.34);color:#ffa6b0}
.lif .lif-badge-info{background:rgba(124,156,255,.14);border-color:rgba(124,156,255,.34);color:#c2d0ff}
.lif .lif-prio-low{background:rgba(148,163,184,.1);border-color:rgba(148,163,184,.2);color:#b9c5d8}
.lif .lif-prio-normal{background:rgba(124,156,255,.13);border-color:rgba(124,156,255,.3);color:#c8d5ff}
.lif .lif-prio-high{background:rgba(255,107,122,.13);border-color:rgba(255,107,122,.35);color:#ffb1ba}
.lif .lif-link-badge{font-family:inherit;cursor:pointer;white-space:normal;text-align:left;line-height:1.35;overflow:visible;text-overflow:clip}
.lif .lif-link-badge:hover{filter:brightness(1.15)}
.lif .lif-chip-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.lif .lif-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.055);font-size:12px;color:var(--l-muted)}
.lif .lif-chip strong{color:var(--l-text);font-variant-numeric:tabular-nums}
.lif .form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}
.lif .lif-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.lif .lif-field>label,.lif .lif-label{font-size:11.5px;font-weight:650;color:var(--l-muted);letter-spacing:.01em}
.lif .lif-span{grid-column:1/-1}
.lif .lif-form-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:2px}
.lif input[type="text"],.lif input[type="number"],.lif input[type="date"],.lif input[type="time"],.lif select,.lif textarea{width:100%;min-width:0;color:var(--l-text);background:var(--l-input);border:1px solid var(--l-line);border-radius:10px;padding:9px 11px;font-size:13.5px;line-height:1.3;outline:none;transition:border-color .15s,box-shadow .15s}
.lif input[type="date"],.lif input[type="time"]{color-scheme:dark}
.lif textarea{resize:vertical;min-height:62px}
.lif input:focus,.lif select:focus,.lif textarea:focus{border-color:var(--l-accent);box-shadow:0 0 0 3px rgba(124,156,255,.17)}
.lif input::placeholder,.lif textarea::placeholder{color:var(--l-muted);opacity:.68}
.lif .lif-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid transparent;border-radius:10px;padding:9px 14px;font-weight:700;font-size:13.5px;line-height:1.2;white-space:nowrap;background:linear-gradient(135deg,var(--l-accent),#6d7dff);color:#fff;box-shadow:0 6px 16px rgba(90,110,255,.22);transition:filter .15s,transform .12s,background .15s}
.lif .lif-btn:hover{filter:brightness(1.08)}
.lif .lif-btn:active{transform:translateY(1px)}
.lif .lif-btn:disabled{opacity:.45;cursor:not-allowed;filter:none;transform:none;box-shadow:none}
.lif .lif-btn-soft{background:var(--l-panel-2);color:var(--l-text);border-color:var(--l-line);box-shadow:none}
.lif .lif-btn-ghost{background:transparent;color:var(--l-muted);border-color:var(--l-line);box-shadow:none}
.lif .lif-btn-ghost:hover{color:var(--l-text);background:rgba(255,255,255,.04);filter:none}
.lif .lif-btn-sm{padding:6px 10px;font-size:12px;border-radius:9px}
.lif .lif-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex:0 0 auto;padding:0;border-radius:9px;border:1px solid var(--l-line);background:rgba(255,255,255,.03);color:var(--l-muted);font-size:14px;line-height:1;transition:background .15s,color .15s,border-color .15s}
.lif .lif-icon-btn:hover{color:var(--l-text);background:rgba(255,255,255,.08);border-color:#3b4c75}
.lif .lif-icon-btn.lif-icon-danger:hover{color:#ffa6b0;border-color:rgba(255,107,122,.4);background:rgba(255,107,122,.12)}
.lif .lif-icon-btn-sm{width:26px;height:26px;border-radius:8px;font-size:11px}
.lif .lif-step-btn{width:36px;height:36px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;padding:0;border-radius:10px;border:1px solid var(--l-line);background:var(--l-panel-2);color:var(--l-text);font-size:20px;font-weight:650;line-height:1;transition:background .15s,border-color .15s}
.lif .lif-step-btn:hover:not(:disabled){background:#243254;border-color:var(--l-accent)}
.lif .lif-step-btn:disabled{opacity:.32;cursor:not-allowed}
.lif .lif-check{flex:0 0 auto;width:24px;height:24px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:1.5px solid #46577e;background:rgba(255,255,255,.03);color:#fff;font-size:13px;font-weight:800;line-height:1;transition:background .15s,border-color .15s}
.lif .lif-check:hover{border-color:var(--l-accent);background:rgba(124,156,255,.12)}
.lif .lif-check.is-checked{background:linear-gradient(135deg,var(--l-green),#37b985);border-color:transparent;box-shadow:0 0 0 3px rgba(87,214,160,.14)}
.lif .lif-check-sm{width:22px;height:22px;border-radius:7px;font-size:12px}
.lif .lif-days{display:flex;flex-wrap:wrap;gap:6px}
.lif .lif-day-chip{position:relative;cursor:pointer}
.lif .lif-day-chip input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.lif .lif-day-chip span{display:inline-flex;align-items:center;justify-content:center;min-width:42px;padding:7px 10px;border-radius:9px;border:1px solid var(--l-line);background:var(--l-input);color:var(--l-muted);font-size:12px;font-weight:700;transition:background .15s,border-color .15s,color .15s}
.lif .lif-day-chip input:checked+span{background:rgba(124,156,255,.2);border-color:rgba(124,156,255,.6);color:#fff}
.lif .lif-day-chip input:focus-visible+span{outline:2px solid var(--l-accent);outline-offset:2px}
.lif progress{display:block;width:100%;height:9px;appearance:none;-webkit-appearance:none;border:0;border-radius:999px;overflow:hidden;background:rgba(255,255,255,.07);accent-color:var(--l-green)}
.lif progress::-webkit-progress-bar{background:rgba(255,255,255,.07);border-radius:999px}
.lif progress::-webkit-progress-value{background:linear-gradient(90deg,var(--l-accent),var(--l-green));border-radius:999px;transition:width .25s ease}
.lif progress::-moz-progress-bar{background:linear-gradient(90deg,var(--l-accent),var(--l-green));border-radius:999px}
.lif .lif-habit-today{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:12px 0 9px}
.lif .lif-habit-counter{min-width:66px;text-align:center;font-variant-numeric:tabular-nums;color:var(--l-muted);line-height:1.1}
.lif .lif-habit-counter strong{font-size:24px;font-weight:800;color:var(--l-text)}
.lif .lif-habit-status{margin-left:auto}
.lif .lif-history-head{display:flex;justify-content:space-between;gap:8px;margin:12px 0 6px}
.lif .lif-history{display:grid;grid-template-columns:repeat(28,minmax(0,1fr));gap:3px}
.lif .lif-history-cell{aspect-ratio:1/1;border-radius:3px;background:rgba(255,255,255,.06);border:1px solid transparent}
.lif .lif-history-cell.is-off{background:rgba(255,255,255,.022)}
.lif .lif-history-cell.is-missed{background:rgba(255,107,122,.17)}
.lif .lif-history-cell.is-partial{background:rgba(255,180,84,.58)}
.lif .lif-history-cell.is-done{background:linear-gradient(135deg,var(--l-green),#39b985)}
.lif .lif-history-cell.is-today{border-color:rgba(255,255,255,.85);box-shadow:0 0 0 1px rgba(255,255,255,.18)}
.lif .lif-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px}
.lif .lif-stat{min-width:0;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.06);background:rgba(255,255,255,.035)}
.lif .lif-stat .lif-stat-label{display:block;margin-bottom:2px;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-stat strong{display:block;font-size:19px;line-height:1.2;letter-spacing:-.01em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.lif .lif-stat .lif-stat-sub{display:block;margin-top:2px;font-size:11px;color:var(--l-muted);line-height:1.35}
.lif .lif-empty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:28px 18px;text-align:center;border:1px dashed rgba(148,163,184,.26);border-radius:16px;background:rgba(255,255,255,.018);color:var(--l-muted)}
.lif .lif-empty-icon{font-size:28px;line-height:1.1}
.lif .lif-empty h3{color:var(--l-text)}
.lif .lif-empty p{max-width:44ch;font-size:13px}
.lif .lif-task-main{align-items:flex-start;flex:1 1 260px;min-width:0}
.lif .lif-task-text{min-width:0;display:flex;flex-direction:column;gap:6px}
.lif .lif-task.is-done .lif-task-text h3{color:var(--l-muted)}
.lif .lif-strike{text-decoration:line-through;text-decoration-color:rgba(148,163,184,.6)}
.lif .lif-task,.lif .lif-entry{padding:14px}
.lif .lif-timer{border-color:rgba(124,156,255,.36);background:linear-gradient(135deg,rgba(124,156,255,.15),rgba(15,24,44,.96) 58%)}
.lif .lif-timer-clock{margin:4px 0 6px;font-size:clamp(32px,6vw,46px);font-weight:800;line-height:1.05;letter-spacing:-.035em;font-variant-numeric:tabular-nums;color:#fff}
.lif .lif-timer-head{align-items:flex-start}
.lif .lif-timer-orb{flex:0 0 auto;width:44px;height:44px;border-radius:13px;display:grid;place-items:center;font-size:20px;background:rgba(124,156,255,.14);border:1px solid rgba(124,156,255,.28)}
.lif .lif-duration{font-weight:750;font-size:13px;font-variant-numeric:tabular-nums;color:#cfe0ff;white-space:nowrap}
.lif .lif-time-group .lif-group-head h2{font-size:15px;font-weight:750;letter-spacing:0;text-transform:none;color:var(--l-text)}
.lif .lif-goal-progress{display:flex;flex-direction:column;gap:7px;margin:12px 0 10px}
.lif .lif-goal-tools{margin:10px 0 2px}
.lif .lif-goal-set{margin-left:auto}
.lif .lif-goal-set input{width:96px;padding:7px 9px}
.lif .lif-milestones{display:flex;flex-direction:column;gap:7px;margin-top:13px;padding-top:11px;border-top:1px solid rgba(255,255,255,.06)}
.lif .lif-milestone{display:flex;align-items:center;gap:9px;min-width:0}
.lif .lif-milestone-title{flex:1 1 auto;min-width:0;font-size:13.5px;overflow-wrap:anywhere}
.lif .lif-milestone.is-done .lif-milestone-title{color:var(--l-muted);text-decoration:line-through}
.lif .lif-inline-form{display:flex;align-items:center;gap:7px;margin-top:4px}
.lif .lif-inline-form input{flex:1 1 auto;min-width:0;padding:8px 10px}
.lif .lif-practice-form{margin-top:10px;padding-top:12px;border-top:1px solid rgba(255,255,255,.06)}
.lif .lif-details{margin:10px 0 2px;border:1px solid rgba(255,255,255,.06);border-radius:12px;background:rgba(255,255,255,.02)}
.lif .lif-details>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;font-size:12px;font-weight:650;color:var(--l-muted);list-style:none;cursor:pointer}
.lif .lif-details>summary::-webkit-details-marker{display:none}
.lif .lif-details>summary::after{content:'▾';font-size:10px;transition:transform .15s}
.lif .lif-details[open]>summary::after{transform:rotate(180deg)}
.lif .lif-log-list{display:flex;flex-direction:column;padding:0 12px 8px}
.lif .lif-log-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid rgba(255,255,255,.05);font-size:13px;min-width:0}
.lif .lif-log-main{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;min-width:0}
.lif .lif-log-main strong{white-space:nowrap}
.lif .lif-hero{position:relative;overflow:hidden;border-color:rgba(124,156,255,.27);background:linear-gradient(135deg,rgba(124,156,255,.17),rgba(15,24,44,.96) 56%,rgba(87,214,160,.09))}
.lif .lif-hero::after{content:'';position:absolute;right:-90px;top:-130px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(124,156,255,.3),transparent 65%);pointer-events:none}
.lif .lif-hero>*{position:relative;z-index:1}
.lif .lif-hero-top{align-items:flex-start;margin-bottom:14px}
.lif .lif-hero h2{margin:2px 0 4px;font-size:27px;font-weight:800}
.lif .lif-level-orb{flex:0 0 auto;width:64px;height:64px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;border:1px solid rgba(124,156,255,.45);background:radial-gradient(circle at 35% 30%,rgba(124,156,255,.46),rgba(15,24,44,.92));box-shadow:0 0 28px rgba(124,156,255,.22)}
.lif .lif-level-orb span{font-size:26px;font-weight:800}
.lif .lif-level-orb small{margin-top:3px;font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-xp-parts{margin-top:11px}
.lif .lif-daily{display:flex;flex-direction:column;gap:5px;margin-top:8px}
.lif .lif-subhead{margin:7px 0 3px;font-size:10.5px;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-daily-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:12px;border:1px solid rgba(255,255,255,.055);background:rgba(255,255,255,.025);min-width:0}
.lif .lif-daily-row.is-done{opacity:.68}
.lif .lif-daily-main{display:flex;align-items:center;gap:9px;flex:1 1 auto;min-width:0}
.lif .lif-daily-main strong{display:block;font-size:14px;overflow-wrap:anywhere}
.lif .lif-daily-main .lif-meta{font-size:11.5px}
.lif .lif-daily-dot{flex:0 0 auto;width:8px;height:8px;border-radius:50%;background:var(--l-accent);box-shadow:0 0 0 3px rgba(124,156,255,.12)}
.lif .lif-daily-row.is-done .lif-daily-dot{background:var(--l-green);box-shadow:0 0 0 3px rgba(87,214,160,.12)}
.lif .lif-daily-row .lif-step-btn{width:28px;height:28px;border-radius:8px;font-size:17px}
.lif .lif-habit-frac{min-width:34px;text-align:center;font-size:12px;color:var(--l-muted);font-variant-numeric:tabular-nums}
.lif .lif-card-foot{margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.06);justify-content:space-between}
.lif .lif-link{border:0;background:none;padding:0;color:var(--l-accent);font-size:12.5px;font-weight:650}
.lif .lif-link:hover{text-decoration:underline}
.lif .lif-chart{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;margin-top:14px;min-height:170px}
.lif .lif-chart-col{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
.lif .lif-chart-track{width:100%;max-width:38px;height:112px;display:flex;align-items:flex-end;padding:3px;border-radius:9px;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.05))}
.lif .lif-chart-bar{width:100%;min-height:3px;border-radius:7px;background:linear-gradient(180deg,#9db4ff,#6f7dff 55%,#57d6a0);transition:height .25s ease}
.lif .lif-chart-bar.is-empty{background:rgba(255,255,255,.08)}
.lif .lif-chart-val{height:16px;font-size:12px;font-weight:750;font-variant-numeric:tabular-nums;color:var(--l-text)}
.lif .lif-chart-day{font-size:10.5px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-chart-day.is-today{color:#fff;font-weight:800}
.lif .lif-chart-date{font-size:10.5px;color:var(--l-muted);opacity:.65}
.lif .lif-finance{border-color:rgba(87,214,160,.24);background:linear-gradient(135deg,rgba(87,214,160,.13),rgba(15,24,44,.96) 62%)}
.lif .lif-fin-total{margin:10px 0 12px;font-size:clamp(26px,4vw,34px);font-weight:800;line-height:1.15;letter-spacing:-.03em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.lif .lif-fin-total.is-neg{color:#ffa6b0}
.lif .lif-fin-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.lif .lif-fin-item{display:flex;flex-direction:column;gap:3px;min-width:0;padding:9px 11px;border-radius:11px;border:1px solid rgba(255,255,255,.06);background:rgba(255,255,255,.04)}
.lif .lif-fin-item span{font-size:10.5px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:var(--l-muted)}
.lif .lif-fin-item strong{font-size:14px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.lif .lif-fin-item .is-pos{color:#8ceac4}
.lif .lif-fin-item .is-neg{color:#ffa6b0}
.lif .lif-achievements{display:grid;grid-template-columns:1fr;gap:7px;margin-top:10px}
.lif .lif-achievement{display:flex;align-items:flex-start;gap:9px;padding:8px 9px;border-radius:11px;border:1px solid rgba(255,255,255,.06);background:rgba(255,255,255,.025);opacity:.52;filter:grayscale(.65)}
.lif .lif-achievement.is-unlocked{opacity:1;filter:none;border-color:rgba(255,180,84,.28);background:linear-gradient(135deg,rgba(255,180,84,.1),rgba(255,255,255,.025))}
.lif .lif-achievement-icon{flex:0 0 auto;font-size:20px;line-height:1.2}
.lif .lif-achievement strong{display:block;font-size:13px}
.lif .lif-achievement p{margin-top:1px;font-size:11.5px;line-height:1.4;color:var(--l-muted)}
.lif .lif-tip{padding:10px 12px;border-radius:11px;border:1px solid rgba(124,156,255,.16);background:rgba(124,156,255,.06);font-size:12px;line-height:1.5;color:var(--l-muted)}
@media (max-width:920px){
  .lif .split{grid-template-columns:minmax(0,1fr)}
  .lif .lif-history{gap:2px}
}
@media (max-width:600px){
  .lif{padding:13px;gap:12px;border-radius:18px}
  .lif .card{padding:13px;border-radius:15px}
  .lif .lif-head{padding:0}
  .lif .lif-date{font-size:11.5px;padding:6px 10px}
  .lif .lif-brand-name{font-size:16px}
  .lif .lif-habit-status{margin-left:0;width:100%}
  .lif .lif-timer-head{align-items:flex-start}
  .lif .lif-goal-set{margin-left:0;width:100%}
  .lif .lif-goal-set input{flex:1 1 90px}
  .lif .lif-chart{gap:4px}
  .lif .lif-chart-track{height:92px;max-width:30px}
  .lif .lif-daily-row{flex-wrap:wrap;align-items:flex-start}
  .lif .lif-level-orb{width:54px;height:54px}
  .lif .lif-hero h2{font-size:23px}
  .lif .form-grid{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
  .lif .lif-fin-row{grid-template-columns:minmax(0,1fr)}
}
`;

/* ------------------------------------------------------------------ */
/* mount                                                              */
/* ------------------------------------------------------------------ */

export function mount(root, section = 'overview', finance = null) {
  if (!root) throw new TypeError('mount(root, section, finance): root is required');
  const previous = controllers.get(root);
  if (previous) previous.cleanup();

  const records = localRecords(KEY, blankState, normalizeState);
  let state = records.read();
  const ui = { edit: null, taskFilter: 'all', notice: null };
  let currentSection = SECTIONS.includes(section) ? section : 'overview';
  let ticker = null;

  /* ---------------------------- rendering ---------------------------- */

  function topBarHTML() {
    return `<div class="lif-top">
      <div class="lif-brand"><span class="lif-logo" aria-hidden="true">⚡</span><div><div class="lif-brand-name">LiveOS</div><div class="lif-brand-sub">Личный органайзер</div></div></div>
      <div class="lif-date">📅 ${esc(dateLong())}</div>
    </div>`;
  }

  function navHTML() {
    return `<nav class="lif-nav" aria-label="Разделы продуктивности">${SECTIONS.map(s => {
      const meta = SECTION_META[s];
      const active = s === currentSection;
      return `<button type="button" class="lif-nav-btn${active ? ' is-active' : ''}" data-action="nav" data-section="${s}"${active ? ' aria-current="page"' : ''}><span aria-hidden="true">${meta.icon}</span>${esc(meta.title)}</button>`;
    }).join('')}</nav>`;
  }

  function noticeHTML() {
    if (!ui.notice) return '';
    const error = ui.notice.type === 'error';
    return `<div class="lif-notice${error ? ' is-error' : ''}" role="${error ? 'alert' : 'status'}">${esc(ui.notice.text)}</div>`;
  }

  function sectionHeadHTML() {
    const meta = SECTION_META[currentSection];
    return `<header class="lif-head"><div><p class="lif-eyebrow">LiveOS · Продуктивность</p><h1>${meta.icon} ${esc(meta.title)}</h1><p class="lif-lead lif-muted">${esc(meta.lead)}</p></div></header>`;
  }

  function emptyHTML(icon, title, text) {
    return `<div class="lif-empty"><div class="lif-empty-icon" aria-hidden="true">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
  }

  function statTile(label, value, sub = '') {
    return `<div class="lif-stat"><span class="lif-stat-label">${esc(label)}</span><strong>${esc(value)}</strong>${sub ? `<span class="lif-stat-sub">${esc(sub)}</span>` : ''}</div>`;
  }

  function goalOptions(selected) {
    return state.goals.map(g => `<option value="${esc(g.id)}"${g.id === selected ? ' selected' : ''}>${esc(g.title)} · ${goalPct(g)}%</option>`).join('');
  }
  function taskOptions(selected, openOnly = false) {
    const list = openOnly ? state.tasks.filter(t => !t.done) : state.tasks;
    return `<option value="">Без задачи</option>${list.map(t => `<option value="${esc(t.id)}"${t.id === selected ? ' selected' : ''}>${esc(t.title)}${t.done ? ' ✓' : ''}</option>`).join('')}`;
  }
  const validTaskRef = value => (state.tasks.some(t => t.id === value) ? value : null);
  const validGoalRef = value => (state.goals.some(g => g.id === value) ? value : null);

  /* ------------------------------ forms ------------------------------ */

  function cancelButton() {
    return '<button type="button" class="lif-btn lif-btn-ghost lif-btn-sm" data-action="cancel-edit">Отмена</button>';
  }

  function habitFormHTML(edit) {
    const days = edit ? edit.schedule : [1, 2, 3, 4, 5, 6, 7];
    return `<article class="card lif-form-card">
      <div class="row lif-between lif-card-head"><h2>${edit ? 'Редактировать привычку' : 'Новая привычка'}</h2>${edit ? cancelButton() : ''}</div>
      <form data-form="habit" class="form-grid">
        <div class="lif-field lif-span"><label for="lif-h-name">Название</label><input id="lif-h-name" name="name" type="text" required maxlength="80" autocomplete="off" placeholder="Например, выпить 8 стаканов воды" value="${esc(edit?.name || '')}"></div>
        <div class="lif-field"><label for="lif-h-target">Количество в день</label><input id="lif-h-target" name="target" type="number" min="1" max="999" step="1" required value="${esc(edit?.target ?? 1)}"></div>
        <div class="lif-field lif-span"><span class="lif-label">Дни по расписанию</span><div class="lif-days" role="group" aria-label="Дни недели">${WEEKDAYS.map(d => `<label class="lif-day-chip"><input type="checkbox" name="days" value="${d.n}"${days.includes(d.n) ? ' checked' : ''}><span>${d.short}</span></label>`).join('')}</div></div>
        <div class="lif-form-actions lif-span"><button type="submit" class="lif-btn">${edit ? 'Сохранить' : 'Добавить привычку'}</button></div>
      </form>
    </article>`;
  }

  function taskFormHTML(edit) {
    return `<article class="card lif-form-card">
      <div class="row lif-between lif-card-head"><h2>${edit ? 'Редактировать задачу' : 'Новая задача'}</h2>${edit ? cancelButton() : ''}</div>
      <form data-form="task" class="form-grid">
        <div class="lif-field lif-span"><label for="lif-t-title">Задача</label><input id="lif-t-title" name="title" type="text" required maxlength="120" autocomplete="off" placeholder="Что нужно сделать?" value="${esc(edit?.title || '')}"></div>
        <div class="lif-field"><label for="lif-t-project">Проект</label><input id="lif-t-project" name="project" type="text" maxlength="60" autocomplete="off" placeholder="Личное" value="${esc(edit?.project || '')}"></div>
        <div class="lif-field"><label for="lif-t-due">Срок</label><input id="lif-t-due" name="due" type="date" value="${esc(edit?.due || '')}"></div>
        <div class="lif-field"><label for="lif-t-priority">Приоритет</label><select id="lif-t-priority" name="priority">${optionList(Object.entries(PRIO).map(([k, v]) => [k, v.label]), edit?.priority || 'normal')}</select></div>
        <div class="lif-field"><label for="lif-t-repeat">Повтор</label><select id="lif-t-repeat" name="repeat">${optionList(Object.entries(REPEAT), edit?.repeat || 'none')}</select></div>
        <div class="lif-form-actions lif-span"><button type="submit" class="lif-btn">${edit ? 'Сохранить' : 'Добавить задачу'}</button><span class="lif-muted lif-small">Повторяющаяся задача после выполнения создаст следующий экземпляр.</span></div>
      </form>
    </article>`;
  }

  function timerFormHTML() {
    return `<article class="card lif-timer-idle">
      <div class="row lif-between lif-card-head"><div><h2>Таймер фокуса</h2><p class="lif-meta">Запустите таймер и остановите, когда закончите — время попадёт в записи.</p></div><span class="lif-timer-orb" aria-hidden="true">⏱</span></div>
      <form data-form="timer-start" class="form-grid">
        <div class="lif-field"><label for="lif-timer-desc">Чем занимаетесь</label><input id="lif-timer-desc" name="description" type="text" maxlength="120" autocomplete="off" placeholder="Фокус-сессия"></div>
        <div class="lif-field"><label for="lif-timer-task">Задача</label><select id="lif-timer-task" name="taskId">${taskOptions('', true)}</select></div>
        <div class="lif-form-actions"><button type="submit" class="lif-btn">▶ Запустить</button></div>
      </form>
    </article>`;
  }

  function activeTimerHTML(timer) {
    const task = timer.taskId ? state.tasks.find(t => t.id === timer.taskId) : null;
    const startMs = new Date(timer.startedAt).getTime();
    const elapsed = Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
    return `<article class="card lif-timer">
      <div class="row lif-between lif-timer-head">
        <div><p class="lif-eyebrow">Таймер идёт</p><div class="lif-timer-clock" data-timer-elapsed>${fmtClock(elapsed)}</div><p class="lif-meta">${esc(timer.description)}${task ? ` · 📌 ${esc(task.title)}` : ''} · старт в ${esc(timeHM(timer.startedAt))}</p></div>
        <div class="row lif-actions"><button type="button" class="lif-btn" data-action="timer-stop">■ Стоп и сохранить</button><button type="button" class="lif-btn lif-btn-ghost" data-action="timer-discard">Сбросить</button></div>
      </div>
    </article>`;
  }

  function timeFormHTML(edit, today) {
    const parts = edit ? localDateTimeParts(edit.startedAt) : { date: today, time: currentTimeHM() };
    const minutes = edit ? Math.max(1, Math.round(edit.seconds / 60)) : 25;
    return `<article class="card lif-form-card">
      <div class="row lif-between lif-card-head"><h2>${edit ? 'Изменить запись' : 'Добавить время'}</h2>${edit ? cancelButton() : ''}</div>
      <form data-form="time" class="form-grid">
        <div class="lif-field lif-span"><label for="lif-time-desc">Описание</label><input id="lif-time-desc" name="description" type="text" maxlength="120" autocomplete="off" placeholder="Над чем работали?" value="${esc(edit?.description || '')}"></div>
        <div class="lif-field lif-span"><label for="lif-time-task">Задача</label><select id="lif-time-task" name="taskId">${taskOptions(edit?.taskId || '', false)}</select></div>
        <div class="lif-field"><label for="lif-time-date">Дата</label><input id="lif-time-date" name="date" type="date" required value="${esc(parts.date)}"></div>
        <div class="lif-field"><label for="lif-time-start">Начало</label><input id="lif-time-start" name="time" type="time" required value="${esc(parts.time)}"></div>
        <div class="lif-field"><label for="lif-time-min">Минут</label><input id="lif-time-min" name="minutes" type="number" min="1" max="1440" step="1" required value="${minutes}"></div>
        <div class="lif-form-actions lif-span"><button type="submit" class="lif-btn">${edit ? 'Сохранить' : 'Добавить запись'}</button></div>
      </form>
    </article>`;
  }

  function goalFormHTML(edit) {
    return `<article class="card lif-form-card">
      <div class="row lif-between lif-card-head"><h2>${edit ? 'Редактировать цель' : 'Новая цель'}</h2>${edit ? cancelButton() : ''}</div>
      <form data-form="goal" class="form-grid">
        <div class="lif-field lif-span"><label for="lif-g-title">Название</label><input id="lif-g-title" name="title" type="text" required maxlength="100" autocomplete="off" placeholder="Например, прочитать 12 книг" value="${esc(edit?.title || '')}"></div>
        <div class="lif-field lif-span"><label for="lif-g-desc">Описание</label><textarea id="lif-g-desc" name="description" rows="2" maxlength="300" placeholder="Зачем эта цель и как вы поймёте, что она достигнута">${esc(edit?.description || '')}</textarea></div>
        <div class="lif-field"><label for="lif-g-current">Сейчас</label><input id="lif-g-current" name="current" type="number" min="0" step="any" required value="${esc(edit?.current ?? 0)}"></div>
        <div class="lif-field"><label for="lif-g-target">Цель</label><input id="lif-g-target" name="target" type="number" min="0.01" step="any" required value="${esc(edit?.target ?? 100)}"></div>
        <div class="lif-field"><label for="lif-g-unit">Единица</label><input id="lif-g-unit" name="unit" type="text" maxlength="20" required placeholder="книг, км, %" value="${esc(edit?.unit ?? '%')}"></div>
        <div class="lif-field"><label for="lif-g-deadline">Дедлайн</label><input id="lif-g-deadline" name="deadline" type="date" value="${esc(edit?.deadline || '')}"></div>
        <div class="lif-form-actions lif-span"><button type="submit" class="lif-btn">${edit ? 'Сохранить' : 'Добавить цель'}</button></div>
      </form>
    </article>`;
  }

  function skillFormHTML(edit) {
    return `<article class="card lif-form-card">
      <div class="row lif-between lif-card-head"><h2>${edit ? 'Редактировать навык' : 'Новый навык'}</h2>${edit ? cancelButton() : ''}</div>
      <form data-form="skill" class="form-grid">
        <div class="lif-field lif-span"><label for="lif-s-title">Навык</label><input id="lif-s-title" name="title" type="text" required maxlength="80" autocomplete="off" placeholder="Например, английский язык" value="${esc(edit?.title || '')}"></div>
        <div class="lif-field"><label for="lif-s-goal">Связанная цель</label><select id="lif-s-goal" name="goalId"><option value="">Без цели</option>${goalOptions(edit?.goalId || '')}</select></div>
        <div class="lif-field"><label for="lif-s-task">Связанная задача</label><select id="lif-s-task" name="taskId">${taskOptions(edit?.taskId || '', false)}</select></div>
        <div class="lif-form-actions lif-span"><button type="submit" class="lif-btn">${edit ? 'Сохранить' : 'Добавить навык'}</button></div>
      </form>
    </article>`;
  }

  /* ---------------------------- habit cards --------------------------- */

  function habitCardHTML(habit, today, dow) {
    const count = Number(habit.history[today]) || 0;
    const active = habit.schedule.includes(dow);
    const done = count >= habit.target;
    const current = habitCurrentStreak(habit, today);
    const best = habitBestStreak(habit, today);
    const rate = habitRateInfo(habit, today, 30);
    const cells = [];
    for (let i = 27; i >= 0; i--) {
      const date = addDays(today, -i);
      const value = Number(habit.history[date]) || 0;
      const planned = date >= habit.createdAt && habit.schedule.includes(weekdayIndex(date));
      let cls = value >= habit.target ? 'is-done' : value > 0 ? 'is-partial' : planned ? 'is-missed' : 'is-off';
      if (date === today) cls += ' is-today';
      const description = date < habit.createdAt ? 'до создания привычки' : !planned ? 'отдых по графику' : `${value} из ${habit.target}`;
      cells.push(`<span class="lif-history-cell ${cls}" title="${esc(dateLabel(date))}: ${esc(description)}"></span>`);
    }
    const status = !active
      ? '<span class="lif-badge lif-badge-neutral">Сегодня отдых</span>'
      : done
        ? '<span class="lif-badge lif-badge-ok">✓ Выполнено</span>'
        : '<span class="lif-muted lif-small">Отметьте прогресс</span>';
    return `<article class="card lif-item lif-habit">
      <div class="row lif-between lif-item-head">
        <div class="lif-item-main">
          <div class="lif-chip-row"><h3>${esc(habit.name)}</h3>${active && done ? '<span class="lif-badge lif-badge-ok">✓ Готово</span>' : ''}</div>
          <p class="lif-meta">${esc(scheduleLabel(habit.schedule))} · цель ${esc(fmtNum(habit.target))} ${esc(plural(habit.target, 'раз', 'раза', 'раз'))} в день</p>
        </div>
        <div class="row lif-actions">
          <button type="button" class="lif-icon-btn" data-action="edit" data-kind="habit" data-id="${habit.id}" aria-label="Редактировать привычку: ${esc(habit.name)}" title="Редактировать">✎</button>
          <button type="button" class="lif-icon-btn lif-icon-danger" data-action="delete" data-kind="habit" data-id="${habit.id}" aria-label="Удалить привычку: ${esc(habit.name)}" title="Удалить">🗑</button>
        </div>
      </div>
      <div class="lif-habit-today">
        <button type="button" class="lif-step-btn" data-action="habit-inc" data-id="${habit.id}" data-delta="-1"${!active || count <= 0 ? ' disabled' : ''} aria-label="Уменьшить счётчик привычки: ${esc(habit.name)}">−</button>
        <div class="lif-habit-counter"><strong>${count}</strong><span> / ${esc(fmtNum(habit.target))}</span></div>
        <button type="button" class="lif-step-btn" data-action="habit-inc" data-id="${habit.id}" data-delta="1"${!active || count >= habit.target ? ' disabled' : ''} aria-label="Увеличить счётчик привычки: ${esc(habit.name)}">+</button>
        <div class="lif-habit-status">${status}</div>
      </div>
      <progress value="${count}" max="${habit.target}" aria-label="Прогресс привычки за сегодня"></progress>
      <div class="lif-chip-row" style="margin-top:10px">
        <span class="lif-chip">Серия: <strong>${current}</strong></span>
        <span class="lif-chip">🏆 Лучшая: <strong>${best}</strong></span>
        <span class="lif-chip">📅 30 дней: <strong>${rate.planned ? `${rate.rate}%` : '—'}</strong></span>
      </div>
      <div class="lif-history-head"><span class="lif-muted lif-small">Последние 28 дней</span><span class="lif-muted lif-small">${dateLabel(addDays(today, -27))} — ${dateLabel(today)}</span></div>
      <div class="lif-history" role="img" aria-label="История выполнения привычки за 28 дней">${cells.join('')}</div>
    </article>`;
  }

  /* ---------------------------- habits page --------------------------- */

  function habitsHTML(today) {
    const dow = weekdayIndex(today);
    const edit = ui.edit?.kind === 'habit' ? state.habits.find(h => h.id === ui.edit.id) || null : null;
    const activeToday = state.habits.filter(h => h.schedule.includes(dow));
    const doneToday = activeToday.filter(h => habitDone(h, today)).length;
    let planned = 0;
    let done = 0;
    let bestCurrent = 0;
    let bestEver = 0;
    for (const h of state.habits) {
      const r = habitRateInfo(h, today, 30);
      planned += r.planned;
      done += r.done;
      bestCurrent = Math.max(bestCurrent, habitCurrentStreak(h, today));
      bestEver = Math.max(bestEver, habitBestStreak(h, today));
    }
    const avg = planned ? Math.round((done / planned) * 100) : 0;
    const list = state.habits.length
      ? state.habits.map(h => habitCardHTML(h, today, dow)).join('')
      : emptyHTML('🔁', 'Пока нет привычек', 'Добавьте первую привычку, выберите дни и отмечайте выполнение каждый день.');
    return `${sectionHeadHTML()}
      <div class="split">
        <div class="lif-stack">
          ${habitFormHTML(edit)}
          <div class="lif-list">${list}</div>
        </div>
        <aside class="lif-stack">
          <article class="card">
            <div class="row lif-between lif-card-head"><h2>Сегодня</h2><span class="lif-badge ${activeToday.length && doneToday === activeToday.length ? 'lif-badge-ok' : 'lif-badge-neutral'}">${doneToday} / ${activeToday.length}</span></div>
            <progress value="${doneToday}" max="${Math.max(1, activeToday.length)}" aria-label="Выполнение привычек за сегодня"></progress>
            <p class="lif-meta" style="margin-top:9px">${activeToday.length ? (doneToday === activeToday.length ? 'Все привычки на сегодня выполнены.' : `Осталось выполнить: ${activeToday.length - doneToday}.`) : 'На сегодня привычек по расписанию нет.'}</p>
            <div class="lif-stats" style="margin-top:12px">
              ${statTile('Всего привычек', fmtNum(state.habits.length))}
              ${statTile('Серия сейчас', fmtNum(bestCurrent), plural(bestCurrent, 'день', 'дня', 'дней'))}
              ${statTile('Лучшая серия', fmtNum(bestEver), plural(bestEver, 'день', 'дня', 'дней'))}
              ${statTile('За 30 дней', planned ? `${avg}%` : '—', `${done} из ${planned} плановых`)}
            </div>
          </article>
          <article class="card"><h2>Как это работает</h2><p class="lif-tip" style="margin-top:10px">Привычка отмечается только в свои дни по расписанию. Серия не прерывается в дни отдыха, а достижение дневной цели добавляет опыт и прогресс к достижениям.</p></article>
        </aside>
      </div>`;
  }

  /* ---------------------------- tasks page ---------------------------- */

  function taskDueInfo(task, today) {
    if (task.done) {
      const d = task.completedAt ? localDateFromIso(task.completedAt) : null;
      return { label: d ? `✓ ${dateLabel(d)}` : '✓ Выполнено', cls: 'lif-badge-ok' };
    }
    if (!task.due) return { label: 'Без срока', cls: 'lif-badge-neutral' };
    const diff = daysBetween(today, task.due);
    if (diff < 0) return { label: `⚠ Просрочено · ${dateLabel(task.due)}`, cls: 'lif-badge-danger' };
    if (diff === 0) return { label: '📅 Сегодня', cls: 'lif-badge-warn' };
    if (diff === 1) return { label: '📅 Завтра', cls: 'lif-badge-info' };
    return { label: `📅 ${dateLabel(task.due)}`, cls: 'lif-badge-neutral' };
  }
  function compareTasks(a, b) {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done) {
      const ad = a.due || '9999-12-31';
      const bd = b.due || '9999-12-31';
      if (ad !== bd) return ad < bd ? -1 : 1;
      return (PRIO[b.priority]?.rank || 0) - (PRIO[a.priority]?.rank || 0);
    }
    const ac = a.completedAt ? Date.parse(a.completedAt) : 0;
    const bc = b.completedAt ? Date.parse(b.completedAt) : 0;
    return bc - ac;
  }
  function taskCardHTML(task, today) {
    const due = taskDueInfo(task, today);
    return `<article class="card lif-item lif-task${task.done ? ' is-done' : ''}">
      <div class="row lif-between lif-item-head">
        <div class="row lif-task-main">
          <button type="button" class="lif-check${task.done ? ' is-checked' : ''}" data-action="task-toggle" data-id="${task.id}" aria-pressed="${task.done}" aria-label="${task.done ? 'Вернуть в работу' : 'Выполнить'} задачу: ${esc(task.title)}">${task.done ? '✓' : ''}</button>
          <div class="lif-task-text">
            <h3 class="${task.done ? 'lif-strike' : ''}">${esc(task.title)}</h3>
            <div class="lif-chip-row">
              <span class="lif-badge ${due.cls}">${esc(due.label)}</span>
              <span class="lif-badge lif-prio-${task.priority}">${esc(PRIO[task.priority].label)}</span>
              ${task.repeat !== 'none' ? `<span class="lif-badge lif-badge-neutral">↻ ${esc(REPEAT[task.repeat])}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="row lif-actions">
          <button type="button" class="lif-icon-btn" data-action="edit" data-kind="task" data-id="${task.id}" aria-label="Редактировать задачу: ${esc(task.title)}" title="Редактировать">✎</button>
          <button type="button" class="lif-icon-btn lif-icon-danger" data-action="delete" data-kind="task" data-id="${task.id}" aria-label="Удалить задачу: ${esc(task.title)}" title="Удалить">🗑</button>
        </div>
      </div>
    </article>`;
  }
  function tasksListHTML(tasks, today) {
    if (!tasks.length) return emptyHTML('✅', 'Задач нет', 'Добавьте задачу с проектом, сроком, приоритетом или повтором — она появится здесь.');
    const groups = new Map();
    for (const t of tasks) {
      const project = t.project || 'Без проекта';
      if (!groups.has(project)) groups.set(project, []);
      groups.get(project).push(t);
    }
    const sorted = [...groups.entries()].sort((a, b) => {
      if (a[0] === 'Без проекта') return 1;
      if (b[0] === 'Без проекта') return -1;
      return a[0].localeCompare(b[0], 'ru');
    });
    return sorted.map(([project, items]) => `<section class="lif-group">
      <div class="row lif-between lif-group-head"><h2>${esc(project)}</h2><span class="lif-badge lif-badge-neutral">${items.length}</span></div>
      <div class="lif-list">${[...items].sort(compareTasks).map(t => taskCardHTML(t, today)).join('')}</div>
    </section>`).join('');
  }
  function tasksHTML(today) {
    const edit = ui.edit?.kind === 'task' ? state.tasks.find(t => t.id === ui.edit.id) || null : null;
    const filter = ['all', 'open', 'today', 'overdue', 'done'].includes(ui.taskFilter) ? ui.taskFilter : 'all';
    const counts = {
      all: state.tasks.length,
      open: state.tasks.filter(t => !t.done).length,
      today: state.tasks.filter(t => !t.done && t.due === today).length,
      overdue: state.tasks.filter(t => !t.done && t.due && t.due < today).length,
      done: state.tasks.filter(t => t.done).length,
    };
    const filtered = state.tasks.filter(t => {
      if (filter === 'open') return !t.done;
      if (filter === 'today') return !t.done && t.due === today;
      if (filter === 'overdue') return !t.done && t.due && t.due < today;
      if (filter === 'done') return t.done;
      return true;
    });
    const filters = [['all', 'Все'], ['open', 'Открытые'], ['today', 'Сегодня'], ['overdue', 'Просрочено'], ['done', 'Готово']];
    const repeating = state.tasks.filter(t => !t.done && t.repeat !== 'none').length;
    return `${sectionHeadHTML()}
      <div class="split">
        <div class="lif-stack">
          ${taskFormHTML(edit)}
          <div class="row lif-filter-row" role="group" aria-label="Фильтр задач">${filters.map(([key, label]) => `<button type="button" class="lif-filter${filter === key ? ' is-active' : ''}" data-action="task-filter" data-filter="${key}" aria-pressed="${filter === key}">${label}<span>${counts[key]}</span></button>`).join('')}</div>
          <div class="lif-stack">${tasksListHTML(filtered, today)}</div>
        </div>
        <aside class="lif-stack">
          <article class="card">
            <h2 class="lif-card-head">Сводка</h2>
            <div class="lif-stats">
              ${statTile('Открыто', fmtNum(counts.open))}
              ${statTile('На сегодня', fmtNum(counts.today))}
              ${statTile('Просрочено', fmtNum(counts.overdue))}
              ${statTile('Выполнено', fmtNum(counts.done))}
              ${statTile('С повтором', fmtNum(repeating), 'активных')}
              ${statTile('Закрыто сегодня', fmtNum(state.tasks.filter(t => t.done && t.completedAt && localDateFromIso(t.completedAt) === today).length))}
            </div>
          </article>
          <article class="card"><h2>Повтор задач</h2><p class="lif-tip" style="margin-top:10px">После выполнения повторяющейся задачи создаётся её следующий экземпляр: ежедневно, еженедельно или ежемесячно. Срок следующего экземпляра всегда оказывается в будущем.</p></article>
        </aside>
      </div>`;
  }

  /* ----------------------------- time page ---------------------------- */

  function dayHeading(date, today) {
    const diff = daysBetween(date, today);
    if (diff === 0) return `Сегодня · ${dateLabel(date)}`;
    if (diff === 1) return `Вчера · ${dateLabel(date)}`;
    return dateLabel(date, true);
  }
  function timeEntryHTML(entry) {
    const task = entry.taskId ? state.tasks.find(t => t.id === entry.taskId) : null;
    const startMs = Date.parse(entry.startedAt);
    const endMs = Number.isFinite(startMs) ? startMs + Math.max(0, Number(entry.seconds) || 0) * 1000 : NaN;
    const range = Number.isFinite(startMs) ? `${hmOfDate(new Date(startMs))}–${hmOfDate(new Date(endMs))}` : '—';
    return `<article class="card lif-item lif-entry">
      <div class="row lif-between lif-item-head">
        <div class="lif-item-main">
          <h3>${esc(entry.description)}</h3>
          <div class="lif-chip-row" style="margin-top:6px">
            <span class="lif-badge lif-badge-neutral">🕒 ${esc(range)}</span>
            ${task ? `<span class="lif-badge lif-badge-info">📌 ${esc(task.title)}${task.done ? ' · готово' : ''}</span>` : ''}
          </div>
        </div>
        <div class="row lif-actions">
          <span class="lif-duration">${fmtDuration(entry.seconds)}</span>
          <button type="button" class="lif-icon-btn" data-action="edit" data-kind="time" data-id="${entry.id}" aria-label="Редактировать запись времени: ${esc(entry.description)}" title="Редактировать">✎</button>
          <button type="button" class="lif-icon-btn lif-icon-danger" data-action="delete" data-kind="time" data-id="${entry.id}" aria-label="Удалить запись времени: ${esc(entry.description)}" title="Удалить">🗑</button>
        </div>
      </div>
    </article>`;
  }
  function timeGroupsHTML(today) {
    if (!state.timeEntries.length) return emptyHTML('⏱️', 'Записей пока нет', 'Запустите таймер фокуса или добавьте время вручную — записи сгруппируются по дням.');
    const sorted = [...state.timeEntries].sort((a, b) => (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0));
    const groups = new Map();
    for (const entry of sorted) {
      const date = localDateFromIso(entry.startedAt) || today;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(entry);
    }
    return [...groups.keys()].sort().reverse().map(date => {
      const items = groups.get(date);
      const seconds = items.reduce((sum, e) => sum + (Number(e.seconds) || 0), 0);
      return `<section class="lif-group lif-time-group">
        <div class="row lif-between lif-group-head"><h2>${esc(dayHeading(date, today))}</h2><span class="lif-badge lif-badge-neutral">${fmtDuration(seconds)}</span></div>
        <div class="lif-list">${items.map(timeEntryHTML).join('')}</div>
      </section>`;
    }).join('');
  }
  function timeHTML(today) {
    const edit = ui.edit?.kind === 'time' ? state.timeEntries.find(e => e.id === ui.edit.id) || null : null;
    const week = weekDates(today);
    const weekStart = week[0];
    const weekEnd = week[6];
    let totalSec = 0;
    let todaySec = 0;
    let weekSec = 0;
    for (const entry of state.timeEntries) {
      const sec = Math.max(0, Number(entry.seconds) || 0);
      totalSec += sec;
      const d = localDateFromIso(entry.startedAt);
      if (d === today) todaySec += sec;
      if (d && d >= weekStart && d <= weekEnd) weekSec += sec;
    }
    return `${sectionHeadHTML()}
      <div class="lif-stats">
        ${statTile('Сегодня', fmtDuration(todaySec))}
        ${statTile('За неделю', fmtDuration(weekSec), `${dateLabel(weekStart)} — ${dateLabel(weekEnd)}`)}
        ${statTile('Всего', fmtDuration(totalSec))}
        ${statTile('Записей', fmtNum(state.timeEntries.length))}
      </div>
      ${state.timer ? activeTimerHTML(state.timer) : timerFormHTML()}
      <div class="split">
        <div class="lif-stack">${timeGroupsHTML(today)}</div>
        <aside class="lif-stack">${timeFormHTML(edit, today)}</aside>
      </div>`;
  }

  /* ---------------------------- goals page ---------------------------- */

  function goalDeadlineInfo(goal, today) {
    if (!goal.deadline) return { text: 'Без дедлайна', cls: '' };
    const diff = daysBetween(today, goal.deadline);
    if (diff < 0) return { text: `просрочено на ${-diff} ${plural(-diff, 'день', 'дня', 'дней')}`, cls: 'lif-badge-danger' };
    if (diff === 0) return { text: 'срок сегодня', cls: 'lif-badge-warn' };
    return { text: `${diff} ${plural(diff, 'день', 'дня', 'дней')} до дедлайна`, cls: 'lif-badge-neutral' };
  }
  function goalCardHTML(goal, today) {
    const pct = goalPct(goal);
    const done = goalDone(goal);
    const deadline = goalDeadlineInfo(goal, today);
    const msDone = goal.milestones.filter(m => m.done).length;
    const milestones = goal.milestones.length
      ? goal.milestones.map(m => `<div class="lif-milestone${m.done ? ' is-done' : ''}">
          <button type="button" class="lif-check lif-check-sm${m.done ? ' is-checked' : ''}" data-action="milestone-toggle" data-id="${goal.id}" data-mid="${m.id}" aria-pressed="${m.done}" aria-label="${m.done ? 'Снять отметку с этапа' : 'Выполнить этап'}: ${esc(m.title)}">${m.done ? '✓' : ''}</button>
          <span class="lif-milestone-title">${esc(m.title)}</span>
          <button type="button" class="lif-icon-btn lif-icon-btn-sm lif-icon-danger" data-action="delete" data-kind="milestone" data-id="${goal.id}" data-sub="${m.id}" aria-label="Удалить этап: ${esc(m.title)}" title="Удалить этап">✕</button>
        </div>`).join('')
      : '<p class="lif-meta">Разбейте цель на небольшие этапы — так проще двигаться вперёд.</p>';
    return `<article class="card lif-item lif-goal">
      <div class="row lif-between lif-item-head">
        <div class="lif-item-main">
          <div class="lif-chip-row"><h3>${esc(goal.title)}</h3>${done ? '<span class="lif-badge lif-badge-ok">🎉 Достигнута</span>' : ''}</div>
          ${goal.description ? `<p class="lif-meta" style="margin-top:5px">${esc(goal.description)}</p>` : ''}
        </div>
        <div class="row lif-actions">
          <button type="button" class="lif-icon-btn" data-action="edit" data-kind="goal" data-id="${goal.id}" aria-label="Редактировать цель: ${esc(goal.title)}" title="Редактировать">✎</button>
          <button type="button" class="lif-icon-btn lif-icon-danger" data-action="delete" data-kind="goal" data-id="${goal.id}" aria-label="Удалить цель: ${esc(goal.title)}" title="Удалить">🗑</button>
        </div>
      </div>
      <div class="lif-goal-progress">
        <div class="row lif-between"><span class="lif-meta">${esc(fmtNum(goal.current))} / ${esc(fmtNum(goal.target))} ${esc(goal.unit)}</span><strong>${pct}%</strong></div>
        <progress value="${pct}" max="100" aria-label="Прогресс цели ${esc(goal.title)}"></progress>
        <div class="row lif-between lif-meta"><span>📅 ${goal.deadline ? esc(dateLabel(goal.deadline, true)) : 'Без дедлайна'}</span><span class="lif-badge ${deadline.cls}">${esc(deadline.text)}</span></div>
      </div>
      <div class="row lif-goal-tools">
        <button type="button" class="lif-btn lif-btn-soft lif-btn-sm" data-action="goal-inc" data-id="${goal.id}" data-delta="-1"${goal.current <= 0 ? ' disabled' : ''} aria-label="Уменьшить прогресс цели">−1</button>
        <button type="button" class="lif-btn lif-btn-soft lif-btn-sm" data-action="goal-inc" data-id="${goal.id}" data-delta="1"${done ? ' disabled' : ''} aria-label="Увеличить прогресс цели">+1</button>
        <form class="row lif-goal-set" data-form="goal-progress" data-id="${goal.id}">
          <input type="number" name="current" min="0" max="${goal.target}" step="any" required value="${esc(goal.current)}" aria-label="Текущий прогресс цели ${esc(goal.title)}">
          <button type="submit" class="lif-btn lif-btn-soft lif-btn-sm">Записать</button>
        </form>
      </div>
      <div class="lif-milestones">
        <div class="row lif-between"><h4>Этапы</h4><span class="lif-muted lif-small">${msDone} / ${goal.milestones.length}</span></div>
        ${milestones}
        <form class="lif-inline-form" data-form="milestone-add" data-goal="${goal.id}">
          <input type="text" name="title" required maxlength="100" autocomplete="off" placeholder="Новый этап..." aria-label="Название нового этапа">
          <button type="submit" class="lif-btn lif-btn-soft lif-btn-sm">+ Этап</button>
        </form>
      </div>
    </article>`;
  }
  function goalsHTML(today) {
    const edit = ui.edit?.kind === 'goal' ? state.goals.find(g => g.id === ui.edit.id) || null : null;
    const summary = goalsSummary(state);
    const list = state.goals.length
      ? state.goals.map(g => goalCardHTML(g, today)).join('')
      : emptyHTML('🎯', 'Пока нет целей', 'Сформулируйте цель, задайте измеримый ориентир и добавьте первые этапы.');
    return `${sectionHeadHTML()}
      <div class="split">
        <div class="lif-stack">
          ${goalFormHTML(edit)}
          <div class="lif-list">${list}</div>
        </div>
        <aside class="lif-stack">
          <article class="card">
            <h2 class="lif-card-head">Прогресс целей</h2>
            <div class="lif-stats">
              ${statTile('Средний прогресс', `${summary.avg}%`)}
              ${statTile('Достигнуто', `${summary.achieved} / ${summary.total}`)}
              ${statTile('Этапы', `${summary.msDone} / ${summary.msTotal}`, 'выполнено')}
            </div>
          </article>
          <article class="card"><h2>Про этапы и прогресс</h2><p class="lif-tip" style="margin-top:10px">Основной прогресс считается от текущего значения к цели. Этапы — это чек-лист шагов: отмечайте их по мере выполнения, и они приносят дополнительный опыт.</p></article>
        </aside>
      </div>`;
  }

  /* ---------------------------- skills page --------------------------- */

  function skillCardHTML(skill, today) {
    const goal = skill.goalId ? state.goals.find(g => g.id === skill.goalId) : null;
    const task = skill.taskId ? state.tasks.find(t => t.id === skill.taskId) : null;
    const week = weekDates(today);
    let totalMin = 0;
    let weekMin = 0;
    for (const p of skill.log) {
      totalMin += p.minutes;
      if (p.date >= week[0] && p.date <= week[6]) weekMin += p.minutes;
    }
    const sortedLog = skill.log.map((p, index) => ({ p, index })).sort((a, b) => b.p.date.localeCompare(a.p.date) || b.index - a.index).map(x => x.p);
    const links = [
      goal ? `<button type="button" class="lif-badge lif-badge-info lif-link-badge" data-action="nav" data-section="goals" title="Открыть цели">🎯 ${esc(goal.title)} · ${goalPct(goal)}%</button>` : '',
      task ? `<button type="button" class="lif-badge ${task.done ? 'lif-badge-ok' : 'lif-badge-neutral'} lif-link-badge" data-action="nav" data-section="tasks" title="Открыть задачи">✅ ${esc(task.title)}${task.done ? ' · готово' : ''}</button>` : '',
    ].filter(Boolean).join('');
    const logHTML = sortedLog.length
      ? `<details class="lif-details" open><summary>История практики · ${sortedLog.length}</summary><div class="lif-log-list">${sortedLog.map(p => `<div class="lif-log-row">
          <div class="lif-log-main"><strong>${fmtMinutes(p.minutes)}</strong><span class="lif-meta">${esc(dateLabel(p.date))}${p.note ? ` · ${esc(p.note)}` : ''}</span></div>
          <button type="button" class="lif-icon-btn lif-icon-btn-sm lif-icon-danger" data-action="delete" data-kind="practice" data-id="${skill.id}" data-sub="${p.id}" aria-label="Удалить запись практики" title="Удалить">✕</button>
        </div>`).join('')}</div></details>`
      : '<p class="lif-meta" style="margin-top:10px">Практика ещё не записана.</p>';
    return `<article class="card lif-item lif-skill">
      <div class="row lif-between lif-item-head">
        <div class="lif-item-main">
          <h3>${esc(skill.title)}</h3>
          <div class="lif-chip-row" style="margin-top:6px">${links || '<span class="lif-muted lif-small">Нет привязки к цели или задаче</span>'}</div>
        </div>
        <div class="row lif-actions">
          <button type="button" class="lif-icon-btn" data-action="edit" data-kind="skill" data-id="${skill.id}" aria-label="Редактировать навык: ${esc(skill.title)}" title="Редактировать">✎</button>
          <button type="button" class="lif-icon-btn lif-icon-danger" data-action="delete" data-kind="skill" data-id="${skill.id}" aria-label="Удалить навык: ${esc(skill.title)}" title="Удалить">🗑</button>
        </div>
      </div>
      <div class="lif-stats" style="margin-top:12px">
        ${statTile('Всего практики', fmtMinutes(totalMin))}
        ${statTile('Сессий', fmtNum(skill.log.length))}
        ${statTile('За неделю', fmtMinutes(weekMin))}
      </div>
      ${logHTML}
      <form data-form="practice" data-skill="${skill.id}" class="form-grid lif-practice-form">
        <div class="lif-field"><label for="lif-p-date-${skill.id}">Дата</label><input id="lif-p-date-${skill.id}" name="date" type="date" required value="${today}" max="${today}"></div>
        <div class="lif-field"><label for="lif-p-min-${skill.id}">Минут</label><input id="lif-p-min-${skill.id}" name="minutes" type="number" min="1" max="1440" step="1" required placeholder="30" value="30"></div>
        <div class="lif-field"><label for="lif-p-note-${skill.id}">Заметка</label><input id="lif-p-note-${skill.id}" name="note" type="text" maxlength="160" autocomplete="off" placeholder="Что делали?"></div>
        <div class="lif-form-actions"><button type="submit" class="lif-btn lif-btn-soft">+ Записать практику</button></div>
      </form>
    </article>`;
  }
  function skillsHTML(today) {
    const edit = ui.edit?.kind === 'skill' ? state.skills.find(s => s.id === ui.edit.id) || null : null;
    let totalMin = 0;
    let sessions = 0;
    let linked = 0;
    for (const s of state.skills) {
      sessions += s.log.length;
      for (const p of s.log) totalMin += p.minutes;
      if (s.goalId || s.taskId) linked++;
    }
    const list = state.skills.length
      ? state.skills.map(s => skillCardHTML(s, today)).join('')
      : emptyHTML('🧠', 'Пока нет навыков', 'Добавьте навык, свяжите его с целью или задачей и записывайте минуты практики.');
    return `${sectionHeadHTML()}
      <div class="split">
        <div class="lif-stack">
          ${skillFormHTML(edit)}
          <div class="lif-list">${list}</div>
        </div>
        <aside class="lif-stack">
          <article class="card">
            <h2 class="lif-card-head">Сводка навыков</h2>
            <div class="lif-stats">
              ${statTile('Навыков', fmtNum(state.skills.length))}
              ${statTile('Практика', fmtMinutes(totalMin))}
              ${statTile('Сессий', fmtNum(sessions))}
              ${statTile('Связано', `${linked} / ${state.skills.length}`, 'с целями или задачами')}
            </div>
          </article>
          <article class="card"><h2>Связи и усилия</h2><p class="lif-tip" style="margin-top:10px">Навык можно привязать к цели и задаче — их прогресс и статус видны прямо в карточке. Каждая запись практики добавляет минуты, сессии и опыт.</p></article>
        </aside>
      </div>`;
  }

  /* --------------------------- overview page -------------------------- */

  function deskHeading(key, title, count = '', add = '') {
    const label = add === 'task' ? 'Добавить задачу на сегодня' : 'Добавить привычку';
    return `<div class="desk-heading">
      <h2><a href="#${key}">${icon(key)}${title}${add ? '' : `<span class="desk-arrow">${icon('arrow')}</span>`}</a></h2>
      ${count ? `<span class="desk-count">${count}</span>` : ''}
      ${add
        ? `<button type="button" data-action="open-form" data-open="${add}" title="${label}" aria-label="${label}">${icon('plus')}</button>`
        : ''}
    </div>`;
  }

  function financeCardHTML() {
    if (!finance) return '';
    const { total, expense, income, currency, expenses = [] } = finance;
    const money = n => Number.isFinite(n) ? esc(fmtMoney(n, currency)) : '—';
    let offset = 0;
    const arcs = expenses.map(({share, name, color, amount}) => {
      const length = share * 100;
      const arc = `<circle cx="50" cy="50" r="41" pathLength="100" stroke="${color}"
        stroke-dasharray="${length} ${100-length}" stroke-dashoffset="${-offset}">
        <title>${esc(name)} · ${money(amount)}</title></circle>`;
      offset += length;
      return arc;
    }).join('');
    return `<article class="card desk-finance">
      ${deskHeading('finance', 'Финансы')}
      <div class="desk-money">
        <svg viewBox="0 0 100 100" role="img" aria-label="${expenses.length ? 'Расходы по категориям за всё время' : 'Пока нет расходов'}">
          <g transform="rotate(-90 50 50)" fill="none" stroke-width="16">
            <circle cx="50" cy="50" r="41" stroke="#30374c"/>${arcs}
          </g>
        </svg>
        <div><span>Баланс</span><strong>${money(total)}</strong>
          <span>Расходы за всё время</span><b>${money(expense)}</b>
          <small>Доходы за всё время · ${money(income)}</small>
        </div>
      </div>
    </article>`;
  }

  function goalsCardHTML() {
    const goals = [...state.goals].sort((a,b) => Number(goalDone(a)) - Number(goalDone(b)));
    return `<article class="card desk-goals">
      ${deskHeading('goals', 'Цели')}
      ${goals.slice(0, 2).map(g => `<div class="desk-goal">
        <div><span>${esc(g.title)}</span><span>${fmtNum(g.current)} из ${fmtNum(g.target)} ${esc(g.unit)}</span></div>
        <progress value="${goalPct(g)}" max="100" aria-label="${esc(g.title)}"></progress>
      </div>`).join('') || '<div class="desk-empty">Задайте цель и единицу измерения, чтобы видеть прогресс.<a href="#goals">Добавить цель</a></div>'}
      ${goals.length > 2 ? `<a href="#goals" class="desk-more">Все цели · ${goals.length} →</a>` : ''}
    </article>`;
  }

  function taskRowHTML(task, today) {
    const overdue = task.due < today && !task.done;
    const label = task.done ? 'Вернуть в работу' : 'Выполнить';
    const meta = [task.project, task.priority === 'high' ? 'Высокий приоритет' : '',
      task.repeat !== 'none' ? REPEAT[task.repeat] : ''].filter(Boolean).join(' · ');
    return `<div class="desk-task">
      <button type="button" data-action="task-toggle" data-id="${task.id}" aria-pressed="${task.done}"
        aria-label="${label} задачу: ${esc(task.title)}">
        <span class="desk-box">${task.done ? icon('check') : ''}</span>
        <span><span class="desk-title">${esc(task.title)}</span>
          ${overdue ? `<small class="desk-late">Просрочено · ${dateLabel(task.due)}</small>` : ''}
        </span>
      </button>
      ${meta ? `<span class="desk-meta">${esc(meta)}</span>` : ''}
    </div>`;
  }

  function habitRowHTML(h, week, today) {
    const count = Number(h.history[today]) || 0;
    const multiple = h.target > 1 && habitActive(h, today);
    const cells = week.map(d => {
      const active = habitActive(h, d);
      const done = habitDone(h, d);
      const value = h.history[d] || 0;
      const day = d === today && active;
      const rest = !active || d < h.createdAt;
      const status = done ? 'Выполнено' : rest ? 'Вне расписания' : d > today ? 'Запланировано'
        : value ? `${value} из ${h.target}` : day ? 'Сегодня' : 'Пропуск';
      const style = done ? 'done' : rest ? 'rest' : d > today ? 'future' : value ? 'partial' : day ? 'ready' : 'miss';
      const mark = day && done ? icon('check') : day && !multiple ? icon('plus') : style === 'rest' ? '–' : '';
      const fill = style === 'partial' ? ` style="--fill:${100 * value / h.target}%"` : '';
      const box = `<span class="habit-cell ${style}"${fill}>${mark}</span>`;
      const description = `${dateLabel(d)} · ${status}`;
      if (!day) return `<span role="img" aria-label="${description}" title="${description}">${box}</span>`;
      if (multiple && done) return `<span class="today-cell" title="${description}">${box}</span>`;
      const label = done ? 'Отменить отметку' : multiple ? 'Увеличить счётчик' : 'Выполнить привычку';
      return `<button type="button" data-action="habit-inc" data-id="${h.id}" data-delta="${done ? -1 : 1}"
        aria-label="${label}: ${esc(h.name)}" title="${label}" class="today-cell">${box}</button>`;
    }).join('');
    const counter = multiple ? `<span class="desk-step">
      <button type="button" data-action="habit-inc" data-id="${h.id}" data-delta="-1" aria-label="Уменьшить счётчик: ${esc(h.name)}"${count ? '' : ' disabled'}>−</button>
      ${count}/${h.target}
      <button type="button" data-action="habit-inc" data-id="${h.id}" data-delta="1" aria-label="Добавить повтор: ${esc(h.name)}"${count >= h.target ? ' disabled' : ''}>+</button>
    </span>` : '';
    return `<div class="desk-habit"><div>${esc(h.name)}${counter}</div>${cells}</div>`;
  }

  function dailyActionsHTML(today, week) {
    const habits = state.habits.filter(h => habitActive(h, today));
    // Keep a late task visible on the day of completion so it can be undone.
    const tasks = state.tasks.filter(t => t.due === today || (t.due && t.due < today &&
      (!t.done || localDateFromIso(t.completedAt) === today))).sort((a,b) =>
        Number(a.done) - Number(b.done) || a.due.localeCompare(b.due) || PRIO[b.priority].rank - PRIO[a.priority].rank);
    const checked = tasks.filter(t => t.done).length;
    const completedHabits = habits.filter(h => habitDone(h, today)).length;
    const done = checked + completedHabits;
    const total = tasks.length + habits.length;
    const summary = `Сегодня · ${done} из ${total}`;
    const timer = state.timer;
    const timedTask = timer && state.tasks.find(t => t.id === timer.taskId);
    const unscheduled = state.tasks.filter(t => !t.due && !t.done).length;
    const cards = `<article class="card desk-tasks">
      ${deskHeading('tasks', 'Задачи на сегодня', `${checked} из ${tasks.length}`, 'task')}
      ${timer ? `<div class="desk-running">${icon('time')}<span>${esc(timer.description)}${timedTask ? ` · ${esc(timedTask.title)}` : ''}</span>
        <time data-timer-elapsed>${fmtClock((Date.now()-Date.parse(timer.startedAt))/1000)}</time>
        <button type="button" data-action="timer-stop">Стоп</button></div>` : ''}
      ${tasks.map(t => taskRowHTML(t, today)).join('') ||
        '<div class="desk-empty">На сегодня задач нет.<button data-action="open-form" data-open="task">Добавить задачу</button></div>'}
      ${unscheduled ? `<a class="desk-more" href="#tasks">Без срока · ${unscheduled} в разделе «Задачи» →</a>` : ''}
    </article>
    <article class="card desk-habits">
      ${deskHeading('habits', 'Привычки', '', 'habit')}
      ${state.habits.length ? `<div class="desk-habit desk-days"><span>${completedHabits} из ${habits.length} сегодня</span>
        ${week.map((d, i) => `<span${d === today ? ' aria-current="date"' : ''}>${WEEKDAYS[i].short}</span>`).join('')}
      </div>
      ${[...state.habits].sort((a,b) => Number(habitActive(b,today))-Number(habitActive(a,today))).map(h => habitRowHTML(h, week, today)).join('')}`
      : '<div class="desk-empty">Здесь появятся отметки за неделю.<button data-action="open-form" data-open="habit">Добавить привычку</button></div>'}
    </article>`;
    return { cards, summary };
  }

  function weeklyChartHTML(insights, today) {
    const max = Math.max(1, ...insights.week.map(d => {
      const s = insights.dayStats.get(d);
      return s.habits + s.tasks;
    }));
    return insights.week.map((d, index) => {
      const s = insights.dayStats.get(d);
      const actions = s.habits + s.tasks;
      const height = actions ? Math.max(8, Math.round((actions / max) * 100)) : 3;
      const title = `${dateLabel(d)}: привычки ${s.habits}, задачи ${s.tasks}, фокус ${fmtMinutes(s.focusSec / 60)}, практика ${fmtMinutes(s.practiceMin)}`;
      return `<div class="lif-chart-col">
        <span class="lif-chart-val">${actions || '·'}</span>
        <div class="lif-chart-track"><div class="lif-chart-bar${actions ? '' : ' is-empty'}" style="height:${height}%" title="${esc(title)}"></div></div>
        <span class="lif-chart-day${d === today ? ' is-today' : ''}">${WEEKDAYS[index].short}</span>
        <span class="lif-chart-date">${parseInt(d.slice(8, 10), 10)}</span>
      </div>`;
    }).join('');
  }

  function greeting() {
    const hour = new Date().getHours();
    return hour < 5 ? 'Доброй ночи!' : hour < 12 ? 'Доброе утро!' : hour < 18 ? 'Добрый день!' : 'Добрый вечер!';
  }

  function overviewHTML(today) {
    const insights = computeInsights(state, today);
    const streakText = insights.bestCurrent > 0
      ? `Серия: ${insights.bestCurrent} ${plural(insights.bestCurrent, 'день', 'дня', 'дней')}`
      : 'Серия появится с первой отметки';
    const breakdown = insights.parts.length
      ? `<div class="lif-chip-row lif-xp-parts">${insights.parts.map(p => `<span class="lif-chip">${esc(p.label)} <strong>+${fmtNum(p.xp)} XP</strong></span>`).join('')}</div>`
      : '';
    const achievements = `<article class="card">
      <div class="row lif-between lif-card-head"><h2>${icon("medal")}Достижения</h2><span class="lif-badge lif-badge-warn">${insights.unlockedCount} / ${insights.achievements.length}</span></div>
      <div class="lif-achievements">${insights.achievements.map(a => `<div class="lif-achievement${a.unlocked ? ' is-unlocked' : ''}">
        <span class="lif-achievement-icon" aria-hidden="true">${icon("medal")}</span>
        <div><strong>${esc(a.title)}</strong><p>${esc(a.desc)}</p></div>
      </div>`).join('')}</div>
    </article>`;
    const {cards, summary} = dailyActionsHTML(today, insights.week);
    const status = document.querySelector('#day-summary');
    if (status) status.textContent = summary;
    return `<header class="desk-view">
        <div class="desk-date"><time data-clock>${currentTimeHM()}</time>${esc(dateLong())}<small role="status">${summary}</small></div>
        <div class="desk-level">
          <h1 data-greeting>${greeting()}</h1>
          <div><span>Уровень ${insights.level}</span><span>${fmtNum(insights.inLevel)} / ${fmtNum(insights.need)} XP</span></div>
          <progress value="${insights.inLevel}" max="${insights.need}" aria-label="Прогресс до уровня ${insights.level+1}"></progress>
          <small>${esc(insights.title)} · ${fmtNum(insights.xp)} XP всего</small>
        </div>
      </header>
      <div class="desk-grid">
        ${cards}
        ${goalsCardHTML()}
        ${financeCardHTML()}
      </div>
      <dialog class="desk-dialog" aria-labelledby="desk-form-title"></dialog>
      <details class="desk-details">
        <summary>Неделя и достижения <span>${insights.unlockedCount} из ${insights.achievements.length}</span></summary>
        <p class="lif-muted">${esc(streakText)}</p>
        ${breakdown}
        <div class="split">
          <article class="card">
            <div class="row lif-between lif-card-head"><div><h2>${icon("overview")}Неделя</h2><p class="lif-meta">${esc(dateLabel(insights.week[0]))} — ${esc(dateLabel(insights.week[6], true))}</p></div><span class="lif-badge lif-badge-neutral">Пн–Вс</span></div>
            <div class="lif-stats">
              ${statTile('Привычки', fmtNum(insights.weekly.habits), 'выполнено за неделю')}
              ${statTile('Задачи', fmtNum(insights.weekly.tasks), 'закрыто за неделю')}
              ${statTile('Фокус', fmtMinutes(insights.weekly.focusMin), 'учтённое время')}
              ${statTile('Практика', fmtMinutes(insights.weekly.practiceMin), 'минут за неделю')}
            </div>
            <div class="lif-chart" role="img" aria-label="График выполненных привычек и задач по дням недели">${weeklyChartHTML(insights, today)}</div>
            <p class="lif-meta lif-small" style="margin-top:8px">Высота столбца — выполненные привычки и задачи за день. Фокус и практика учтены в показателях выше.</p>
          </article>
          ${achievements}
        </div>
      </details>`;
  }

  /* --------------------------- event handling ------------------------- */

  function save() {
    try {
      records.write(state);
    } catch (error) {
      state = records.read();
      ui.notice = { type: 'error', text: error.message };
    }
  }

  function askConfirm(message) {
    try {
      return typeof globalThis.confirm === 'function' ? !!globalThis.confirm(message) : false;
    } catch {
      return false;
    }
  }

  function goTo(section) {
    if (!SECTIONS.includes(section)) return;
    location.hash = section;
    currentSection = section;
    ui.edit = null;
    ui.notice = null;
    render();
  }

  function handleDelete(kind, id, sub) {
    let message = '';
    let lookup = null;
    if (kind === 'habit') {
      lookup = state.habits.find(x => x.id === id);
      if (lookup) message = `Удалить привычку «${lookup.name}»? Вся история отметок будет удалена.`;
    } else if (kind === 'task') {
      lookup = state.tasks.find(x => x.id === id);
      if (lookup) message = `Удалить задачу «${lookup.title}»?`;
    } else if (kind === 'time') {
      lookup = state.timeEntries.find(x => x.id === id);
      if (lookup) message = `Удалить запись времени «${lookup.description}»?`;
    } else if (kind === 'goal') {
      lookup = state.goals.find(x => x.id === id);
      if (lookup) message = `Удалить цель «${lookup.title}»? Этапы и прогресс будут удалены.`;
    } else if (kind === 'skill') {
      lookup = state.skills.find(x => x.id === id);
      if (lookup) message = `Удалить навык «${lookup.title}»? История практики будет удалена.`;
    } else if (kind === 'milestone') {
      const goal = state.goals.find(x => x.id === id);
      const milestone = goal?.milestones.find(m => m.id === sub);
      if (milestone) {
        lookup = milestone;
        message = `Удалить этап «${milestone.title}»?`;
      }
    } else if (kind === 'practice') {
      const skill = state.skills.find(x => x.id === id);
      const entry = skill?.log.find(p => p.id === sub);
      if (entry) {
        lookup = entry;
        message = 'Удалить запись о практике?';
      }
    }
    if (!lookup || !askConfirm(message)) return;

    if (kind === 'habit') {
      state.habits = state.habits.filter(x => x.id !== id);
    } else if (kind === 'task') {
      state.tasks = state.tasks.filter(x => x.id !== id);
      for (const s of state.skills) if (s.taskId === id) s.taskId = null;
      for (const e of state.timeEntries) if (e.taskId === id) e.taskId = null;
      if (state.timer && state.timer.taskId === id) state.timer.taskId = null;
    } else if (kind === 'time') {
      state.timeEntries = state.timeEntries.filter(x => x.id !== id);
    } else if (kind === 'goal') {
      state.goals = state.goals.filter(x => x.id !== id);
      for (const s of state.skills) if (s.goalId === id) s.goalId = null;
    } else if (kind === 'skill') {
      state.skills = state.skills.filter(x => x.id !== id);
    } else if (kind === 'milestone') {
      const goal = state.goals.find(x => x.id === id);
      if (goal) goal.milestones = goal.milestones.filter(m => m.id !== sub);
    } else if (kind === 'practice') {
      const skill = state.skills.find(x => x.id === id);
      if (skill) skill.log = skill.log.filter(p => p.id !== sub);
    }
    if (ui.edit && ui.edit.kind === kind && ui.edit.id === id) ui.edit = null;
    ui.notice = null;
    save();
    render();
  }

  function onClick(event) {
    const target = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-action]') : null;
    if (!target || !root.contains(target)) return;
    const action = target.dataset.action;
    if (action === 'open-form') {
      const dialog = root.querySelector('.desk-dialog');
      const task = target.dataset.open === 'task';
      dialog.innerHTML = `<button class="desk-close" aria-label="Закрыть" data-action="close-form">${icon('close')}</button>
        ${task ? taskFormHTML() : habitFormHTML()}<output role="alert"></output>`;
      const title = dialog.querySelector('h2');
      title.id = 'desk-form-title';
      if (task) {
        title.textContent = 'Задача на сегодня';
        const due = dialog.querySelector('[name=due]');
        due.value = todayStr();
        due.closest('.lif-field').hidden = true;
      }
      dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
      dialog.showModal();
      dialog.querySelector('input').focus();
      return;
    }
    if (action === 'close-form') {
      target.closest('dialog').close();
      return;
    }
    if (action === 'nav') {
      goTo(target.dataset.section);
      return;
    }
    if (action === 'task-filter') {
      const next = target.dataset.filter;
      if (['all', 'open', 'today', 'overdue', 'done'].includes(next)) {
        ui.taskFilter = next;
        ui.notice = null;
        render();
      }
      return;
    }
    ui.notice = null;
    if (action === 'edit') {
      const kind = target.dataset.kind;
      const id = target.dataset.id;
      const map = { habit: state.habits, task: state.tasks, time: state.timeEntries, goal: state.goals, skill: state.skills };
      if (map[kind] && map[kind].some(x => x.id === id)) {
        ui.edit = { kind, id };
        render();
      }
      return;
    }
    if (action === 'cancel-edit') {
      ui.edit = null;
      render();
      return;
    }
    if (action === 'habit-inc') {
      const habit = state.habits.find(h => h.id === target.dataset.id);
      if (!habit) return;
      const today = todayStr();
      if (!habitActive(habit, today)) return;
      const delta = Number(target.dataset.delta) || 0;
      const current = Number(habit.history[today]) || 0;
      const next = Math.max(0, Math.min(habit.target, current + delta));
      if (next === current) return;
      if (next > 0) habit.history[today] = next;
      else delete habit.history[today];
      save();
      render();
      return;
    }
    if (action === 'task-toggle') {
      const task = state.tasks.find(t => t.id === target.dataset.id);
      if (!task) return;
      if (task.done) {
        task.done = false;
        task.completedAt = null;
        save();
        render();
        return;
      }
      const today = todayStr();
      task.done = true;
      task.completedAt = new Date().toISOString();
      if (task.repeat !== 'none' && !state.tasks.some(t => t.id === task.nextTaskId)) {
        // Undo changes the checkmark, not the already scheduled next task.
        const due = nextRepeatDue(task, today);
        task.nextTaskId = uid('t');
        state.tasks.push({
          id: task.nextTaskId,
          title: task.title,
          project: task.project,
          due,
          priority: task.priority,
          repeat: task.repeat,
          done: false,
          completedAt: null,
          createdAt: new Date().toISOString(),
        });
        ui.notice = { type: 'ok', text: `Следующая задача по повтору: ${dateLabel(due, true)}.` };
      }
      save();
      render();
      return;
    }
    if (action === 'timer-stop') {
      const timer = state.timer;
      if (!timer) return;
      const startMs = new Date(timer.startedAt).getTime();
      const seconds = Math.max(1, Math.floor((Date.now() - startMs) / 1000));
      state.timeEntries.push({
        id: uid('e'),
        description: timer.description || 'Фокус-сессия',
        taskId: validTaskRef(timer.taskId),
        startedAt: timer.startedAt,
        seconds,
      });
      state.timer = null;
      ui.notice = { type: 'ok', text: `Сессия сохранена: ${fmtDuration(seconds)}.` };
      save();
      render();
      return;
    }
    if (action === 'timer-discard') {
      if (!state.timer || !askConfirm('Сбросить активный таймер без сохранения?')) return;
      state.timer = null;
      save();
      render();
      return;
    }
    if (action === 'goal-inc') {
      const goal = state.goals.find(g => g.id === target.dataset.id);
      if (!goal) return;
      const wasDone = goalDone(goal);
      const delta = Number(target.dataset.delta) || 0;
      goal.current = Math.min(goal.target, Math.max(0, goal.current + delta));
      if (!wasDone && goalDone(goal)) ui.notice = { type: 'ok', text: `Цель «${goal.title}» достигнута! 🎉` };
      save();
      render();
      return;
    }
    if (action === 'milestone-toggle') {
      const goal = state.goals.find(g => g.id === target.dataset.id);
      const milestone = goal?.milestones.find(m => m.id === target.dataset.mid);
      if (!milestone) return;
      milestone.done = !milestone.done;
      save();
      render();
      return;
    }
    if (action === 'delete') {
      handleDelete(target.dataset.kind, target.dataset.id, target.dataset.sub);
    }
  }

  function handleSubmit(form) {
    const kind = form.dataset.form;
    const fd = new FormData(form);
    const fail = text => {
      const output = form.closest('dialog')?.querySelector('output');
      if (output) {
        output.textContent = text;
        return;
      }
      ui.notice = { type: 'error', text };
      render();
    };
    const text = name => String(fd.get(name) ?? '');

    if (kind === 'habit') {
      const name = line(fd.get('name'), 80);
      const target = parseInt(text('target'), 10);
      const schedule = [...new Set(fd.getAll('days').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b);
      if (!name) return fail('Укажите название привычки.');
      if (!Number.isFinite(target) || target < 1 || target > 999) return fail('Количество в день — целое число от 1 до 999.');
      if (!schedule.length) return fail('Выберите хотя бы один день недели.');
      const existing = ui.edit?.kind === 'habit' ? state.habits.find(h => h.id === ui.edit.id) : null;
      if (existing) {
        existing.name = name;
        existing.target = target;
        existing.schedule = schedule;
        for (const date of Object.keys(existing.history)) {
          if (existing.history[date] > target) existing.history[date] = target;
        }
      } else {
        state.habits.push({ id: uid('h'), name, schedule, target, history: {}, createdAt: todayStr() });
      }
      ui.edit = null;
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'task') {
      const title = line(fd.get('title'), 120);
      const project = line(fd.get('project'), 60);
      let due = validYmd(text('due')) ? text('due') : '';
      const priority = PRIO[text('priority')] ? text('priority') : 'normal';
      const repeat = REPEAT[text('repeat')] ? text('repeat') : 'none';
      if (!title) return fail('Укажите название задачи.');
      if (repeat !== 'none' && !due) due = todayStr();
      const existing = ui.edit?.kind === 'task' ? state.tasks.find(t => t.id === ui.edit.id) : null;
      if (existing) {
        existing.title = title;
        existing.project = project;
        existing.due = due;
        existing.priority = priority;
        existing.repeat = repeat;
      } else {
        state.tasks.push({ id: uid('t'), title, project, due, priority, repeat, done: false, completedAt: null, createdAt: new Date().toISOString() });
      }
      ui.edit = null;
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'timer-start') {
      if (state.timer) return fail('Таймер уже запущен. Остановите его перед новым запуском.');
      const description = line(fd.get('description'), 120) || 'Фокус-сессия';
      state.timer = { startedAt: new Date().toISOString(), description, taskId: validTaskRef(text('taskId')) };
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'time') {
      const date = validYmd(text('date')) ? text('date') : null;
      const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text('time'));
      const minutes = Number(text('minutes'));
      const description = line(fd.get('description'), 120) || 'Работа';
      if (!date) return fail('Укажите корректную дату.');
      if (!time) return fail('Укажите время начала в формате ЧЧ:ММ.');
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return fail('Длительность — от 1 до 1440 минут.');
      const d = parseYmd(date);
      const started = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(time[1]), Number(time[2]), 0, 0);
      const payload = {
        description,
        taskId: validTaskRef(text('taskId')),
        startedAt: started.toISOString(),
        seconds: Math.round(minutes * 60),
      };
      const existing = ui.edit?.kind === 'time' ? state.timeEntries.find(e => e.id === ui.edit.id) : null;
      if (existing) Object.assign(existing, payload);
      else state.timeEntries.push({ id: uid('e'), ...payload });
      ui.edit = null;
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'goal') {
      const title = line(fd.get('title'), 100);
      const description = line(fd.get('description'), 300);
      const target = Number(text('target'));
      const currentRaw = Number(text('current'));
      const unit = line(fd.get('unit'), 20) || '%';
      const deadline = validYmd(text('deadline')) ? text('deadline') : '';
      if (!title) return fail('Укажите название цели.');
      if (!Number.isFinite(target) || target <= 0 || target > 1e12) return fail('Цель должна быть числом больше нуля.');
      if (!Number.isFinite(currentRaw) || currentRaw < 0) return fail('Текущий прогресс не может быть отрицательным.');
      const current = Math.min(target, currentRaw);
      const existing = ui.edit?.kind === 'goal' ? state.goals.find(g => g.id === ui.edit.id) : null;
      if (existing) {
        Object.assign(existing, { title, description, target, current, unit, deadline });
      } else {
        state.goals.push({ id: uid('g'), title, description, target, current, unit, deadline, milestones: [], createdAt: todayStr() });
      }
      ui.edit = null;
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'milestone-add') {
      const goal = state.goals.find(g => g.id === form.dataset.goal);
      if (!goal) return fail('Цель не найдена.');
      const title = line(fd.get('title'), 100);
      if (!title) return fail('Введите название этапа.');
      if (goal.milestones.length >= 50) return fail('Достигнут лимит в 50 этапов для одной цели.');
      goal.milestones.push({ id: uid('m'), title, done: false });
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'goal-progress') {
      const goal = state.goals.find(g => g.id === form.dataset.id);
      if (!goal) return fail('Цель не найдена.');
      const value = Number(text('current'));
      if (!Number.isFinite(value) || value < 0 || value > goal.target) return fail(`Прогресс должен быть от 0 до ${fmtNum(goal.target)}.`);
      const wasDone = goalDone(goal);
      goal.current = Math.round(value * 1000) / 1000;
      if (!wasDone && goalDone(goal)) ui.notice = { type: 'ok', text: `Цель «${goal.title}» достигнута! 🎉` };
      else ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'skill') {
      const title = line(fd.get('title'), 80);
      if (!title) return fail('Укажите название навыка.');
      const goalId = validGoalRef(text('goalId'));
      const taskId = validTaskRef(text('taskId'));
      const existing = ui.edit?.kind === 'skill' ? state.skills.find(s => s.id === ui.edit.id) : null;
      if (existing) {
        existing.title = title;
        existing.goalId = goalId;
        existing.taskId = taskId;
      } else {
        state.skills.push({ id: uid('s'), title, goalId, taskId, log: [], createdAt: todayStr() });
      }
      ui.edit = null;
      ui.notice = null;
      save();
      render();
      return;
    }

    if (kind === 'practice') {
      const skill = state.skills.find(s => s.id === form.dataset.skill);
      if (!skill) return fail('Навык не найден.');
      const today = todayStr();
      const date = validYmd(text('date')) ? text('date') : today;
      if (date > today) return fail('Дата практики не может быть в будущем.');
      const minutes = Number(text('minutes'));
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return fail('Длительность практики — от 1 до 1440 минут.');
      skill.log.push({ id: uid('p'), date, minutes: Math.round(minutes), note: line(fd.get('note'), 160) });
      ui.notice = null;
      save();
      render();
    }
  }

  function onSubmit(event) {
    const form = event.target && typeof event.target.closest === 'function' ? event.target.closest('form[data-form]') : null;
    if (!form || !root.contains(form)) return;
    event.preventDefault();
    const dialog = form.closest('dialog');
    if (dialog && form.dataset.form === 'task') form.elements.due.value = todayStr();
    handleSubmit(form);
    if (dialog && !dialog.isConnected) root.querySelector(`[data-open="${form.dataset.form}"]`)?.focus({preventScroll:true});
  }

  /* --------------------------- lifecycle ----------------------------- */

  function startTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
    const clock = root.querySelector('[data-clock]');
    const day = todayStr();
    if (!clock && !root.querySelector('[data-timer-elapsed]')) return;
    ticker = setInterval(() => {
      if (clock) {
        if (todayStr() !== day && !root.querySelector('dialog[open]')) return render();
        if (clock.textContent !== currentTimeHM()) {
          clock.textContent = currentTimeHM();
          root.querySelector('[data-greeting]').textContent = greeting();
        }
      }
      const timer = state.timer;
      if (!timer) return;
      const node = root.querySelector('[data-timer-elapsed]');
      if (!node) return;
      const startMs = new Date(timer.startedAt).getTime();
      node.textContent = fmtClock(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, state.timer ? 1000 : 5000);
  }

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset : null;
    const expanded = root.querySelector('.desk-details')?.open;
    const today = todayStr();
    let content;
    if (currentSection === 'habits') content = habitsHTML(today);
    else if (currentSection === 'tasks') content = tasksHTML(today);
    else if (currentSection === 'time') content = timeHTML(today);
    else if (currentSection === 'goals') content = goalsHTML(today);
    else if (currentSection === 'skills') content = skillsHTML(today);
    else content = overviewHTML(today);
    root.innerHTML = `<style>${CSS}</style><div class="lif">${noticeHTML()}<div class="lif-page">${content}</div></div>`;
    if (currentSection === 'overview') {
      if (expanded) root.querySelector('.desk-details').open = true;
      if (focused?.id) {
        const buttons = root.querySelectorAll('[data-id]');
        const match = [...buttons].find(b => b.dataset.id === focused.id && !b.disabled && b.dataset.delta === focused.delta)
          || [...buttons].find(b => b.dataset.id === focused.id && !b.disabled);
        match?.focus({preventScroll:true});
      }
    }
    startTicker();
  }

  function cleanup() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
  }

  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  controllers.set(root, { cleanup });
  render();
  return cleanup;
}

export default mount;
