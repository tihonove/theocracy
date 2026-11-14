// Конец партии Prophecy — Realm_CheckGameEnd 0x81fa4f0 (stages/8-combat/out/mechanics.md §6.6), ядро core/gameend.ts.
// Подключено в FUN_081fa4f0 (step.ts checkOutcome): работает и на заглушке миссий. ✅ эталон: запись gameover/rep1
// (stages/8-combat/out/scenarios.md «Захват, окно итогов, поражение»): провинция игрока потеряна (пустая от голода →
// нейтралам, Province_EatHealBirth → ChangeOwner(7)) → «GAME OVER (AZTEC)» в том же кадре Realm.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_END, loadGame, realmGameEnd, resolveModules, stepInPlace, type GameState } from '../src/core/index.ts';
import { selap, start, hall } from './lib/economy.ts';
import { readAbs, workDir } from './lib/data.ts';

const realmTick = (s: GameState) => stepInPlace(s, { dtUs: 0 }, resolveModules(), selap());

describe('Realm_CheckGameEnd 0x81fa4f0 (mechanics §6.6)', () => {
  it('новая партия — исхода нет; на заглушках идёт', () => {
    const s = start();
    expect(realmGameEnd(s, selap())).toBeNull();
    realmTick(s);
    expect(s.flow).toBe('playing');
  });
  it('нет провинций, отрядов Realm и осад — GAME OVER (AZTEC), испанская провинция есть — (SPAIN)', () => {
    const s = start();
    const P = selap();
    hall(s).owner = 7; // число: нейтралы
    for (const u of s.save.game.realm.realmUnits.items) u.fields[4] = 7; // число: поле 4 — племя отряда
    expect(realmGameEnd(s, P)).toEqual({ result: 'lost', code: GAME_END.aztec });
    s.save.game.realm.provinces.items[1].owner = 6; // число: испанцы
    expect(realmGameEnd(s, P)).toEqual({ result: 'lost', code: GAME_END.spain });
    s.save.game.realm.provinces.items[2].underAttack = 1; // любая провинция с флагом осады — не конец
    expect(realmGameEnd(s, P)).toBeNull();
    s.save.game.realm.provinces.items[2].underAttack = 0;
    if (s.save.game.realm.realmUnits.items.length) { s.save.game.realm.realmUnits.items[0].fields[4] = s.save.game.playerTribe; expect(realmGameEnd(s, P)).toBeNull(); }
  });
  it('YOU WIN: realm+0x838 = 2·SPAIN_UNITS_BY_PROV и испанских провинций нет', () => {
    const s = start();
    const P = selap();
    s.save.game.realm.unk838 = 2 * P.SPAIN_UNITS_BY_PROV;
    for (const p of s.save.game.realm.provinces.items) if (p.owner === 6) p.owner = 7; // число: испанцы → нейтралы
    expect(realmGameEnd(s, P)).toEqual({ result: 'won', code: GAME_END.win });
    s.save.game.realm.provinces.items[3].owner = 6; // число: испанцы
    expect(realmGameEnd(s, P)).toBeNull();
  });
  it('только Prophecy и пока партия идёт', () => {
    const s = start();
    hall(s).owner = 7; // число: нейтралы
    s.save.game.scenarioId = 1;
    expect(realmGameEnd(s, selap())).toBeNull();
    s.save.game.scenarioId = 0; s.flow = 'won';
    expect(realmGameEnd(s, selap())).toBeNull();
  });
  it('шов: кадр Realm на заглушке миссий → flow lost, событие outcome с кодом', () => {
    const s = start();
    hall(s).owner = 7; // число: нейтралы
    const ev = realmTick(s);
    expect(s.flow).toBe('lost');
    expect(ev).toContainEqual({ type: 'outcome', result: 'lost', code: GAME_END.aztec });
  });
  const X = join(workDir(), '5-core/saves/s7-days/X.tsg');
  it.skipIf(!existsSync(X))('запись gameover/rep1 ✅: X.tsg, провинция 25 пустеет от голода и уходит нейтралам → GAME OVER (AZTEC)', () => {
    const s = loadGame(readAbs(X));
    expect(realmGameEnd(s, selap())).toBeNull(); // до потери — партия идёт (у эталона ещё 158 с)
    const own = s.save.game.realm.provinces.items.filter(p => p.owner === s.save.game.playerTribe);
    expect(own.length).toBe(1); // единственная провинция — Halls of Freedom
    own[0].owner = 7; // число: Province_EatHealBirth: emptyDays > 9 → ChangeOwner(7) (экономика, food.ts)
    const ev = realmTick(s);
    expect(s.flow).toBe('lost');
    expect(ev).toContainEqual({ type: 'outcome', result: 'lost', code: GAME_END.aztec }); // ✅ «--- GAME OVER (AZTEC)---»
  });
});
