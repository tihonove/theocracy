// Сторож stages/12-missions/out/layout.md (кусок Г): каждая строка таблицы «окно → источник → порт → тест» — файлы порта есть,
// тестовый файл есть и содержит указанную подстроку (как tests/layout-doc.test.ts этапа 6).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = join(port, '../stages/12-missions/out/layout.md');
const rows = readFileSync(DOC, 'utf8').split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| Окно') && !l.startsWith('|---'))
  .map(l => l.split('|').slice(1, -1).map(c => c.trim()));

describe('layout.md этапа 12: окно → источник → порт → тест', () => {
  it('строк не меньше 10, в каждой пять столбцов и источник', () => {
    expect(rows.length).toBeGreaterThanOrEqual(10); // число: окна и элементы
    for (const r of rows) { expect(r).toHaveLength(5); expect(r[2].length).toBeGreaterThan(0); } // число: столбцы
  });
  it('файлы порта есть; тесты есть и содержат подстроку', () => {
    const bad: string[] = [];
    for (const r of rows) {
      for (const m of r[3].matchAll(/`port\/([^`]+)`/g)) if (!existsSync(join(port, m[1]))) bad.push(m[1]);
      const refs = [...r[4].matchAll(/`(tests\/[^`]+)` «([^»]+)»/g)];
      if (!refs.length) bad.push(`нет теста: ${r[1]}`);
      for (const [, file, name] of refs) {
        const p = join(port, file);
        if (!existsSync(p)) bad.push(file);
        else if (!readFileSync(p, 'utf8').includes(name)) bad.push(`${file}: «${name}»`);
      }
      // «; «…»» без файла — подстрока в том же файле, что предыдущая
      let last = '';
      for (const part of r[4].split(';')) {
        const f = /`(tests\/[^`]+)`/.exec(part)?.[1];
        if (f) last = f;
        for (const [, name] of part.matchAll(/«([^»]+)»/g)) if (last && !readFileSync(join(port, last), 'utf8').includes(name)) bad.push(`${last}: «${name}»`);
      }
    }
    expect(bad).toEqual([]);
  });
});
