// Общее для тестов движения (этап 8, кусок Г): поле без построек и людей в провинции новой партии, карта своя
// (ProvinceTerrain собирается кодом: тип 2 — трава, препятствия — 0 или 0x40), люди по cMan::cMan (createMan экономики),
// кадры провинции — такт ядра с настоящим модулем боя (stepInPlace).
import {
  CASTES, resolveModules, stepInPlace, PROVINCE_FRAME_US,
  type Command, type GameEvent, type GameState, type Man, type ModuleSet, type Params, type ProvinceTerrain, type World,
} from '../../src/core/index.ts';
import { createMan } from '../../src/economy/index.ts';
import { originalCombat } from '../../src/combat/index.ts';
import { originalEconomy } from '../../src/economy/index.ts';
import { ctxOf, hallIndex, selap, start } from './economy.ts';

export const GRASS = 2, ROCK = 0, FOREST = 3, BLD = 0x42; // число: байты клеток карты (тип 2 трава, 0 непроходимо, 3 лес, 0x40|2 постройка)

export interface Field { s: GameState; province: number; t: ProvinceTerrain; world: World; params: Params; mods: ModuleSet; events: GameEvent[] }

/** Поле W×H клеток карты в провинции игрока новой партии: людей и построек нет, экран — эта провинция. */
export function field(W = 40, H = 40, params: Params = selap()): Field {
  const s = start();
  const province = hallIndex(s);
  const p = s.save.game.realm.provinces.items[province];
  for (const l of p.men) { l.groups = []; l.singles = []; }
  p.buildings = [];
  const size = H * W + (H >> 1) + 1;
  const t: ProvinceTerrain = { w: W, h: H, flags: new Uint8Array(size).fill(GRASS), tiles: new Uint16Array(size) };
  s.screen = { kind: 'province', province, accUs: 0, frames: 1 }; // число: кадр входа уже прошёл (живое состояние — с кадра 1)
  const mods = resolveModules({ combat: 'original' }, { combat: { original: originalCombat } });
  return { s, province, t, world: { terrain: i => (i === province ? t : null) }, params, mods, events: [] };
}

/** То же с экономикой (люди-работники идут через шов stepToward). */
export function withEconomy(f: Field): Field {
  f.mods = resolveModules({ combat: 'original', economy: 'original' }, { combat: { original: originalCombat }, economy: { original: originalEconomy } });
  return f;
}

/** Клетка карты (X, Y) := байт. */
export function setCell(f: Field, X: number, Y: number, b: number): void { f.t.flags[Y * f.t.w + X + (Y >> 1)] = b; }

/** Человек касты `name` в клетке людей (x, y). */
export function put(f: Field, name: string, x: number, y: number, tribe = 0, dir = 2): Man { // число: направление 2 — вправо
  const c = CASTES.indexOf(name);
  if (c < 0) throw new Error(`нет касты ${name}`);
  const m = createMan(f.s, f.s.save.game.realm.provinces.items[f.province], c, tribe, 3, ctxOf(f.s, f.params)); // число: причина 3 — стоит
  m.x = x; m.y = y; m.dir = dir;
  return m;
}

/** Кадр провинции (такт ядра 83 333 мкс) с командами. */
export function frame(f: Field, commands: Command[] = []): void {
  f.events.push(...stepInPlace(f.s, { dtUs: PROVINCE_FRAME_US, commands }, f.mods, f.params, f.world));
}

/** Приказ «идти» и кадры до остановки (Rest без пути) или предела; клетки по кадрам. */
export function walk(f: Field, m: Man, to: { x: number; y: number }, max = 2000): { frames: number; path: [number, number, number][] } {
  const path: [number, number, number][] = [[0, m.x, m.y]];
  frame(f, [{ type: 'manMove', tribe: m.tribe, province: f.province, men: [m.index], x: to.x, y: to.y }]);
  for (let i = 1; i <= max; i++) {
    const last = path[path.length - 1];
    if (last[1] !== m.x || last[2] !== m.y) path.push([i, m.x, m.y]);
    const lv = m.combat!;
    if (lv.rt.mode === 6 && m.doing !== 1 && !lv.mv.userCmd) return { frames: i, path }; // число: mode 6 — Rest, doing 1 — идёт
    frame(f);
  }
  return { frames: -1, path };
}
