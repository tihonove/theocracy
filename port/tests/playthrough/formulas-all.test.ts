// Сводная проверка формул (этап 13, критерий 1): «сверяются формулы всех этапов вместе — все реализованы, у каждой тест со
// ссылкой на источник». Источник формул — документы stages/4-balance/out/balance/*.md; этапы реализации разложили их по своим
// таблицам «формула → оригинал → порт → тест → статус» (out/formulas.md этапов 5, 7–11, 17; out/coverage.md этапа 12; этапы 21–32 —
// stages/30-playthrough-2/out/formulas-21-32.md, этап 30 критерий 1; этапы 33–55 — stages/49-playthrough-3/out/formulas-33-55.md,
// этап 49 критерий 1).
// Здесь — все таблицы вместе:
//   1) каждый документ баланса разобран хотя бы одной таблицей этапа (или назван в исключениях с причиной);
//   2) каждая строка таблиц: у формулы есть источник (функция оригинала / § документа), файл порта существует и названные
//      имена в нём есть, файл теста существует и названные «подстроки» в нём есть;
//   3) строки без кода порта («вне», «нет кода», «—») — явный список исключений с причиной из таблицы (печатается; тот же
//      список — stages/13-playthrough/out/assumptions.md, «Формулы без кода»).
// Не подгоняем: нарушение (ссылка на несуществующий файл, имя, которого нет, строка без теста) роняет тест.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';

const BALANCE = join(repoRoot, 'stages/4-balance/out/balance');
const PORT = join(repoRoot, 'port');
/** Таблицы формул этапов (файл от корня). */
export const TABLES = [
  'stages/5-core/out/formulas.md', 'stages/7-economy/out/formulas.md', 'stages/8-combat/out/formulas.md', 'stages/9-magic/out/formulas.md',
  'stages/10-realm/out/formulas.md', 'stages/11-ai/out/formulas.md', 'stages/12-missions/out/coverage.md', 'stages/17-ai-tactics/out/formulas.md',
  // этап 30: этапы 21–32 своих formulas.md не вели — их формулы и исправления (по validation.md, критерий 1) собраны в одну таблицу
  'stages/30-playthrough-2/out/formulas-21-32.md',
  // этап 49: этапы 33–55 своих formulas.md тоже не вели — правила оригинала из их документов и validation.md
  'stages/49-playthrough-3/out/formulas-33-55.md',
];
/** Этапы спринта 4 (21–32) — у каждого строка в таблице этапа 30 (формула или «формул нет» с причиной). Этап 30 формул не вводит. */
export const SPRINT4_STAGES = [21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32];
/** Этапы 33–55 (после таблицы этапа 30) — у каждого строка в таблице этапа 49. 48 не заведён, 49 формул не вводит. */
export const SPRINT5_STAGES = [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 50, 51, 52, 53, 54, 55];
/** Из них без формул в main (строка-исключение с причиной): 42–46 не приняты (остановлен / свой ИИ отложен), 54 — только e2e,
 *  55 — вывод кадра веб-режима. */
export const SPRINT5_NO_FORMULAS = [42, 43, 44, 45, 46, 54, 55];
/** Документы баланса, у которых нет своей строки в таблицах — с причиной. */
const DOC_EXCEPTIONS: Record<string, string> = {};
/** Неточных ссылок на тест (тест есть в другом файле) не больше — сейчас 29 (таблица этапа 9: имена it.each записаны значениями, тест — в соседнем файле). */
const LOOSE_MAX = 30; // число: предел неточных ссылок (своё)

export interface FRow { table: string; line: number; cells: string[]; formula: string; source: string; port: string; test: string; status: string }

/** Строки всех таблиц с шапкой, где есть столбцы «порт|реализация» и «тест». */
export function formulaRows(): FRow[] {
  const out: FRow[] = [];
  for (const t of TABLES) {
    type Cols = { n: number; formula: number; source: number[]; port: number; test: number; status: number };
    let cols: Cols | null = null, section = '';
    readFileSync(join(repoRoot, t), 'utf8').split('\n').forEach((l, i) => {
      if (l.startsWith('#')) section = l;
      if (!l.startsWith('|')) { cols = null; return; }
      if (l.startsWith('|---') || l.startsWith('| ---')) return;
      let c = l.split('|').slice(1, -1).map(s => s.trim());
      const isHead = c.some(x => /^(порт|реализация)/.test(x)) && c.some(x => /^тест/.test(x));
      if (isHead) {
        const f = (re: RegExp) => c.findIndex(x => re.test(x));
        cols = { n: c.length, formula: Math.max(f(/формул|правило/), 0), source: c.map((x, k) => (/^(оригинал|источник)/.test(x) ? k : -1)).filter(k => k >= 0),
          port: f(/^(порт|реализация)/), test: f(/^тест/), status: f(/^(статус|сверка)/) };
        return;
      }
      if (!cols) return;
      const k = cols as Cols;
      // «|x|» внутри формулы (модуль числа) режет строку на лишние ячейки — склеить их обратно в столбец формулы
      if (c.length > k.n) { const extra = c.length - k.n; c = [...c.slice(0, k.formula), c.slice(k.formula, k.formula + extra + 1).join('|'), ...c.slice(k.formula + extra + 1)]; }
      // файл теста по умолчанию — из заголовка раздела («## Календарь … — тест `tests/calendar.test.ts`», таблица этапа 5)
      const dflt = /`(tests\/[^`]+\.test\.ts)`/.exec(section)?.[1];
      const test = c[k.test] ?? '';
      out.push({ table: t, line: i + 1, cells: c, formula: c[k.formula] ?? '', source: k.source.map(s => c[s] ?? '').join(' '),
        port: c[k.port] ?? '', test: dflt && !/`[^`]*test[^`]*`|\.test\.ts/.test(test.split('«')[0]) ? `\`${dflt}\` ${test}` : test,
        status: k.status >= 0 ? c[k.status] ?? '' : '' });
    });
  }
  return out;
}

/** Строка — исключение (кода порта нет): порт пуст/«—» или статус/порт говорят «вне», «нет кода», «не реализ». */
export const excluded = (r: FRow): boolean =>
  /^(—|-|)($|\s*\()/.test(r.port.replace(/`/g, '').trim()) ||
  /(вне\*?\*?:|\*\*вне|не переносится|нет в коде|нет кода|не реализ)/i.test(r.port) ||
  (/^(—|-|)$/.test(r.test.trim()) && /(вне|не переносится|нет в коде|нет кода)/i.test(`${r.port} ${r.status}`));

/** Файлы теста ячейки: `tests/x.ts`, `x.test.ts`, `x-y` (короткое имя этапа 17) — путь от port/. */
export function testFiles(cell: string): string[] {
  const out = new Set<string>();
  for (const [, m] of cell.matchAll(/`([^`]+)`/g)) {
    const t = m.trim();
    if (/^tests\/.+\.ts$/.test(t)) out.add(t);
    else if (/^[\w.-]+\.test\.ts$/.test(t)) out.add(`tests/${t}`);
    else if (/^[\w-]+\.test$/.test(t)) out.add(`tests/${t}.ts`);
    else if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(t) && existsSync(join(PORT, `tests/${t}.test.ts`))) out.add(`tests/${t}.test.ts`);
  }
  for (const [, m] of cell.matchAll(/(?:^|[\s(;,])((?:tests\/)?[\w-]+\.test\.ts)/g)) out.add(m.startsWith('tests/') ? m : `tests/${m}`);
  return [...out];
}

/** Файлы порта ячейки: `src/…ts`, `port/src/…`, `x.ts` (ищется в src/), имена — прочие `идентификаторы`. */
export function portRefs(cell: string): { files: string[]; missing: string[] } {
  const files: string[] = [], missing: string[] = [];
  for (const [, m] of cell.matchAll(/`([^`]+)`/g)) {
    for (const tok of m.split(/\s+/)) {
      const t = tok.replace(/[:,;]$/, '').replace(/^port\//, '');
      if (!/\.ts$/.test(t)) continue; // скрипты этапов (stages/*/src/*.py) — не код порта
      const cands = [t, `src/${t}`, ...srcFiles().filter(f => f.endsWith(`/${t}`))];
      const hit = cands.find(f => existsSync(join(PORT, f)));
      if (hit) files.push(hit); else missing.push(t);
    }
  }
  return { files, missing };
}
let srcCache: string[] | null = null;
function srcFiles(): string[] {
  if (srcCache) return srcCache;
  const out: string[] = [];
  const walk = (d: string) => { for (const e of readdirSync(join(PORT, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (p.endsWith('.ts')) out.push(p); } };
  walk('src'); walk('states');
  return (srcCache = out);
}

/** «Подстроки» ячейки теста верхнего уровня (имена тестов «describe › it», «…» — сокращение, %s/%i — подстановки it.each). */
export function fragmentsOf(cell: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (const ch of cell) {
    if (ch === '«') { if (depth++ > 0) cur += ch; continue; }
    if (ch === '»' && depth > 0) { if (--depth === 0) { out.push(cur); cur = ''; } else cur += ch; continue; }
    if (depth > 0) cur += ch;
  }
  return out;
}
const pieces = (f: string): string[] => f.split(/ › |…|%[sid]/).map(x => x.trim()).filter(x => x.length > 2);
const has = (text: string, f: string): boolean => pieces(f).every(p => text.includes(p));
let allTests: string | null = null;
const testsText = (): string => {
  if (allTests !== null) return allTests;
  const out: string[] = [];
  const walk = (d: string) => { for (const e of readdirSync(join(PORT, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (p.endsWith('.ts')) out.push(readFileSync(join(PORT, p), 'utf8')); } };
  walk('tests');
  return (allTests = out.join('\n'));
};
/** Имена тестов-шаблонов (it.each «%s: №%i…», `…${x}…`) → регулярные выражения: подстановка — любой текст. */
const templates = (text: string): RegExp[] => [...text.matchAll(/(?:\bit|\btest|\bdescribe)(?:\.each\([^]*?\))?\(\s*(['`"])((?:(?!\1).)*?(?:%[sidf]|\$\{)(?:(?!\1).)*)\1/g)]
  .map(m => new RegExp(m[2].split(/%[sidf]|\$\{[^}]*\}/).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')));
const hasTemplate = (text: string, f: string): boolean => {
  const ts = templates(text);
  return f.split(/ › |…/).map(x => x.trim()).filter(x => x.length > 2).every(p => text.includes(p) || ts.some(t => t.test(p)));
};
/** Подстроки, которых нет в файлах ячейки: `elsewhere` — есть в другом файле tests/ (ссылка неточная — тест есть), `missing` — нигде. */
export function checkFragments(cell: string, files: string[]): { elsewhere: string[]; missing: string[] } {
  const text = files.map(f => readFileSync(join(PORT, f), 'utf8')).join('\n');
  const elsewhere: string[] = [], missing: string[] = [];
  for (const f of fragmentsOf(cell)) if (!has(text, f) && !hasTemplate(text, f)) (has(testsText(), f) || hasTemplate(testsText(), f) ? elsewhere : missing).push(f);
  return { elsewhere, missing };
}

const TOPICS = readdirSync(BALANCE).filter(f => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_')).sort();

describe('формулы всех этапов вместе (критерий 1 этапа 13)', () => {
  const rows = formulaRows();
  const live = rows.filter(r => !excluded(r)), skip = rows.filter(excluded);

  it('таблицы этапов есть и разобраны', () => {
    for (const t of TABLES) expect(existsSync(join(repoRoot, t)), t).toBe(true);
    expect(rows.length).toBeGreaterThan(300); // число: строк формул во всех таблицах (не меньше)
    for (const t of TABLES) expect(rows.some(r => r.table === t), t).toBe(true);
  });

  it('этапы 21–32: у каждого строки в таблице этапа 30; этап без формул — строка-исключение с причиной (этап 30, критерий 1)', () => {
    const s4 = rows.filter(r => r.table.startsWith('stages/30-'));
    const stageOf = (r: FRow) => Number(/^(\d+)\./.exec(r.cells[0])?.[1]);
    for (const n of SPRINT4_STAGES) expect(s4.some(r => stageOf(r) === n), `этап ${n}`).toBe(true);
    expect(s4.every(r => SPRINT4_STAGES.includes(stageOf(r))), 'номер строки = этап.N').toBe(true);
    // формул нет только у этапа 29 (разбор замечания: правки камеры) — строка «—» с причиной
    expect([...new Set(s4.filter(excluded).map(stageOf))]).toEqual([29]);
    expect(s4.filter(r => !excluded(r)).length).toBeGreaterThanOrEqual(40); // число: строк формул этапов 21–32 (не меньше)
  });

  it('этапы 33–55: у каждого строки в таблице этапа 49; без формул — строка-исключение с причиной (этап 49, критерий 1)', () => {
    const s5 = rows.filter(r => r.table.startsWith('stages/49-'));
    const stageOf = (r: FRow) => Number(/^(\d+)\./.exec(r.cells[0])?.[1]);
    for (const n of SPRINT5_STAGES) expect(s5.some(r => stageOf(r) === n), `этап ${n}`).toBe(true);
    expect(s5.every(r => SPRINT5_STAGES.includes(stageOf(r))), 'номер строки = этап.N').toBe(true);
    expect([...new Set(s5.filter(excluded).map(stageOf))].sort((a, b) => a - b)).toEqual(SPRINT5_NO_FORMULAS);
    // у каждого этапа с формулами — хотя бы одна строка с тестом (файл и подстроки проверяет тест «у каждой реализованной формулы»)
    for (const n of SPRINT5_STAGES.filter(x => !SPRINT5_NO_FORMULAS.includes(x)))
      expect(s5.filter(r => stageOf(r) === n && !excluded(r) && testFiles(r.test).length > 0).length, `этап ${n}`).toBeGreaterThan(0);
    expect(s5.filter(r => !excluded(r)).length).toBeGreaterThanOrEqual(70); // число: строк формул этапов 33–55 (не меньше)
  });

  it('каждый документ баланса разобран таблицей этапа (или в исключениях с причиной)', () => {
    const all = TABLES.map(t => readFileSync(join(repoRoot, t), 'utf8')).join('\n');
    const notCovered = TOPICS.filter(d => !all.includes(d) && !all.includes(d.replace(/\.md$/, '')) && !DOC_EXCEPTIONS[d]);
    expect(notCovered).toEqual([]);
    expect(TOPICS.length).toBeGreaterThanOrEqual(19); // число: тематических документов balance/ (без README и _notes)
  });

  it('у каждой формулы — источник (функция оригинала или § документа)', () => {
    // источник — функция оригинала, § документа, «то же» (как строкой выше) или «— (нет кода …)» с объяснением
    expect(live.filter(r => r.source.replace(/[—\s-]/g, '').length === 0 && !/§/.test(r.formula)).map(r => `${r.table}:${r.line}`)).toEqual([]);
  });

  it('у каждой реализованной формулы — тест: файл есть, названные подстроки в нём есть', () => {
    const noTest = live.filter(r => testFiles(r.test).length === 0).map(r => `${r.table}:${r.line} ${r.test.slice(0, 60)}`);
    expect(noTest).toEqual([]);
    const badFile = live.flatMap(r => testFiles(r.test).filter(f => !existsSync(join(PORT, f))).map(f => `${r.table}:${r.line} нет ${f}`));
    expect(badFile).toEqual([]);
    const frag = live.map(r => ({ r, ...checkFragments(r.test, testFiles(r.test).filter(f => existsSync(join(PORT, f)))) }));
    expect(frag.flatMap(x => x.missing.map(m => `${x.r.table}:${x.r.line} «${m}»`))).toEqual([]);
    // тест есть, но в другом файле tests/, чем названо в таблице (или имя it.each записано значениями) — неточность таблицы этапа
    const loose = frag.flatMap(x => x.elsewhere.map(m => `${x.r.table}:${x.r.line} «${m}»`));
    if (loose.length) console.log(`ссылки на тест в другом файле (тест есть): ${loose.length}\n  ${loose.join('\n  ')}`);
    expect(loose.length).toBeLessThan(LOOSE_MAX);
  });

  it('у каждой реализованной формулы — код порта: файл есть', () => {
    const bad = live.flatMap(r => portRefs(r.port).missing.map(m => `${r.table}:${r.line} нет ${m}`));
    expect(bad).toEqual([]);
  });

  it('исключения (формулы без кода порта) — каждое с причиной; список печатается', () => {
    for (const r of skip) expect(`${r.status} ${r.port}`.replace(/[—\s|-]/g, '').length, `${r.table}:${r.line}: нет причины`).toBeGreaterThan(0);
    console.log(`формул: ${rows.length}; реализовано (с тестом): ${live.length}; без кода порта: ${skip.length}\n` +
      skip.map(r => `  ${r.table.split('/')[1]}:${r.line} ${r.cells[0]} — ${r.formula.slice(0, 80)} → ${r.status.slice(0, 100)}`).join('\n'));
  });
});
