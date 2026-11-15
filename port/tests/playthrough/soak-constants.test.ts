// Сторож критерия 2 этапа 13 «в коде модуля нет констант баланса»: модуль этапа — библиотечный код tests/playthrough/
// (lib/** — харнесс партии и автопрогона, генератор команд). Механика — как у общего сторожа tests/balance-constants.test.ts:
// каждое число, кроме 0, 1 и индекса a[2], — с пометкой «число: причина» на строке; без неё тест падает и подсказывает параметр
// selap.txt с тем же значением. Файлы тестов (*.test.ts) — данные сверки (числа записей эталона), как у соседей, не смотрятся.
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARAM_DEFS } from '../../src/core/params/index.ts';
import { numValue, readText, scan } from '../lib/scan.ts';

const here = dirname(fileURLToPath(import.meta.url));
const FREE = new Set([0, 1]);

export function unmarked(src: string): { line: number; text: string; hint: string }[] {
  const s = scan(src), out: { line: number; text: string; hint: string }[] = [];
  s.tokens.forEach((t, k) => {
    if (t.kind !== 'num') return;
    const v = numValue(t.text);
    if (FREE.has(v) || /число:/.test(s.comments.get(t.line) ?? '')) return;
    const p = s.tokens[k - 1], pp = s.tokens[k - 2], n = s.tokens[k + 1];
    if (p?.text === '[' && n?.text === ']' && (pp?.kind === 'id' || pp?.text === ')' || pp?.text === ']')) return;
    const same = PARAM_DEFS.filter(d => d[3] === v).slice(0, 3).map(d => d[0]);
    out.push({ line: t.line, text: t.text, hint: same.length ? `то же значение у ${same.join(', ')}…` : '' });
  });
  return out;
}

function libFiles(d = here): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap(e => {
    const p = join(d, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : libFiles(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('нет констант баланса в коде модуля этапа 13 (tests/playthrough/)', () => {
  const files = libFiles();
  it('смотрит библиотеку автопрогона и партии', () => {
    const rel = files.map(f => relative(here, f));
    for (const f of ['lib/soak-gen.ts', 'lib/soak-run.ts', 'lib/soak-world.ts', 'lib/soak-known.ts']) expect(rel).toContain(f);
  });
  it('каждое число, кроме 0 и 1, помечено «число: причина»', () => {
    const errors = files.flatMap(f => unmarked(readText(resolve(f))).map(o => `${relative(here, f)}:${o.line} ${o.text} ${o.hint}`));
    expect(errors).toEqual([]);
  });
  it('механика: ловит число без пометки', () => {
    expect(unmarked('\nconst a = 200;\nconst b = 365; // число: календарь\nconst c = m[2];').map(o => [o.line, o.text])).toEqual([[2, '200']]);
  });
});
