// Этап 95: capacity постройки (+0xae). У оригинала её пишут конструктор cBuilding 0x81b4db0 (0), чтение потока 0x81b5110 и сразу за
// ним <Тип>_InitCommon — число selap по типу (Farm3_InitCommon 0x82dfab0 — FARM3_STORING_CAPACITY); вход, стадия, владелец — не пишут 📖.
// Порт: EconomyModule.loaded (createRunner при загрузке). ✅ запись load (stages/95-farm-capacity/src): у каждой постройки мира в
// старте 7000 + тип; память игры после Load, после входа в 41 и выхода; loaded.tsg, after.tsg.
// Там же — умерший в постройке выходит из неё (Man_Vaporize 0x80989c0 → cProvince::vslot36 0x81d2ca0 → FUN_081b4220).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, loadGame, readSave, type GameState } from '../src/core/index.ts';
import { capacityOf } from '../src/economy/buildings.ts';
import { selap } from './lib/economy.ts';
import { workDir } from './lib/data.ts';
import { playMods } from './playthrough/lib/play.ts';

const P = selap(), W = join(workDir(), '95-farm-capacity/load'), S93 = join(workDir(), '93-spain-ruins/enter/start.tsg');
const FARM3 = BUILDING_TYPES.indexOf('Farm3');
const bytes = (f: string) => new Uint8Array(readFileSync(f));
const blds = (s: { game: GameState['save']['game'] }) => s.game.realm.provinces.items.flatMap(p => p.buildings);
const loaded = (f: string): GameState => { const s = loadGame(bytes(f)); playMods().economy.loaded!(s, P); return s; };

describe('загрузка сохранения ставит capacity по типу', () => {
  it.skipIf(!existsSync(S93))('старт сцены enter этапа 93: Farm3 30 (подмостки) → FARM3_STORING_CAPACITY', () => {
    const raw = blds(loadGame(bytes(S93)).save).filter(b => b.type === FARM3), own = blds(loaded(S93).save).filter(b => b.type === FARM3);
    expect(raw.map(b => b.capacity)).toContain(P.FARM1_STORING_CAPACITY);
    expect(own.every(b => b.capacity === P.FARM3_STORING_CAPACITY)).toBe(true);
  });
  it.skipIf(!existsSync(join(W, 'caps.json')))('✅ load: 58 типов с чужим числом — память после Load, входа, выхода и оба сохранения = порт', () => {
    const start = loadGame(bytes(join(W, 'start.tsg'))), s = loaded(join(W, 'start.tsg'));
    expect(new Set(blds(start.save).map(b => b.type)).size).toBe(BUILDING_TYPES.length);
    expect(blds(start.save).every(b => b.capacity === 7000 + b.type)).toBe(true); // число: подмостки mk-start.ts
    const mine = Object.fromEntries(blds(s.save).map(b => [b.index, b.capacity]));
    const caps = JSON.parse(readFileSync(join(W, 'caps.json'), 'utf8')) as Record<string, Record<string, number>>;
    expect(Object.keys(caps)).toEqual(['loaded', 'inside', 'left']);
    for (const [at, c] of Object.entries(caps)) expect(c, at).toEqual(mine);
    const tents = blds(s.save).filter(b => BUILDING_TYPES[b.type] === 'Tent').map(b => String(b.index));
    for (const f of ['loaded.tsg', 'after.tsg']) { // палатку отряда провинции 41 выход убирает: в after.tsg её нет
      const got = Object.fromEntries(blds(readSave(bytes(join(W, f)))).map(b => [b.index, b.capacity])), gone = Object.keys(mine).filter(i => !(i in got));
      expect(gone.length, f).toBe(f === 'after.tsg' ? 1 : 0); // число: одна палатка старта
      expect(tents, f).toEqual(expect.arrayContaining(gone));
      expect(got, f).toEqual(Object.fromEntries(Object.entries(mine).filter(([i]) => !gone.includes(i))));
    }
    // у типов с ключом selap — его число, у прочих — что было в файле
    for (const b of blds(s.save)) expect(b.capacity).toBe(capacityOf(b.type, P) || 7000 + b.type); // число: подмостки
  });
});
