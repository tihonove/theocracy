// Этап 51, кусок Р (критерий 9): расстановка людей при входе и «рамка края мира».
// У оригинала тип клетки людей (cManDiamond) берётся из байта карты (FUN_08149310 копирует байт [0] клетки, вместе с флагом
// края 0x80) — модель порта верна. Расхождение этапа 41 было в другом: FUN_081d7e40 (hostilesPresent) ИЛИ-т к врагам
// MissionList_AnyKeepsBattle списка миссий провинции (и «врага» провинции 0x2b с нерешённой миссией), а edgeMargin при входе —
// !hostilesPresent. Миссии, держащие бой (М7 в 5, М8 в 11…), дают вход без рамки (FUN_08077f70(0, 2)) и бой с кадра входа.
// Сцены — этапа 41 (b-m8, b-m7), срезы — stages/51-verify-tails-2/out/records-r (src/r_records.py). Нет work/ — сцены пропускаются.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostilesAtEntry, menOf, type GameState, type Man } from '../src/core/index.ts';
import { battleFrame, battleOf, gridFor, moveCtx } from '../src/combat/index.ts';
import { ACTIVE, COMPLETE, M, allDone, mission, originalMissions } from '../src/missions/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provLive } from '../src/combat/index.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf, start } from './lib/economy.ts';
import { replayScene } from './lib/late.ts';
import { workDir } from './lib/data.ts';
import { bDir, bRecord, hasBScene, heroesOf } from './lib/b41.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const REC = (id: string) => join(HERE, '../../stages/51-verify-tails-2/out/records-r', `${id}.json`);
interface Rec8 { frame: number[]; tribe7: number[][]; heroAfter: number[][] }
interface Rec7 { frame: number[]; men: number[][]; patrol: number[]; saved: Record<string, number[]> }
const rec = <T>(id: string): T => JSON.parse(readFileSync(REC(id), 'utf8')) as T;
const ctxF = (f: Field) => ({ ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, ctxF(f));
const menAll = (s: GameState, prov: number): Man[] => s.save.game.realm.provinces.items[prov].men.flatMap(l => (l ? menOf(l) : []));

describe('FUN_081d7e40 при входе (hostilesPresent → edgeMargin) 📖', () => {
  // провинция с людьми игрока и без врагов
  const only = (mine: boolean, foe: boolean) => {
    const f = field();
    if (mine) put(f, 'Swordsman', 60, 60, 0);
    if (foe) put(f, 'Swordsman', 90, 90, 1);
    return f;
  };
  it('без миссий: враг и свой — да; только свой / только враг — нет', () => {
    expect(hostilesAtEntry(only(true, true).s, only(true, true).province)).toBe(true);
    const a = only(true, false), b = only(false, true);
    expect(hostilesAtEntry(a.s, a.province)).toBe(false);
    expect(hostilesAtEntry(b.s, b.province)).toBe(false);
  });
  it('MissionList_AnyKeepsBattle — ИЛИ: бой и без врагов, и без своих', () => {
    const a = only(true, false), z = only(false, false);
    expect(hostilesAtEntry(a.s, a.province, { keepsBattle: () => true })).toBe(true);
    expect(hostilesAtEntry(z.s, z.province, { keepsBattle: () => true })).toBe(true);
    expect(hostilesAtEntry(a.s, a.province, { keepsBattle: () => false, allDone: () => true })).toBe(false);
  });
  it('провинция 0x2b с нерешённой миссией — «враг» (только вместе со своим)', () => {
    const a = only(true, false), z = only(false, false);
    // люди поля — в провинцию 0x2b (43)
    const p43 = a.s.save.game.realm.provinces.items[0x2b]; // число: 0x2b
    p43.men = a.s.save.game.realm.provinces.items[a.province].men;
    p43.enterPositions = [];
    expect(hostilesAtEntry(a.s, 0x2b, { allDone: () => false })).toBe(true); // число: 0x2b
    expect(hostilesAtEntry(a.s, 0x2b, { allDone: () => true })).toBe(false); // число: 0x2b
    expect(hostilesAtEntry(a.s, a.province, { allDone: () => false })).toBe(false); // другая провинция — нет
    const z43 = z.s.save.game.realm.provinces.items[0x2b]; // число: 0x2b
    z43.men = z.s.save.game.realm.provinces.items[z.province].men; z43.enterPositions = [];
    expect(hostilesAtEntry(z.s, 0x2b, { allDone: () => false })).toBe(false); // без своих — нет
  });
  it('модуль миссий: вопросы только в Prophecy (scenarioId 0)', () => {
    const s = start(), m = originalMissions();
    expect(m.keepsBattle!(s, 5)).toBe(true); // число: М7 в 5 не решена — держит бой
    expect(m.allDone!(s, 5)).toBe(false); // число: провинция 5
    expect(m.keepsBattle!(s, 0)).toBe(false); // без миссий
    expect(m.allDone!(s, 0)).toBe(true);
    s.save.game.scenarioId = 1; // число: не кампания
    expect(m.keepsBattle!(s, 5)).toBe(false); // число: провинция 5
    expect(m.allDone!(s, 5)).toBe(true); // число: провинция 5
  });
});

describe('FUN_081d7e40 в кадре (battleFrame): миссии в флаге боя 📖', () => {
  it('держит бой — бой начинается без врагов (Man_GoToWork), отпустил — 50 кадров и конец', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    const c = cOf(f);
    let keeps = true;
    const hooks = { allow: { autoBattle: () => true, surrender: () => true, keepsBattle: () => keeps, allDone: () => true } };
    battleFrame(c, hooks);
    expect(battleOf(c).hostiles).toBe(true);
    expect(battleOf(c).situation).toBe(true);
    keeps = false;
    for (let i = 0; i < 50; i++) battleFrame(c, hooks); // число: battleStatFrames 50
    expect(battleOf(c).ending).toBe(true);
  });
  it('провинция 0x2b: нерешённая миссия — «враг» при своих; решена или не 0x2b — нет', () => {
    const run = (prov: number, done: boolean, mine = true) => {
      const f = field();
      if (mine) put(f, 'Swordsman', 60, 60, 0);
      const c = { ...cOf(f), province: prov };
      battleFrame(c, { allow: { autoBattle: () => true, surrender: () => true, keepsBattle: () => false, allDone: () => done } });
      return battleOf(c).hostiles;
    };
    expect(run(0x2b, false)).toBe(true); // число: 0x2b
    expect(run(0x2b, true)).toBe(false); // число: 0x2b
    expect(run(0x2a, false)).toBe(false); // число: соседняя провинция
    expect(run(0x2b, false, false)).toBe(false); // число: без своих
  });
});

describe('реестр: бой спрашивает миссии (MissionGate)', () => {
  // поле боя — в провинции 0x2b (43); свои без врагов; М9 (дракон) идёт и не решена — список 43 не «весь решён»
  const at43 = (running: boolean) => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    const items = f.s.save.game.realm.provinces.items;
    items[0x2b] = items[f.province]; // число: 0x2b
    f.s.screen = { kind: 'province', province: 0x2b, accUs: 0, frames: 1 }; // число: 0x2b
    const m = mission(f.s, M.dragon);
    m.flags[ACTIVE] = running ? 1 : 0; m.flags[COMPLETE] = 0;
    const combat = REGISTRY.combat!.original!();
    combat.provinceFrame(f.s, 0x2b, { ...ctxF(f), terrain: (i: number) => (i === 0x2b ? f.t : null) } as never); // число: 0x2b
    return { done: allDone(f.s, 0x2b), hostiles: provLive(items[0x2b]).battle?.hostiles }; // число: 0x2b
  };
  it('0x2b: М9 идёт — «враг» (бой), не идёт — нет', () => {
    expect(at43(true)).toEqual({ done: false, hostiles: true });
    expect(at43(false)).toEqual({ done: true, hostiles: false });
  });
});

describe('b-m8: misi008 в «рамке» и герой М8 (сцена этапа 41) ✅', () => {
  it.skipIf(!existsSync(REC('b-m8')))('срез: 60 человек племени 7, 38 из них — в левой/верхней полосе рамки 16 (x < 51 или y < 102)', () => {
    const r = rec<Rec8>('b-m8');
    expect(r.tribe7).toHaveLength(60); // число: misi008
    expect(r.tribe7.filter(m => m[3] < 51 || m[4] < 102).length).toBe(38); // число: рамка FUN_08077f70(16, 16): 17 клеток карты = 51 людей по x, 34 строки = 102 по y
    expect(r.heroAfter).toEqual([[644, 60, 141, 3, 5]]); // число: after.tsg — герой перенесён при выходе (ReplaceToSmallMap)
  });
  it.skipIf(!existsSync(REC('b-m8')) || !hasBScene('b-m8'))('порт = эталон: все 60 встали, клетки, вход без рамки, герой (51,134)', { timeout: 600_000 }, async () => {
    const r = rec<Rec8>('b-m8'), id = 'b-m8';
    const r41 = bRecord(id), orders = r41.events.filter(e => e.kind === 'order');
    let placed: Map<number, number[]> | null = null, framed: boolean | undefined;
    let at17: Map<number, number[]> | null = null, heroAt: number[] | null = null;
    await replayScene(id, {
      dir: bDir(id), rec: r41,
      onEnter: (s, prov) => {
        framed = s.edgeFramed;
        placed = new Map(menAll(s, prov).filter(m => m.tribe === 7).map(m => [m.index, [m.caste, m.x, m.y]])); // число: племя 7 — misi008
      },
      onFrame: (s, prov, f) => {
        if (f === r.frame[0]) at17 = new Map(menAll(s, prov).filter(m => m.tribe === 7).map(m => [m.index, [m.caste, m.x, m.y]])); // число: племя 7
        const h = menAll(s, prov).find(m => m.caste === 34 && m.tribe === 0); // число: каста 34 — герой М8
        if (h && !heroAt) heroAt = [h.x, h.y];
        return orders.filter(o => o.f0 === f).map(o => ({ type: 'manToBuilding', tribe: s.save.game.playerTribe, province: prov, men: o.men!, building: o.building! }) as never);
      },
    });
    expect(framed, 'edgeMargin = 0 (М8 держит бой)').toBe(false);
    const P = placed!, Q = at17!;
    expect(P.size, 'встали все 60 (у порта до этапа 51 — 25)').toBe(60);
    // клетка при расстановке = клетка эталона в снимке кадра 17 — у 59; №479 эталон к кадру 17 сделал шаг (60,193) → (60,194),
    // и порт делает тот же шаг (охрана гонится за врагом — Guard). До 2026-12-19 ещё 8 копейщиков (367…483) порт двигал раньше
    // эталона: они стоят в лесу от входа, а +0xe8 ставил только шаг — смотрели полным обзором (24 вместо 9) и видели врага.
    // Этап 77 (2daa920e, cProvince::Appear ставит +0xe8 при входе 📖, ✅ at137-1): к кадру 17 они стоят, как эталон.
    const exact = r.tribe7.filter(m => JSON.stringify(P.get(m[0])) === JSON.stringify([m[2], m[3], m[4]]));
    expect(r.tribe7.filter(m => !exact.includes(m)).map(m => m[0])).toEqual([479]); // число: №479
    expect(Q.get(479)).toEqual([6, 60, 194]); // число: копейщик №479 — клетка эталона
    expect(r.tribe7.filter(m => [P.get(m[0]), Q.get(m[0])].some(c => JSON.stringify(c) === JSON.stringify([m[2], m[3], m[4]]))).length).toBe(60); // число: 60 из 60
    expect([...Q].filter(([i, c]) => JSON.stringify(c) !== JSON.stringify(r.tribe7.find(m => m[0] === i)!.slice(2, 5))).map(([i]) => i).sort((a, b) => a - b),
      'кадр 17: клетки ≠ эталону (было 8 копейщиков [367, 378, 385, 428, 443, 444, 476, 483] до этапа 77)').toEqual([]); // кадр 17: 60 из 60 = эталону
    // герой: Finish ставит в (0x33, 0x86) = (51,134), как у эталона (снимок inside1); после выхода — после ReplaceToSmallMap
    expect(heroAt).toEqual(heroesOf(r41.events.find(e => e.kind === 'inside1')!.bx!.men)[0].slice(1, 3));
    expect(heroAt).toEqual([51, 134]); // число: (0x33, 0x86)
  });
});

describe('b-m7: свои люди в 5 при входе (сцена этапа 41) ✅', () => {
  it.skipIf(!existsSync(REC('b-m7')) || !hasBScene('b-m7'))('порт = эталон: клетки всех, кроме патрульных; вход без рамки', { timeout: 600_000 }, async () => {
    const r = rec<Rec7>('b-m7'), id = 'b-m7';
    let at: Map<number, number[]> | null = null, framed: boolean | undefined;
    await replayScene(id, {
      dir: bDir(id), rec: bRecord(id),
      onEnter: s => { framed = s.edgeFramed; },
      onFrame: (s, prov, f) => {
        if (f === r.frame[0]) at = new Map(menAll(s, prov).map(m => [m.index, [m.x, m.y]]));
      },
    });
    expect(framed, 'edgeMargin = 0 (М7 держит бой)').toBe(false);
    const A = at!, patrol = new Set(r.patrol);
    const steady = r.men.filter(m => !patrol.has(m[0]));
    const off = steady.filter(m => JSON.stringify(A.get(m[0])) !== JSON.stringify([m[3], m[4]]));
    expect(off.map(m => m[0]), `не патрульные: ${steady.length - off.length} из ${steady.length}`).toEqual([]);
    expect(steady.length).toBe(92); // число: 155 − 63 патрульных и людей патрульных командиров
    // в «рамке» (x < 51 или y < 102 — клетки FUN_08077f70(16, 16)) эталон держит людей на месте: (41,192) и др.
    const inFrame = steady.filter(m => m[3] < 51 || m[4] < 102); // число: рамка 16 клеток карты
    expect(inFrame.length).toBeGreaterThan(0);
  });
});

/** Сцена эталона r-m6 (stages/51-verify-tails-2/src/r_oracle.py): снимки провинции 43 при входе (кадр 13) и через 2 с (кадр 94). */
interface Snap { frame: number[]; flags: Record<string, number>; men: number[][] } // men: [номер, племя, каста, x, y, doing, hp]
interface RecM6 { snaps: Record<string, Snap>; events: { kind: string; log?: string[] }[] }
const M6_DIR = () => join(workDir(), '51-verify-tails-2/r/scenes/r-m6');

describe('r-m6: 0x2b при нерешённой М6 — бой с кадра входа (FUN_081d7e40) ✅', () => {
  const has = existsSync(REC('r-m6')), scene = existsSync(join(M6_DIR(), 'before.tsg'));
  it.skipIf(!has)('срез: эталон — бой при входе (battleSituation 1, hostilesPresent 1, счёт 50), 10 мечников стоят, дракон атакует из (3125,1973)', () => {
    const r = rec<RecM6>('r-m6');
    for (const k of ['0', '1']) expect(r.snaps[k].flags).toMatchObject({ battleSituation: 1, hostilesPresent: 1, battleStatFrames: 50, battleEnding: 0 }); // число: флаги эталона
    expect(r.snaps['0'].frame).toEqual([13, 13]); // число: кадр снимка входа
    expect(r.snaps['0'].men.map(m => m.slice(3, 6))).toEqual(r.snaps['1'].men.map(m => m.slice(3, 6))); // не сдвинулись за 81 кадр
    expect(r.events.flatMap(e => e.log ?? []).some(l => l.includes('Dragon ATTACK Attacking(3125,1973)'))).toBe(true); // число: место атаки — журнал эталона
  });
  it.skipIf(!has || !scene)('порт = эталон: вход без рамки, клетки 10 из 10 при входе и в кадрах 13 и 94, бой, атака дракона', { timeout: 600_000 }, async () => {
    const r = rec<RecM6>('r-m6'), id = 'r-m6';
    const cells = (s: GameState, prov: number) => new Map(menAll(s, prov).filter(m => m.tribe === 0).map(m => [m.index, [m.x, m.y, m.doing]]));
    let framed: boolean | undefined, entry: Map<number, number[]> | null = null;
    const at = new Map<number, { cells: Map<number, number[]>; b: { hostiles: boolean; situation: boolean; statFrames: number; ending: boolean } | undefined }>();
    const run = await replayScene(id, {
      dir: M6_DIR(), rec: r as never,
      onEnter: (s, prov) => { framed = s.edgeFramed; entry = cells(s, prov); },
      onFrame: (s, prov, f) => {
        for (const k of ['0', '1']) if (f === r.snaps[k].frame[0]) at.set(f, { cells: cells(s, prov), b: structuredClone(s.save.game.realm.provinces.items[prov].combat?.battle) }); // копия: бой меняется дальше
      },
    });
    expect(framed, 'edgeMargin = !hostilesPresent = 0').toBe(false);
    const want = (k: string) => new Map(r.snaps[k].men.filter(m => m[1] === 0).map(m => [m[0], [m[3], m[4], m[5]]]));
    expect(entry, 'клетки при расстановке = снимок кадра 13').toEqual(want('0'));
    for (const k of ['0', '1']) {
      const x = at.get(r.snaps[k].frame[0])!, fl = r.snaps[k].flags;
      expect(x.cells).toEqual(want(k));
      expect(x.b && { s: +x.b.situation, h: +x.b.hostiles, f: x.b.statFrames, e: +x.b.ending }).toEqual({ s: fl.battleSituation, h: fl.hostilesPresent, f: fl.battleStatFrames, e: fl.battleEnding });
    }
    const atk = run.ev.find(e => e.type === 'dragon' && (e as { action?: string }).action === 'attack') as { x: number; y: number } | undefined;
    expect(atk && [atk.x, atk.y]).toEqual([3125, 1973]); // число: журнал эталона «Dragon ATTACK Attacking(3125,1973)»
  });
});

describe('состояния r51/* в каталоге и лаборатории', () => {
  const descs = readBattleDescs().filter(d => d.name.startsWith('r51/'));
  const cat = buildCatalog(readOracleDescs(), [], descs);
  const src: StateSource = { files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; } };
  it('r51/b-m8-frame, r51/b-m7-frame, r51/r-m6: «до» и «после», файлы раздаёт дев-сервер', () => {
    expect(descs.map(d => d.name).sort()).toEqual(['r51/b-m7-frame', 'r51/b-m8-frame', 'r51/r-m6']);
    const listed = listedWorkFiles();
    for (const d of descs) {
      expect(cat.find(e => e.id === d.name)?.variants).toEqual(['X', 'after']);
      for (const f of Object.values(d.files)) expect(listed.get(f.file), f.file).toEqual(f);
    }
  });
  const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
  it.skipIf(!ready.length).each(ready.map(d => [d.name] as const))('%s: открывается (вид play, все модули настоящие); вход — без рамки', { timeout: 300_000 }, async name => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=${name}&modules=${PLAY_MODULES}`));
    expect(s.modules.missions.impl).toBe('original');
    const prov = name.includes('b-m8') ? 11 : name.includes('r-m6') ? 43 : 5; // число: провинции сцен
    if (prov === 43) expect(s.modules.missions.allDone!(s.state, prov)).toBe(false); // число: 0x2b — «враг», пока М6 не решена
    else expect(s.modules.missions.keepsBattle!(s.state, prov)).toBe(true);
  });
});
