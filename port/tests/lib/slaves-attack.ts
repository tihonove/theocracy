// Этап 73 (замечание 44 — рабы при нападении на провинцию): сверка порта с записями эталона (stages/73-slaves-attack/src/
// oracle73.py; выжимка — tests/data/slaves-attack-73.json, пишет stages/73-slaves-attack/src/digest73.py).
//
// Сцена порта собирается так: то же стартовое состояние, что у эталона (новая партия → 25, стройка и «+» ×8 — как у эталона ✅
// этап 39; или та же .tsg), затем на кадре старта сверки (кадр до тревоги) отслеживаемые рабы получают поля записи эталона
// (клетка, здание, место работы, команда носильщика +0x210…+0x21c, картинка груза, куда идёт) и в провинцию ставятся чужие с
// записи (консоль эталона `man …`) — дальше кадры идут сами, и каждый кадр поля рабов сравниваются с записью.
import { readFileSync } from 'node:fs';
import {
  addToSlots, BUILDING_TYPES, CASTES, menOf, PROVINCE_FRAME_US, removeFromSlots, stepInPlace,
  type GameState, type Man, type Province, type World,
} from '../../src/core/index.ts';
import { createMan } from '../../src/economy/index.ts';
import { provLive } from '../../src/combat/index.ts';
import { mapWindow, placeCellUnder, screenFromState } from '../../src/view/province/index.ts';
import { ctxOf, selap, start } from './economy.ts';
import { playMods, playWorld } from '../playthrough/lib/play.ts';

export const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
export const SLAVE = 25; // число: каста раба (CASTES)
const PLAYER = 0; // число: племя игрока
const SITE_SCREEN = { x: 240, y: 470 }; // число: точка постановки стройки эталона (как b39-carrier, school.txt этапа 37)
const SCHOOL_W = 3, SCHOOL_H = 2; // число: след School1 — 3×2 (footprints.gen: 3 столбца, 2 строки) ❓ сверяется ниже по построенной
const NO_POS = 0xffff; // число: «нет места»

/** Поля раба записи (digest73.py SK). */
export type SlaveRow = [b: number, w: number, mode: number, st: number, doing: number, sh: number, tg: number, r1: number, r2: number,
  sg: number, x: number, y: number, hp: number, db: number];
export const SK = ['b', 'w', 'mode', 'st', 'do', 'sh', 'tg', 'r1', 'r2', 'sg', 'x', 'y', 'hp', 'db'] as const;
export interface OScene {
  dir: string; start: number; last: number; flagOn: number | null; flagOff: number | null; battleEnd: number | null;
  tracked: number[]; slave0: Record<string, SlaveRow>;
  /** [кадр, hostilesPresent, battleSituation, живых чужих, изменения рабов {номер: строка | null}, изменения построек] */
  frames: [number, number, number, number, Record<string, SlaveRow | null>, Record<string, [number, number]>][];
  events: { tag: string; frame: number; cmd?: string }[];
  free: { n: number; moved: number[]; inBuilding: number[]; dead: number[] };
  /** чужие: {номер: [кадр появления, племя, каста, x, y, hp, здание, doing]} */
  foes: Record<string, [number, number, number, number, number, number, number, number]>;
  nFoes: number; blds0: Record<string, [number, number]>;
}
export const REC = JSON.parse(readFileSync(new URL('../data/slaves-attack-73.json', import.meta.url), 'utf8')) as {
  slaveKeys: string[]; scenes: Record<string, OScene>;
};

/** Строки эталона по кадрам: полное состояние отслеживаемых рабов на каждом кадре (из «изменений»). */
export function oracleRows(sc: OScene): Map<number, { hp: number; bs: number; alive: number; men: Map<number, SlaveRow | null>; blds: Map<number, [number, number]> }> {
  const cur = new Map<number, SlaveRow | null>(sc.tracked.map(i => [i, sc.slave0[i]]));
  const bl = new Map<number, [number, number]>(Object.entries(sc.blds0).map(([i, v]) => [+i, v]));
  const out = new Map<number, { hp: number; bs: number; alive: number; men: Map<number, SlaveRow | null>; blds: Map<number, [number, number]> }>();
  for (const [f, hp, bs, alive, ch, bch] of sc.frames) {
    for (const [i, v] of Object.entries(ch)) cur.set(+i, v);
    for (const [i, v] of Object.entries(bch)) bl.set(+i, v);
    out.set(f, { hp, bs, alive, men: new Map(cur), blds: new Map(bl) });
  }
  return out;
}

export interface PortSim { s: GameState; world: World; mods: ReturnType<typeof playMods> }
export const prov = (p: PortSim): Province => p.s.save.game.realm.provinces.items[HOME];
export const portMen = (p: PortSim): Map<number, Man> => {
  const out = new Map<number, Man>();
  for (const l of prov(p).men) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
};
export function frame(p: PortSim): void {
  stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US }, p.mods, selap(), p.world);
}
export const hostiles = (p: PortSim): boolean => !!provLive(prov(p)).battle?.hostiles;
export const situation = (p: PortSim): boolean => !!provLive(prov(p)).battle?.situation;

/** Новая партия → вход в 25 → School1 под точкой эталона (240, 470) → назначить 8 рабов (как «+» ×8 эталона ✅ этап 39). */
export async function newGameSite(): Promise<{ p: PortSim; site: number }> {
  const s = start();
  const world = await playWorld(s, [HOME]);
  const p: PortSim = { s, world, mods: playMods() };
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, p.mods, selap(), world);
  const sc = screenFromState(s, HOME), at = placeCellUnder(SITE_SCREEN, sc.view, mapWindow(sc.panel), SCHOOL_W, SCHOOL_H);
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'build', tribe: PLAYER, province: HOME, building: BUILDING_TYPES.indexOf('School1'), x: at.x, y: at.y }] }, p.mods, selap(), world);
  const site = prov(p).buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!.index;
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'assignWorkers', tribe: PLAYER, province: HOME, building: site, caste: SLAVE, count: 8 }] }, p.mods, selap(), world); // число: «+» ×8
  frame(p);
  return { p, site };
}

/** Сохранение (.tsg) → вход в 25. */
export async function fromSave(s: GameState): Promise<PortSim> {
  const world = await playWorld(s, [HOME]);
  const p: PortSim = { s, world, mods: playMods() };
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, p.mods, selap(), world);
  frame(p);
  return p;
}

const bldOf = (p: PortSim, i: number) => prov(p).buildings.find(b => b.index === i) ?? null;

/** Раб получает поля строки эталона (клетка, здание, место работы, команда, картинка, куда идёт). */
export function syncSlave(p: PortSim, m: Man, o: SlaveRow): void {
  const [b, w, mode, , doing, sh, tg, r1, r2, sg, x, y] = o;
  if (m.workBuilding !== w) {
    const ob = bldOf(p, m.workBuilding ?? 0), nb = bldOf(p, w);
    if (ob && ob.assignedMen[SLAVE] > 0) ob.assignedMen[SLAVE]--;
    if (nb) nb.assignedMen[SLAVE]++;
    m.workBuilding = w;
  }
  if (m.building !== b) {
    const ob = bldOf(p, m.building), nb = bldOf(p, b);
    if (ob && removeFromSlots(ob, m.index) && ob.menInside > 0) ob.menInside--;
    if (nb) { addToSlots(nb, m.index); nb.menInside++; }
    m.building = b;
  }
  m.x = x; m.y = y; m.unkB1 = sh; m.doing = doing;
  m.work = {
    cmd: tg ? { target: tg, res1: r1, res2: r2, stage: sg } : null,
    goal: mode === 1 && !b ? { building: o[13] || w } : null, // число: mode 1 — «в здание» (цель +0x174)
    stepAcc: 0, frame: 0, speed: 0, leave: false,
  };
}

/** Чужие записи (консоль `man`): каста, племя, клетка; номер — как у эталона, если свободен. */
/** Кадр, перед которым чужой должен быть у порта: впервые виден в кадре F. Флаг эталона в F уже 1 — консоль создала его до
 *  шага 4 кадра F (перед F), иначе — после (перед F + 1). */
const spawnBefore = (sc: OScene, f: number): number => (sc.frames.find(r => r[0] === f)?.[1] ? f : f + 1);

export function spawnFoes(p: PortSim, sc: OScene, upTo: number): Man[] {
  const pv = prov(p), have = portMen(p), out: Man[] = [];
  for (const [id, [f, tribe, caste, x, y]] of Object.entries(sc.foes)) {
    if (spawnBefore(sc, f) > upTo + 1 || have.has(+id) || caste === 5) continue; // число: каста 5 — предмет на земле
    const m = createMan(p.s, pv, caste, tribe, 3, ctxOf(p.s, selap())); // число: причина 3 — стоит на карте
    m.index = +id; m.x = x; m.y = y;
    out.push(m);
  }
  return out;
}

/** Поля раба порта в порядке SK. mode/st — у идущего по экономике: mode 1 (в здание), иначе 6 (простой). */
export function portRow(m: Man): SlaveRow {
  const w = m.work, goal = w?.goal && 'building' in w.goal ? w.goal.building : 0;
  const mode = m.building ? 1 : goal ? 1 : (m.combat?.rt.mode ?? 6); // число: 1 — в здание, 6 — простой
  return [m.building, m.workBuilding ?? 0, mode, m.combat?.rt.status ?? 0, m.doing, m.unkB1, w?.cmd?.target ?? 0, w?.cmd?.res1 ?? 7,
    w?.cmd?.res2 ?? 7, w?.cmd?.stage ?? 0, m.x === NO_POS ? -1 : m.x, m.y === NO_POS ? -1 : m.y, m.cur[0], goal];
}

/** Класс раба: в здании / носит (команда есть) / идёт к месту работы / стоит. */
export type Cls = 'in' | 'carry' | 'home' | 'idle' | 'dead';
export function cls(r: SlaveRow | null): Cls {
  if (!r || r[12] <= 0) return 'dead';
  if (r[0]) return 'in';
  if (r[6]) return 'carry';
  if (r[2] === 1 && r[13] && r[13] === r[1]) return 'home'; // число: mode 1 — «в здание»
  return 'idle';
}

export interface Cmp {
  frames: number; slaveFrames: number;
  /** совпало по кадрам: класс, здание (b), команда (цель +0x210), картинка груза */
  cls: number; b: number; tg: number; sh: number;
  /** клетка: средняя и наибольшая разница (людских клеток, max(|dx|, |dy|)) */
  posMean: number; posMax: number;
  flag: number; firstBad: { f: number; man: number; port: Cls; oracle: Cls } | null;
  /** по рабам: [номер, класс эталона в конце, класс порта в конце] */
  end: [number, Cls, Cls][];
  carriersOut: { port: number; oracle: number };
  /** по кадрам: [кадр, флаг порта, флаг эталона, классы порта, классы эталона] (буквы i/c/h/s/d по рабам `tracked`) */
  timeline: [number, number, number, string, string][];
}
const LETTER: Record<Cls, string> = { in: 'i', carry: 'c', home: 'h', idle: 's', dead: 'd' };

/** Кадры порта со старта сверки до `last`, сравнение с записью. `onFrame` — после каждого кадра (команды сцены). */
export function compareScene(p: PortSim, sc: OScene, last = sc.last, onFrame?: (f: number) => void): Cmp {
  const rows = oracleRows(sc);
  const res: Cmp = { frames: 0, slaveFrames: 0, cls: 0, b: 0, tg: 0, sh: 0, posMean: 0, posMax: 0, flag: 0, firstBad: null, end: [],
    carriersOut: { port: 0, oracle: 0 }, timeline: [] };
  let posSum = 0, posN = 0;
  const outP = new Set<number>(), outO = new Set<number>();
  for (let f = sc.start + 1; f <= last; f++) {
    spawnFoes(p, sc, f - 1);
    frame(p);
    onFrame?.(f);
    const o = rows.get(f);
    if (!o) continue;
    res.frames++;
    if (+hostiles(p) === o.hp) res.flag++;
    const men = portMen(p);
    let lp = '', lo = '';
    for (const i of sc.tracked) {
      const m = men.get(i), a = m ? portRow(m) : null, e = o.men.get(i) ?? null;
      res.slaveFrames++;
      const ca = cls(a), ce = cls(e);
      lp += LETTER[ca]; lo += LETTER[ce];
      if (ca === ce) res.cls++;
      else res.firstBad ??= { f, man: i, port: ca, oracle: ce };
      if ((a?.[0] ?? -1) === (e?.[0] ?? -1)) res.b++;
      if ((a?.[6] ?? -1) === (e?.[6] ?? -1)) res.tg++;
      if ((a?.[5] ?? -1) === (e?.[5] ?? -1)) res.sh++;
      if (ca === 'carry' && o.hp) outP.add(i);
      if (ce === 'carry' && o.hp) outO.add(i);
      if (a && e && !a[0] && !e[0]) {
        const d = Math.max(Math.abs(a[10] - e[10]), Math.abs(a[11] - e[11]));
        posSum += d; posN++; res.posMax = Math.max(res.posMax, d);
      }
    }
    res.timeline.push([f, +hostiles(p), o.hp, lp, lo]);
  }
  const men = portMen(p), lastO = rows.get(Math.max(...[...rows.keys()].filter(f => f <= last)));
  res.end = sc.tracked.map(i => [i, cls(lastO?.men.get(i) ?? null), cls(men.get(i) ? portRow(men.get(i)!) : null)]);
  res.posMean = posN ? Math.round((posSum / posN) * 100) / 100 : 0; // число: два знака
  res.carriersOut = { port: outP.size, oracle: outO.size };
  return res;
}

/** Сцена A1/V1/V2: новая партия, стройка, 8 носильщиков; на кадре старта — поля рабов эталона и чужие. */
export async function sceneNewGame(sc: OScene): Promise<PortSim> {
  const { p } = await newGameSite();
  syncAt(p, sc);
  return p;
}
/** Поля отслеживаемых рабов и чужие на кадре старта; счётчик кадров провинции — как у эталона (ворота логики). */
export function syncAt(p: PortSim, sc: OScene): void {
  const men = portMen(p);
  for (const i of sc.tracked) {
    const m = men.get(i);
    if (!m) throw new Error(`сцена ${sc.dir}: раба ${i} нет у порта`);
    syncSlave(p, m, sc.slave0[i]);
  }
  spawnFoes(p, sc, sc.start);
  if (p.s.screen.kind === 'province') p.s.screen.frames = sc.start;
}

export const casteName = (c: number): string => CASTES[c] ?? String(c);
