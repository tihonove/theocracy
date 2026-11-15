// Сторож критерия 1 этапа 17: таблица stages/17-ai-tactics/out/formulas.md «формула → источник → порт → тест → статус» не
// расходится с кодом (как combat-formulas-doc этапа 8): у каждой строки с функцией порта файл существует (имя без каталога —
// src/ai/tactics/, иначе src/<путь>) и каждое названное имя в нём есть; каждый названный тест `ai-tactics-*` — файл
// tests/<имя>.test.ts; у каждой строки есть тест (не «—», хотя бы один `ai-tactics-*`); строка без ✅ в статусе названа в
// out/assumptions.md (критерий 6); строка без порта — статус «—» с причиной.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';

const DOC = join(repoRoot, 'stages/17-ai-tactics/out/formulas.md');
const port = (p: string) => join(repoRoot, 'port', p);
interface Row { line: number; id: string; port: string; tests: string; status: string }

function rows(): Row[] {
  const out: Row[] = [];
  readFileSync(DOC, 'utf8').split('\n').forEach((l, i) => {
    if (!l.startsWith('| Т')) return;
    const c = l.split(/(?<!\\)\|/).slice(1, -1).map(s => s.trim());
    // столбец «формула» может содержать `|old|` — склеиваем лишнее в него
    const n = c.length, fixed = [c[0], c.slice(1, n - 4).join('|'), c[n - 4], c[n - 3], c[n - 2], c[n - 1]];
    out.push({ line: i + 1, id: fixed[0], port: fixed[3], tests: fixed[4], status: fixed[5] });
  });
  return out;
}
const fileOf = (f: string) => (f.includes('/') ? `src/${f}` : `src/ai/tactics/${f}`);

const ASSUMPTIONS = readFileSync(join(repoRoot, 'stages/17-ai-tactics/out/assumptions.md'), 'utf8');

describe('formulas.md этапа 17 ↔ код', () => {
  const R = rows();
  it('строки Т1…Т29 по порядку', () => {
    expect(R.map(r => r.id)).toEqual(Array.from({ length: 29 }, (_, i) => `Т${i + 1}`)); // число: строк в таблице
  });
  it.each(R.map(r => [r.id, r] as const))('%s: файлы и имена порта есть', (_, r) => {
    if (r.port === '—') { expect(r.status, `formulas.md:${r.line}`).toMatch(/^—/); return; }
    for (const m of r.port.matchAll(/`([^`]+)`/g)) {
      const [f, names = ''] = m[1].split(' ');
      if (!f.endsWith('.ts')) continue; // SimContext.provinceAi и т. п. — шов, не файл
      const path = port(fileOf(f));
      expect(existsSync(path), `formulas.md:${r.line}: ${fileOf(f)}`).toBe(true);
      const text = readFileSync(path, 'utf8');
      for (const n of names.split('/').filter(Boolean)) expect(text.includes(n), `formulas.md:${r.line}: ${n} в ${f}`).toBe(true);
    }
  });
  it.each(R.map(r => [r.id, r] as const))('%s: тесты есть', (_, r) => {
    expect(r.tests, `formulas.md:${r.line}: столбец теста`).not.toMatch(/^—/);
    expect([...r.tests.matchAll(/`(ai-tactics-[\w-]+)`/g)].length, `formulas.md:${r.line}: нет ссылки на тест ai-tactics-*`).toBeGreaterThan(0);
    for (const m of r.tests.matchAll(/`(ai-tactics-[\w-]+)`/g)) expect(existsSync(port(`tests/${m[1]}.test.ts`)), `formulas.md:${r.line}: ${m[1]}`).toBe(true);
  });
  it.each(R.map(r => [r.id, r] as const))('%s: не сверено с эталоном — названо в assumptions.md', (_, r) => {
    if (r.status.includes('✅')) return;
    expect(new RegExp(`${r.id}(?!\\d)`).test(ASSUMPTIONS), `formulas.md:${r.line}: ${r.id} без ✅ — нет в out/assumptions.md`).toBe(true);
  });
});
