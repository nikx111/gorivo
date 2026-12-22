// Кога да пише на телефона: само когато има какво да се направи („изчакай до …“ или „зареди днес“) или нещо се е счупило.
// Съветът е по същото правило като на страницата (renderWhen в docs/index.html): важи само извън грешката на прогнозата.
export function advice(f) {
  if (!f || f.suspect || f.flat || !f.ahead?.length) return null;
  const sure = f.ahead.filter((d) => f.price - d.hi >= 0.005 && f.price - d.price >= 0.01);
  if (sure.length) { const best = sure.reduce((a, b) => (b.price < a.price ? b : a)); return { kind: 'wait', day: best }; }
  const rise = f.ahead.find((d) => d.lo - f.price >= 0.005 && d.price - f.price >= 0.01);
  return rise ? { kind: 'now', day: rise } : null;
}

const WD = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
const eur = (x) => x.toFixed(2).replace('.', ',');
const dayName = (d) => WD[new Date(d + 'T12:00:00Z').getUTCDay()] + ' (' + d.slice(8) + '.' + d.slice(5, 7) + ')';

// state: { ntfy: ден на последните разгледани цени, advice: { гориво: вид }, bad: [провалени миналия път], told: [съобщени] }
// Връща съобщението (или null) и новото състояние, което се записва само ако пращането е успяло.
export function decide({ bg, dataDate, failed, state }) {
  const next = { ...state }, title = [], body = [];
  if (state.ntfy !== dataDate) {
    const before = state.advice || {}, now = {};
    for (const [code, f] of Object.entries(bg)) {
      const a = advice(f); if (!a) continue;
      now[code] = a.kind;
      if (before[code] === a.kind) continue;
      const cents = Math.round(Math.abs(a.day.price - f.price) * 100), d = a.day;
      title.push(f.name + (a.kind === 'wait' ? ': изчакай' : ': зареди днес'));
      body.push(a.kind === 'wait'
        ? f.name + ': изчакай до ' + dayName(d.date) + ', ако можеш. Сега е ' + eur(f.price) + ' €, очаква се около ' + eur(d.price) + ' € (' + cents + ' ст. по-малко).'
        : f.name + ': зареди днес. Сега е ' + eur(f.price) + ' €, до ' + dayName(d.date) + ' се очаква около ' + eur(d.price) + ' € (' + cents + ' ст. повече).');
    }
    if (body.length) body.push('Оценка, не обещание.');
    next.ntfy = dataDate; next.advice = now;
  }
  // Повреда се съобщава веднъж и само ако се повтори в две поредни пускания: около смяна на борсов договор има кратки разминавания
  const names = failed.map((c) => c.name), told = (state.told || []).filter((n) => names.includes(n));
  const fresh = failed.filter((c) => (state.bad || []).includes(c.name) && !told.includes(c.name));
  if (fresh.length) {
    title.push('проблем с данните');
    body.push(...fresh.map((c) => 'Не минава проверка: ' + c.name + '. ' + c.detail));
  }
  next.bad = names; next.told = [...told, ...fresh.map((c) => c.name)];
  return { message: body.length ? { title: 'ГРИГОРИВО: ' + title.join(', '), body: body.join('\n') } : null, next };
}
