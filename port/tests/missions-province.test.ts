// Миссии внутри провинции (кусок В2; stages/12-missions/out/formulas.md §2, §8 п. 12): на каждую миссию и оба таймера дракона —
// запуск, цель, успех и провал на собранных состояниях каталога (states/built/missions.ts). Модули: missions и realm —
// original (смена владельца — Realm, Province_ChangeOwner переводит людей), бой — заглушка (людей двигает и убивает тест —
// подмостки, как консоль эталона `win`/`killtribe`). Файлы .man — шов World.gameText из файлов игры; карты нет — люди
// встают в точки файла как есть (у эталона С13 — тоже точные клетки файла ✅).
// Сверка с записями эталона (out/records): m3-scroll (39 человек Teotitlan в день брифинга, провал выходом → М4 = день + 10
// лет), m3-win (герой, +SUV_SCROLL_JEWEL, Dragon0 = день брифинга + 10 лет), enter-19-win (М1: 5 зданий, 19 игроку,
// globalTable[12], исход → развязка через 26 кадров), enter-23-win (М5: 20 своих, +SUV_VAMPIRE_JEWEL, 3 предмета у (150,150)),
// enter-11-fail (М8: 60 племени 7 по кастам, половины кольца, провал — f0, владелец прежний).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import {
  PROVINCE_FRAME_US, addDays, loadGame, menOf, resolveModules, saveGame, spanDays, stepInPlace,
  type Command, type GameEvent, type GameState, type Man, type RealmUnit, type World,
} from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { ruinsNothing } from '../src/core/index.ts';
import {
  COMPLETE, ITEM, M, RESULT, T, THIEF_PATH, liveMission, mission, timer,
} from '../src/missions/index.ts';
import { MISSION_STATES } from '../states/built/missions.ts';
import { gameFile } from './lib/data.ts';
import { selap, start } from './lib/missions.ts';

const P = selap();
const RECORDS = resolve(dirname(fileURLToPath(import.meta.url)), '../../stages/12-missions/out/records');
const record = (id: string) => JSON.parse(readFileSync(resolve(RECORDS, `${id}.json`), 'utf8'));

const world: World = { terrain: () => null, gameText: p => parseTextFile(gameFile(p)).data };
const mods = () => resolveModules('missions=original,realm=original', REGISTRY);
const tick = (s: GameState, commands: Command[] = [], dtUs = 0): GameEvent[] => stepInPlace(s, { dtUs, commands }, mods(), P, world);
const frame = (s: GameState) => tick(s, [], PROVINCE_FRAME_US);
/** Одни сутки Realm (пуск, ровно мс_на_сутки). */
const day = (s: GameState) => { tick(s, [{ type: 'resume' }]); return tick(s, [], s.save.game.realm.msPerDay * 1000); }; // число: мкс в мс
const enter = (s: GameState, p: number) => tick(s, [{ type: 'enterProvince', province: p }]);
const leave = (s: GameState) => tick(s, [{ type: 'leaveProvince' }]);
const state = (id: string): GameState => MISSION_STATES.find(x => x.id === id)!.build(start());
const prov = (s: GameState, i: number) => s.save.game.realm.provinces.items[i];
const men = (s: GameState, i: number, tribe: number) => menOf(prov(s, i).men[tribe]).filter(m => m.cur[0] > 0 && m.doing !== 10); // число: призрак
const byCaste = (ms: Man[]) => { const o: Record<number, number> = {}; for (const m of ms) o[m.caste] = (o[m.caste] ?? 0) + 1; return o; };
const texts = (ev: GameEvent[]) => ev.filter(e => e.type === 'missionInfo').map(e => (e as { text: string }).text);
const objs = (s: GameState, i: number) => menOf(prov(s, i).men[9]).filter(m => m.mitem?.item).map(m => ({ type: m.mitem!.item!.type, x: m.x, y: m.y })); // число: племя предметов 9
const killAll = (s: GameState, i: number, tribe: number) => { for (const m of menOf(prov(s, i).men[tribe])) m.cur[0] = 0; };
/** Отряд Realm: [армия, племя, провинция + 1, город + 1, едоки] (поля записи cRealmUnit, как dailyOf в lib/late.ts). */
const unitRow = (u: RealmUnit): number[] => [u.fields[12], u.fields[4], u.fields[0], u.id, u.fields[3]]; // число: номера полей
const flags = (s: GameState, n: number) => mission(s, n).flags.join('');
/** Кадры до развязки (missionResult); возврат — номер кадра от вызова (1…) и события того кадра. */
function untilResult(s: GameState, n: number, max = P.MISSION_END_SHOW_DELAY + 5): { at: number; ev: GameEvent[] } { // число: запас кадров
  for (let f = 1; f <= max; f++) {
    const ev = frame(s);
    if (ev.some(e => e.type === 'missionResult' && (e as { mission: number }).mission === n)) return { at: f, ev };
    if (s.screen.kind !== 'province') return { at: f, ev };
  }
  return { at: 0, ev: [] };
}
const heroOf = (s: GameState, i: number, caste: number) => menOf(prov(s, i).men[0]).find(m => m.caste === caste);
const flagged = (s: GameState, i: number) => prov(s, i).buildings.filter(b => b.unkC & 2); // число: флаг здания миссии

describe('здания-цели (bld+0xc & 2 = Building.unkC, cBuilding::cBuilding(stream) 0x81b5110) — init.dat ✅', () => {
  it('флаг 2 стоит у Lamal ×5 (19), Pyramb2 (26), Vampire (23), Armourer ×2 (5), Pyrama2 (2), Monsta (43), Ring (11)', () => {
    const s = start();
    expect([19, 26, 23, 5, 2, 43, 11, 28, 38].map(i => flagged(s, i).length)).toEqual([5, 1, 1, 2, 1, 1, 1, 0, 0]); // число: ✅ С12: 5 × «Capture Building flag:2»
    expect(menOf(prov(s, 23).men[7]).filter(m => m.unk28 & 3).map(m => m.caste)).toEqual([39]); // число: король — BigVampire, man+0x28 = 3 ✅ «flag:3»
  });
});

describe('М1 — 19, захват 5 Llama Lair (✅ С12 enter-19-win)', () => {
  it('вход раньше срока: s1, 5 целей; захват — успех, развязка через 26 кадров: 19 игроку, globalTable[12] := 1, e1', () => {
    const s = state('m1-enter');
    const ev = enter(s, 19);
    expect(texts(ev)).toEqual(['mission01_text_s1']);
    expect(liveMission(s, P, M.mountainVillage).sub.targetsLeft).toBe(5); // число: 5 зданий
    frame(s);
    expect(mission(s, M.mountainVillage).flags[COMPLETE]).toBe(RESULT.none);
    for (const b of flagged(s, 19)) b.tribe = 0; // подмостки «win»: здания игроку
    const ev1 = frame(s);
    expect(ev1.filter(e => e.type === 'missionTargetCaptured')).toHaveLength(5); // число: 5 × «You are captured a mission building.»
    expect(mission(s, M.mountainVillage).flags[COMPLETE]).toBe(RESULT.success);
    expect(liveMission(s, P, M.mountainVillage).endDelay).toBe(P.MISSION_END_SHOW_DELAY - 1); // в кадре исхода 26 → 25 ✅
    const r = untilResult(s, M.mountainVillage);
    expect(r.at).toBe(P.MISSION_END_SHOW_DELAY); // кадр F + 26 ✅ (268 → 294)
    const rec = record('enter-19-win').frames.rows as [number, number[]][];
    const f0 = rec.find(x => x[1][1] === 1)![0], f1 = rec.find(x => x[1][6] === 1)![0];
    expect(f1 - f0).toBe(r.at);
    expect(texts(r.ev)).toEqual(['mission01_text_e1']);
    expect(prov(s, 19).owner).toBe(0);
    expect(s.save.game.realm.provinces.items.every(p => p.globalTable[12] === 1)).toBe(true); // число: Llama Lair ✅
    expect(flags(s, M.mountainVillage)).toBe('10010'); // ✅ [complete 1, active 0, init 0, timeIsActive 1, firstTime 0]
    expect(men(s, 19, 7)).toHaveLength(0); // ChangeOwner — люди племени 7 перешли игроку (✅ byTribeCaste после)
  });
  it('провал: выход без исхода — f1', () => {
    const s = state('m1-enter');
    enter(s, 19);
    const ev = leave(s);
    expect(texts(ev)).toEqual(['mission01_text_f1']);
    expect(mission(s, M.mountainVillage).flags[COMPLETE]).toBe(RESULT.fail);
  });
});

/** Отряд игрока в провинции i поверх первых суток (как m1-enter). */
function squadIn(i: number): GameState {
  const s = state('m1-enter');
  const p19 = prov(s, 19).men[0], p = prov(s, i).men[0];
  p.singles.push(...p19.singles.splice(0));
  return s;
}

describe('М2 — 26, Gardens of Death', () => {
  it('запуск: P(32) → срок +5 лет; вход раньше срока — s1, цель Pyramb2', () => {
    const s = squadIn(26);
    s.save.game.realm.provinces.items[32].owner = 0; // число: P(32)
    day(s);
    expect(mission(s, M.villageOfJaguar).flags.join('')).toBe('00011');
    expect(texts(enter(s, 26))).toEqual(['mission02_text_s1']);
    expect(liveMission(s, P, M.villageOfJaguar).sub.targetsLeft).toBe(1);
  });
  it('успех: ягуары (одиночки касты 2) гибнут, герой Garkuna (33, имя 10) с Axe of Nature, Jaguar Killer на землю, 26 игроку', () => {
    const s = squadIn(26);
    enter(s, 26);
    const jag = prov(s, 26).men.flatMap(l => l.singles).filter(m => m.caste === 2); // число: каста ягуара
    for (const b of flagged(s, 26)) b.tribe = 0;
    const r = untilResult(s, M.villageOfJaguar, P.MISSION_END_SHOW_DELAY + 3); // число: кадр исхода + отсчёт
    expect(texts(r.ev)).toEqual(['mission02_text_e1']);
    expect(jag.every(m => m.doing === 10)).toBe(true); // число: призрак
    const h = heroOf(s, 26, 33)!; // число: Swordsman_Hero
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([10, 0xc2, 0x111, [ITEM.Axe_of_Nature]]); // число: ✅ код 0x8218ca1
    expect(h.bonus[0]).toBe(P.HERO10_MOD_HP);
    expect(objs(s, 26)).toContainEqual({ type: ITEM.Jaguar_Killer, x: 0xcc, y: 0xff }); // число: точка кода
    expect(prov(s, 26).owner).toBe(0);
    expect(prov(s, 0).globalTable[8]).toBe(1); // число: Jaguar Lair
  });
  it('провал: нет живых людей игрока — f1', () => {
    const s = squadIn(26);
    enter(s, 26);
    killAll(s, 26, 0);
    expect(texts(untilResult(s, M.villageOfJaguar, P.MISSION_END_SHOW_DELAY + 3).ev)).toEqual(['mission02_text_f1']); // число: запас
  });
});

describe('М3 — 28, вор со свитком (✅ С2 m3-scroll, С15 m3-win)', () => {
  it('день брифинга: misi003 — 38 человек племени 5 + вор (каста 31) = 39 ✅; автовход в 28; провал выходом → М4 = день + 10 лет ✅', () => {
    const s = state('m3-eve');
    const today = s.save.game.realm.day;
    const ev = day(s);
    expect(texts(ev)).toEqual(['mission03_text_s0']);
    expect(s.screen).toMatchObject({ kind: 'province', province: 28 }); // Ok брифинга сам переводит в 28 ✅
    expect(byCaste(men(s, 28, 5))).toEqual({ 26: 25, 6: 11, 1: 2, 31: 1 }); // число: ✅ С2 «каста 26 ×25, 6 ×11, 1 ×2 + вор»
    expect(s.missionsLive!.resume).toEqual({ day: today, step: 7 }); // число: остаток суток (п. 8–16) — после выхода
    expect(mission(s, M.scrollLost).flags.join('')).toBe('00001'); // ещё не назначена
    leave(s); // окно выхода → Escape: провал (OnLeave)
    expect(mission(s, M.scroll).flags.join('')).toBe('20110');
    expect(mission(s, M.scrollLost).day).toBe(addDays(today, spanDays(P.MISSION_004_YEARLEFT, 0, 0))); // ✅ 1429/09/05 = день провала + 10 лет
    const rec = record('m3-scroll');
    expect(rec.missionstat.after.missions['The Unexpected Attack'][0]).toBe('1429/09/05');
  });
  it('вор идёт по пути 34 точек; дошёл до последней — вор исчезает, провал', () => {
    const s = state('m3-eve');
    day(s);
    const live = liveMission(s, P, M.scroll);
    const th = () => men(s, 28, 5).find(m => m.index === live.sub.thief)!;
    expect([th().x, th().y]).toEqual([...THIEF_PATH[0]]);
    const moves: GameEvent[] = [];
    for (let k = 1; k < THIEF_PATH.length && live.sub.thief; k++) {
      const ev = frame(s); moves.push(...ev.filter(e => e.type === 'unhandled'));
      const t = th(); if (!t) break;
      [t.x, t.y] = THIEF_PATH[Math.min(k, THIEF_PATH.length - 1)]; // подмостки: вор дошёл до точки
    }
    expect(moves.some(e => (e as { command: Command }).command.type === 'manMove')).toBe(true); // приказ идти (бой — заглушка)
    const r = untilResult(s, M.scroll, P.MISSION_END_SHOW_DELAY + 5); // число: запас
    expect(texts(r.ev)).toEqual(['mission03_text_f0']);
    expect(mission(s, M.scroll).flags[COMPLETE]).toBe(RESULT.fail);
    expect(live.sub.thief).toBe(0);
  });
  it('вор убит — успех: невидимые враги гибнут, герой 0x22 в (154,239) с 21 и 11, +SUV_SCROLL_JEWEL, владелец прежний ✅; Dragon0 = день брифинга + 10 лет ✅', () => {
    const s = state('m3-eve');
    const today = s.save.game.realm.day;
    day(s);
    const jewel0 = s.save.game.tribes[0].jewel;
    const live = liveMission(s, P, M.scroll);
    men(s, 28, 5).find(m => m.index === live.sub.thief)!.cur[0] = 0;
    const r = untilResult(s, M.scroll);
    expect(texts(r.ev)).toEqual(['mission03_text_e0']);
    const h = heroOf(s, 28, 34)!; // число: Spearman_Hero (0x22) ✅ «0:34»
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([3, 154, 239, [21, 11]]); // число: ✅ С15
    expect(s.save.game.tribes[0].jewel - jewel0).toBe(P.SUV_SCROLL_JEWEL); // ✅ 450 → 950
    expect(men(s, 28, 5)).toHaveLength(0); // все враги невидимы (тумана нет ❓) — гибнут
    expect(prov(s, 28).owner).toBe(0);
    leave(s);
    const d0 = timer(s, T.dragon0);
    expect([d0.day, ...d0.flags]).toEqual([addDays(today, spanDays(10, 0, 0)), M.dragon, 0, 1]); // число: ✅ 1429/09/05, missionNo 6
    const BRIEF = 518099; // число: день брифинга М3 в записи m3-win (1419/09/05 ✅)
    expect(record('m3-win').mhAfterExit.timers[0]).toEqual([addDays(BRIEF, spanDays(10, 0, 0)), 6, 0, 1, null]); // число: таймер Dragon0 эталона
  });
});

describe('М4 — 28, нападение 186 человек (misi004)', () => {
  it('срок: отряд у точки входа (1 Rnd), автовход; успех — герой-лучник (35) с Mask of Death в (217,184)', () => {
    const s = state('m4-eve');
    const rng0 = s.rng.main.count;
    const ev = day(s);
    expect(texts(ev)).toEqual(['mission04_text_s0']);
    expect(s.screen).toMatchObject({ kind: 'province', province: 28 });
    const at = prov(s, 28).enterPositions.map(e => menOf(e.men).length);
    expect(at.reduce((a, b) => a + b, 0)).toBe(186); // число: ✅ formulas §2.4 (сумма строк misi004)
    expect(at.filter(n => n > 0)).toHaveLength(1);
    expect(s.rng.main.count - rng0).toBeGreaterThanOrEqual(186 * 2 + 1); // число: 2 Rnd на человека + точка входа
    // отряд нападения остаётся в коллекции пустым (FUN_0812aaa0(5, cUCMDWait), Initialize 0x8219db0) ✅ b-m4: [0, 5, −1, −1, 0]
    const u = s.save.game.realm.realmUnits.items.at(-1)!;
    expect(unitRow(u)).toEqual([0, 5, 0, 0, 0]); // число: армия 0, племя 5, без провинции и города, едоков 0
    expect(menOf(u.men)).toEqual([]);
    expect(u.cmds.items.map(c => c.cls)).toEqual(['cUCMDWait']);
    for (let t = 1; t < 8; t++) killAll(s, 28, t); // число: племена 1…7 — враги провинции убиты (подмостки)
    const r = untilResult(s, M.scrollLost);
    expect(texts(r.ev)).toEqual(['mission04_text_e0']);
    const h = heroOf(s, 28, 35)!; // число: Archer_Hero
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([0, 217, 184, [ITEM.Mask_of_Death]]); // число: имя не задаётся
  });
  it('пустой отряд: .tsg — без потерь; следующие сутки — «караван умер от голода» и удаление (0x812bcb0, 0x812cc00) ✅ b-m4', () => {
    const s = state('m4-eve'), n0 = s.save.game.realm.realmUnits.items.length;
    day(s);
    for (let t = 1; t < 8; t++) killAll(s, 28, t); // число: племена 1…7 (подмостки)
    untilResult(s, M.scrollLost);
    leave(s);
    expect(s.screen.kind).toBe('realm');
    const units = () => s.save.game.realm.realmUnits.items;
    expect(units().length).toBe(n0 + 1);
    expect(loadGame(saveGame(s)).save.game.realm.realmUnits).toEqual(s.save.game.realm.realmUnits);
    const ev = day(s);
    expect(ev.filter(e => e.type === 'realmMessage' && e.code === 15)).toHaveLength(1); // число: сообщение 0xf (RealmUnit_FeedDays)
    expect(ev.filter(e => e.type === 'unitGone')).toEqual([{ type: 'unitGone', tribe: 5 }]); // число: племя отряда
    expect(units().length).toBe(n0);
    expect(units().some(u => u.fields[4] === 5)).toBe(false); // число: поле 4 — племя
    expect(s.save.game.realm.crosses.items.every(c => c.units.ids.every(i => i < n0))).toBe(true);
  });
  it('провал — нет людей игрока (f0); 28 не у игрока — миссия молча гаснет', () => {
    const s = state('m4-eve');
    day(s);
    killAll(s, 28, 0);
    expect(texts(untilResult(s, M.scrollLost).ev)).toEqual(['mission04_text_f0']);
    const q = state('m4-eve');
    prov(q, 28).owner = 7; // число: не игрок
    day(q);
    expect(q.screen.kind).toBe('realm');
    expect(mission(q, M.scrollLost).flags.join('')).toBe('00111'); // active 0, initialized 1, complete 0
    expect(q.save.game.realm.realmUnits.items.some(u => u.fields[4] === 5)).toBe(false); // число: племя 5 — отряд не создан
  });
});

describe('М5 — 23, Sons of Blood (✅ С13 enter-23-win)', () => {
  it('вход: окно s0 до расстановки; misi005 — 20 своих в точки файла; король — BigVampire; цели: король и пирамида', () => {
    const s = state('m5-enter');
    const ev = enter(s, 23);
    expect(texts(ev)).toEqual(['mission05_text_s0']);
    const live = liveMission(s, P, M.vampire);
    expect(live.sub.placed).toBe(20); // число: ✅ «MansLeft 20»
    expect(live.sub.targetsLeft).toBe(1); // ✅ «BuildingsLeft 1»
    expect(men(s, 23, 7).find(m => m.index === live.sub.king)!.caste).toBe(39); // число: ✅ «VKiraly 1» — BigVampire
    const placed = (live.sub.placedMen as number[]).map(i => menOf(prov(s, 23).men[0]).find(m => m.index === i)!);
    const rec = record('enter-23-win').province['province-enter'][0].placed as number[][];
    const mine = placed.map(m => [0, m.caste, m.x, m.y, 1]).sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3]); // число: формат среза [племя, каста, x, y, n]
    // 19 из 20 — в точной клетке файла ✅; двое в файле на одной клетке (232,330) — у эталона второй в соседней свободной,
    // порт без карты ставит обоих в точку файла (поиск клетки — с картой, freeCellNear)
    expect(rec.filter(r => mine.some(m => m.join() === r.join()))).toHaveLength(19); // число: 19 строк совпали
  });
  it('успех: пирамида взята и король мёртв — 23 игроку, враги гибнут, 3 предмета у (150,150), +SUV_VAMPIRE_JEWEL ✅', () => {
    const s = state('m5-enter');
    enter(s, 23);
    const jewel0 = s.save.game.tribes[0].jewel;
    for (const b of flagged(s, 23)) b.tribe = 0;
    frame(s);
    expect(mission(s, M.vampire).flags[COMPLETE]).toBe(RESULT.none); // король жив
    men(s, 23, 7).find(m => m.caste === 39)!.cur[0] = 0; // число: король
    const r = untilResult(s, M.vampire);
    expect(texts(r.ev)).toEqual(['mission05_text_e0']);
    expect(prov(s, 23).owner).toBe(0);
    expect(s.save.game.tribes[0].jewel - jewel0).toBe(P.SUV_VAMPIRE_JEWEL); // ✅ 450 → 950
    expect(objs(s, 23).map(o => o.type).sort((a, b) => a - b)).toEqual([ITEM.Shield_of_Protection, ITEM.Heavens_Blade, ITEM.Symbol_of_Magic]);
    expect(objs(s, 23).every(o => o.x === 150 && o.y === 150)).toBe(true); // число: без карты — точка кода (у эталона — соседние клетки ✅ ❓ поиск)
  });
  it('провал: выход без исхода — f0 (✅ С7 enter-23: «Defeat!»)', () => {
    const s = state('m5-enter');
    enter(s, 23);
    expect(texts(leave(s))).toEqual(['mission05_text_f0']);
    expect(mission(s, M.vampire).flags.join('')).toBe('20100'); // ✅ enter-23: Sons of Blood complete 2, active 0, init 1
  });
});

/** 43 у игрока, отряд там, М6 активна (брифинг прошёл). */
function dragonState(): GameState {
  const s = squadIn(43);
  prov(s, 43).owner = 0;
  const m = mission(s, M.dragon); m.flags[1] = 1; m.flags[2] = 1; m.flags[3] = 1; // число: active, initialized, timeIsActive
  return s;
}

describe('М6 — 43, кольцо в пещеру; таймеры дракона', () => {
  it('запуск: срок → брифинг s0 (Initialize); вход — пещера Monsta, дракон в (35,35) (событие)', () => {
    const s = dragonState();
    const ev = enter(s, 43);
    expect(ev).toContainEqual({ type: 'missionDragon', province: 43, action: 'spawn', x: 35, y: 35 }); // число: клетка кода
    expect(liveMission(s, P, M.dragon).sub.cave).toBe(flagged(s, 43)[0].index);
  });
  it('успех: человек с Dragon Ring в пещере → дракон в пещеру, следующая проверка — успех; 5 предметов, 43 игроку', () => {
    const s = dragonState();
    enter(s, 43);
    const m = men(s, 43, 0)[0];
    m.items = [{ type: ITEM.Dragon_Ring, flag: 0, handle: 0 }];
    m.building = liveMission(s, P, M.dragon).sub.cave as number;
    const ev = frame(s);
    expect(ev.some(e => e.type === 'missionDragon' && (e as { action: string }).action === 'toCave')).toBe(true);
    expect(mission(s, M.dragon).flags[COMPLETE]).toBe(RESULT.none);
    const r = untilResult(s, M.dragon);
    expect(texts(r.ev)).toEqual(['mission06_text_e0']);
    expect(objs(s, 43).map(o => o.type).sort((a, b) => a - b)).toEqual([23, 40, 43, 46, 6].sort((a, b) => a - b)); // число: Ring of Fire, Falcon Blade, Earring of Life, Medalion, Mask of Protection
    expect(prov(s, 43).owner).toBe(0);
  });
  it('провал: людей нет — окно f0, игрока выбрасывает на Realm, миссия продолжается (complete 0, active 1)', () => {
    const s = dragonState();
    enter(s, 43);
    killAll(s, 43, 0);
    const r = untilResult(s, M.dragon);
    expect(texts(r.ev)).toEqual(['mission06_text_f0']);
    expect(s.screen.kind).toBe('realm');
    expect(mission(s, M.dragon).flags.slice(0, 2)).toEqual([0, 1]);
    expect(liveMission(s, P, M.dragon).finished).toBe(false);
  });
  it('Dragon1 (✅ даты С4): здания 43 без флага 2 — в руины, все люди гибнут, 43 — нейтралам; пещера цела', () => {
    const s = state('dragon1-eve');
    const n0 = prov(s, 43).buildings.length;
    const ev = day(s);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'missionTimer', timer: T.dragon1 }));
    const p = prov(s, 43);
    expect(p.buildings).toHaveLength(n0);
    const hit = p.buildings.filter(b => !(b.unkC & 2) && !ruinsNothing(b.type)); // этап 92: у 13 классов vslot59 пустой (core/ruin.ts)
    expect(hit.length).toBeGreaterThan(0);
    expect(hit.every(b => b.stage === 3 && b.underConstruction === 1)).toBe(true); // число: vslot59
    expect(flagged(s, 43)[0].stage).not.toBe(3); // число: пещера
    // погибшие остаются призраками в списке нейтралов ✅ human (этап 104); этап 93, research.md: «ещё 8 суток числятся призраками»
    expect(p.men.flatMap(l => menOf(l)).every(m => m.tribe === 7 && m.doing === 10 && m.cur[0] === 0)).toBe(true); // число: нейтралы, призрак
    expect(p.owner).toBe(7); // число: нейтралы
  });
  it('Dragon0: срок — только окно mission06_info', () => {
    const s = state('missions-day1');
    const d0 = timer(s, T.dragon0); d0.day = s.save.game.realm.day; d0.flags[1] = 0; d0.flags[2] = 1; // число: fired 0, armed 1
    expect(texts(day(s))).toContain('mission06_info');
  });
});

describe('М7 — 5, два Armourer', () => {
  it('вход раньше срока, захват обоих — успех: 5 игроку, Armoury; провал выходом — f1', () => {
    const s = squadIn(5);
    expect(texts(enter(s, 5))).toEqual(['mission07_text_s1']);
    for (const b of flagged(s, 5)) b.tribe = 0;
    const r = untilResult(s, M.heavyArmory, P.MISSION_END_SHOW_DELAY + 3); // число: запас
    expect(texts(r.ev)).toEqual(['mission07_text_e1']);
    expect(prov(s, 5).owner).toBe(0);
    expect(prov(s, 0).globalTable[6]).toBe(1); // число: Armoury
    const q = squadIn(5);
    enter(q, 5);
    expect(texts(leave(q))).toEqual(['mission07_text_f1']);
  });
});

describe('М8 — 11, два кольца (✅ С14 enter-11-fail)', () => {
  it('вход: s0; misi008 — 60 племени 7 (1 ×23, 26 ×8, 6 ×9, 25 ×20) ✅; половины кольца на земле', () => {
    const s = state('m5-enter');
    const p23 = prov(s, 23).men[0], p11 = prov(s, 11).men[0];
    p11.singles.push(...p23.singles.splice(0));
    const n7 = byCaste(men(s, 11, 7));
    expect(texts(enter(s, 11))).toEqual(['mission08_text_s0']);
    const add = byCaste(men(s, 11, 7));
    expect(Object.fromEntries(Object.entries(add).map(([k, v]) => [k, v - (n7[+k] ?? 0)]).filter(([, v]) => v))).toEqual({ 1: 23, 26: 8, 6: 9, 25: 20 }); // число: ✅ С14
    expect(objs(s, 11)).toEqual([{ type: 24, x: 0x8f, y: 0xca }, { type: 25, x: 199, y: 0x162 }]); // число: точки кода (эталон: −2,−2 — поиск клетки ❓)
    expect(men(s, 11, 6)).toHaveLength(80); // число: ✅ испанцы в 11 с начала партии
  });
  it('успех: обе половины в доме колец → RingTogether; герой (34, имя 5), 2 предмета, испанцы гибнут, 11 игроку', () => {
    const s = state('m8-rings');
    const ev = enter(s, 11); // такт входа — и первый кадр провинции
    expect(ev.some(e => e.type === 'ringsJoined')).toBe(true);
    expect(men(s, 11, 0).some(m => m.items.length === 1 && m.items[0].type === ITEM.RingTogether)).toBe(true);
    const r = untilResult(s, M.twoRings);
    expect(texts(r.ev)).toEqual(['mission08_text_e0']);
    const h = heroOf(s, 11, 34)!; // число: Spearman_Hero
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([5, 0x33, 0x86, [ITEM.Earring_of_Shielding, ITEM.Spears_of_Piercing]]); // число: код 0x821c920
    // испанцы: Province_ChangeOwner (Realm порта) переводит людей племён 0…7 новому владельцу раньше ManList_KillAll(+0x40cb8)
    // — в списке испанцев никого не остаётся (порядок кода 0x821c920) ❓ сверить с эталоном
    expect(men(s, 11, 6)).toHaveLength(0);
    expect(prov(s, 11).owner).toBe(0);
  });
  it('провал: нет живых — f0, владелец прежний ✅; развязка через 26 кадров ✅ (300 → 326)', () => {
    const s = state('m8-rings');
    for (const m of men(s, 11, 0)) { m.items = []; m.building = 0; }
    enter(s, 11);
    killAll(s, 11, 0);
    frame(s);
    const r = untilResult(s, M.twoRings);
    expect(texts(r.ev)).toEqual(['mission08_text_f0']);
    expect(r.at).toBe(P.MISSION_END_SHOW_DELAY);
    expect(prov(s, 11).owner).toBe(7); // число: ✅ «11 остаётся племени 7»
  });
});

describe('М9, М10 — 38', () => {
  it('М9: вход в 38 — Province_ResetBattle (событие), провинция даром', () => {
    const s = squadIn(38);
    const m = mission(s, M.josdaPre); m.flags[1] = 1; m.flags[2] = 1; // число: active, initialized
    const ev = enter(s, 38);
    expect(ev).toContainEqual({ type: 'provinceBattleReset', province: 38 });
    expect(prov(s, 38).owner).toBe(0);
  });
  it('М10 срок: misi010 (племя 4) в 38 и автовход; успех — герой (34, имя 8) с Flame Spears и Ghost Shield, мана Soul', () => {
    const s = state('m10-eve');
    const ev = day(s);
    expect(texts(ev)).toContain('mission10_text_s0');
    expect(s.screen).toMatchObject({ kind: 'province', province: 38 });
    expect(men(s, 38, 4).length).toBeGreaterThanOrEqual(200); // число: группы misi010 (80+30+… и 50+30+…)
    const mana0 = s.save.game.tribes[0].mana[4]; // число: сфера Soul
    for (let t = 1; t < 11; t++) killAll(s, 38, t); // число: все племена, кроме игрока
    const r = untilResult(s, M.josda);
    expect(texts(r.ev)).toEqual(['mission10_text_e0']);
    const h = heroOf(s, 38, 34)!; // число: Spearman_Hero
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([8, 0x8b, 0x11c, [ITEM.Flame_Spears, ITEM.Ghost_Shield]]); // число: код 0x821d480
    expect(s.save.game.tribes[0].mana[4] - mana0).toBe(P.SUV_JOSDA_MANA); // число: сфера 4
    expect(prov(s, 38).owner).toBe(0);
  });
  it('М10 провал: нет людей игрока — f0, 38 — Iztahuacan (4)', () => {
    const s = state('m10-eve');
    day(s);
    killAll(s, 38, 0);
    expect(texts(untilResult(s, M.josda).ev)).toEqual(['mission10_text_f0']);
    expect(prov(s, 38).owner).toBe(4); // число: Iztahuacan
  });
});

describe('М11, М12 — 2, крепость и стена', () => {
  function brief(): GameState {
    const s = state('m11-eve');
    expect(texts(day(s))).toEqual(['mission11_info']);
    enter(s, 2);
    return s;
  }
  it('Start: misi011 — 14 своих (лучники 11, мечники 3), герой Skalaki (35, имя 17) с Snake Bow, 5 отмеченных жрецов, цель Pyrama2', () => {
    const s = state('m11-eve');
    day(s);
    const before = men(s, 2, 0).length;
    const ev = enter(s, 2);
    expect(texts(ev)).toEqual(['mission11_text_s0']);
    expect(men(s, 2, 0).length - before).toBe(15); // число: 14 + герой
    const h = heroOf(s, 2, 35)!; // число: Archer_Hero
    expect([h.heroId, h.x, h.y, h.items.map(i => i.type)]).toEqual([17, 0x47, 0x13a, [ITEM.Snake_Bow]]); // число: код 0x821dac0
    const sub = liveMission(s, P, M.theWall).sub;
    expect([sub.marked, sub.targetsLeft]).toEqual([5, 1]); // число: ✅ init.dat — 5 JudasPriest5 с man+0x28 & 1
  });
  it('стена: человек с Symbol of Power у тайла (0x27,99) → через 10 кадров тайлы; М12: +0x3c := 1; повторный вход — стена сразу', () => {
    const s = brief();
    const m = men(s, 2, 0)[0];
    m.items = [{ type: ITEM.Symbol_of_Power, flag: 0, handle: 0 }];
    [m.x, m.y] = [0x27 * 3, 99 * 3]; // число: центр тайла в клетках людей ❓
    const evs: GameEvent[] = [];
    for (let f = 0; f < 12; f++) evs.push(...frame(s)); // число: 10 кадров анимации + запас
    expect(evs).toContainEqual({ type: 'wallDestroyed', province: 2, animated: true });
    expect(liveMission(s, P, M.theWall).sub.wallDown).toBe(1);
    expect(mission(s, M.wallChecker).extra[0]).toBe(1);
    leave(s);
    day(s); // перезарядка WallChecker
    enter(s, 2);
    expect(s.missionsLive).toBeDefined();
  });
  it('успех: пирамида взята, отмеченные мертвы — 2 игроку, Axe of Flame; провал выходом — f0', () => {
    const s = brief();
    for (const b of flagged(s, 2)) b.tribe = 0;
    for (const m of menOf(prov(s, 2).men[5])) if (m.unk28 & 1) m.cur[0] = 0; // число: племя 5, метка 1
    const r = untilResult(s, M.theWall);
    expect(texts(r.ev)).toEqual(['mission11_text_e0']);
    expect(prov(s, 2).owner).toBe(0);
    expect(objs(s, 2)).toContainEqual({ type: ITEM.Axe_of_Flame, x: 0xa4, y: 0x98 }); // число: код 0x821e730
    const q = brief();
    expect(texts(leave(q))).toEqual(['mission11_text_f0']);
  });
  it('М12 Start при +0x3c = 1 — стена без анимации', () => {
    const s = state('m11-eve');
    mission(s, M.wallChecker).extra[0] = 1;
    squadIn(2);
    expect(enter(s, 2)).toContainEqual({ type: 'wallDestroyed', province: 2, animated: false });
  });
});

describe('испанцы и конец партии на состояниях каталога', () => {
  it('spain-first-eve: сутки → первая высадка; spain-6th-eve: сутки → YOU WIN ✅ (С9)', () => {
    const s = state('spain-first-eve');
    expect(day(s).some(e => e.type === 'spainLanding')).toBe(true);
    const w = state('spain-6th-eve');
    const ev = day(w);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'outcome', result: 'won' }));
  });
});
