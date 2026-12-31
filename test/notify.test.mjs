import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, decide } from '../notify.mjs';
const fuel = (price, moves, extra = {}) => ({ name: 'Дизел', price, ahead: moves.map((m, i) => ({ date: '2026-12-2' + (4 + i), price: price + m, lo: price + m - 0.01, hi: price + m + 0.01 })), ...extra });
const calm = fuel(1.68, [0, -0.005, -0.01, -0.012, -0.014]), falls = fuel(1.68, [0, -0.01, -0.02, -0.03, -0.04]), rises = fuel(1.68, [0, 0.01, 0.02, 0.03, 0.04]);
const run = (f, state, dataDate, failed = []) => decide({ bg: { diesel: f }, dataDate, failed, state });

test('спокоен ден: не се праща нищо', () => assert.equal(run(calm, {}, '2026-12-23').message, null));
test('„изчакай“ се праща веднъж, не всеки ден', () => {
  const a = run(falls, {}, '2026-12-23');
  assert.match(a.message.title, /Дизел: изчакай/); assert.match(a.message.body, /понеделник \(28\.12\).*1,64 €.*4 ст\. по-малко/);
  assert.equal(run(falls, a.next, '2026-12-24').message, null);
});
test('смяна на съвета и повторна поява след спокоен ден се съобщават', () => {
  const a = run(falls, {}, '2026-12-23'), b = run(rises, a.next, '2026-12-24');
  assert.match(b.message.body, /зареди днес/);
  const c = run(calm, a.next, '2026-12-24');
  assert.equal(c.message, null); assert.ok(run(falls, c.next, '2026-12-25').message);
});
test('пускане със същите цени не праща съвет втори път', () => assert.equal(run(falls, { ntfy: '2026-12-23' }, '2026-12-23').message, null));
test('съмнителна цена и гориво без модел не дават съвет', () => {
  assert.equal(advice({ ...falls, suspect: { fuelo: 9 } }), null); assert.equal(advice({ ...falls, flat: true }), null);
});
test('повреда: след две поредни пускания, веднъж; ако се оправи и се върне, пак', () => {
  const bad = [{ name: 'Brent', detail: 'разлика 5%' }], d = '2026-12-23';
  const a = run(calm, { ntfy: d }, d, bad); assert.equal(a.message, null);
  const b = run(calm, a.next, d, bad); assert.match(b.message.body, /Brent. разлика 5%/);
  const c = run(calm, b.next, d, bad); assert.equal(c.message, null);
  const e = run(calm, c.next, d, []); assert.deepEqual(e.next.told, []);
});

import { readFileSync } from 'node:fs';
test('известието и страницата дават съвет по едно и също правило', () => {
  const page = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), code = readFileSync(new URL('../notify.mjs', import.meta.url), 'utf8');
  for (const rule of ['f.price - d.hi >= 0.005 && f.price - d.price >= 0.01', 'd.lo - f.price >= 0.005 && d.price - f.price >= 0.01']) assert.ok(page.includes(rule) && code.includes(rule), rule);
});
