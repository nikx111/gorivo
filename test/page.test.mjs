// Надписите на страницата: „днес“ и „утре“ само когато датата на цената го позволява
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const src = html.split('/* dates:start */')[1].split('/* dates:end */')[0];
// Сега е „now“, цените са от „price“, пускането е било на „run“
function page(now, price, run = price) {
  const dmy = (d) => d.slice(8) + '.' + d.slice(5, 7), wd = () => 'ден';
  const F = class extends Date { constructor(...a) { a.length ? super(...a) : super(now); } };
  return new Function('L', 'dmy', 'wd', 'Date', src + '; return { sofiaToday, onDay, colDay, aheadWord, isFresh };')({ date: run, bg: { diesel: { date: price } } }, dmy, wd, F);
}

test('сутрин преди обновяване: вчерашните цени не са „днес“, първата прогноза е за днес', () => {
  const p = page('2026-11-30T07:36:00Z', '2026-11-29');
  assert.equal(p.onDay(), 'на 29.11'); assert.equal(p.aheadWord('2026-11-30'), 'Днес'); assert.equal(p.colDay('2026-11-30'), 'Днес 30.11');
});
test('пускане след полунощ с вчерашни цени също не е „днес“', () => {
  assert.equal(page('2026-11-29T22:24:00Z', '2026-11-29', '2026-11-30').onDay(), 'на 29.11');
});
test('след обновяване: „днес“ и „утре“', () => {
  const p = page('2026-11-30T08:30:00Z', '2026-11-30');
  assert.equal(p.onDay(), 'днес'); assert.equal(p.aheadWord('2026-12-01'), 'Утре');
});
test('цени отпреди два дни: прогнозата за вчера не е „утре“', () => {
  assert.equal(page('2026-12-01T07:00:00Z', '2026-11-29').aheadWord('2026-11-30'), 'ден 30.11');
});
test('никой шаблон не пише „днес“ или „утре“ без проверка на датата', () => {
  const allowed = [/isFresh|onDay|colDay|aheadWord/, /^\s*\/\//, /placeholder=/, /Днес е \$\{isWeekend/, /Зареди днес/, /а за днес се очаква/, /Моделът не е наличен днес/, /Реални прогнози за утре|Първата проверка е утре|Грешка за утре|Поправка за утре/, /Цени днес \*\//, /приложена към днешната цена от Fuelo/];
  const bad = html.split('\n').filter((l) => /днес|утре(?!н)/i.test(l) && !allowed.some((r) => r.test(l)));
  assert.deepEqual(bad.map((l) => l.trim().slice(0, 100)), []);
});
