import { beforeAll, describe, expect, test } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseSaveState, type SaveState } from '../src/formats/initdat.ts';
import { statsSummary, type ByteStats, type Section } from '../src/formats/savestate/sreader.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';

beforeAll(() => { requireGameDir(); });

const INIT = ['data/campaign/init.dat', ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => `data/scenario/scn${i}/init.dat`)];

const top = (s: SaveState) => s.sections.map(x => x.name);
const sum = (secs: Section[]) => secs.reduce((n, x) => n + x.length, 0);
const total = (st: ByteStats) => st.known + st.unknown + st.opaque;

describe('init.dat (формат сохранения)', () => {
  test('campaign/init.dat: секции верхнего уровня в порядке родного загрузчика, сумма = длина файла', () => {
    const b = readGameFile('data/campaign/init.dat');
    const s = parseSaveState(b);
    expect(b.length).toBe(550831);
    expect(s.game.scenarioId).toBe(0);
    expect(top(s)).toEqual([
      'header', 'gameInfo', 'players', 'gameInfo.settings', 'scenario.flag', 'scenario.missionHandler',
      'realm.msgBar', 'realm.spellStat', 'realm.globals', 'realm.provinces', 'realm.realmUnits', 'realm.roads', 'realm.crosses',
      'realm.missionHandler', 'realm.tail', 'playerTails',
    ]);
    expect(sum(s.sections)).toBe(b.length);
    expect(s.game.realm.provinces.count).toBe(44);
    expect((s.game.realm.provinces.items[0].data as { map: string }).map).toBe('data/campaign/map/realm/map00.map');
    expect(s.game.missions.timers).toHaveLength(4);
    expect(s.game.missions.missions).toHaveLength(12);
    console.log(`campaign/init.dat: ${statsSummary(s.stats)}`);
  });

  test('все 9 init.dat: разбор без остатка, доля разобранного', () => {
    const acc: ByteStats = { known: 0, unknown: 0, opaque: 0 };
    for (const p of INIT) {
      const b = readGameFile(p);
      const s = parseSaveState(b);
      expect(sum(s.sections), p).toBe(b.length);
      expect(total(s.stats), p).toBe(b.length - 0x48);
      expect(s.game.scenarioId, p).toBe(p.includes('scn') ? Number(p.match(/scn(\d)/)![1]) : 0);
      console.log(`${p}: ${b.length} байт, провинций ${s.game.realm.provinces.count}; ${statsSummary(s.stats)}`);
      for (const k of ['known', 'unknown', 'opaque'] as const) acc[k] += s.stats[k];
    }
    console.log(`ИТОГО 9 init.dat: ${statsSummary(acc)}`);
    // структурно разобрано (известные + неизвестные поля) — не меньше 90%
    expect((acc.known + acc.unknown) / total(acc)).toBeGreaterThan(0.9);
  });

  test('ошибки: нет сигнатуры, испорченный счётчик, обрезанный файл', () => {
    expect(() => parseSaveState(new Uint8Array(100))).toThrow(/theosg42/);
    const b = readGameFile('data/campaign/init.dat');
    expect(() => parseSaveState(b.subarray(0, b.length - 1))).toThrow();
    const c = b.slice(); c[0x48] = 77; // scenarioId
    expect(() => parseSaveState(c)).toThrow(/scenarioId/);
  });

  // Сохранения эталона (выход этапа 0, work/0-oracle) — тот же формат .tsg
  const runs = join(homedir(), 'workspace/theocracy/work/0-oracle/runs');
  const tsg: string[] = [];
  if (existsSync(runs)) for (const d of readdirSync(runs)) { const f = join(runs, d, 'save/save00.tsg'); if (existsSync(f)) tsg.push(f); }
  const saves = join(homedir(), 'workspace/theocracy/work/0-oracle/saves');
  if (existsSync(saves)) for (const d of readdirSync(saves)) { const f = join(saves, d, 'save00.tsg'); if (existsSync(f)) tsg.push(f); }

  test.skipIf(tsg.length === 0)('сохранения эталона .tsg (work/0-oracle): тот же разбор без остатка', () => {
    for (const f of tsg) {
      const b = new Uint8Array(readFileSync(f));
      const s = parseSaveState(b);
      expect(sum(s.sections), f).toBe(b.length);
      expect(s.game.scenarioId, f).toBe(0);
      console.log(`${f.replace(homedir(), '~')}: «${s.titleText}», ${statsSummary(s.stats)}`);
    }
  });
  if (tsg.length === 0) test('сохранения эталона .tsg: ПРОПУЩЕНО — нет файлов этапа 0 (work/0-oracle/runs/*/save, work/0-oracle/saves)', () => {});
});
