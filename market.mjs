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
