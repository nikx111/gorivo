// Python скриптовете (модел, състояние, пълна проверка) трябва поне да се компилират, преди да се качат
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
test('model.py и tools/*.py се компилират', () => {
  assert.doesNotThrow(() => execFileSync('python3', ['-c', "import ast,sys\nfor f in sys.argv[1:]: ast.parse(open(f, encoding='utf-8').read(), f)", 'model.py', 'tools/audit.py', 'tools/status.py'], { cwd: new URL('..', import.meta.url) }));
});

// Нужни са numpy и openpyxl: в Action-а ги има, локално тестът се пропуска, ако липсват
const run = (code) => execFileSync('python3', ['-c', code], { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }).trim();
let has = true; try { run('import numpy, openpyxl'); } catch { has = false; }
test('повторена от ЕК седмица не се брои за нова', { skip: !has }, () => {
  assert.equal(run(`import model, datetime as d
w = lambda a: {'with:euro95': a, 'with:diesel': 1.7, 'with:LPG': 0.7}
print(model.last_real_week({d.date(2026,12,14): w(1.41), d.date(2026,12,21): w(1.40), d.date(2026,12,28): w(1.40)}))`), '2026-12-21');
});
