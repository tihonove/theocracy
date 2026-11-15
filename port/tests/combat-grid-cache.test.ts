// Кэш сетки людей (этап 20, критерий 8; combat/grid.ts): тип клеток строится один раз на содержимое местности, на кадре —
// только занятость. Здесь — что сетка из кэша побайтно равна построенной заново прежним кодом (до этапа 20: buildGrid на
// каждом кадре, mapByteAt через manToMapCell — образец REF ниже, перенесён без изменений):
//   1) на всех состояниях каталога лаборатории: провинция партии (или открытая), рамка края и без неё; все провинции init;
//   2) на ходу партии (все модули настоящие, PLAY_MODULES) по каждому состоянию каталога: вход в провинцию, стройка, снос,
//      выход, вход снова — на каждом новом кадре сетка сверяется с образцом из той местности, что дал шов в этом кадре;
//   3) инвалидация по каждому событию, меняющему местность (stages/20-fixes/out/fixes-c.md, «События»).
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { homeProvince, loadGame, saveGame, type GameState, type Province, type ProvinceTerrain } from '../src/core/index.ts';
import { buildGrid, gridCacheStats, gridFor, resetGridCache, setGridProbe, type MenGrid } from '../src/combat/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { labWorld } from '../src/lab/world.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { mapFlags, placeError } from '../src/economy/place.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { selap, typeId } from './lib/economy.ts';

// ------------------------------------------------------------------ образец: прежнее построение (до этапа 20)
const REF_MAN_TO_CELL = [
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0],
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0],
];
function refType(t: ProvinceTerrain): { w: number; h: number; type: Uint8Array } {
  const W = t.w, H = t.h, w = W * 3, h = H * 3;
  const type = new Uint8Array(h * w + (h >> 1) + 1);
  const cell = (x: number, y: number) => {
    const [a, b] = REF_MAN_TO_CELL[(x % 3) + (y % 6) * 4];
    return { x: Math.trunc(x / 3) + a, y: Math.trunc(y / 6) * 2 + b };
  };
  const byte = (x: number, y: number) => {
    const c = cell(x, y);
    const ok = c.x >= 0 && c.y >= 0 && c.x < W + (c.y & 1) && c.y < H;
    return ok ? t.flags[c.y * W + c.x + (c.y >> 1)] : 0;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const border = y < 2 || y >= h - 2 || x < 2 || x >= w - 2;
    type[y * w + x + (y >> 1)] = border ? 0xe : byte(x, y);
  }
  return { w, h, type };
}
/** Первое отличие сетки от образца (или null). */
function diff(g: MenGrid, t: ProvinceTerrain): string | null {
  const r = refType(t);
  if (g.W !== t.w || g.H !== t.h || g.w !== r.w || g.h !== r.h) return `размер ${g.W}×${g.H}/${g.w}×${g.h} ≠ ${t.w}×${t.h}/${r.w}×${r.h}`;
  if (g.map !== t.flags) return 'map — не байты шва этого кадра';
  if (g.type.length !== r.type.length) return `длина ${g.type.length} ≠ ${r.type.length}`;
  for (let i = 0; i < r.type.length; i++) if (g.type[i] !== r.type[i]) return `клетка ${i}: ${g.type[i]} ≠ ${r.type[i]}`;
  if (g.used.length === 0 && g.occ.some(v => v !== 0)) return 'занятость не с нуля';
  return null;
}

// ------------------------------------------------------------------ каталог
const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs());
const items = (s: GameState) => s.save.game.realm.provinces.items;
/** Провинция состояния: открытая, иначе первая провинция игрока, иначе 25 (столица Prophecy). */
function provinceOf(s: GameState): number {
  if (s.screen.kind === 'province') return s.screen.province;
  try { return items(s).indexOf(homeProvince(s.save)); } catch { return 25; } // число: провинция 25 — столица партии Prophecy
}
/** Сетка для состояния на новом ключе кадра (клон — своя запись WeakMap) и местность, которую дал шов. */
function gridOn(s: GameState, i: number, t: ProvinceTerrain): MenGrid {
  const g = gridFor(structuredClone(s), i, () => t);
  expect(g).not.toBeNull();
  return g!;
}

afterEach(() => setGridProbe(null));

describe('кэш сетки людей: побайтно равна построенной заново', () => {
  it('buildGrid (новый код) = образец на всех провинциях init (рамка и без)', async () => {
    const s = await cat.find(e => e.id === 'init')!.load(src);
    const w = labWorld(files, s);
    let n = 0;
    for (let j = 0; j < items(s).length; j++) {
      await w.prepare(j);
      for (const framed of [true, false]) {
        const t = w.terrain(j, framed);
        if (!t) continue;
        expect(diff(buildGrid(t), t), `провинция ${j} framed=${framed}`).toBeNull();
        expect(diff(gridOn(s, j, t), t), `кэш: провинция ${j} framed=${framed}`).toBeNull();
        n++;
      }
    }
    expect(n).toBeGreaterThan(20); // число: провинций с картой × 2 — не пусто
  });

  it.each(cat.map(e => [e.id] as const))('%s: провинция состояния, рамка и без, клон — из кэша', async id => {
    const s = await cat.find(e => e.id === id)!.load(src);
    const w = labWorld(files, s), i = provinceOf(s);
    await w.ready; await w.prepare(i);
    for (const framed of [true, false, true]) {
      const t = w.terrain(i, framed);
      expect(t, `${id}: нет карты провинции ${i}`).not.toBeNull();
      const before = gridCacheStats();
      expect(diff(gridOn(s, i, t!), t!), `${id} framed=${framed}`).toBeNull();
      const after = gridCacheStats();
      expect(after.builds + after.hits).toBe(before.builds + before.hits + 1);
    }
  });
});

// ------------------------------------------------------------------ на ходу партии
const FRAMES = 3; // число: кадров после каждой команды
const seen = { states: 0, inside: 0, built: 0, frames: 0 };

/** Свободное место для хижины в провинции (проверка места экономики), или null. */
function hutPlace(se: Session, i: number): { x: number; y: number } | null {
  const s = se.state, p = items(s)[i], t = se.world.terrain(i, s.edgeFramed ?? true)!;
  const flags = mapFlags(t, p), hut = typeId('Hut');
  for (let y = 10; y < t.h - 10; y += 2) for (let x = 6; x < t.w - 6; x++) // число: отступ от края — не у рамки
    if (!placeError(s, p, { type: hut, x, y, tribe: p.owner }, t, flags, se.params)) return { x, y };
  return null;
}
const run = (se: Session, n = FRAMES) => { for (let k = 0; k < n; k++) se.step(); };
const types = (se: Session, i: number) => refType(se.world.terrain(i, se.state.edgeFramed ?? true)!).type;

describe('кэш сетки людей на ходу партии (все модули настоящие)', () => {
  it.each(cat.map(e => [e.id] as const))('%s: вход, стройка, снос, выход, вход снова — каждый кадр = образец', async id => {
    const se = await openSession(cat, src, parseAddress(`view=table&state=${id}&modules=${PLAY_MODULES}`));
    const bad: string[] = [];
    let frames = 0;
    let last: Uint8Array | null = null; // тип последнего кадра
    setGridProbe((_s, province, g, t) => { frames++; last = g.type; const d = diff(g, t); if (d) bad.push(`кадр ${se.ticks} пр. ${province}: ${d}`); });
    const i = provinceOf(se.state), player = se.state.save.game.playerTribe;
    if (se.state.screen.kind !== 'province') await se.send({ type: 'enterProvince', province: i });
    run(se);
    const p: Province = items(se.state)[i];
    const inside = se.state.screen.kind === 'province';
    if (inside && p.owner === player) {
      const at = hutPlace(se, i);
      expect(at, `${id}: нет места для хижины`).not.toBeNull();
      const t0 = types(se, i), n = p.buildings.length, g0 = last;
      await se.send({ type: 'build', tribe: player, province: i, building: typeId('Hut'), ...at! });
      run(se);
      expect(p.buildings.length, `${id}: хижина поставлена`).toBe(n + 1);
      expect(types(se, i)).not.toEqual(t0); // местность изменилась
      expect(last, `${id}: после стройки — другой тип (построен или взят из кэша по новому содержимому)`).not.toBe(g0);
      await se.send({ type: 'demolish', tribe: player, province: i, building: p.buildings.at(-1)!.index });
      run(se);
      await se.send({ type: 'leaveProvince' });
      run(se);
      await se.send({ type: 'enterProvince', province: i });
      run(se);
      const hutIndex = p.buildings[n]?.index ?? -1;
      expect(items(se.state)[i].buildings.some(b => b.index === hutIndex && b.type === typeId('Hut') && b.x === at!.x && b.y === at!.y),
        `${id}: снесённая хижина убрана при выходе`).toBe(false);
    }
    expect(bad).toEqual([]);
    if (inside) expect(frames).toBeGreaterThan(0);
    seen.states++; seen.frames += frames;
    if (inside) seen.inside++;
    if (inside && p.owner === player) seen.built++;
  });
  it('покрытие: в провинции побывали все состояния, стройка — в своей провинции', () => {
    console.log(`кэш сетки на ходу: ${JSON.stringify(seen)}`);
    expect(seen.inside).toBe(seen.states);
    expect(seen.built).toBeGreaterThan(seen.states / 2);
  });
});

// ------------------------------------------------------------------ инвалидация по событиям
describe('кэш сетки людей: инвалидация по каждому событию, меняющему местность', () => {
  async function home() {
    const s = await cat.find(e => e.id === 'init')!.load(src);
    const w = labWorld(files, s), i = provinceOf(s);
    await w.ready; await w.prepare(i);
    return { s, w, i };
  }
  /** Новый кадр того же состояния: сетка, сверка с образцом, счётчики. */
  function frame(s: GameState, i: number, terrain: (p: number) => ProvinceTerrain | null) {
    s.tick++;
    const b = gridCacheStats();
    let t: ProvinceTerrain | null = null;
    const g = gridFor(s, i, p => (t = terrain(p)))!;
    expect(diff(g, t!)).toBeNull();
    const a = gridCacheStats();
    return { g, built: a.builds - b.builds, hit: a.hits - b.hits, type: g.type };
  }

  it('вход в провинцию: первый кадр строит тип; следующие кадры — из кэша, тот же массив', async () => {
    resetGridCache();
    const { s, w, i } = await home();
    const T = (p: number) => w.terrain(p, true);
    const f1 = frame(s, i, T), f2 = frame(s, i, T), f3 = frame(s, i, T);
    expect([f1.built, f2.built, f3.built]).toEqual([1, 0, 0]);
    expect([f2.hit, f3.hit]).toEqual([1, 1]);
    expect(f2.type).toBe(f1.type);
    expect(f3.g).toBe(f1.g); // та же сетка состояния: занятость обнулена и заполнена заново
  });

  it('стройка (экономика: p.buildings.push) и снос (выход: filter) — тип заново; возврат — из кэша', async () => {
    resetGridCache();
    const { s, w, i } = await home();
    const T = (p: number) => w.terrain(p, true), p = items(s)[i];
    const f0 = frame(s, i, T);
    const t = T(i)!, flags = mapFlags(t, p), hut = typeId('Hut');
    let at: { x: number; y: number } | null = null;
    for (let y = 10; y < t.h - 10 && !at; y += 2) for (let x = 6; x < t.w - 6 && !at; x++) // число: отступ от края
      if (!placeError(s, p, { type: hut, x, y, tribe: p.owner }, t, flags, selap())) at = { x, y };
    const b = structuredClone(p.buildings.find(x => x.type === hut)!);
    p.buildings.push({ ...b, index: 9999, x: at!.x, y: at!.y }); // число: хэндл новой постройки
    const f1 = frame(s, i, T);
    expect(f1.built).toBe(1);
    expect(f1.type).not.toEqual(f0.type);
    p.buildings.pop();
    const f2 = frame(s, i, T);
    expect([f2.built, f2.hit]).toEqual([0, 1]);
    expect(f2.type).toBe(f0.type);
  });

  it('шатёр похода (Realm: push Tent в (0, 0), splice при выходе) — сетка = образец', async () => {
    const { s, w, i } = await home();
    const T = (p: number) => w.terrain(p, true), p = items(s)[i];
    frame(s, i, T);
    p.buildings.push({ ...structuredClone(p.buildings[0]), index: 9998, type: typeId('Tent'), x: 0, y: 0 }); // число: хэндл
    frame(s, i, T);
    p.buildings.pop();
    frame(s, i, T);
  });

  it('рамка края (GameState.edgeFramed: вход в бой — без рамки) — другой тип', async () => {
    const { s, w, i } = await home();
    const T = (p: number) => w.terrain(p, s.edgeFramed ?? true);
    s.edgeFramed = true;
    const a = frame(s, i, T);
    s.edgeFramed = false;
    const b = frame(s, i, T);
    expect(b.type).not.toEqual(a.type);
    delete s.edgeFramed;
    expect(frame(s, i, T).type).toBe(a.type);
  });

  it('другая провинция того же состояния — свой тип, своя величина', async () => {
    const { s, w, i } = await home();
    const j = items(s).findIndex((p, n) => n !== i && p.mapFile !== items(s)[i].mapFile);
    await w.prepare(j);
    const a = frame(s, i, p => w.terrain(p, true)), b = frame(s, j, p => w.terrain(p, true));
    expect(b.type).not.toBe(a.type);
    expect(frame(s, i, p => w.terrain(p, true)).type).toBe(a.type);
  });

  it('загрузка сохранения (новое состояние) и клон — сетка по своему содержимому; в сохранение кэш не попадает', async () => {
    const { s, w, i } = await home();
    const a = frame(s, i, p => w.terrain(p, true));
    const bytes = saveGame(s);
    const l = loadGame(bytes), lw = labWorld(files, l);
    await lw.prepare(i);
    const b = frame(l, i, p => lw.terrain(p, true));
    expect(b.g).not.toBe(a.g); // своя занятость
    expect(b.type).toBe(a.type); // тот же тип — по содержимому
    expect(saveGame(s)).toEqual(bytes);
    expect(JSON.stringify(structuredClone(s))).toBe(JSON.stringify(s));
  });

  it('местность изменена на месте (тот же объект шва) — замечено: кэш хранит копию байтов', async () => {
    const { s, w, i } = await home();
    const t = w.terrain(i, true)!, T = () => t;
    const a = frame(s, i, T);
    const k = t.flags.length >> 1; // середина карты — внутри рамки
    t.flags[k] ^= 0x40; // флаг постройки
    const b = frame(s, i, T);
    expect(b.built).toBe(1);
    expect(b.type).not.toEqual(a.type);
  });

  it('нет карты — null, кэш не трогается; нет шва — null', async () => {
    const { s, i } = await home();
    expect(gridFor(s, i, () => null)).toBeNull();
    expect(gridFor(s, i, undefined)).toBeNull();
  });
});
