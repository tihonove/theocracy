// Сторож критерия 1 этапа 6: таблица stages/6-shell/out/layout.md «экран / элемент раскладки или шаг порядка отрисовки →
// источник → файл порта → тест» не расходится с кодом: каждый файл порта существует, каждый тест существует и содержит
// указанную подстроку имени, источник называет функцию/адрес оригинала или файл данных, представлены все экраны.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';

const DOC = join(repoRoot, 'stages/6-shell/out/layout.md');
/** Экраны, которые обязана покрыть таблица (критерий 1 и кусок Д). */
const SCREENS = ['меню', 'заставка', 'Realm', 'Load/Save', 'провинция', 'провинция (ближний)', 'провинция (дальний)', 'карта провинции',
  'полосы', 'туман', 'курсор'];
/** Источник: функция/адрес оригинала, класс вида, файл данных или параметр selap. */
const SOURCE = /LFB16_\w+|этап \d `[^`]+`|FUN_[0-9a-f]{8}|0x[0-9a-f]{4,}|DAT_[0-9a-f]+|\bc[A-Z][A-Za-z0-9]+(::\w+)?|data\/|\.(raw|spn|mft|sdb|cfg|txt)\b|selap/;

interface Row { line: number; screen: string; what: string; source: string; port: string; tests: string }
function rows(): Row[] {
  const out: Row[] = [];
  readFileSync(DOC, 'utf8').split('\n').forEach((l, i) => {
    if (!l.startsWith('|') || l.startsWith('|---') || l.startsWith('| Экран')) return;
    const c = l.split('|').slice(1, -1).map(s => s.trim());
    expect(c, `layout.md:${i + 1}: пять столбцов`).toHaveLength(5); // число: столбцы таблицы
    out.push({ line: i + 1, screen: c[0], what: c[1], source: c[2], port: c[3], tests: c[4] });
  });
  return out;
}

describe('layout.md: раскладка и порядок отрисовки → источник → код → тест (критерий 1)', () => {
  const rs = rows();
  it('строк не меньше 50, все экраны представлены', () => {
    expect(rs.length).toBeGreaterThanOrEqual(50); // число: строк таблицы на день куска Д — 56
    const screens = new Set(rs.map(r => r.screen));
    for (const s of SCREENS) expect(screens, s).toContain(s);
  });
  it('источник каждой строки — функция/адрес оригинала или файл данных', () => {
    const bad = rs.filter(r => !SOURCE.test(r.source)).map(r => `layout.md:${r.line} ${r.source}`);
    expect(bad).toEqual([]);
  });
  it('файлы порта существуют', () => {
    const bad = rs.flatMap(r => {
      const files = [...r.port.matchAll(/`(port\/[^`]+)`/g)].map(m => m[1]);
      if (!files.length) return [`layout.md:${r.line}: нет файла порта`];
      return files.filter(f => !existsSync(join(repoRoot, f))).map(f => `layout.md:${r.line} ${f}`);
    });
    expect(bad).toEqual([]);
  });
  it('у каждой строки есть тест; тестовый файл существует и содержит подстроку имени', () => {
    const bad: string[] = [];
    for (const r of rs) {
      const refs = [...r.tests.matchAll(/`(tests\/[^`]+\.test\.ts)` «([^»]+)»/g)];
      if (!refs.length) { bad.push(`layout.md:${r.line}: нет ссылки на тест`); continue; }
      for (const [, file, name] of refs) {
        const p = join(repoRoot, 'port', file);
        if (!existsSync(p)) bad.push(`layout.md:${r.line}: нет файла ${file}`);
        else if (!readFileSync(p, 'utf8').includes(name)) bad.push(`layout.md:${r.line}: в ${file} нет «${name}»`);
      }
    }
    expect(bad).toEqual([]);
  });
});
