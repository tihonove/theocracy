// Этап 42, реализатор Б: флаг боя hostilesPresent — FUN_081d7e40 (cProvince.c 0x81d7e40) 📖:
//   hostiles = ((враг ∨ (провинция 43 ∧ ¬FUN_0820f240(список миссий))) ∧ свой) ∨ MissionList_AnyKeepsBattle(список миссий).
// Шаг 4 кадра — модуль боя (combat/battle.ts battleFrame, запрос к миссиям — MissionGate реестра); при входе (параметр 1, до
// расстановки) — ядро (core/step.ts hostilesAtEntry, шов MissionsModule.keepsBattle/allDone): edgeMargin (рамка края мира) и
// Man_GoToWork при Man_PlaceOnMap (охрана). ✅ m11 (запись rndshim этапа 42): Finish М11 при одних своих — у эталона в кадре 1
// «Battle situation begin» и счётчик капитуляции; ✅ b-m8 этапа 41: при входе в 11 (М8) все 60 людей misi008 встают — рамки нет.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, resolveModules, stepInPlace, type Man, type ManList, type ModuleSet } from '../src/core/index.ts';
import { battleFrame, provLive, type MoveCtx } from '../src/combat/index.ts';
import { hasScene, sceneDir } from './lib/late.ts';
import { selap } from './lib/realm.ts';

const man = (tribe: number): Man => ({ tribe, cur: [100, 0, 0, 0], doing: 0 }) as unknown as Man; // число: HP 100 — живой
const list = (...ms: Man[]): ManList => ({ groups: [], singles: ms }) as unknown as ManList;
/** Кадр боя только для флага (enter: шаг FUN_081d7e40 без начала боя). */
function hostiles(province: number, men: ManList[], allow?: { keepsBattle?: () => boolean; allDone?: () => boolean }): boolean {
  const p = { men, owner: 0, buildings: [] } as unknown as MoveCtx['p'];
  const c = { p, province, env: { playerTribe: 0 } } as unknown as MoveCtx;
  battleFrame(c, allow ? { allow: { autoBattle: () => true, surrender: () => true, ...allow } } : {}, true);
  return provLive(p).battle!.hostiles;
}

describe('b42: FUN_081d7e40 — флаг боя в кадре (combat/battle.ts)', () => {
  const mine = [list(man(0))], both = [list(man(0)), list(man(1))];
  it('свой и враг — бой; одни свои — нет (без миссий)', () => {
    expect(hostiles(2, both)).toBe(true);
    expect(hostiles(2, mine)).toBe(false);
  });
  it('MissionList_AnyKeepsBattle (слот 15) — бой и при одних своих (ИЛИ), и без своих', () => {
    expect(hostiles(2, mine, { keepsBattle: () => true })).toBe(true);
    expect(hostiles(2, [list(), list(man(1))], { keepsBattle: () => true })).toBe(true);
    expect(hostiles(2, mine, { keepsBattle: () => false })).toBe(false);
  });
  it('провинция 43 (FUN_081ca000 = 0x2b): миссии не все завершены (FUN_0820f240 = 0) — как враг, но только при своих', () => {
    expect(hostiles(43, mine, { allDone: () => false })).toBe(true); // число: провинция 43
    expect(hostiles(43, mine, { allDone: () => true })).toBe(false); // число: провинция 43
    expect(hostiles(43, [list()], { allDone: () => false })).toBe(false); // число: провинция 43 — своих нет
    expect(hostiles(42, mine, { allDone: () => false })).toBe(false); // число: другая провинция
  });
});

describe.skipIf(!hasScene('m11'))('b42: FUN_081d7e40(this, 1) при входе — ядро (edgeMargin, s.edgeFramed)', () => {
  const P = selap();
  const enter = (prov: number, missions: Partial<ModuleSet['missions']>, move?: boolean): boolean => {
    const s = loadGame(new Uint8Array(readFileSync(join(sceneDir('m11'), 'before.tsg'))));
    const items = s.save.game.realm.provinces.items;
    if (move) { items[prov].men = items[2].men; items[2].men = items[2].men.map(() => ({ groups: [], singles: [] }) as unknown as ManList); } // число: в 2 — только люди игрока
    const stubs = resolveModules({});
    const mods = { ...stubs, missions: { ...stubs.missions, ...missions } } as ModuleSet;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: prov }] }, mods, P, { terrain: () => null });
    return s.edgeFramed!;
  };
  it('провинция 2 (только люди игрока): слот 15 держит бой — рамки нет; не держит — рамка', () => {
    expect(enter(2, { keepsBattle: () => true })).toBe(false); // число: провинция 2
    expect(enter(2, { keepsBattle: () => false })).toBe(true); // число: провинция 2
  });
  it('провинция 43 с людьми игрока: миссии не завершены — рамки нет; завершены — рамка', () => {
    expect(enter(43, { allDone: () => false }, true)).toBe(false); // число: провинция 43
    expect(enter(43, { allDone: () => true }, true)).toBe(true); // число: провинция 43
  });
});
