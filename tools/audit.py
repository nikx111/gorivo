#!/usr/bin/env python3
"""ГРИГОРИВО: пълна проверка. Преизчислява наново всичко, което се вижда на сайта, от суровите данни,
без да ползва кода на update.mjs, и сверява резултата с това, което е публикувано.
Без заявки към Fuelo. Пусни го от корена на репото след git pull.
Изход 1, ако нещо не е наред. Проверките, за които няма достъп до мрежата, се отбелязват като непроверени."""
import csv, json, re, subprocess, sys, urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

REPO = Path(__file__).resolve().parent.parent
SITE = 'https://nikx111.github.io/gorivo/'
TODAY = datetime.now(ZoneInfo('Europe/Sofia')).date().isoformat()
fails, skipped, passed = [], [], []


def ok(cond, name, detail=''):
    (passed if cond else fails).append((name, detail))
    return cond


def skip(name, why):
    skipped.append((name, why))


def fetch(url, data=None, ctype=None):
    h = {'User-Agent': 'Mozilla/5.0'}
    if ctype: h['Content-Type'] = ctype
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=30) as r:
        return r.read()


def days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def add(d, n):
    return (date.fromisoformat(d) + timedelta(days=n)).isoformat()


L = json.load(open(REPO / 'docs/data/latest.json'))
OIL = json.load(open(REPO / 'docs/data/oil.json'))
DISC = json.load(open(REPO / 'docs/data/discounts.json'))
HTML = (REPO / 'docs/index.html').read_text()
H = {(r['date'], r['fuel']): r for r in csv.DictReader(open(REPO / 'data/history.csv'))}
FC = list(csv.DictReader(open(REPO / 'data/forecasts.csv')))
bg = L['bg']
pdate = max(f['date'] for f in bg.values())

# 1. Публикуваното е същото като в репото
try:
    live = json.loads(fetch(SITE + 'data/latest.json?audit'))
    ok(live['updated'] == L['updated'], 'Сайтът показва последните данни от репото', f"сайт {live['updated']}, репо {L['updated']}")
    sw = fetch(SITE + 'sw.js').decode()
    mine = re.search(r"VERSION = '([^']+)'", (REPO / 'docs/sw.js').read_text()).group(1)
    ok(mine in sw, 'Сайтът е с последната версия на страницата', mine)
except Exception as e:
    skip('Сайтът срещу репото', f'няма достъп: {e}')

# 2. Дати
ok(all(f['date'] == pdate for f in bg.values()), 'Всички горива са с цени от един и същи ден', str({c: f['date'] for c, f in bg.items()}))
ok(days(pdate, TODAY) <= 1, 'Цените са от днес или вчера', f'цени от {pdate}, днес е {TODAY}')
for c, f in bg.items():
    ok([a['date'] for a in f['ahead']] == [add(f['date'], i + 1) for i in range(len(f['ahead']))],
       f"{f['name']}: прогнозата е за следващите поредни дни", ', '.join(a['date'] for a in f['ahead']))
for b in L['brands']:
    for c, p in b['prices'].items():
        if days(p['date'], pdate) > 7: ok(False, f"{b['name']} {c}: цената е по-стара от 7 дни", p['date'])

# 3. Числата на всяко гориво
for c, f in bg.items():
    n = f['name']
    ok(f['min'] <= f['price'] <= f['max'], f'{n}: средното е между най-ниската и най-високата цена', f"{f['min']} ≤ {f['price']} ≤ {f['max']}")
    for a in f['ahead']:
        if not (a['lo'] - 1e-6 <= a['price'] <= a['hi'] + 1e-6): ok(False, f'{n}: прогнозата е извън диапазона си', str(a))
        if abs(a['price'] - f['price']) > 0.10: ok(False, f'{n}: прогноза с над 10 ст. разлика', str(a))
    hrow = H.get((f['date'], c))
    if f.get('suspect'): ok(hrow is None, f'{n}: съмнителният ден не е в историята', f['date'])
    elif f['date'] == pdate: ok(hrow is not None and abs(float(hrow['price']) - f['price']) < 1e-9, f'{n}: цената е записана в историята', str(hrow and hrow['price']))
    b = f.get('breakdown')
    if b:
        ok(abs(b['vat'] - f['price'] / 6) < 1e-6, f'{n}: ДДС е 1/6 от цената', f"{b['vat']:.4f}")
        ok(abs(b['product'] + b['excise'] + b['vat'] + b['margin'] - f['price']) < 1e-6, f'{n}: частите на цената дават цената', '')
        ok(0 < b['product'] < f['price'] and b['margin'] > 0, f'{n}: продукт и остатък са положителни', f"продукт {b['product']:.3f}, остатък {b['margin']:.3f}")

# 4. Марки, карти и съседи
for b in L['brands']:
    for c, p in b['prices'].items():
        f = bg.get(c)
        if f and p['date'] == f['date'] and not f.get('suspect'):
            ok(f['min'] - 0.005 <= p['price'] <= f['max'] + 0.005, f"{b['name']} {f['name']}: в границите на страната", f"{p['price']}")
for name, d in DISC['brands'].items():
    ok(bool(d.get('url')) and bool(d.get('card')), f'{name}: отстъпката има източник', d.get('url', ''))
    for part in ('weekday', 'weekend'):
        for c, v in (d.get(part) or {}).items():
            ok(0 < v <= 0.15, f'{name} {c}: отстъпката е правдоподобна', f'{v} €/л')
    if d.get('valid_to') and d['valid_to'] < TODAY:
        skip(f'{name}: картова отстъпка', f"срокът изтече на {d['valid_to']}, на сайта пише, че не е приложена; трябва нов срок от {d['url']}")
for co in L['countries']:
    for c, p in co['prices'].items():
        if p.get('price') is not None:
            ok(0.5 < p['price'] < 4, f"{co['name']} {c}: цената е правдоподобна", f"{p['price']:.3f}")
            if days(p.get('date', pdate), pdate) > 7: ok(False, f"{co['name']} {c}: цената е по-стара от 7 дни", p['date'])

# 4б. Бюлетинът на ЕК, който моделът ползва, трябва да съвпада с Fuelo (грешна седмица от ЕК изкривява модела)
MODEL = json.load(open(REPO / 'docs/data/model.json'))
for c, mf in MODEL.get('fuels', {}).items():
    for t, p in mf.get('weekly', [])[-6:]:
        near = [float(r['price']) for (d, f), r in H.items() if f == c and abs(days(t, d)) <= 3]
        if near:
            ref = sum(near) / len(near)
            ok(abs(p / ref - 1) <= 0.05, f'Бюлетин на ЕК {c} {t}: съвпада с Fuelo', f'ЕК {p:.3f}, Fuelo {ref:.3f}')
# А98 и премиум ползват модела на А95 и дизела, газта само промяната му, затова се сравняват само тези две
for c, f in bg.items():
    if c in ('gasoline', 'diesel') and f.get('modelToday'):
        ok(abs(f['price'] / f['modelToday'] - 1) <= 0.04, f"{f['name']}: моделът стига до цената", f"модел {f['modelToday']:.3f}, Fuelo {f['price']}")
bad = [c for c in L['checks'] if not c['ok']]
ok(not bad, 'Всички проверки на сайта минават', '; '.join(c['name'] + ': ' + c['detail'] for c in bad))

# 5. Борсата: седмичната промяна, преизчислена наново
cols = OIL['cols']
fx = cols.index('eurusd')
for key, name in (('brent', 'brentWeek'), ('diesel', 'dieselWeek'), ('gasoline', 'gasolineWeek')):
    ci = cols.index(key + '_adj')
    rows = [r for r in OIL['rows'] if r[ci] is not None and r[fx]]
    last = rows[-1]
    old = [r for r in rows if r[0] <= add(last[0], -7)][-1]
    w = (last[ci] / last[fx] / (old[ci] / old[fx]) - 1) * 100
    ok(abs(w - L['oil'][name]) < 0.05, f'Борса {key}: „за седмица“ е за 7 дни, в евро', f"преизчислено {w:+.2f}%, публикувано {L['oil'][name]:+.2f}% ({old[0]} до {last[0]})")
    ok(abs(w) < 25, f'Борса {key}: седмичната промяна е правдоподобна', f'{w:+.1f}%')

# 6. Изгладената серия съвпада с истински договор (иначе „за седмица“ и моделът са върху измислена серия)
MONTHS = 'FGHJKMNQUVXZ'
for key, root in (('brent', 'BZ'), ('diesel', 'HO'), ('gasoline', 'RB')):
    ci = cols.index(key + '_adj')
    adj = {r[0]: r[ci] for r in OIL['rows'] if r[ci] is not None}
    try:
        best = None
        t = date.fromisoformat(TODAY)
        for i in range(5):
            m = (t.month - 1 + i) % 12; y = t.year + (t.month - 1 + i) // 12
            sym = f'{root}{MONTHS[m]}{str(y)[2:]}.NYM'
            try:
                d = json.loads(fetch(f'https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=1mo&interval=1d'))['chart']['result'][0]
            except Exception:
                continue
            ser = {datetime.fromtimestamp(ts, timezone.utc).date().isoformat(): c for ts, c in zip(d['timestamp'], d['indicators']['quote'][0]['close']) if c}
            common = sorted(x for x in set(ser) & set(adj) if x < TODAY)[-6:]  # днешната цена е от различен час
            if len(common) < 4: continue
            ratios = [adj[x] / ser[x] for x in common]
            spread = max(ratios) / min(ratios) - 1
            if best is None or spread < best[1]: best = (sym, spread, common)
        if best is None: skip(f'Борса {key}: серията срещу договорите', 'няма данни от Yahoo')
        else: ok(best[1] < 0.002, f'Борса {key}: дневните промени съвпадат с договор {best[0]}', f'разминаване {best[1] * 100:.2f}% за {best[2][0]} до {best[2][-1]}')
    except Exception as e:
        skip(f'Борса {key}: серията срещу договорите', str(e))

# 7. Точността, преизчислена от дневника на прогнозите
moved = hits = 0
err = naive = 0.0
n = 0
for r in FC:
    if days(r['made'], r['target']) != 1 or r['target'] > TODAY: continue
    a = H.get((r['target'], r['fuel']))
    if not a: continue
    act, base, pred = float(a['price']), float(r['base']), float(r['pred'])
    n += 1; err += abs(pred - act); naive += abs(base - act)
    if abs(act - base) >= 0.005:
        moved += 1; hits += (pred - base) * (act - base) > 0
lv = L['live']
if n:
    ok(n == lv['n'] and abs(err / n - lv['mae']) < 1e-6 and abs(naive / n - lv['naive']) < 1e-6,
       'Точността на сайта се получава и наново', f"{n} прогнози, грешка {err / n * 100:.2f} ст., без промяна {naive / n * 100:.2f} ст.; на сайта {lv['n']}, {lv['mae'] * 100:.2f}, {lv['naive'] * 100:.2f}")
    if moved: ok(moved == lv['directionN'] and abs(hits / moved - lv['direction']) < 1e-6, 'Познатата посока се получава и наново', f'{hits} от {moved}')
dup = {}
for r in FC: dup[(r['made'], r['target'], r['fuel'])] = dup.get((r['made'], r['target'], r['fuel']), 0) + 1
ok(all(v == 1 for v in dup.values()), 'Всяка прогноза е записана веднъж', str([k for k, v in dup.items() if v > 1][:3]))

# 8. Дали публикуваната прогноза е била променяна след деня си (сравнение с предишната версия на дневника)
try:
    prev = subprocess.run(['git', 'log', '--format=%h', '-2', '--', 'data/forecasts.csv'], cwd=REPO, capture_output=True, text=True, check=True).stdout.split()
    if len(prev) == 2:
        old = {(r['made'], r['target'], r['fuel']): r['pred'] for r in csv.DictReader(subprocess.run(['git', 'show', prev[1] + ':data/forecasts.csv'], cwd=REPO, capture_output=True, text=True).stdout.splitlines())}
        changed = [k for k in old if k in {(r['made'], r['target'], r['fuel']) for r in FC} and old[k] != next(r['pred'] for r in FC if (r['made'], r['target'], r['fuel']) == k)]
        ok(not changed, 'Записаните прогнози не са пренаписвани', str(changed[:3]))
except Exception as e:
    skip('Пренаписани прогнози', str(e))

# 9. Колко често цената е вътре в показания диапазон (по историята на публикуваните данни)
try:
    hs = subprocess.run(['git', 'log', '--since=60 days ago', '--format=%h', '--', 'docs/data/latest.json'], cwd=REPO, capture_output=True, text=True, check=True).stdout.split()
    seen = {}
    for h in reversed(hs):
        try: old = json.loads(subprocess.run(['git', 'show', h + ':docs/data/latest.json'], cwd=REPO, capture_output=True, text=True).stdout)
        except Exception: continue
        for c, f in old.get('bg', {}).items():
            if f.get('suspect'): continue
            for a in f.get('ahead', []):
                if 'lo' in a: seen.setdefault((f['date'], a['date'], c), (round(a['lo'], 2), round(a['hi'], 2)))
    got = [(lo <= float(H[(t, c)]['price']) <= hi) for (m, t, c), (lo, hi) in seen.items() if (t, c) in H and t > m]
    if len(got) >= 30:
        share = sum(got) / len(got)
        ok(share >= 0.7, 'Диапазонът „около 8 от 10“ се спазва', f'{share:.0%} от {len(got)} (показаните, закръглени граници)')
    else:
        skip('Диапазонът „около 8 от 10“', f'само {len(got)} проверени')
except Exception as e:
    skip('Диапазонът „около 8 от 10“', str(e))

# 10. Страницата: имената на горивата и обясненията съвпадат с данните
m = re.search(r"const FUELS = \{([^}]+)\}", HTML)
fuels = dict(re.findall(r"(\w+): '([^']+)'", m.group(1))) if m else {}
for c, f in bg.items():
    if c in fuels: ok(fuels[c] == f['name'], f"Името на {c} е еднакво навсякъде", f"страница {fuels[c]}, данни {f['name']}")
if any(f.get('breakdown', {}) and f['breakdown'].get('productSrc') == 'ICE газьол' for f in bg.values()):
    ok('газьол' in HTML, 'Обяснението на цената казва откъде е продуктът на дизела', 'ICE газьол')
try:
    for s in fetch('https://ntfy.sh/grigorivo-greshki-8a4cb83e/json?poll=1&since=24h').decode().splitlines():
        msg = json.loads(s)
        if msg.get('event') == 'message' and 'Проба' not in msg.get('message', ''):
            skip('Сигнал от посетител', msg['message'][:200].replace('\n', ' / '))
except Exception as e:
    skip('Сигнали от посетители', f'няма достъп: {e}')

print(f'== Пълна проверка {TODAY}, цени от {pdate}')
for n_, d in fails: print('  ГРЕШКА:', n_, '|', d)
for n_, d in skipped: print('  ПРОВЕРИ:', n_, '|', d)
print(f'Наред: {len(passed)}, грешки: {len(fails)}, за преглед: {len(skipped)}')
if '-v' in sys.argv:
    for n_, d in passed: print('  наред:', n_, '|', d)
sys.exit(1 if fails else 0)
