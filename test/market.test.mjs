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

import { modelLoses } from '../market.mjs';
const accOf = (pairs) => pairs.map(([maeRaw, naive], i) => ({ h: i + 1, n: 13, maeRaw, naive }));
test('газ: моделът губи навсякъде, затова „цената остава“', () => {
  assert.equal(modelLoses(accOf([[0.0028, 0.0024], [0.0045, 0.0040], [0.0059, 0.0057], [0.0064, 0.0062], [0.0085, 0.0077]])), true);
});
test('дизел: равен на 5 дни, затова остава моделът', () => {
  assert.equal(modelLoses(accOf([[0.0068, 0.0056], [0.0114, 0.0094], [0.0156, 0.0131], [0.0183, 0.016], [0.0207, 0.0207]])), false);
});
test('без достатъчно проверени дни не се пипа', () => {
  assert.equal(modelLoses([{ h: 5, n: 3, maeRaw: 1, naive: 0.1 }]), false);
});

import { bulletinMaxAge } from '../market.mjs';
test('бюлетинът на ЕК може да закъснее само около празниците', () => {
  assert.deepEqual(['2026-12-23', '2026-12-28', '2027-01-07', '2027-01-15'].map(bulletinMaxAge), [14, 24, 24, 14]);
});
