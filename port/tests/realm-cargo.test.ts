// Этап 16, кусок Б: окно груза Tharm1 — исполнители caravanCargo / caravanDump (src/realm/trade.ts).
// Источник: cTradeVOTharm1::Process 0x82d67b0 (перенос «ящик − груз», пределы ящика), cVOValueBox::Notify 0x80806a0 (▲/▼:
// v ± 1 в пределах), cTradeVOTharm1::Notify 0x82d61e0 (0x6f + i — FUN_080b8240: груз снимается целиком), FUN_0812cbb0
// (+0xc4 = +0x4e), FUN_081d4510 (свободно в складах провинции). Состояние — C0 этапа 10 (work/10-realm/scenarios/_setup/
// trade/C0.tsg): в городе 25 отряд 0 «L» (погонщик + 10 лам, вместимость 200, груз — дерево 20) и 3 «T» (торговец).
// Сверка с эталоном (кадры и склад из памяти после каждой стрелки) — tests/realm-trade-frames.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, stepInPlace, type Command, type GameEvent, type GameState } from '../src/core/index.ts';
import { caravanCargo, caravanDump, cargoBounds, realmCtx, storeAmount, storeGet, storesFree } from '../src/realm/index.ts';
import { ctxOf, realmMods, selap, world } from './lib/realm.ts';
import { workDir } from './lib/data.ts';

const C0 = join(workDir(), '10-realm/scenarios/_setup/trade/C0.tsg');
const HOME = 25; // число: провинция 25 — город отрядов C0
const CORN = 0, MEAT = 1, WOOD = 2; // число: ресурсы 0…2
const load = (): GameState => loadGame(new Uint8Array(readFileSync(C0)));
const rc = (s: GameState) => realmCtx(s, ctxOf(s));
const prov = (s: GameState) => s.save.game.realm.provinces.items[HOME];
const unit = (s: GameState, k: number) => s.save.game.realm.realmUnits.items[k];
/** Такт с командами без хода суток (окно торговли запирает время — как в эталоне). */
const step = (s: GameState, commands: Command[]): GameEvent[] => stepInPlace(s, { dtUs: 0, commands }, realmMods(), selap(), world());

describe.skipIf(!existsSync(C0))('caravanCargo / caravanDump (Tharm1, 0x82d67b0)', () => {
  it('пределы ящика: min = max(0, груз − свободно в складах), max = min(свободно у отряда + груз, запас + груз)', () => {
    const s = load(), u = unit(s, 0);
    expect(cargoBounds(rc(s), u, CORN)).toEqual({ value: 0, min: 0, max: 180 }); // число: свободно 200 − 20 = 180 < запас 310 ✅ кадр t1-L
    expect(cargoBounds(rc(s), u, WOOD)).toEqual({ value: 20, min: 0, max: 200 }); // число: 180 + 20
    expect(u.unkC4).toBe(200); // число: FUN_0812cbb0: +0xc4 = +0x4e
    expect(storesFree(prov(s))).toBe(2300 - 1950); // число: Sum2 кадра t1-L: 1950/2300 ✅
  });

  it('▲ кукуруза: +1 в отряд, −1 в складах; ▼ дерево: −1 у отряда, +1 в склады; за пределом — до предела', () => {
    const s = load(), u = unit(s, 0), r = rc(s);
    const corn0 = storeAmount(s, prov(s), CORN), wood0 = storeAmount(s, prov(s), WOOD);
    expect(caravanCargo(r, u, CORN, 1)).toBe(true);
    expect([storeGet(u, CORN), storeAmount(s, prov(s), CORN)]).toEqual([1, corn0 - 1]);
    caravanCargo(r, u, WOOD, -1);
    expect([storeGet(u, WOOD), storeAmount(s, prov(s), WOOD)]).toEqual([19, wood0 + 1]); // число: 20 − 1
    caravanCargo(r, u, CORN, 1000); // число: больше предела
    expect(storeGet(u, CORN)).toBe(181); // число: свободно 200 − 19 − 1 = 180 → 1 + 180
    caravanCargo(r, u, WOOD, -1000); // число: ниже нуля — до min 0
    expect(storeGet(u, WOOD)).toBe(0);
  });

  it('склады провинции полны: выгрузить можно не больше свободного (min = груз − свободно)', () => {
    const s = load(), u = unit(s, 0), r = rc(s);
    for (const b of prov(s).buildings) b.capacity = b.stock.slice(0, 6).reduce((a, x) => a + x, 0); // число: склады полны (свободно 0)
    expect(cargoBounds(r, u, WOOD)).toMatchObject({ value: 20, min: 20 }); // число: 20 − 0
    caravanCargo(r, u, WOOD, -1);
    expect(storeGet(u, WOOD)).toBe(20); // число: не изменилось
  });

  it('отряд на дороге (+0x10 = 0): ящики стоят (пределы = значению), переноса нет; выбросить — можно', () => {
    const s = load(), u = unit(s, 0), r = rc(s);
    u.id = 0;
    expect(cargoBounds(r, u, WOOD)).toEqual({ value: 20, min: 20, max: 20 }); // число: груз
    expect(caravanCargo(r, u, WOOD, -1)).toBe(false);
    expect(caravanDump(u, WOOD)).toBe(true);
    expect(storeGet(u, WOOD)).toBe(0); // FUN_080b8240 — весь груз пропал
    expect(caravanDump(u, 6)).toBe(false); // число: слот пайков — не кнопка
  });

  it('команды в такте: caravanCargo / caravanDump исполняются; чужой отряд — unhandled', () => {
    const s = load(), wood0 = storeAmount(s, prov(s), WOOD);
    const cmds: Command[] = [{ type: 'caravanCargo', tribe: 0, unit: 3, resource: MEAT, delta: 2 }, { type: 'caravanDump', tribe: 0, unit: 0, resource: WOOD }];
    const ev: GameEvent[] = step(s, cmds);
    expect(storeGet(unit(s, 3), MEAT)).toBe(2); // число: +2
    expect(storeGet(unit(s, 0), WOOD)).toBe(0);
    expect(storeAmount(s, prov(s), WOOD)).toBe(wood0); // выброшенное в склады не попадает
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    const bad = step(s, [{ type: 'caravanCargo', tribe: 1, unit: 0, resource: 0, delta: 1 }, { type: 'caravanDump', tribe: 1, unit: 9, resource: 0 }]); // число: чужое племя, нет отряда
    expect(bad.filter(e => e.type === 'unhandled')).toHaveLength(2); // число: обе отклонены
    const road = load(); unit(road, 0).id = 0;
    expect(step(road, [{ type: 'caravanCargo', tribe: 0, unit: 0, resource: 0, delta: 1 }]).some(e => e.type === 'unhandled')).toBe(true);
  });
});
