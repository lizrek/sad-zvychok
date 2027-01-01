import { HABITS, byId, BOOK_GOAL } from './habits.js';
import {
  MAX_COUNT, isPortion, cupSizes, doctorDue, isoOf, addDays, daysBetween, mondayOf, weekDays, emptyState, countOn, derive, growth, yearProgress,
  activeHabits, groupProgress, streak, jumpTo, suggestedDate, parseState, plural,
} from './core.js';
import { plant } from './plant.js';

const KEY = 'sad-zvychok';
const $ = (s) => document.querySelector(s);
const toastEl = $('#toast'); // посилання живе, навіть коли вікно, де він лежав, перемалювали
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (x) => Math.round(x * 100);
const today = () => isoOf(new Date());
const fmt = (iso, opts = { day: 'numeric', month: 'long' }) => new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', opts);
const DAYS = ['день', 'дні', 'днів'];
const WEEKS = ['тиждень', 'тижні', 'тижнів'];
const STAGE_NAMES = ['насінина', 'паросток', 'листя', 'бутон', 'цвіте'];

let state = load();
let view = today(); // день, який зараз відмічаємо
let lastToday = view;
let tab = 'today';
let openId = null; // звичка, відкрита в деталях
let chosen = new Set(HABITS.filter((h) => h.wave === 0).map((h) => h.id));

// ---------- збереження ----------
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    return raw ? parseState(raw) : emptyState();
  } catch {
    // Пошкоджені дані не затираємо: відкладаємо копію й починаємо з чистого.
    try { if (raw) localStorage.setItem(`${KEY}-broken`, raw); } catch { /* сховище недоступне */ }
    return emptyState();
  }
}
function save(next, draw = true) {
  state = next;
  let ok = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    ok = false;
  }
  if (draw) render();
  if (!ok) toast('Не вдалося зберегти. Звільни місце в телефоні або збережи копію у вкладці «Ще».');
  navigator.storage?.persist?.().catch(() => {});
  return ok;
}
function toast(msg) {
  // Поверх відкритого <dialog> видно лише те, що лежить у ньому самому.
  const host = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
  host.append(toastEl);
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 4000);
}

// ---------- дії ----------
// value — число позначок, а для води список порцій у мл
function setCount(id, date, value) {
  const entry = Array.isArray(value) ? value : Math.max(0, Math.min(MAX_COUNT, value));
  const before = derive(state, id, date);
  const days = { ...state.log[id] };
  const added = Array.isArray(entry) ? entry.length : entry;
  if (added) days[date] = entry;
  else delete days[date];
  save({ ...state, log: { ...state.log, [id]: days } });
  const after = derive(state, id, date);
  if (added) navigator.vibrate?.(after.done && !before.done ? [20, 40, 30] : 12);
  if (after.full && !before.full && after.lvl === before.lvl) {
    const h = byId[id];
    celebrate(h, after.stage, after.stage === 4
      ? `«${h.name}» тепер частина твого життя. Можна й далі відмічати, а можна просто жити.`
      : `Рівень «${after.level.title}» пройдено. ${h.freq === 'day' ? 'Завтра' : 'З понеділка'} почнеться «${h.levels[after.lvl + 1].title}».`);
  }
}
const portions = () => state.log.water?.[view] ?? [];
function pour(ml) {
  if (!isPortion(ml)) return toast('Введи ціле число від 10 до 3000 мл.');
  return setCount('water', view, [...portions(), ml]);
}
function plantHabits(ids) {
  const habits = { ...state.habits };
  const log = { ...state.log };
  for (const id of ids) {
    habits[id] = { start: today(), paused: false, jumps: {} };
    log[id] ??= {};
  }
  return save({ ...state, habits, log });
}
function addBook(d) {
  if (!save({ ...state, books: [...state.books, { t: '', d }] })) return;
  const n = state.books.length;
  navigator.vibrate?.(12);
  const { stage, grow } = growth(state, 'books', today());
  if (grow === 0 && n <= BOOK_GOAL) {
    celebrate(byId.books, stage, n === BOOK_GOAL ? `${BOOK_GOAL} книг з домашньої бібліотеки. Ціль року виконано!` : `Уже ${n} з ${BOOK_GOAL} книг.`);
  } else toast('📚 Книга на полиці!');
}
function celebrate(h, stage, text) {
  const d2 = $('#party');
  d2.innerHTML = `<div class="party">
    <div class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
    ${plant(h, stage, true)}
    <h2>${stage === 4 ? 'Квітка розпустилась!' : 'Рослина підросла!'}</h2>
    <p>${text}</p>
    <button class="btn" data-act="close">Ура</button></div>`;
  d2.showModal();
}

// ---------- шматочки екранів ----------
const bar = (x, label, color = '') =>
  `<div class="bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(x)}"${color ? ` style="--c:${color}"` : ''}><i style="width:${pct(x)}%"></i></div>`;

function plantOn(h, date) {
  const hs = state.habits[h.id];
  if (!hs) return plant(h, -1);
  const { stage, grow } = growth(state, h.id, date);
  const done = h.freq === 'year' ? state.books.some((b) => b.d === date)
    : countOn(state, h.id, date) > 0 || (h.freq === 'week' && derive(state, h.id, date).done);
  return plant(h, stage, !hs.paused && done, grow);
}

const levelText = (h, d) => `${d.n} з ${d.level.need} ${plural(d.level.need, h.freq === 'day' ? ['дня', 'днів', 'днів'] : ['тижня', 'тижнів', 'тижнів'])}`;

function control(h, d) {
  const c = countOn(state, h.id, view);
  if (h.freq === 'day' && d.level.target > 1) {
    return `<div class="stepper">
      <button data-act="dec" data-id="${h.id}" data-k="dec-${h.id}" aria-label="${h.name}: мінус один, зараз ${c} з ${d.level.target}" ${c ? '' : 'disabled'}>−</button>
      <span aria-live="polite"><b>${c}</b>/${d.level.target}</span>
      <button class="plus${d.done ? ' on' : ''}" data-act="inc" data-id="${h.id}" data-k="inc-${h.id}" aria-label="${h.name}: плюс один, зараз ${c} з ${d.level.target}">+</button></div>`;
  }
  return `<button class="check${c ? ' on' : ''}" data-act="toggle" data-id="${h.id}" data-k="chk-${h.id}" aria-pressed="${c > 0}" aria-label="${h.name}: зроблено">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg></button>`;
}

function waterBox(d) {
  const last = portions().at(-1);
  return `<div class="water">
    <div class="sum"><b aria-live="polite">${d.count} з ${d.level.target} мл</b>
      ${last ? `<button class="link" data-act="unpour" data-k="unpour">Скасувати ${last} мл</button>` : ''}</div>
    ${bar(Math.min(1, d.count / d.level.target), 'Вода за день')}
    <div class="cups">${cupSizes(state).map((ml) => `<button class="chip" data-act="pour" data-ml="${ml}" data-k="cup-${ml}" aria-label="Додати ${ml} мл">+${ml}</button>`).join('')}</div>
    <form data-form="water" novalidate><label class="sr" for="ml">Інша порція, мілілітри</label>
      <input id="ml" type="number" inputmode="numeric" min="10" max="3000" step="1" placeholder="Інша, мл"><button class="btn">Додати</button></form></div>`;
}

function card(h) {
  const d = derive(state, h.id, view);
  const c = countOn(state, h.id, view);
  const week = h.freq === 'week'
    ? `<div class="week"><span class="dots" aria-hidden="true">${weekDays(view).map((x) => `<i class="${countOn(state, h.id, x) ? 'on' : ''}${x === view ? ' now' : ''}"></i>`).join('')}</span>
       <span>${d.count} з ${d.level.target} цього тижня</span></div>` : '';
  const pips = h.freq === 'day' && d.level.target > 1 && !h.ml
    ? `<div class="pips" aria-hidden="true">${Array.from({ length: d.level.target }, (_, i) => `<i class="${i < c ? 'on' : ''}"></i>`).join('')}</div>` : '';
  return `<article class="card${d.done ? ' done' : ''}" style="--c:${h.color}">
    <button class="tile" data-act="open" data-id="${h.id}" data-k="tile-${h.id}" aria-label="Докладніше: ${h.name}">${h.emoji}</button>
    <div class="body">
      <h3>${h.name}</h3>
      <p>${d.level.how}</p>
      ${week}${pips}
    </div>
    ${h.ml ? waterBox(d) : control(h, d)}
    <div class="foot">
      ${bar(d.n / d.level.need, `${h.name}, рівень ${d.lvl + 1}`, h.color)}
      <span>${d.full ? (d.lvl === 3 ? 'Цвіте 🌸' : 'Рівень пройдено ✨') : `Рівень ${d.lvl + 1}: ${levelText(h, d)}`}</span>
      ${d.level.timer ? `<button class="chip" data-act="timer" data-id="${h.id}" data-k="tm-${h.id}">⏱ ${d.level.timer.min} хв</button>` : ''}
    </div></article>`;
}

function bookCard(h) {
  const n = state.books.length;
  return `<section><div class="head"><h2>Протягом року</h2></div><div class="cards"><article class="card" style="--c:${h.color}">
    <button class="tile" data-act="open" data-id="books" data-k="tile-books" aria-label="Докладніше: ${h.name}">${h.emoji}</button>
    <div class="body"><h3>${h.name}</h3><p>${h.how}</p></div>
    <div class="stepper">
      <button data-act="rmbook" data-i="${n - 1}" data-k="dec-books" aria-label="Прибрати останню книгу" ${n ? '' : 'disabled'}>−</button>
      <span><b>${n}</b>/${BOOK_GOAL}</span>
      <button class="plus" data-act="book" data-d="${view}" data-k="inc-books" aria-label="Додати прочитану книгу, зараз ${n} з ${BOOK_GOAL}">+</button></div>
    <div class="foot">${bar(Math.min(1, n / BOOK_GOAL), 'Прочитані книги', h.color)}<button class="chip" data-act="open" data-id="books" data-k="shelf">📖 Полиця</button></div></article></div></section>`;
}

function section(title, habits) {
  if (!habits.length) return '';
  const p = groupProgress(state, habits, view);
  return `<section><div class="head"><h2>${title}</h2><span>${p === 1 ? 'усе зроблено' : `${pct(p)}%`}</span></div>
    <div class="cards">${habits.map(card).join('')}</div></section>`;
}

function suggestion() {
  const free = HABITS.filter((h) => !state.habits[h.id]);
  const ready = free.filter((h) => suggestedDate(state, h) <= today()).slice(0, 2);
  if (ready.length) {
    return `<section class="note"><h2>Є місце для нової рослини</h2><p>Якщо теперішні звички вже не важко тримати, посади ще одну.</p>
      <div class="row">${ready.map((h) => `<button class="chip" data-act="open" data-id="${h.id}" data-k="sg-${h.id}">${h.emoji} ${h.name}</button>`).join('')}</div></section>`;
  }
  return free.length ? `<p class="hint">Наступна рослина: ${free[0].emoji} ${free[0].name}, орієнтовно ${fmt(suggestedDate(state, free[0]))}.</p>` : '';
}

function doctorAsk() {
  if (!doctorDue(state, today())) return '';
  return `<section class="note"><h2>🩺 Запитання тижня</h2>
    <p>Чи вдалося зробити щось для того, щоб відвідати лікарів? Чи це знову відкладено?</p>
    <div class="row"><button class="chip" data-act="doctor" data-yes="1">Так, вдалося</button><button class="chip" data-act="doctor">Знову відкладено</button></div></section>`;
}

// ---------- екрани ----------
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Тиха ніч' : h < 12 ? 'Доброго ранку' : h < 18 ? 'Гарного дня' : 'Доброго вечора';
}

function screenToday() {
  const habits = activeHabits(state, view);
  const daily = habits.filter((h) => h.freq === 'day');
  const weekly = habits.filter((h) => h.freq === 'week');
  const main = daily.length ? daily : weekly;
  const p = groupProgress(state, main, view);
  const s = streak(state, today());
  const diff = daysBetween(view, today());
  const name = diff === 0 ? 'Сьогодні' : diff === 1 ? 'Вчора' : fmt(view, { weekday: 'long' });
  const first = Object.values(state.habits).map((x) => x.start).sort()[0];
  const canBack = diff < 7 && view > first;
  return `<header class="hero">
      <div class="top"><h1>${greeting()}</h1><span class="streak" title="Один пропущений день серію не обриває">🔥 ${s} ${plural(s, DAYS)}</span></div>
      <div class="bed${habits.length > 5 ? ' many' : ''}">${habits.map((h) => `<button data-act="open" data-id="${h.id}" data-k="bed-${h.id}" aria-label="${h.name}">${plantOn(h, view)}</button>`).join('')}</div>
      <div class="ground"><div class="dayprog">${bar(p, daily.length ? 'Прогрес дня' : 'Прогрес тижня')}<b>${pct(p)}%</b></div></div>
    </header>
    <nav class="days" aria-label="День">
      <button data-act="day" data-d="-1" data-k="prev" aria-label="Попередній день" ${canBack ? '' : 'disabled'}>‹</button>
      <span aria-live="polite"><b>${name}</b>, ${fmt(view)}</span>
      <button data-act="day" data-d="1" data-k="next" aria-label="Наступний день" ${diff ? '' : 'disabled'}>›</button>
    </nav>
    ${doctorAsk()}
    ${habits.length ? '' : '<p class="hint">Тут поки порожньо. Посади або продовж звичку у вкладці «Сад».</p>'}
    ${section('Щодня', daily)}${section('Протягом тижня', weekly)}${habits.filter((h) => h.freq === 'year').map(bookCard).join('')}${suggestion()}`;
}

function screenGarden() {
  const planted = HABITS.filter((h) => state.habits[h.id]);
  const total = HABITS.reduce((a, h) => a + (state.habits[h.id] ? yearProgress(state, h.id, today()) : 0), 0) / HABITS.length;
  return `<header class="plain"><h1>Твій сад</h1><p>Посаджено ${planted.length} з ${HABITS.length}. Увесь рік: ${pct(total)}%</p>${bar(total, 'Прогрес за рік')}</header>
    <div class="garden">${HABITS.map((h) => {
      const hs = state.habits[h.id];
      const y = hs ? yearProgress(state, h.id, today()) : 0;
      return `<button class="plot" data-act="open" data-id="${h.id}" data-k="plot-${h.id}" style="--c:${h.color}">
        ${plantOn(h, today())}
        <b>${h.name}</b>
        ${hs ? `${bar(y, `${h.name}, за рік`, h.color)}<small>${hs.paused ? 'на паузі' : h.id === 'books' ? `${state.books.length} з ${BOOK_GOAL} книг` : `${STAGE_NAMES[growth(state, h.id, today()).stage]}, ${pct(y)}%`}</small>`
          : `<small>${suggestedDate(state, h) <= today() ? 'можна садити' : `радимо з ${fmt(suggestedDate(state, h))}`}</small>`}
      </button>`;
    }).join('')}</div>`;
}

function screenMore() {
  return `<header class="plain"><h1>Ще</h1></header>
    <section class="panel"><h2>На головний екран</h2>
      <p>У Chrome відкрий меню ⋮ і вибери «Додати на головний екран», потім «Встановити». Сад відкриватиметься як застосунок і працюватиме без інтернету.</p>
      <button class="btn" id="install" data-act="install" ${installEvent ? '' : 'hidden'}>Встановити</button></section>
    <section class="panel"><h2>Щоденне нагадування</h2>
      <p>Вибери час, і відкриється Google Календар із готовою подією. Перед збереженням перевір, що вона повторюється щодня.</p>
      <div class="row"><label class="sr" for="time">Час нагадування</label><input id="time" type="time" value="21:00"><button class="btn" data-act="remind">Додати в календар</button></div></section>
    <section class="panel"><h2>Резервна копія</h2>
      <p>Усе зберігається лише в цьому телефоні. Якщо очистити дані Chrome або змінити телефон, сад зникне. Зберігай копію раз на місяць.</p>
      <div class="row"><button class="btn" data-act="export">Зберегти копію</button>
      <label class="btn ghost" tabindex="0" role="button" data-k="imp">Відновити з копії<input id="import" type="file" accept=".json,application/json" hidden></label></div></section>
    <section class="panel"><h2>Як росте сад</h2>
      <p>Рослина росте за накопичені дні або тижні. Пропуск нічого не забирає: продовжуй з того самого місця. Серія 🔥 не обривається через один пропущений день. Обривають її два пропуски поспіль.</p>
      <p>Поради тут загальні й не замінюють лікаря.</p></section>`;
}

function screenWelcome() {
  return `<header class="hero"><div class="bed">${HABITS.slice(0, 4).map((h, i) => plant(h, [4, 3, 2, 4][i], i % 2 === 0)).join('')}</div><div class="ground"></div></header>
    <div class="welcome"><h1>Сад звичок</h1>
    <p>Кожна звичка тут — рослина. Роби маленький крок, відмічай його, і вона ростиме: від насінини до квітки.</p>
    <p>Почни з трьох-чотирьох. Решту посадиш згодом, сад підкаже коли.</p>
    <div class="pick">${HABITS.map((h) => `<label style="--c:${h.color}"><input type="checkbox" data-pick="${h.id}" ${chosen.has(h.id) ? 'checked' : ''}>
      <span>${h.emoji}</span><b>${h.name}</b><small>${h.goal}</small></label>`).join('')}</div>
    <div class="sticky"><button class="btn big" data-act="begin" ${chosen.size ? '' : 'disabled'}>${chosen.size ? `Посадити ${chosen.size}` : 'Вибери хоча б одну'}</button></div>
    <p class="hint">Уже є сад на іншому телефоні? <label class="link" tabindex="0" role="button">Відновити з копії<input id="import" type="file" accept=".json,application/json" hidden></label></p></div>`;
}

const bookName = (b, i) => esc(b.t) || `Книга ${i + 1}`;
function shelf() {
  return `<section><h3>Полиця: ${state.books.length} з ${BOOK_GOAL}</h3>
    <div class="shelf" aria-hidden="true">${Array.from({ length: Math.max(BOOK_GOAL, state.books.length) }, (_, i) => `<i class="${i < state.books.length ? 'on' : ''}" style="--h:${[78, 92, 84, 100, 74, 88][i % 6]}%;--c:${['#ff9cc7', '#8fcbff', '#b99bff'][i % 3]}"></i>`).join('')}</div>
    <div class="row"><button class="btn" data-act="book" data-d="${today()}" data-k="add-book">+1 книга</button></div>
    <ul class="list">${state.books.map((b, i) => `<li><span><input data-book="${i}" data-k="book-${i}" value="${esc(b.t)}" maxlength="200" placeholder="Книга ${i + 1}: назва за бажанням" aria-label="Назва книги ${i + 1}, за бажанням" autocomplete="off"><small>${fmt(b.d)}</small></span><button class="x" data-act="rmbook" data-i="${i}" aria-label="Прибрати: ${bookName(b, i)}">×</button></li>`).join('')}</ul></section>`;
}

function detail(h) {
  const hs = state.habits[h.id];
  const d = hs && h.levels && derive(state, h.id, today());
  const from = addDays(mondayOf(today()), -28);
  return `<div class="detail" style="--c:${h.color}">
    <button class="x close" data-act="close" data-k="close" aria-label="Закрити">×</button>
    <div class="intro">${plantOn(h, today())}<div><h2>${h.name}</h2><p>${h.goal}</p></div></div>
    <p>${h.why}</p>
    ${hs ? '' : `<button class="btn big" data-act="plant" data-id="${h.id}">Посадити</button>`}
    ${h.micro ? `<p class="micro"><b>Мікрокрок на будь-який день.</b> ${h.micro}</p>` : ''}
    ${h.id === 'books' && hs ? shelf() : ''}
    ${h.levels ? `<section><h3>Шлях</h3><ol class="path">${h.levels.map((l, i) => {
      const st = !d ? 'next' : i < d.lvl || (i === d.lvl && d.full) ? 'past' : i === d.lvl ? 'now' : 'next';
      return `<li class="${st}"><span class="node" aria-hidden="true">${st === 'past' ? '✓' : i + 1}</span><div><b>${l.title}</b><p>${l.how}</p>
        ${st === 'now' ? `${bar(d.n / l.need, `Рівень ${i + 1}`, h.color)}<small>${levelText(h, d)}</small>` : `<small>${l.need} ${plural(l.need, h.freq === 'day' ? DAYS : WEEKS)}</small>`}
        ${d && !hs.paused && i !== d.lvl ? `<button class="link" data-act="jump" data-id="${h.id}" data-l="${i}" data-k="j-${i}">${i > d.lvl ? 'Я вже це вмію, почати звідси' : 'Повернутися сюди'}</button>` : ''}</div></li>`;
    }).join('')}</ol></section>` : ''}
    ${d ? `<section><h3>Останні 5 тижнів</h3><div class="heat" role="img" aria-label="Позначки за останні п'ять тижнів">${Array.from({ length: 35 }, (_, i) => {
      const x = addDays(from, i);
      const t = h.freq === 'day' ? derive(state, h.id, x).level.target : 1;
      return `<i style="--o:${x > today() ? 0 : Math.min(1, countOn(state, h.id, x) / t)}" class="${x === today() ? 'now' : ''}"></i>`;
    }).join('')}</div></section>` : ''}
    <section><h3>Поради</h3><ul class="tips">${h.tips.map((t) => `<li>${t}</li>`).join('')}</ul></section>
    ${h.caution ? `<p class="caution"><b>Зверни увагу.</b> ${h.caution}</p>` : ''}
    ${hs ? `<button class="link" data-act="pause" data-id="${h.id}">${hs.paused ? 'Продовжити звичку' : 'Поставити на паузу (прогрес збережеться)'}</button>` : ''}</div>`;
}

function render() {
  const focus = document.activeElement?.dataset?.k;
  const fresh = !Object.keys(state.habits).length;
  $('#tabs').hidden = fresh;
  $('#main').innerHTML = fresh ? screenWelcome() : { today: screenToday, garden: screenGarden, more: screenMore }[tab]();
  for (const a of document.querySelectorAll('#tabs a')) {
    if (a.hash === `#${tab}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (openId) $('#detail').innerHTML = detail(byId[openId]);
  if (focus) (openId ? $('#detail') : document).querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
}

// ---------- таймер ----------
let timer = null;
function openTimer(h) {
  const { level } = derive(state, h.id, view);
  timer = { h, title: level.title, ...level.timer, total: level.timer.min * 60, left: level.timer.min * 60, end: 0, date: view, step: -1, tick: 0, lock: null, audio: null };
  $('#timer').innerHTML = `<div class="timer" style="--c:${h.color}"><button class="x close" data-act="close" aria-label="Закрити">×</button>
    <h2>${h.name}</h2><p>${level.title}</p>
    <div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="arc" cx="60" cy="60" r="54" pathLength="100"/></svg><b id="clock" role="timer"></b></div>
    <p id="step" aria-live="polite">${timer.steps ? 'Підказки мінятимуться самі, телефон коротко завібрує. Екран не блокуй.' : h.id === 'rest' ? 'Не блокуй телефон, просто поклади екраном донизу. Він дасть знати, коли час вийде.' : ''}</p>
    <button class="btn big" data-act="run" data-k="run">Почати</button></div>`;
  drawTimer();
  $('#timer').showModal();
}
function drawTimer() {
  const s = Math.ceil(timer.left);
  $('#clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('#timer .arc').style.strokeDashoffset = 100 * (1 - timer.left / timer.total);
  if (timer.steps && timer.end) {
    const i = Math.min(timer.steps.length - 1, Math.floor(((timer.total - timer.left) / timer.total) * timer.steps.length));
    if (i !== timer.step) {
      if (timer.step >= 0) navigator.vibrate?.(60);
      timer.step = i;
      $('#step').textContent = timer.steps[i];
    }
  }
}
async function runTimer() {
  const t = timer;
  const btn = $('#timer [data-act=run]');
  if (t.end) { // пауза
    clearInterval(t.tick);
    t.left = Math.max(0, (t.end - Date.now()) / 1000);
    t.end = 0;
    btn.textContent = 'Продовжити';
    releaseLock(t);
    return;
  }
  t.audio ??= window.AudioContext ? new AudioContext() : null; // звук дозволено лише після натискання
  t.end = Date.now() + t.left * 1000;
  btn.textContent = 'Пауза';
  t.tick = setInterval(() => {
    t.left = Math.max(0, (t.end - Date.now()) / 1000);
    drawTimer();
    if (!t.left) finishTimer();
  }, 250);
  drawTimer();
  await keepAwake(t);
}
// shortcut: таймер живе, поки екран увімкнений; якщо телефон його погасить, сигнал прозвучить після повернення. Фоновий сигнал потребує сервера пушів.
async function keepAwake(t) {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (timer === t && t.end) t.lock = lock;
    else lock?.release();
  } catch { /* заряд низький або не підтримується: таймер працює й так */ }
}
function releaseLock(t) {
  t.lock?.release().catch(() => {});
  t.lock = null;
}
function finishTimer() {
  const t = timer;
  stopTimer();
  navigator.vibrate?.([200, 100, 200, 100, 300]);
  const { audio } = t;
  if (audio) {
    [523, 659, 784].forEach((f, i) => {
      const at = audio.currentTime + i * 0.25;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.2, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
      o.connect(g).connect(audio.destination);
      o.start(at);
      o.stop(at + 0.7);
    });
    setTimeout(() => audio.close(), 2000);
  }
  $('#timer').close();
  const c = countOn(state, t.h.id, t.date);
  const { level } = derive(state, t.h.id, t.date);
  const max = t.h.freq === 'day' ? level.target : 1;
  if (c < max) setCount(t.h.id, t.date, c + 1);
  toast(`${t.h.emoji} Готово, зараховано.`);
}
function stopTimer() {
  if (!timer) return;
  clearInterval(timer.tick);
  releaseLock(timer);
  timer = null;
}

// ---------- копія, нагадування, встановлення ----------
function exportFile() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.download = `sad-zvychok-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Копію збережено в «Завантаження». Краще покласти її ще й на Google Диск.');
}
async function importFile(file) {
  try {
    const next = parseState(await file.text());
    if (!Object.keys(next.habits).length) throw new Error('empty');
    if (Object.keys(state.habits).length && !confirm('Замінити теперішній сад даними з копії? Теперішні позначки зникнуть.')) return;
    view = today();
    if (save(next)) toast('Сад відновлено.');
  } catch {
    toast('Це не схоже на копію саду. Вибери файл sad-zvychok-….json.');
  }
}
function remind() {
  const time = ($('#time').value || '21:00').replace(':', '');
  const day = today().replaceAll('-', '');
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: 'Полити сад звичок 🌱', details: location.origin + location.pathname,
    dates: `${day}T${time}00/${day}T${time}00`, recur: 'RRULE:FREQ=DAILY',
  });
  window.open(`https://calendar.google.com/calendar/render?${q}`, '_blank', 'noopener');
}
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  const b = $('#install');
  if (b) b.hidden = false;
});

// ---------- події ----------
const without = (xs, i) => xs.filter((_, j) => j !== i);
const ACTIONS = {
  toggle: ({ id }) => setCount(id, view, countOn(state, id, view) ? 0 : 1),
  inc: ({ id }) => setCount(id, view, countOn(state, id, view) + 1),
  dec: ({ id }) => setCount(id, view, countOn(state, id, view) - 1),
  pour: ({ ml }) => pour(+ml),
  unpour: () => setCount('water', view, portions().slice(0, -1)),
  doctor: ({ yes }) => {
    if (save({ ...state, doctor: today() })) toast(yes ? '🩺 Чудово, крок зроблено!' : 'Буває. Може, один дзвінок або онлайн-запис цього тижня?');
  },
  day: ({ d }) => { view = addDays(view, +d); render(); },
  open: ({ id }) => { openId = id; $('#detail').innerHTML = detail(byId[id]); $('#detail').showModal(); $('#detail').scrollTop = 0; },
  close: (_, el) => el.closest('dialog').close(),
  begin: () => { plantHabits(chosen); scrollTo(0, 0); },
  plant: ({ id }) => { if (plantHabits([id])) toast(`${byId[id].emoji} Посаджено. Перший крок уже чекає у вкладці «Сьогодні».`); },
  jump: ({ id, l }) => confirm('Перейти на цей рівень? Сьогодні можна повернутися без втрат, а із завтра лічильник рівня почнеться з нуля.') && save(jumpTo(state, id, +l, today())),
  pause: ({ id }) => {
    const hs = state.habits[id];
    save({ ...state, habits: { ...state.habits, [id]: { ...hs, paused: !hs.paused } } });
  },
  timer: ({ id }) => openTimer(byId[id]),
  run: runTimer,
  book: ({ d }) => addBook(d),
  rmbook: ({ i }) => confirm(`Прибрати «${state.books[i].t || `Книга ${+i + 1}`}» з полиці?`) && save({ ...state, books: without(state.books, +i) }),
  export: exportFile,
  remind,
  install: async () => { await installEvent.prompt(); installEvent = null; render(); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) ACTIONS[el.dataset.act](el.dataset, el);
  else if (e.target.matches('dialog:not(#timer)')) e.target.close(); // натиснули повз вікно
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label[role=button]')) {
    e.preventDefault();
    e.target.click();
  }
});
// Без перемальовування: воно перебивало б набір тексту
document.addEventListener('input', (e) => {
  const i = e.target.dataset.book;
  if (i) save({ ...state, books: state.books.map((b, j) => (j === +i ? { ...b, t: e.target.value.trim() } : b)) }, false);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'import' && e.target.files[0]) {
    importFile(e.target.files[0]);
    e.target.value = '';
  }
  const id = e.target.dataset.pick;
  if (id) {
    if (e.target.checked) chosen.add(id);
    else chosen.delete(id);
    const b = $('[data-act=begin]');
    b.disabled = !chosen.size;
    b.textContent = chosen.size ? `Посадити ${chosen.size}` : 'Вибери хоча б одну';
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = e.target.querySelector('input');
  pour(Number(input.value));
});
$('#detail').addEventListener('close', () => { openId = null; });
$('#timer').addEventListener('close', () => { timer?.audio?.close(); stopTimer(); });

function route() {
  tab = ['today', 'garden', 'more'].find((t) => `#${t}` === location.hash) ?? 'today';
  render();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
// Інша вкладка змінила дані
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (timer?.end) keepAwake(timer);
  const now = today();
  if (now !== lastToday) { // настав новий день, поки застосунок був згорнутий
    view = now;
    lastToday = now;
    render();
  }
});

route();
window.booted = true; // для скрипта оновлення в index.html
