// Python скриптовете (модел, състояние, пълна проверка) трябва поне да се компилират, преди да се качат
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
test('model.py и tools/*.py се компилират', () => {
  assert.doesNotThrow(() => execFileSync('python3', ['-c', "import ast,sys\nfor f in sys.argv[1:]: ast.parse(open(f, encoding='utf-8').read(), f)", 'model.py', 'tools/audit.py', 'tools/status.py'], { cwd: new URL('..', import.meta.url) }));
});
