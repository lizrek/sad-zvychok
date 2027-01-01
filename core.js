// Чиста логіка без DOM. Рівні не зберігаються, а щоразу виводяться з журналу позначок,
// тому скасована позначка завжди повертає правильний рівень.
import { HABITS, byId, BOOK_GOAL } from './habits.js';

export const MAX_COUNT = 30;
export const isPortion = (ml) => Number.isInteger(ml) && ml >= 10 && ml <= 3000;

const pad = (n) => String(n).padStart(2, '0');
// Полудень, щоб переведення годинника не зсувало дату.
const toDate = (iso) => new Date(`${iso}T12:00:00`);
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (iso, n) => {
  const d = toDate(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const mondayOf = (iso) => addDays(iso, -((toDate(iso).getDay() + 6) % 7));
export const weekDays = (iso) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(iso), i));

export const emptyState = () => ({ v: 1, habits: {}, log: {}, books: [], doctor: null });

// День води — список порцій у мл ([200, 400]), решта звичок — число позначок.
export const countOn = (state, id, date) => {
  const x = state.log[id]?.[date] ?? 0;
  return Array.isArray(x) ? x.reduce((a, b) => a + b, 0) : x;
};

// Кнопки порцій: чотири останні розміри, поки їх мало — типові.
export function cupSizes(state) {
  const days = Object.entries(state.log.water ?? {}).sort(([a], [b]) => (a < b ? 1 : -1));
  const recent = days.flatMap(([, portions]) => [...portions].reverse());
  return [...new Set([...recent, 200, 300, 500])].slice(0, 4).sort((a, b) => a - b);
}

const periodCount = (state, h, period) =>
  h.freq === 'day'
    ? countOn(state, h.id, period)
    : weekDays(period).filter((d) => d >= state.habits[h.id].start && countOn(state, h.id, d) > 0).length;

// Стан звички на дату: рівень, що діє цього дня (тижня), і скільки днів (тижнів) уже зараховано.
// Новий рівень починається з наступного дня (тижня).
export function derive(state, id, date) {
  const h = byId[id];
  const { start, jumps = {} } = state.habits[id];
  const weekly = h.freq === 'week';
  const step = weekly ? 7 : 1;
  const last = h.levels.length - 1;
  const end = weekly ? mondayOf(date) : date;
  let lvl = 0;
  let n = 0;
  let count = 0;
  for (let p = weekly ? mondayOf(start) : start; p <= end; p = addDays(p, step)) {
    const jump = (weekly ? weekDays(p) : [p]).filter((d) => d in jumps).pop();
    if (jump) {
      lvl = jumps[jump];
      n = 0;
    } else if (n >= h.levels[lvl].need && lvl < last) {
      lvl += 1;
      n = 0;
    }
    count = periodCount(state, h, p);
    if (count >= h.levels[lvl].target) n += 1;
  }
  const level = h.levels[lvl];
  const full = n >= level.need;
  return { lvl, level, n: Math.min(n, level.need), full, count, done: count >= level.target, stage: lvl + (full ? 1 : 0) };
}

export function yearProgress(state, id, date) {
  if (id === 'books') return Math.min(1, state.books.length / BOOK_GOAL);
  const { levels } = byId[id];
  const d = derive(state, id, date);
  const sum = (xs) => xs.reduce((a, l) => a + l.need, 0);
  return (sum(levels.slice(0, d.lvl)) + d.n) / sum(levels);
}

// Вигляд рослини: stage 0–4 і grow — частка шляху до наступної стадії. Книги ростуть що три прочитані.
export function growth(state, id, date) {
  if (id === 'books') {
    const q = (Math.min(state.books.length, BOOK_GOAL) / BOOK_GOAL) * 4;
    return { stage: Math.floor(q), grow: q % 1 };
  }
  const d = derive(state, id, date);
  return { stage: d.stage, grow: d.full ? 0 : d.n / d.level.need };
}

export const activeHabits = (state, date) =>
  HABITS.filter((h) => state.habits[h.id] && !state.habits[h.id].paused && state.habits[h.id].start <= date);

export function groupProgress(state, habits, date) {
  if (!habits.length) return 0;
  const parts = habits.map((h) => {
    const d = derive(state, h.id, date);
    return Math.min(1, d.count / d.level.target);
  });
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

// Запитання про лікарів: doctor — дата останньої відповіді, наступне через 7 днів.
export const doctorDue = (state, today) => !state.doctor || daysBetween(state.doctor, today) >= 7;

// Дні поспіль, коли зроблено хоч щось. Один пропуск прощається, два поспіль обривають серію.
export function streak(state, today) {
  const active = new Set(Object.keys(state.log).flatMap((id) => Object.keys(state.log[id]).filter((d) => countOn(state, id, d) > 0)));
  let d = active.has(today) ? today : addDays(today, -1);
  let total = 0;
  for (let gap = 0; gap < 2; d = addDays(d, -1)) {
    if (active.has(d)) {
      total += 1;
      gap = 0;
    } else gap += 1;
  }
  return total;
}

// Перейти на рівень сьогодні. Повернення того самого дня скасовує перехід, а не стирає прогрес.
export function jumpTo(state, id, lvl, today) {
  const hs = state.habits[id];
  const jumps = { ...hs.jumps };
  delete jumps[today];
  const clean = { ...state, habits: { ...state.habits, [id]: { ...hs, jumps } } };
  if (derive(clean, id, today).lvl !== lvl) jumps[today] = lvl;
  return clean;
}

// Перша дата, коли радимо садити звичку: від найранішого старту в саду.
export function suggestedDate(state, h) {
  const starts = Object.values(state.habits).map((x) => x.start).sort();
  return starts.length ? addDays(starts[0], h.wave * 7) : null;
}

const isDate = (s) => /^20\d\d-\d\d-\d\d$/.test(s) && addDays(s, 0) === s;
const text = (s) => (typeof s === 'string' ? s.trim().slice(0, 200) : '');
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Перевіряє дані з файла чи сховища: лишає тільки відоме й коректне. Кидає помилку, якщо це не наша копія.
export function parseState(json) {
  const raw = JSON.parse(json);
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.habits) || !isObj(raw.log)) throw new Error('not a backup');
  const s = emptyState();
  for (const { id, levels, ml } of HABITS) {
    const hs = raw.habits[id];
    if (isObj(hs) && isDate(hs.start)) {
      const jumps = Object.entries(isObj(hs.jumps) ? hs.jumps : {}).filter(([d, l]) => isDate(d) && Number.isInteger(l) && levels?.[l]);
      s.habits[id] = { start: hs.start, paused: hs.paused === true, jumps: Object.fromEntries(jumps) };
    }
    if (isObj(raw.log[id])) {
      const days = Object.entries(raw.log[id]).filter(([d]) => isDate(d)).map(([d, c]) => {
        if (ml && Array.isArray(c)) return [d, c.filter(isPortion)];
        const n = Number.isInteger(c) ? Math.max(0, Math.min(c, MAX_COUNT)) : 0;
        return [d, ml ? Array(n).fill(250) : n]; // перша версія рахувала воду склянками по 250 мл
      });
      s.log[id] = Object.fromEntries(days.filter(([, c]) => (ml ? c.length : c)));
    }
  }
  const list = (xs) => (Array.isArray(xs) ? xs.filter((x) => isObj(x) && isDate(x.d)) : []);
  if (isDate(raw.doctor)) s.doctor = raw.doctor;
  s.books = list(raw.books).map((b) => ({ t: text(b.t), d: b.d }));
  return s;
}

export function plural(n, [one, few, many]) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  return a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
