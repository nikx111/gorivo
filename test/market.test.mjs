import test from 'node:test';
import assert from 'node:assert/strict';
import { weekChange, logForecast } from '../market.mjs';
const oil = { cols: ['date', 'diesel', 'eurusd', 'diesel_adj'], rows: [
  ['2026-11-20', 3.9216, 1.0971, 3.8473], ['2026-11-23', 3.6975, 1.0972, 3.6446], ['2026-11-24', 3.703, 1.0908, 3.6588], ['2026-11-30', 3.6458, 1.0933, 3.5912], ['2026-12-01', 3.6463, 1.0915, 3.6463]] };
test('седмицата е точно 7 дни назад, в евро и без смяната на договора', () => {
  const w = weekChange(oil, 'diesel');
  assert.equal(w.from, '2026-11-24');
  assert.ok(Math.abs(w.eur - (3.6463 / 1.0915 / (3.6588 / 1.0908) - 1) * 100) < 1e-9);
});
test('срещу сутрешно записан газьол се гледа затварянето от предния ден', () => assert.equal(weekChange(oil, 'diesel', '2026-11-24').from, '2026-11-23'));
test('по-късно пускане не променя записана прогноза', () => {
  const a = [], r = { made: 'a', target: 'b', fuel: 'diesel', pred: 1 };
  logForecast(a, r); logForecast(a, { ...r, pred: 2 });
  assert.deepEqual(a.map((x) => x.pred), [1]);
});

import { iceCandidates } from '../market.mjs';
test('ICE: сравнява и с предишното затваряне, ако сесиите се разминават', () => {
  const c = iceCandidates([[87.51, 5.3829479768786115], [89.5, null], [0, 1]]);
  assert.ok(c.some((x) => Math.abs(x - 83.04) < 0.01));
  assert.equal(c.length, 3);
});
