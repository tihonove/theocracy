// Сторож критерия 1 этапа 7: таблица stages/7-economy/out/formulas.md «формула документа → оригинал → функция порта → тест →
// статус» не расходится с кодом: у каждой строки с функцией порта файл существует и каждое названное имя в нём есть; каждый
// файл теста существует и содержит указанный «фрагмент» названия; строка без функции порта — «вне» этапа или 📖 «нет кода»
// с причиной; представлены все девять документов balance/ из входов этапа.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';

const DOC = join(repoRoot, 'stages/7-economy/out/formulas.md');
const DOCS = ['production', 'food', 'population', 'education', 'construction', 'repair', 'governor', 'governor-jobs', 'start'];
const port = (p: string) => join(repoRoot, 'port', p);

interface Row { line: number; id: string; formula: string; source: string; port: string; tests: string; status: string }

function table(): { rows: Row[]; headings: string[] } {
  const rows: Row[] = [], headings: string[] = [];
  readFileSync(DOC, 'utf8').split('\n').forEach((l, i) => {
    if (l.startsWith('## ')) headings.push(l);
    if (!l.startsWith('|') || l.startsWith('|---') || l.startsWith('| №')) return;
    const c = l.split('|').slice(1, -1).map(s => s.trim());
    expect(c, `formulas.md:${i + 1}: шесть столбцов`).toHaveLength(6); // число: столбцы таблицы
    rows.push({ line: i + 1, id: c[0], formula: c[1], source: c[2], port: c[3], tests: c[4], status: c[5] });
  });
  return { rows, headings };
}

/** «фрагменты» верхнего уровня (вложенные «» — часть фрагмента), каждый — за последним перед ним `tests/…ts`. */
export function fragments(cell: string): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  let file = '', depth = 0, cur = '';
  for (let i = 0; i < cell.length; i++) {
    const ch = cell[i];
    if (depth === 0 && ch === '`') {
      const j = cell.indexOf('`', i + 1);
      const t = cell.slice(i + 1, j);
      if (/^tests\/.*\.ts$/.test(t)) file = t;
      i = j;
      continue;
    }
    if (ch === '«') { if (depth++ > 0) cur += ch; continue; }
    if (ch === '»' && depth > 0) {
      if (--depth === 0) { out.push({ file, text: cur }); cur = ''; } else cur += ch;
      continue;
    }
    if (depth > 0) cur += ch;
  }
  return out;
}

/** `файл`: `имя`, `имя`; `файл2`: `имя` → пары. */
export function portNames(cell: string): { file: string; name: string }[] {
  const out: { file: string; name: string }[] = [];
  let file = '';
  for (const m of cell.matchAll(/`([^`]+)`/g)) {
    if (m[1].includes('/')) file = m[1]; else out.push({ file, name: m[1] });
  }
  return out;
}

describe('formulas.md: формула → оригинал → порт → тест (критерий 1 этапа 7)', () => {
  const { rows, headings } = table();

  it('строки есть, номера не повторяются, все девять документов представлены', () => {
    expect(rows.length).toBeGreaterThanOrEqual(100); // число: пунктов формул в девяти документах
    expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
    for (const d of DOCS) expect(headings.some(h => h.includes(`${d}.md`)), d).toBe(true);
  });

  it('у каждой строки — источник в оригинале и статус (✅ / 📖 / ❓ / вне)', () => {
    for (const r of rows) {
      expect(r.source, `formulas.md:${r.line}`).not.toBe('');
      expect(r.status, `formulas.md:${r.line}`).toMatch(/✅|📖|❓|\*\*вне\*\*/);
    }
  });

  it('функция порта: файл есть, каждое имя в нём есть; без функции — «вне» этапа или нет кода у оригинала (с причиной)', () => {
    for (const r of rows) {
      if (r.port.startsWith('—')) {
        // причина: «вне» этапа (статус) или пояснение в самой ячейке («— (порт их не читает)»)
        expect(r.port.length > 1 || /\*\*вне\*\*: /.test(r.status), `formulas.md:${r.line}: нет функции порта — нужна причина`).toBe(true);
        continue;
      }
      const names = portNames(r.port);
      expect(names.length, `formulas.md:${r.line}`).toBeGreaterThan(0);
      for (const n of names) {
        expect(n.file, `formulas.md:${r.line}: ${n.name} без файла`).not.toBe('');
        expect(existsSync(port(n.file)), `formulas.md:${r.line}: нет ${n.file}`).toBe(true);
        expect(new RegExp(`\\b${n.name}\\b`).test(readFileSync(port(n.file), 'utf8')), `formulas.md:${r.line}: ${n.name} нет в ${n.file}`).toBe(true);
      }
    }
  });

  it('тест: файл есть и содержит фрагмент; у каждой строки с функцией порта — хотя бы один тест', () => {
    for (const r of rows) {
      const fr = fragments(r.tests);
      if (!r.port.startsWith('—')) expect(fr.length, `formulas.md:${r.line}: нет теста`).toBeGreaterThan(0);
      for (const f of fr) {
        expect(f.file, `formulas.md:${r.line}: «${f.text}» без файла`).not.toBe('');
        expect(existsSync(port(f.file)), `formulas.md:${r.line}: нет ${f.file}`).toBe(true);
        expect(readFileSync(port(f.file), 'utf8').includes(f.text), `formulas.md:${r.line}: «${f.text}» нет в ${f.file}`).toBe(true);
      }
    }
  });

  it('разбор ячеек', () => {
    expect(fragments('`tests/a.test.ts` «x «y» z»; «w»; `tests/b.test.ts` «v»')).toEqual([
      { file: 'tests/a.test.ts', text: 'x «y» z' }, { file: 'tests/a.test.ts', text: 'w' }, { file: 'tests/b.test.ts', text: 'v' }]);
    expect(portNames('`src/a.ts`: `f`, `g`; `src/b.ts`: `h`')).toEqual([
      { file: 'src/a.ts', name: 'f' }, { file: 'src/a.ts', name: 'g' }, { file: 'src/b.ts', name: 'h' }]);
  });
});
