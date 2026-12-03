// Этап 41, кусок Д: юниты правок — соседи ключа М11 (prov+0x400bc), жизнь правок карты (вход/выход, М12 Start), автобой —
// TransferTribe / ChangeOwner с флагом 1 (stages/41-verify-tails/out/part-d-wall.md).
import { describe, expect, it } from 'vitest';
import { createManObject, loadGame, manIndexAllocator, rngInit, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { ITEM, M, descrOf, liveMission, mctx as slot } from '../src/missions/index.ts';
import { WALL_DOWN } from '../src/missions/descr/m11.ts';
import { C, emulatedBattle, realmCtx } from '../src/realm/index.ts';
import { mctx, selap, start } from './lib/missions.ts';
import { ctxOf, man } from './lib/realm.ts';
import { apply, playMods, playWorld } from './playthrough/lib/play.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dDir, hasDScene } from './lib/d41.ts';

const P = selap();
const PROV = 2; // число: провинция М11
const CENTER = { x: 0x27 * 3 + (~99 & 1), y: 99 * 3 }; // число: центр клетки людей тайла (0x27, 99) — (117, 297), строка нечётная
const SPEARMAN = 26; // число: каста мечника

/** Check М11 с носителем Symbol of Power племени 5 в `at` и своим (без ключа) в центре тайла: рушится ли стена. */
function keyAt(at: { x: number; y: number }): number {
  const s: GameState = start();
  s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
  const p = s.save.game.realm.provinces.items[PROV];
  p.men = p.men.map(() => ({ groups: [], singles: [] }));
  const mk = (t: number, xy: { x: number; y: number }): Man => {
    const m = createManObject(SPEARMAN, t, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit()); // число: качество
    m.x = xy.x; m.y = xy.y; p.men[t].singles.push(m); return m;
  };
  mk(5, at).items = [{ type: ITEM.Symbol_of_Power, flag: 0, handle: 0 }] as never; // число: племя 5 — Teotitlan
  mk(0, CENTER);
  const sc = slot(s, mctx(s, P), M.theWall);
  sc.m.flags[2] = 1; // число: initialized
  sc.live.sub = { markedMen: [], marked: 0, wallDown: 0 };
  descrOf(M.theWall).check(sc);
  return liveMission(s, P, M.theWall).sub.wallDown as number;
}

describe('М11 Check: носитель ключа — в центре клетки тайла или в 8 соседних по направлениям 0…7 (prov+0x400bc ✅ d-wall)', () => {
  it('соседи нечётной строки (117, 297): (117, 295) и (117, 299) — направления 0 и 4 — ключ', () => {
    expect(keyAt({ x: 117, y: 295 })).toBe(1); // число: направление 0 (0, −2)
    expect(keyAt({ x: 117, y: 299 })).toBe(1); // число: направление 4 (0, +2)
    expect(keyAt({ x: 116, y: 296 })).toBe(1); // число: направление 7 нечётной строки (−1, −1)
  });
  it('(118, 296) и (118, 298) — не соседи (у «±1 по x и y» были бы) — стена стоит', () => {
    expect(keyAt({ x: 118, y: 296 })).toBe(0); // число: не сосед
    expect(keyAt({ x: 118, y: 298 })).toBe(0); // число: не сосед
  });
});

describe.skipIf(!hasDScene('d-load'))('правки карты открытой провинции: М12 Start при входе, вход и выход их снимают', () => {
  const load = (): GameState => loadGame(new Uint8Array(readFileSync(join(dDir('d-load'), 'before.tsg'))));
  it('М12 +0x3c = 1 (.tsg): вход в 2 — FUN_08215c30 (3 клетки); выход — правок нет', async () => {
    const s = load(), w = await playWorld(s, [PROV]), mods = playMods();
    const ev: GameEvent[] = apply(s, [{ type: 'enterProvince', province: PROV }], w, mods);
    expect(s.mapEdits?.province).toBe(PROV);
    expect(s.mapEdits?.cells).toEqual(WALL_DOWN);
    expect(ev.some(e => e.type === 'wallDestroyed' && !(e as { animated: boolean }).animated)).toBe(true);
    apply(s, [{ type: 'leaveProvince' }], w, mods);
    expect(s.mapEdits).toBeUndefined();
  });
  it('М12 +0x3c = 0: вход снимает чужие правки (карта — заново из файла), стены нет', async () => {
    const s = load(), w = await playWorld(s, [PROV]), mods = playMods();
    s.save.game.missions.missions[11].extra[0] = 0; // число: М12
    s.mapEdits = { province: PROV, cells: [...WALL_DOWN] };
    apply(s, [{ type: 'enterProvince', province: PROV }], w, mods);
    expect(s.mapEdits ?? null).toBeNull();
    expect(s.save.game.realm.provinces.items[PROV].wallUfo ?? null).toBeNull();
  });
});

describe('автобой Emulate (Province_EmulatedBattle 0x81eb450): TransferTribe(…, 1) и ChangeOwner(…, 1) — понижение «до упора»', () => {
  it('победа игрока: уцелевшие не-бойцы врага (погонщики лам) переходят игроку рабами (каста 25)', () => {
    const s = start(), g = s.save.game, prov = 31; // число: провинция племени 1
    const p = g.realm.provinces.items[prov];
    for (const l of p.men) { l.groups = []; l.singles = []; }
    let idx = 30000; // число: номера людей теста
    for (let k = 0; k < 10; k++) p.men[0].singles.push(man(C.swordsman, 0, idx++)); // число: 10 мечников игрока
    for (let k = 0; k < 3; k++) p.men[1].singles.push(man(C.lamaDriver, 1, idx++)); // число: 3 погонщика (не бойцы)
    emulatedBattle(realmCtx(s, ctxOf(s)), prov);
    expect(p.owner).toBe(0);
    const got = p.men[0].singles.filter(m => m.tribe === 0 && m.index >= 30010).map(m => m.caste); // число: бывшие люди племени 1
    expect(got).toEqual([25, 25, 25]); // число: раб (DEMOTE_CASTE[30] = 25)
    expect(p.men[1].singles).toHaveLength(0);
  });
});
