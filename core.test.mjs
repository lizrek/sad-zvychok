import test from 'node:test';
import assert from 'node:assert/strict';
import { HABITS } from './habits.js';
import { addDays, mondayOf, emptyState, derive, yearProgress, streak, jumpTo, parseState, plural, groupProgress, activeHabits, countOn, cupSizes, doctorDue, growth } from './core.js';
import { actual, written } from './version.mjs';

const START = '2027-01-01'; // п'ятниця
const plant = (...ids) => {
  const s = emptyState();
  for (const id of ids) { s.habits[id] = { start: START }; s.log[id] = {}; }
  return s;
};
const mark = (s, id, from, days, count = 1) => {
  for (let i = 0; i < days; i++) s.log[id][addDays(from, i)] = count;
};

test('дати: тиждень з понеділка, переведення годинника, перехід року', () => {
  assert.equal(mondayOf('2027-01-01'), '2026-12-28');
  assert.equal(mondayOf('2027-01-03'), '2026-12-28');
  assert.equal(mondayOf('2027-01-04'), '2027-01-04');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29');
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
});

test('денний рівень: відкривається наступного дня й скасовується разом із позначкою', () => {
  const s = plant('teeth');
  mark(s, 'teeth', START, 7);
  const last = addDays(START, 6);
  assert.deepEqual([derive(s, 'teeth', last).lvl, derive(s, 'teeth', last).full], [0, true]);
  assert.equal(derive(s, 'teeth', addDays(last, 1)).lvl, 1);
  delete s.log.teeth[last];
  assert.equal(derive(s, 'teeth', addDays(last, 1)).lvl, 0);
});

test('пропуски не обнуляють рівень, неповний день не рахується', () => {
  const s = plant('water');
  mark(s, 'water', START, 3, [200, 400, 900]);
  mark(s, 'water', addDays(START, 3), 1, [500, 990]);
  mark(s, 'water', addDays(START, 20), 2, [1500]);
  assert.equal(derive(s, 'water', addDays(START, 30)).n, 5);
});

test('тижневий рівень: рахує різні дні, а не кількість натискань', () => {
  const s = plant('creatine');
  s.log.creatine['2027-01-04'] = 5;
  assert.equal(derive(s, 'creatine', '2027-01-10').n, 0);
  mark(s, 'creatine', '2027-01-05', 2);
  assert.equal(derive(s, 'creatine', '2027-01-10').n, 1);
  mark(s, 'creatine', '2027-01-11', 3);
  assert.equal(derive(s, 'creatine', '2027-01-17').full, true);
  assert.equal(derive(s, 'creatine', '2027-01-18').lvl, 1);
});

test('позначки до старту не рахуються', () => {
  const s = plant('out');
  s.log.out['2026-12-29'] = 1;
  assert.equal(derive(s, 'out', START).count, 0);
});

test('перехід на рівень і повернення того самого дня', () => {
  const s = plant('teeth');
  mark(s, 'teeth', START, 3);
  const d = addDays(START, 3);
  const up = jumpTo(s, 'teeth', 2, d);
  assert.deepEqual([derive(up, 'teeth', d).lvl, derive(up, 'teeth', d).n], [2, 0]);
  const back = jumpTo(up, 'teeth', 0, d);
  assert.deepEqual([derive(back, 'teeth', d).lvl, derive(back, 'teeth', d).n], [0, 3]);
});

test('усі звички можна довести до цвітіння за рік, починаючи у свою хвилю', () => {
  for (const h of HABITS.filter((x) => x.levels)) {
    assert.equal(h.levels.length, 4);
    const s = emptyState();
    const start = addDays(START, h.wave * 7);
    s.habits[h.id] = { start };
    s.log[h.id] = {};
    mark(s, h.id, start, 365 - h.wave * 7, h.ml ? [3000] : 12);
    assert.equal(derive(s, h.id, '2027-12-31').stage, 4, h.id);
    assert.equal(yearProgress(s, h.id, '2027-12-31'), 1, h.id);
  }
});

test('кроки таймера ділять час порівну на ціле число секунд', () => {
  for (const h of HABITS) for (const l of h.levels ?? []) {
    if (l.timer?.steps) assert.ok([20, 30].includes((l.timer.min * 60) / l.timer.steps.length), `${h.id}: ${l.title}`);
  }
});

test('серія: один пропуск прощається, два — ні', () => {
  const s = plant('teeth');
  const today = '2027-01-10';
  assert.equal(streak(s, today), 0);
  mark(s, 'teeth', '2027-01-09', 1);
  mark(s, 'teeth', '2027-01-07', 1);
  assert.equal(streak(s, today), 2);
  mark(s, 'teeth', '2027-01-04', 1);
  assert.equal(streak(s, today), 2);
});

test('прогрес дня не перевищує 100% від зайвих склянок', () => {
  const s = plant('water', 'floss');
  s.log.water[START] = [3000];
  assert.equal(groupProgress(s, activeHabits(s, START), START), 0.5);
});

test('імпорт: своя копія відновлюється, сміття відкидається', () => {
  const s = plant('teeth');
  mark(s, 'teeth', START, 2, 2);
  s.books.push({ t: 'Книга', d: START });
  assert.deepEqual(derive(parseState(JSON.stringify(s)), 'teeth', START), derive(s, 'teeth', START));
  for (const bad of ['', '[]', 'null', '{}', '{"v":2,"habits":{},"log":{}}']) assert.throws(() => parseState(bad));
  const dirty = parseState(JSON.stringify({
    v: 1,
    habits: { teeth: { start: '2027-02-31' }, water: { start: START, jumps: { [START]: 99 } }, nope: { start: START } },
    log: { water: { [START]: -5, '0001-01-01': 3, '2027-01-02': 3, '2027-01-03': [200, -1, 'x', 99999, 400], '2027-01-04': ['x'] }, floss: { [START]: -5, '2027-01-02': 999 } },
    books: [{ t: 5 }, 'x', { t: 5, d: START }],
  }));
  assert.deepEqual(Object.keys(dirty.habits), ['water']);
  assert.deepEqual(dirty.habits.water.jumps, {});
  assert.deepEqual(dirty.log.water, { '2027-01-02': [250, 250, 250], '2027-01-03': [200, 400] });
  assert.deepEqual(dirty.log.floss, { '2027-01-02': 30 });
  assert.deepEqual(dirty.books, [{ t: '', d: START }]);
});

test('вода: порції додаються, серія їх бачить, старі склянки стають порціями по 250 мл', () => {
  const s = plant('water');
  s.log.water[START] = [200, 400, 350];
  assert.equal(countOn(s, 'water', START), 950);
  assert.equal(streak(s, START), 1);
  assert.deepEqual(parseState(JSON.stringify(s)).log, { water: s.log.water });
  const old = plant('water');
  mark(old, 'water', START, 7, 6);
  const moved = parseState(JSON.stringify(old));
  assert.equal(countOn(moved, 'water', START), 1500);
  assert.equal(derive(moved, 'water', addDays(START, 7)).lvl, 1);
});

test('кнопки порцій: типові, далі останні розміри', () => {
  const s = plant('water');
  assert.deepEqual(cupSizes(emptyState()), [200, 300, 500]);
  s.log.water = { '2027-01-02': [450, 180], [START]: [700, 330, 250] };
  assert.deepEqual(cupSizes(s), [180, 250, 330, 450]);
});

test('прибрана звичка «лікарі» зникає зі старих даних, решта лишається', () => {
  const old = plant('teeth', 'doctor');
  mark(old, 'teeth', START, 3);
  mark(old, 'doctor', START, 1);
  old.health = [{ t: 'x', d: START, s: 0 }];
  const s = parseState(JSON.stringify(old));
  assert.deepEqual([Object.keys(s), Object.keys(s.habits), Object.keys(s.log)], [['v', 'habits', 'log', 'books', 'doctor'], ['teeth'], ['teeth']]);
  assert.equal(derive(s, 'teeth', addDays(START, 2)).n, 3);
});

test('запитання про лікарів: одразу, а після відповіді через 7 днів', () => {
  const s = emptyState();
  assert.equal(doctorDue(s, START), true);
  s.doctor = START;
  const kept = parseState(JSON.stringify(s));
  assert.deepEqual([0, 6, 7, 30].map((n) => doctorDue(kept, addDays(START, n))), [false, false, true, true]);
  assert.equal(parseState(JSON.stringify({ ...s, doctor: 'x' })).doctor, null);
});

test('книги: рослина росте що три книги, старі дані зі щоденним читанням відкриваються', () => {
  const s = plant('books');
  s.habits.books.jumps = { [START]: 2 };
  mark(s, 'books', START, 5);
  const grown = [0, 1, 3, 11, 12, 15].map((n) => {
    s.books = Array.from({ length: n }, () => ({ t: '', d: START }));
    return growth(parseState(JSON.stringify(s)), 'books', START).stage;
  });
  assert.deepEqual(grown, [0, 0, 1, 3, 4, 4]);
  assert.equal(yearProgress(s, 'books', START), 1);
  assert.equal(streak(parseState(JSON.stringify(s)), addDays(START, 4)), 5);
});

test('відбиток версії у sw.js свіжий (інакше запусти node version.mjs)', () => assert.equal(written(), actual()));

test('множина', () => {
  const f = ['день', 'дні', 'днів'];
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 111].map((n) => plural(n, f)), ['день', 'дні', 'днів', 'днів', 'днів', 'день', 'дні', 'днів']);
});
