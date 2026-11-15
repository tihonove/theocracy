// Сторож stages/12-missions/out/coverage.md (критерии 1 и 7 этапа 12): в каждой строке таблиц «правило → порт → тест» и
// «миссия → тест → состояние» файлы порта есть, тестовые файлы есть и содержат названные подстроки, состояния есть в каталоге
// (states/built). Так таблица не может сослаться на тест или состояние, которых нет.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MISSION_STATES } from '../states/built/missions.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = readFileSync(join(port, '../stages/12-missions/out/coverage.md'), 'utf8');
const section = (h: string) => DOC.split('\n## ').find(s => s.startsWith(h)) ?? '';
const rows = (text: string) => text.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('|---')).slice(1) // без шапки
  .map(l => l.split('|').slice(1, -1).map(c => c.trim()));
const formulas = rows(section('1.')), missions = rows(section('2.'));
const STATE_IDS = new Set([...MISSION_STATES, ...MISSION_WINDOW_STATES].map(s => s.id));

/** Ссылки ячейки «тест»: `tests/…` «подстрока»; подстрока без файла — в файле предыдущей ссылки. */
function badRefs(cell: string, where: string): string[] {
  const bad: string[] = [];
  let last = '', n = 0;
  for (const part of cell.split(';')) {
    const f = /`(tests\/[^`]+)`/.exec(part)?.[1];
    if (f) { last = f; if (!existsSync(join(port, f))) { bad.push(`${where}: нет ${f}`); continue; } }
    for (const [, name] of part.matchAll(/«([^»]+)»/g)) {
      n++;
      if (!last) bad.push(`${where}: «${name}» без файла`);
      else if (!readFileSync(join(port, last), 'utf8').includes(name)) bad.push(`${where}: ${last} «${name}»`);
    }
  }
  if (!n) bad.push(`${where}: нет теста`);
  return bad;
}
const badFiles = (cell: string, where: string) =>
  [...cell.matchAll(/`port\/([^`]+)`/g)].filter(m => !existsSync(join(port, m[1]))).map(m => `${where}: нет port/${m[1]}`);

describe('coverage.md этапа 12: правило → порт → тест', () => {
  it('таблица 1: не меньше 40 правил, в каждой строке шесть столбцов, источник и статус', () => {
    expect(formulas.length).toBeGreaterThanOrEqual(40); // число: правил в таблице
    for (const r of formulas) {
      expect(r, r[0]).toHaveLength(6); // число: столбцы
      expect(r[2].length, r[0]).toBeGreaterThan(0);
      expect(/[✅📖❓]/u.test(r[5]), r[0]).toBe(true);
    }
  });
  it('таблица 1: файлы порта есть; тесты есть и содержат подстроки', () => {
    expect(formulas.flatMap(r => [...badFiles(r[3], r[0]), ...badRefs(r[4], r[0])])).toEqual([]);
  });
  it('таблица 1 покрывает 11 миссий (запуск и исход), оба таймера дракона, высадки, победу и поражение', () => {
    const ids = new Set(formulas.map(r => r[0]));
    for (const k of ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L9', 'L10', 'L11', 'O1', 'O2', 'O3', 'O4', 'O5', 'O6', 'O7', 'O8',
      'O9', 'O10', 'O11', 'T1', 'T2', 'T3', 'A2', 'S1', 'S2', 'S3', 'V1', 'V2', 'V3']) expect(ids.has(k), k).toBe(true);
  });
});

describe('coverage.md этапа 12: миссия → тест → состояние каталога (критерий 7)', () => {
  it('11 миссий, Dragon0, Dragon1 и испанцы; семь столбцов', () => {
    expect(missions.map(r => r[0].split(' ')[0])).toEqual(['М1', 'М2', 'М3', 'М4', 'М5', 'М6', 'М7', 'М8', 'М9', 'М10', 'М11', 'Dragon0', 'Dragon1', 'испанцы,']);
    for (const r of missions) expect(r, r[0]).toHaveLength(7); // число: столбцы
  });
  it('тесты есть и содержат подстроки; состояния есть в каталоге', () => {
    const bad = missions.flatMap(r => badRefs(r[5], r[0]));
    for (const r of missions) {
      const st = [...r[6].matchAll(/`built\/([^`]+)`/g)].map(m => m[1]);
      if (!st.length) bad.push(`${r[0]}: нет состояния`);
      for (const id of st) if (!STATE_IDS.has(id)) bad.push(`${r[0]}: нет состояния ${id}`);
    }
    expect(bad).toEqual([]);
  });
});
