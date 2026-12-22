// Промяна за една седмица на борсата в евро: последната стойност срещу последния борсов ден отпреди 7 или повече дни.
// Сериите *_adj са на един и същ договор, затова смяната на месеца не изглежда като промяна на цената.
export function weekChange(oil, name, before = null) {
  const c = oil.cols.indexOf(name + '_adj'), fx = oil.cols.indexOf('eurusd');
  const rows = oil.rows.filter((r) => r[c] != null && r[fx]);
  const last = rows.at(-1); if (!last) return null;
  const limit = before ?? new Date(Date.parse(last[0] + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  const old = rows.filter((r) => (before ? r[0] < limit : r[0] <= limit)).at(-1);
  if (!old) return null;
  return { eur: (last[c] / last[fx] / (old[c] / old[fx]) - 1) * 100, usd: (last[c] / old[c] - 1) * 100, from: old[0], to: last[0] };
}
// Първата записана прогноза за деня остава: по-късно пускане с по-нови данни не я променя след това
export function logForecast(fcs, row) {
  if (fcs.some((r) => r.made === row.made && r.target === row.target && r.fuel === row.fuel)) return false;
  fcs.push(row); return true;
}

// Цени от ICE за сравнение: сегашната и затварянето на предишната сесия. Yahoo понякога е още на петъчното
// затваряне, когато ICE вече показва следващата сесия (13.12.2026: Yahoo 83,04 $, ICE 87,51 $ при +5,4%).
export function iceCandidates(rows) {
  const out = [];
  for (const [close, change] of rows) {
    if (!(close > 0)) continue;
    out.push(close);
    if (Number.isFinite(change) && change > -90) out.push(close / (1 + change / 100));
  }
  return out;
}

// Гориво, за което моделът е по-неточен от „цената остава“ и за 5 дни напред, и средно по всички дни
// (по сурови прогнози, които се записват винаги, затова решението не се върти в кръг): показва се „цената остава“.
// Само се връща към модела, щом той стане по-точен.
export function modelLoses(acc) {
  const rows = (acc || []).filter((r) => r.n >= 10 && r.maeRaw != null && r.naive > 0);
  const h5 = rows.find((r) => r.h === 5);
  if (!h5 || rows.length < 3) return false;
  const ratio = rows.reduce((s, r) => s + r.maeRaw / r.naive, 0) / rows.length;
  return h5.maeRaw > h5.naive * 1.03 && ratio > 1.03;
}
// За следващия ден: промяна под половин цент почти никога не се случва (цените се сменят на стъпки), затова се показва „без промяна“
export const SMALL_STEP = 0.005;

// Бюлетинът на ЕК излиза в четвъртък за понеделник; около Коледа и Нова година се бави, без това да е повреда
export const bulletinMaxAge = (today) => (today.slice(5) >= '12-24' || today.slice(5) <= '01-14' ? 24 : 14);
