// Этап 41, кусок Г, критерий 14: М11 (cMission_TheWall::Check 0x821e130) читает у тайла стены u32 [6] >> 4·игрок & 0xf — это
// счётчик людей племени игрока в клетке карты (cProvince::Appear 0x81d1a80: += 1 << 4·племя; ✅ память эталона —
// verify-41g-fog.test.ts, «людей в клетке»), а не туман. Стена рушится, только если в тайле есть люди игрока и у центра тайла
// (клетка людей или 8 соседних) стоит носитель cMI_Symbol_of_Power. До этапа 41 порт первое условие не проверял («тумана нет —
// тайл открыт» ❓): носитель-чужак у стены сносил её и без людей игрока.
import { describe, expect, it } from 'vitest';
import { createManObject, manIndexAllocator, rngInit, type GameState, type Man } from '../src/core/index.ts';
import { ITEM, M, descrOf, liveMission, mctx as slot } from '../src/missions/index.ts';
import { mctx, selap, start } from './lib/missions.ts';

const P = selap();
const PROV = 2; // число: провинция М11
const CENTER = { x: 0x27 * 3 + (~99 & 1), y: 99 * 3 }; // число: центр клетки людей тайла стены (0x27, 99) — (117, 297)
const SPEARMAN = 26; // число: каста мечника (как missions-body.test.ts)

function scene(holderTribe: number, playerAt: { x: number; y: number } | null) {
  const s: GameState = start();
  s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
  const p = s.save.game.realm.provinces.items[PROV];
  p.men = p.men.map(() => ({ groups: [], singles: [] }));
  const mk = (t: number, at: { x: number; y: number }): Man => {
    const m = createManObject(SPEARMAN, t, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit()); // число: качество
    m.x = at.x; m.y = at.y; p.men[t].singles.push(m); return m;
  };
  const h = mk(holderTribe, CENTER);
  h.items = [{ type: ITEM.Symbol_of_Power, flag: 0, handle: 0 }] as never;
  if (playerAt) mk(0, playerAt);
  else mk(0, { x: 30, y: 30 }); // число: свой далеко от стены (иначе «нет людей» — провал)
  const c = mctx(s, P);
  const sc = slot(s, c, M.theWall);
  sc.m.flags[2] = 1; // число: initialized
  sc.live.sub = { markedMen: [], marked: 0, wallDown: 0 };
  descrOf(M.theWall).check(sc);
  return { wall: s.save.game.realm.provinces.items[PROV].wallUfo, down: liveMission(s, P, M.theWall).sub.wallDown };
}

describe('verify-41g: М11 — стена рушится, только если в тайле есть люди игрока (u32 [6], не туман)', () => {
  it('носитель игрока в центре тайла — стена (cWallDestruct)', () => {
    expect(scene(0, null)).toMatchObject({ down: 1, wall: { x: 0xecf, y: 0xb21, counter: 0 } }); // число: точка DAT_08660ca0/ca4
  });
  it('носитель чужой (племя 5), людей игрока в тайле нет — стена стоит', () => {
    expect(scene(5, null)).toMatchObject({ down: 0 }); expect(scene(5, null).wall ?? null).toBeNull();
  });
  it('носитель чужой, свой — в том же тайле (соседняя клетка людей) — стена', () => {
    expect(scene(5, { x: CENTER.x + 1, y: CENTER.y })).toMatchObject({ down: 1 });
  });
});
