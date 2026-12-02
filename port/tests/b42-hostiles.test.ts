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

// Man_PlaceOnMap при входе (шов BattleOps.placeOnMap в FUN_081ca040): новое место патрульного ставит расстановка — клетка,
// подклетка (+0xf8 & 0xf по таблице), причина 3, +0x100 := 0, клетка занята (как у оригинала Man_SetPos + prov vslot 0x88) 📖
describe('b42: placeVoidMen — шов placeOnMap (core/placemen.ts)', () => {
  const P25 = 25; // число: Halls of Freedom (s3-built)
  it('человек, которому шов вернул место, — на нём: подклетка, причина 3, +0x100 = 0; прочие не тронуты', async () => {
    const { loadSave, provRes } = await import('./lib/province-frames.ts');
    const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
    const { provinceTerrain } = await import('../src/app/terrain.ts');
    const { placeVoidMen, subcellBits, menOf } = await import('../src/core/index.ts');
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, P25).province));
    const t = provinceTerrain(res, s.save.game.realm.provinces.items[P25]);
    const men = s.save.game.realm.provinces.items[P25].men.flatMap(l => menOf(l));
    const m = men.find(x => x.x !== 0xffff && x.cur[0] > 0 && x.building === 0)!; // число: 0xffff — нет места
    m.unk100 = 7; m.voidPosReason = 0; // число: следы до входа (проверка — что сброшены)
    const to = { x: m.x + 3, y: m.y + 2 }; // число: соседняя клетка (своё)
    let calls = 0;
    placeVoidMen(s.save, P25, t, undefined, { placeOnMap: x => { calls++; return x === m ? to : null; } });
    expect(calls).toBeGreaterThan(1);
    expect([m.x, m.y, m.unkF8 & 0xf, m.voidPosReason, m.unk100]).toEqual([to.x, to.y, subcellBits(to.x, to.y), 3, 0]); // число: младшие 4 бита — подклетка; причина 3 — поставлен
  });
});

// Проводка (этап 42, доводка): реестр → модуль боя (MissionGate.allDone, combat/index.ts) и модуль миссий (MissionsModule.allDone,
// missions/index.ts) — на настоящей партии: состояние dragon-m6 (М6 в 43 не завершена, врагов-людей в 43 нет — только дракон).
describe('b42: провинция 43 при незавершённых миссиях — настоящие модули (dragon-m6)', () => {
  it('вход: рамки края нет (ядро ← миссии); кадр 1: флаг боя 1 и начало боя (бой ← миссии через реестр)', async () => {
    const { buildCatalog } = await import('../src/lab/catalog.ts');
    const { parseAddress } = await import('../src/lab/address.ts');
    const { openSession } = await import('../src/lab/session.ts');
    const { readOracleDescs, workFileStatus } = await import('../src/lab/node/work-plugin.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { REGISTRY } = await import('../src/registry.ts');
    const src: import('../src/lab/catalog.ts').StateSource = {
      files: diskFiles(),
      async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
      human: () => null,
    };
    const q = 'view=sound&state=built/dragon-m6&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=0';
    const s = await openSession(buildCatalog(readOracleDescs()), src, parseAddress(q), REGISTRY);
    const events = s.step();
    const st = s.state, p = st.save.game.realm.provinces.items[43]; // число: провинция 43
    const player = st.save.game.playerTribe;
    expect(p.men.some((l, t) => t !== player && t !== 9 && l && [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])].some(m => m.cur[0] > 0))).toBe(false); // число: племя 9 — предметы
    expect(st.edgeFramed).toBe(false);
    expect(provLive(p).battle!.hostiles).toBe(true);
    expect(events.some(e => e.type === 'battleBegin' && e.province === 43)).toBe(true); // число: провинция 43
  }, 120_000);
});
