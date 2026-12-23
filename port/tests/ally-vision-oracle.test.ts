// Этап 94: обзор провинций (+0x40a30) против эталона — наборы stages/94-ally-vision/src/oracle94.py (work/94-ally-vision/frames/, в git —
// sha256 в stages/94-ally-vision/out/; без них — пропуск). Сохранение набора + те же команды + столько же суток → в каждой точке, где
// эталон сохранялся, — владельцы, обзор, отношения игрока и карта Realm (кадр) как у него. Застывший обзор — `stale`: пересчёт дал бы другое.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { stateLabFrame } from '../src/app/lab-views.ts';
import { loadGame, updateKnownProvinces, type Command, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { stepPastLetters } from './lib/letters.ts';
import { diffArea } from './lib/panel-frames.ts';
import { realmMods, selap, world } from './lib/realm.ts';

const DIR = join(workDir(), '94-ally-vision/frames');
const has = (set: string) => existsSync(join(DIR, set, 'run.json'));
const bytes = (p: string) => new Uint8Array(readFileSync(join(DIR, p)));
const MAP: Rect = { x: 0, y: 27, w: 800, h: 546 }; // число: карта Realm под верхней полосой
/** Провинция 11 «под атакой» мигает красным (FUN_081f8ff0) — фаза по часам, у кадра эталона своя: её прямоугольник не сверяется. */
const PULSE_11: Rect[] = [{ x: 190, y: 178, w: 64, h: 102 }]; // число: границы провинции 11 на экране
const files = diskFiles();

/** Точка сверки: сохранение эталона, команды перед ней, кадр карты (имя), застыл ли обзор. */
interface Point { save: string; cmds?: Command[]; frame: string; stale?: boolean; masks?: Rect[] }
const owner = (tribe: number): Command => ({ type: 'provinceChangeOwner', province: 19, tribe, chain: true }); // число: консоль над городом 19
const SETS: Record<string, Point[]> = {
  allied: [
    { save: 'before', frame: 'realm' },
    { save: 'after', frame: 'after', stale: true },
    { save: 'days', frame: 'days', stale: true },
    { save: 'visit', frame: 'visit', stale: true, cmds: [{ type: 'enterProvince', province: 25 }, { type: 'leaveProvince' }] }, // число: провинция игрока
  ],
  'allied-load': [{ save: 'loaded', frame: 'realm' }, { save: 'days', frame: 'days' }],
  break: [
    { save: 'before', frame: 'realm' },
    { save: 'after', frame: 'after', cmds: [{ type: 'diplomacy', tribe: 0, other: 1, action: 'breakAlliance' }] },
    { save: 'days', frame: 'days' },
  ],
  loss: [{ save: 'before', frame: 'realm' }, { save: 'after', frame: 'after' }],
  far: [
    { save: 'before', frame: 'realm' },
    { save: 'lost', frame: 'lost', cmds: [{ type: 'unitEnter', tribe: 0, unit: 0, province: 11 }] }, // число: отряд 21 → 11
    { save: 'arrived', frame: 'arrived', stale: true, masks: PULSE_11 },
  ],
  'far-load': [{ save: 'loaded', frame: 'realm', masks: PULSE_11 }],
  capture: [{ save: 'before', frame: 'realm' }, { save: 'own', frame: 'own', cmds: [owner(0)] }, { save: 'lost', frame: 'lost', cmds: [owner(7)] }], // число: 7 — нейтралы
};

const open = (s: GameState): string => s.save.game.realm.provinces.items.map(p => p.unk40a30).join('');
const view = (s: GameState) => ({ day: s.save.game.realm.day, owners: s.save.game.realm.provinces.items.map(p => p.owner).join(), open: open(s), relation: s.save.game.tribes[0]!.relation.join() });

describe('обзор провинций против эталона', () => {
  it.skipIf(!has('allied'))('записи — те, что в манифесте', () => {
    const lines = readFileSync(join(repoRoot, 'stages/94-ally-vision/out/manifest-oracle94.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/));
    expect(lines.length).toBeGreaterThan(40); // число: файлов съёмки
    expect(lines.filter(([h, p]) => createHash('sha256').update(readFileSync(join(workDir(), p!.replace(/^work\//, '')))).digest('hex') !== h).map(l => l[1])).toEqual([]);
  });
  for (const [set, points] of Object.entries(SETS)) {
    it.skipIf(!has(set))(`${set}: владельцы, обзор, отношения, карта`, async () => {
      const s = loadGame(bytes(`${set}/in.tsg`)), mods = realmMods('realm=original,economy=original,ai=original,missions=original'), w = world();
      const maps: Record<string, number> = {};
      stepPastLetters(s, { dtUs: 0 }, mods, selap(), w); // первый кадр Realm после загрузки
      for (const p of points) {
        const o = loadGame(bytes(`${set}/save/${p.save}.tsg`));
        if (p.cmds) for (const c of p.cmds) stepPastLetters(s, { dtUs: 0, commands: [c] }, mods, selap(), w);
        s.timer.locks = 0;
        for (let guard = 0; s.save.game.realm.day < o.save.game.realm.day && guard < 200; guard++) { // число: предел суток
          stepPastLetters(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, selap(), w); // число: мс → мкс
          s.timer.locks = 0;
        }
        expect(view(s), p.save).toEqual(view(o));
        const again = structuredClone(o);
        updateKnownProvinces(again.save);
        expect(open(again) !== open(o), `${p.save}: застыл`).toBe(!!p.stale);
        maps[p.frame] = diffArea(await stateLabFrame(files, 'realm', s), decodePng(bytes(`${set}/${p.frame}.png`)), MAP, p.masks).residual;
      }
      expect(maps).toEqual(Object.fromEntries(Object.keys(maps).map(k => [k, 0])));
    }, 120_000); // число: мс
  }
});
