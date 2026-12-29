// Этап 108: отряд больше 500 человек — кнопка Escape окна выхода (Province_EmulatedEscape 0x81eb0f0 → FUN_081e9f00) против записи
// эталона (stages/108-big-unit/src/big_oracle.py, срезы out/records/*.json). Состояние: сохранение «до» + люди провинции из кадра
// перед автобоем В ПОРЯДКЕ списков оригинала + ГСЧ того же кадра. Сверка: ход, число вызовов и состояние ГСЧ, состав и порядок
// списков отряда (живые, погибшие, роспуск отрядов погибших командиров), HP, предметы, едоки, вместимость, приказ.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HP_ALIVE_FLAG, loadGame, menOf, PROVINCE_FRAME_US, resolveModules, rngNext, stepInPlace, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { liveMen } from '../src/realm/index.ts';
import { E_MODULES } from './lib/e51.ts';
import { man, selap } from './lib/realm.ts';
import { playWorld } from './playthrough/lib/play.ts';

const U16 = 0xffff, PLACED = 3, WALK = 1, GHOST = 10; // число: место — u16; +0xfc «стоит на карте»; doing — идёт, призрак
type Row = any[];
interface Side { groups: [Row, Row[]][]; singles: Row[] }
interface Rec {
  before: string; prov: number; stat: string[]; turn: [number, number][];
  pre: { rng: { count: number; x: number }; men: Record<string, Side> }; rngAfter: { count: number; x: number };
  after: { unit: { fields: number[]; unkC4: number; cmds: [string, number][]; town: number }; groups: [Row, Row[]][]; singles: Row[]; owner: number; buildings: number[][] };
}
const rec = (id: string): Rec => JSON.parse(readFileSync(join(repoRoot, `stages/108-big-unit/out/records/${id}.json`), 'utf8')) as Rec;
const beforePath = (r: Rec): string => join(homedir(), 'workspace/theocracy', r.before);

/** Состояние перед автобоем: люди провинции — из кадра (основа — человек сохранения, если он там есть). */
function setup(r: Rec): GameState {
  const b = readFileSync(beforePath(r)), s = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  const p = s.save.game.realm.provinces.items[r.prov];
  const old = new Map(p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).map(m => [m.index, m]));
  const make = (v: Row): Man => {
    const f = Object.fromEntries(r.stat.map((k, i) => [k, v[i] as number])), [bonus, lead] = v.slice(r.stat.length) as (number[] | undefined)[];
    const was = old.get(f.index);
    return { ...(was && was.caste === f.caste ? was : man(f.caste, f.tribe, f.index)), tribe: f.tribe, cur: [f.hp, f.st, f.att, f.def], max: [f.mhp, f.mst, f.matt, f.mdef],
      xp: f.xp, food: f.food, doing: f.doing, building: f.building, x: f.x & U16, y: f.y & U16, sphere: f.sphere,
      // в кадре этих полей нет: стоящий на карте — «поставлен» (+0xfc = 3, +0x100 = 0); маска +0x1a0 — племя и бит «жив» по HP
      ...(f.x >= 0 ? { voidPosReason: PLACED, unk100: 0 } : {}), unk1a0: (1 << f.tribe) | (f.hp > 0 ? HP_ALIVE_FLAG : 0), bonus: bonus ?? [0, 0, 0, 0], leadPct: lead ?? [100, 100, 100, 100] };
  };
  p.men.forEach((l, t) => {
    const x = r.pre.men[String(t)];
    if (t === 9) return; // число: племя 9 — предметы на земле
    l.groups = (x?.groups ?? []).map(([g, ms]) => ({ leader: make(g), members: ms.map(make) }));
    l.singles = (x?.singles ?? []).map(make);
  });
  for (const b of p.buildings) { // слоты построек — по людям кадра
    b.workers = p.men.flatMap(l => menOf(l)).filter(m => m.building === b.index).map(m => m.index);
    b.menInside = b.workers.length;
  }
  s.rng.main = { ...r.pre.rng };
  // игрок внутри провинции: смерти и передачу людей ведёт модуль боя, как у оригинала
  s.screen = { kind: 'province', province: r.prov, accUs: 0, frames: 1, owner: p.owner };
  s.timer.locks = 0;
  return s;
}

const SCENES: [string, number, number, string][] = [ // сцена, гибнет сверх 500, вызовов ГСЧ кадра от снимка до автобоя, что
  ['big-escape', 92, 0, '600 мечников против 80: ход 592 — гибнут 92'],
  // вызовы кадра видны в rng.json записи: следующий опрос после снимка — 129051 (+57) и 223072 (+287)
  ['human-25', 97, 57, 'save09 человека, провинция 25: командиры, предметы, люди в постройках и с работой'],
  ['human-22', 60, 0, 'save01 человека, провинция 22: отряды по 33, +120 мечников'],
  ['human-16', 647, 287, 'save01 человека, провинция 16: 1191 человек, 96 командиров, 441 в постройках'],
];
const IN_TEAM = 'в отряде', MASK = 0x1ffff, TRIBES = 0xffff; // число: маска +0x1a0 — биты 0…16 (племя и «жив»), 0…15 (племя)
const WALKING: Record<string, number> = { 'human-25': 12, 'human-22': 2, 'human-16': 16 }; // число: шли в кадре снимка
const ENTERED: Record<string, number> = { 'human-16': 9407 }; // число: раб, стоявший у двери: в следующем кадре эталона уже внутри 1056
const STRUCK: Record<string, number> = { 'human-22': 2 }; // число: 2710 и 3048 — убиты ударами хода, были в отрядах
describe.each(SCENES)('%s (лишних %i, вызовов кадра %i) — %s', (id, extra, shift) => {
  const r = rec(id);
  it.skipIf(!existsSync(beforePath(r)))('отряд и ГСЧ — как у эталона', async () => {
    const s = setup(r), ev: GameEvent[] = [], world = await playWorld(s, [r.prov]), mods = resolveModules(E_MODULES, REGISTRY);
    for (let k = 0; k < shift; k++) rngNext(s.rng.main);
    ev.push(...stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceEscape', tribe: 0, province: r.prov }] }, mods, selap(), world));
    expect(ev.filter(e => e.type === 'battleTurn').map(e => [(e as any).player, (e as any).enemy])).toEqual(r.turn);
    expect(ev.filter(e => e.type === 'warning')).toEqual([]);
    const u = s.save.game.realm.realmUnits.items.filter(x => x.fields[4] === 0).at(-1)!; // число: F.tribe
    expect({ ...s.rng.main }).toEqual(r.rngAfter);
    // состав и порядок списков отряда; поля каждого человека — ниже
    expect(u.men.groups.map(g => [g.leader.index, g.members.map(m => m.index)])).toEqual(r.after.groups.map(([g, ms]) => [g[0], ms.map(v => v[0])]));
    expect(u.men.singles.map(m => m.index)).toEqual(r.after.singles.map(v => v[0]));
    expect(liveMen(u.men)).toBe(500); // число: предел FUN_081e9f00
    const skip = (f: number[]) => f.map((v, i) => (i === 8 ? '—' : v)); // число: +0x49 у стоящего в городе — мусор
    expect(skip(u.fields)).toEqual(skip(r.after.unit.fields));
    expect(u.unkC4).toBe(r.after.unit.unkC4);
    expect(u.id).toBe(r.after.unit.town);
    expect(u.cmds.items.map(c => [c.cls, c.unk10])).toEqual(r.after.unit.cmds);
    const pre = new Map(Object.values(r.pre.men).flatMap(l => [...l.groups.flatMap(([g, ms]) => [g, ...ms.map(m => [...m, IN_TEAM])]), ...l.singles]).map(v => [v[0] as number, v]));
    const P = Object.fromEntries(r.stat.map((k, i) => [k, i])), was = (v: Row, k: string): number => pre.get(v[0])![P[k]];
    const wasLive = (v: Row): boolean => was(v, 'hp') > 0 && was(v, 'doing') !== GHOST;
    const orAll = [...r.after.groups.flatMap(([g, ms]) => [g, ...ms]), ...r.after.singles];
    const all = [...u.men.groups.flatMap(g => [g.leader, ...g.members]), ...u.men.singles];
    expect(orAll.filter(v => v[2] === GHOST && wasLive(v)).length).toBe(extra); // призрак — только лишние; убитый ударом — «умирает»
    // Все 15 полей среза у каждого человека. Исключения (причины — out/assumptions.md):
    // • struck — подчинённый, убитый ударом хода: характеристики тела эталон пересчитал без командира (12000 → 8000), модуль боя
    //   мёртвых не пересчитывает (combat/squad.ts removeFromTeam, этап 8);
    // • walked — человек в кадре снимка шёл (doing 1): куда — в кадре не записано, эталон до автобоя успел шагнуть, войти или
    //   встать (место, +0xfc, +0x100 и doing, кроме «призрак или нет»); так же раб 9407 сцены human-16 (ENTERED);
    // • маска +0x1a0 — биты 0…16 (племя, «жив»); 17…19 (боец, виден, не отравлен) ставит осмотр кадра, в снимке их нет;
    //   у призраков, умерших до снимка, — только племя (жив ли бит — тоже не записано).
    const struck = orAll.filter(v => v[1] === 0 && v[2] !== GHOST && pre.get(v[0])!.at(-1) === IN_TEAM), walked = orAll.filter(v => was(v, 'doing') === WALK);
    expect([struck.length, walked.length]).toEqual([STRUCK[id] ?? 0, WALKING[id] ?? 0]);
    const noStats = new Set(struck.map(v => v[0])), noPlace = new Set([...walked.map(v => v[0]), ENTERED[id]]);
    const cut = (v: Row): Row => {
      const [index, hp, doing, nitems, cur, max, building, reason, unk100, work, mask, food, x, y, shape] = v;
      return [index, hp, noPlace.has(index) ? doing === GHOST : doing, nitems, building, work, mask & (wasLive(v) ? MASK : TRIBES), food, shape, ...(noStats.has(index) ? [] : [cur, max]), ...(noPlace.has(index) ? [] : [reason, unk100, x, y])];
    };
    expect(orAll.every(v => v.length === 15)).toBe(true); // число: полей в строке среза (slice.ts post)
    expect(all.map(m => cut([m.index, m.cur[0], m.doing, m.items.length, m.cur.slice(1), m.max, m.building, m.voidPosReason, m.unk100, m.workBuilding ?? 0, m.unk1a0, m.food, m.x, m.y, m.unkB1]))).toEqual(orAll.map(cut));
    // кадр доигран — игрок в Realm (пустая палатка входа удаляется при выходе); постройки провинции: людей игрока внутри и на работе не осталось
    stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [] }, mods, selap(), world);
    expect(s.screen.kind).toBe('realm');
    const p = s.save.game.realm.provinces.items[r.prov];
    expect(p.owner).toBe(r.after.owner);
    expect(p.buildings.map(b => [b.index, b.type, b.menInside, b.workers.length, b.assignedMen.reduce((x, y) => x + y, 0)])).toEqual(r.after.buildings);
  });
});
