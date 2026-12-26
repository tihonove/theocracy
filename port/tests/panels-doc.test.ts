// Сторож документов этапа 14 (критерии 1, 2, 4, 11, 12): stages/14-panels/out/panels.md не расходится с кодом.
//  §2 (перечень панелей): у каждой строки источник — функция/адрес оригинала; тест раскладки, тест кадров и e2e — существующие
//     файлы, в которых есть указанное имя; вид лаборатории есть в реестре (src/lab/views.ts); все виды этапа (панели провинции,
//     окна Realm, окна) в перечне; представлены панели критериев 7–9.
//  §3 (команды): перечень = команды, которые шлют панели (type: '…' в view/panels, app/panels); у каждой — тест, в котором есть
//     указанное имя и сама команда.
//  §4 (места чисел): перечень = места PanelValueMap (values.ts и слияние интерфейсов в файлах панелей).
//  Состояния этапа (критерий 4): не меньше 10, все в каталоге и в how-to-run.md. Сторож чисел (критерий 2) смотрит каталоги панелей.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { MODULES } from '../src/modules.ts';
import { findView, VIEWS } from '../src/lab/views.ts';
import { PANEL_LAB_VIEWS } from '../src/app/panels/lab.ts';
import { REALM_PANEL_LAB_VIEWS } from '../src/app/panels/realm-lab.ts';
import { WINDOW_LAB_VIEWS } from '../src/app/panels/windows-lab.ts';
import { PANEL_STATES } from '../states/built/panels.ts';
import { BLD_CLASS_STATES } from '../states/built/bld-classes.ts';
import { MEN_EXTRA_STATES } from '../states/built/men-extra.ts';
import { REALM_PANEL_STATES } from '../states/built/realm-panels.ts';
import { WINDOW_STATES } from '../states/built/windows.ts';
import { tsFiles } from './lib/scan.ts';

const OUT = join(repoRoot, 'stages/14-panels/out');
const PORT = join(repoRoot, 'port');
// этап 16 дописывает свои строки §2–§4 в stages/16-panels-rest/out/panels.md (те же таблицы), этап 31 — в stages/31-ui-tails-2/out/panels.md; номера строк — от начала склейки
const doc = [join(OUT, 'panels.md'), join(repoRoot, 'stages/16-panels-rest/out/panels.md'), join(repoRoot, 'stages/31-ui-tails-2/out/panels.md')].filter(f => existsSync(f)).map(f => readFileSync(f, 'utf8')).join('\n');
/** Источник: функция/адрес оригинала, класс вида или файл данных. */
const SOURCE = /FUN_[0-9a-f]{8}|0x[0-9a-f]{5,}|DAT_[0-9a-f]+|\bc[A-Z][A-Za-z0-9]+(::\w+)?|\.c:\d+/;
/** Действия приложения (не команды ядра): кнопки шлют их тем же путём. */
// enterProvince — действие оболочки (этап 68: строка окна Message History ведёт в свою провинцию), не команда такта
const APP_ACTIONS = new Set(['settings', 'quitGame', 'enterProvince', 'leaveProgram']); // leaveProgram — этап 102: Exit стартового меню

interface Row { line: number; cells: string[] }
/** Строки таблиц, у которых шапка начинается с `head`. */
function table(head: string): Row[] {
  const out: Row[] = [];
  let on = false;
  doc.split('\n').forEach((l, i) => {
    if (l.startsWith(`| ${head} |`)) { on = true; return; }
    if (!l.startsWith('|')) { on = false; return; }
    if (!on || l.startsWith('|---')) return;
    out.push({ line: i + 1, cells: l.split('|').slice(1, -1).map(s => s.trim()) });
  });
  return out;
}
/** Ссылки `tests/…` «имя»: файл есть и содержит имя. */
function badRefs(cell: string, line: number, re: RegExp): string[] {
  const refs = [...cell.matchAll(re)];
  if (!refs.length) return [`panels.md:${line}: нет ссылки на тест (${cell.slice(0, 60)})`];
  return refs.flatMap(([, file, name]) => {
    const p = join(PORT, file!);
    if (!existsSync(p)) return [`panels.md:${line}: нет файла ${file}`];
    return readFileSync(p, 'utf8').includes(name!) ? [] : [`panels.md:${line}: в ${file} нет «${name}»`];
  });
}
const TEST_REF = /`(tests\/[^`]+\.test\.ts)` «([^»]+)»/g;
const E2E_REF = /`(tests\/e2e\/[^`]+\.spec\.ts)` «([^»]+)»/g;
const ticks = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map(m => m[1]!);

/** Команды, которые шлют панели и окна этапа: type: '…' в коде модулей этапа 14 и команды, объявленные там слиянием
 *  CommandMap / TribeCommands (их тип собирается выражением: provinceEscape / provinceEmulate, buyGovernor / upgradePalace). */
function sentCommands(): Set<string> {
  const files = MODULES.filter(m => m.stage === '14-panels').flatMap(m => tsFiles(resolve(PORT, m.dir), PORT)).concat('src/app/panels.ts');
  const out = new Set<string>();
  for (const f of files) {
    const src = readFileSync(join(PORT, f), 'utf8');
    for (const m of src.matchAll(/type: '([a-zA-Z]+)'/g)) out.add(m[1]!);
    for (const d of src.matchAll(/declare module '[^']*core\/command\.ts' \{\n\s*interface (?:CommandMap|TribeCommands) \{([\s\S]*?)\n {2}\}/g))
      for (const m of d[1]!.matchAll(/^\s{4}([a-zA-Z]+): \{/gm)) out.add(m[1]!);
  }
  out.delete('command');
  return out;
}

/** Места PanelValueMap: values.ts и `declare module …values.ts` в файлах панелей (без строк-комментариев). */
function valueNames(): Set<string> {
  const out = new Set<string>();
  for (const f of tsFiles(resolve(PORT, 'src/view/panels'), PORT)) {
    const src = readFileSync(join(PORT, f), 'utf8');
    const at = src.search(/^(export )?\s*interface PanelValueMap/m);
    if (at < 0) continue;
    const body = src.slice(at, src.indexOf('\n}', at)).split('\n').filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/**'));
    for (const l of body) for (const m of l.matchAll(/'([a-z]+\.[A-Za-z0-9.]+)': true/g)) out.add(m[1]!);
  }
  return out;
}

const PANEL_ROWS = table('Панель');

describe('panels.md §2: перечень панелей и окон (критерии 1, 4, 10, 12)', () => {
  it('строк не меньше 20; восемь столбцов; представлены панели критериев 7–9', () => {
    expect(PANEL_ROWS.length).toBeGreaterThanOrEqual(20); // число: строк на день куска Г — 23
    for (const r of PANEL_ROWS) expect(r.cells, `panels.md:${r.line}`).toHaveLength(8); // число: столбцы таблицы
    const names = PANEL_ROWS.map(r => r.cells[0]).join('\n');
    for (const n of ['Боковая панель', 'Сетка построек 3×7', 'Выделенная постройка', 'Подпанели классов постройки', 'Группа людей', 'Один человек',
      'Province Info', 'Game Settings', 'Storage Limit', 'Info (режим карты', 'Diplomacy', 'Transportation Panel', 'cVOExit', 'cVOProvExit',
      'главного меню', 'cVOEditRow', 'Рамка выделения', 'Указатели провинции']) expect(names, n).toContain(n);
  });
  it('источник раскладки каждой строки — функция/адрес оригинала или класс вида', () => {
    expect(PANEL_ROWS.filter(r => !SOURCE.test(r.cells[2]!)).map(r => `panels.md:${r.line}`)).toEqual([]);
  });
  it('тест раскладки и тест кадров — существующие файлы с указанным именем', () => {
    expect(PANEL_ROWS.flatMap(r => [...badRefs(r.cells[3]!, r.line, TEST_REF), ...badRefs(r.cells[4]!, r.line, TEST_REF)])).toEqual([]);
  });
  it('вид лаборатории — из реестра src/lab/views.ts; все виды этапа 14 (панели, окна Realm, окна) в перечне', () => {
    const bad = PANEL_ROWS.flatMap(r => { const v = ticks(r.cells[5]!); return !v.length || v.some(id => !findView(id)) ? [`panels.md:${r.line}: ${r.cells[5]}`] : []; });
    expect(bad).toEqual([]);
    const listed = new Set(PANEL_ROWS.flatMap(r => ticks(r.cells[5]!)));
    const stage = [...PANEL_LAB_VIEWS, ...REALM_PANEL_LAB_VIEWS, ...WINDOW_LAB_VIEWS];
    expect(stage.filter(v => !listed.has(v))).toEqual([]);
    expect(stage.filter(v => !VIEWS.some(x => x.id === v))).toEqual([]);
  });
  it('e2e — существующий файл с указанным тестом', () => {
    expect(PANEL_ROWS.flatMap(r => badRefs(r.cells[6]!, r.line, E2E_REF))).toEqual([]);
  });
  it('команды кнопок — из перечня §3 (или действия приложения)', () => {
    const cmds = new Set(table('Команда').map(r => ticks(r.cells[0]!)[0]!));
    const bad = PANEL_ROWS.flatMap(r => ticks(r.cells[7]!).filter(c => !cmds.has(c) && !APP_ACTIONS.has(c)).map(c => `panels.md:${r.line}: ${c}`));
    expect(bad).toEqual([]);
  });
});

describe('panels.md §3: команды-заготовки (критерий 11)', () => {
  const rows = table('Команда');
  it('перечень = команды, которые шлют панели (кроме действий приложения)', () => {
    const listed = rows.map(r => ticks(r.cells[0]!)[0]!).sort();
    expect(listed).toEqual([...sentCommands()].filter(c => !APP_ACTIONS.has(c)).sort());
  });
  it('у каждой — тест «щелчок → команда в такте»: файл есть, в нём указанное имя и сама команда', () => {
    const bad = rows.flatMap(r => {
      const cmd = ticks(r.cells[0]!)[0]!;
      const refs = badRefs(r.cells[4]!, r.line, TEST_REF);
      const files = [...r.cells[4]!.matchAll(TEST_REF)].map(m => m[1]!);
      // timeLock / timeUnlock исполняет ядро: тест смотрит счётчик запираний timer.locks
      const has = files.some(f => existsSync(join(PORT, f)) && (t => t.includes(`'${cmd}'`) || (cmd.startsWith('time') && t.includes('timer.locks')))(readFileSync(join(PORT, f), 'utf8')));
      return has ? refs : [...refs, `panels.md:${r.line}: в тесте нет '${cmd}'`];
    });
    expect(bad).toEqual([]);
  });
  it('у каждой — исполнитель (этап)', () => {
    expect(rows.filter(r => !/этап \d/.test(r.cells[3]!)).map(r => `panels.md:${r.line}`)).toEqual([]);
  });
});

describe('panels.md §4: места расчётных чисел', () => {
  it('перечень = места PanelValueMap (values.ts и слияние в файлах панелей); у каждого — этап', () => {
    const rows = table('Место');
    const listed = new Set<string>();
    for (const r of rows) {
      const t = ticks(r.cells[0]!);
      // «`x.0` … `x.6`» — диапазон
      const range = /^`([a-z.A-Z]+)\.(\d+)` … `\1\.(\d+)`$/.exec(r.cells[0]!);
      if (range) for (let i = Number(range[2]); i <= Number(range[3]); i++) listed.add(`${range[1]}.${i}`);
      else t.forEach(x => listed.add(x));
      expect(r.cells[3], `panels.md:${r.line}`).toMatch(/этап \d/);
    }
    expect([...listed].sort()).toEqual([...valueNames()].sort());
  });
});

describe('состояния каталога этапа 14 (критерий 4)', () => {
  const all = [...PANEL_STATES, ...BLD_CLASS_STATES, ...MEN_EXTRA_STATES, ...REALM_PANEL_STATES, ...WINDOW_STATES];
  it('не меньше 10, имена не повторяются; все перечислены в how-to-run.md', () => {
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(new Set(all.map(s => s.id)).size).toBe(all.length);
    const how = readFileSync(join(OUT, 'how-to-run.md'), 'utf8');
    expect(all.filter(s => !how.includes(`built/${s.id}`)).map(s => s.id)).toEqual([]);
  });
});

describe('сторож чисел баланса смотрит каталоги панелей (критерий 2)', () => {
  it('src/view/panels и src/app/panels — в модулях, которые проверяет tests/balance-constants.test.ts', () => {
    // та же выборка, что в balance-constants.test.ts: слой sim или этап 6 (каталоги src/view, src/app — с подкаталогами)
    const files = MODULES.filter(m => m.layer === 'sim' || m.stage === '6-shell').flatMap(m => tsFiles(resolve(PORT, m.dir), PORT));
    const panels = MODULES.filter(m => m.stage === '14-panels').flatMap(m => tsFiles(resolve(PORT, m.dir), PORT)).filter(f => !f.endsWith('.gen.ts'));
    expect(panels.length).toBeGreaterThanOrEqual(30); // число: файлов модулей этапа 14 на день куска Г
    expect(panels.filter(f => !files.includes(f))).toEqual([]);
    expect(readFileSync(join(PORT, 'tests/balance-constants.test.ts'), 'utf8')).toContain("m.layer === 'sim' || m.stage === '6-shell'");
  });
});
