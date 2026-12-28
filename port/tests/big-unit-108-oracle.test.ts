// Этап 108: отряд больше 500 человек — кнопка Escape окна выхода (Province_EmulatedEscape 0x81eb0f0 → FUN_081e9f00) против записи
// эталона (stages/108-big-unit/src/big_oracle.py, срезы out/records/*.json). Состояние: сохранение «до» + люди провинции из кадра
// перед автобоем В ПОРЯДКЕ списков оригинала + ГСЧ того же кадра. Сверка: ход, число вызовов и состояние ГСЧ, состав и порядок
// списков отряда (живые, погибшие, роспуск отрядов погибших командиров), HP, предметы, едоки, вместимость, приказ.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { emulatedEscape, liveMen, realmCtx } from '../src/realm/index.ts';
import { ctxOf, man, selap } from './lib/realm.ts';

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
      xp: f.xp, food: f.food, doing: f.doing, building: f.building, sphere: f.sphere, bonus: bonus ?? [0, 0, 0, 0], leadPct: lead ?? [100, 100, 100, 100] };
  };
  p.men.forEach((l, t) => {
    const x = r.pre.men[String(t)];
    if (t === 9) return; // число: племя 9 — предметы на земле
    l.groups = (x?.groups ?? []).map(([g, ms]) => ({ leader: make(g), members: ms.map(make) }));
    l.singles = (x?.singles ?? []).map(make);
  });
  s.rng.main = { ...r.pre.rng };
  return s;
}

const SCENES: [string, number, string][] = [ // сцена, гибнет сверх 500, что
  ['big-escape', 92, '600 мечников против 80: ход 592 — гибнут 92'],
];
describe.each(SCENES)('%s (лишних %i) — %s', (id, extra) => {
  const r = rec(id);
  it.skipIf(!existsSync(beforePath(r)))('отряд и ГСЧ — как у эталона', () => {
    const s = setup(r), ev: GameEvent[] = [];
    emulatedEscape(realmCtx(s, ctxOf(s, selap(), ev)), r.prov);
    expect(ev.filter(e => e.type === 'battleTurn').map(e => [(e as any).player, (e as any).enemy])).toEqual(r.turn);
    expect(ev.filter(e => e.type === 'warning')).toEqual([]);
    const u = s.save.game.realm.realmUnits.items.filter(x => x.fields[4] === 0).at(-1)!; // число: F.tribe
    expect({ ...s.rng.main }).toEqual(r.rngAfter);
    // doing мёртвых от ударов хода: у оригинала провинция открыта — тело ещё «умирает» (0), в этом тесте её ведёт не модуль боя —
    // сразу призрак 10; поэтому doing — отдельно, по погибшим от выбраковки (у оригинала — сразу 10)
    const port = (m: Man) => [m.index, m.cur[0], m.items.length], or = (v: Row) => [v[0], v[1], v[3]];
    expect(u.men.groups.map(g => [port(g.leader), g.members.map(port)])).toEqual(r.after.groups.map(([g, ms]) => [or(g), ms.map(or)]));
    expect(u.men.singles.map(port)).toEqual(r.after.singles.map(or));
    expect(liveMen(u.men)).toBe(500); // число: предел FUN_081e9f00
    const skip = (f: number[]) => f.map((v, i) => (i === 8 ? '—' : v)); // число: +0x49 у стоящего в городе — мусор
    expect(skip(u.fields)).toEqual(skip(r.after.unit.fields));
    expect(u.unkC4).toBe(r.after.unit.unkC4);
    expect(u.cmds.items.map(c => [c.cls, c.unk10])).toEqual(r.after.unit.cmds);
    const wasLive = new Set(Object.values(r.pre.men).flatMap(l => [...l.groups.flatMap(([g, ms]) => [g, ...ms]), ...l.singles]).filter(v => v[3] > 0 && v[13] !== 10).map(v => v[0])); // число: номера полей stat
    const orAll = [...r.after.groups.flatMap(([g, ms]) => [g, ...ms]), ...r.after.singles];
    const culled = orAll.filter(v => v[2] === 10 && wasLive.has(v[0])).map(v => v[0]); // число: doing 10 — призрак
    expect(culled.length).toBe(extra);
    // характеристики (пересчёт без процентов командира), место, работа, маска
    const full = (m: Man) => [m.index, m.cur.slice(1), m.max, m.building, m.workBuilding ?? 0, m.food];
    const fo = (v: Row) => [v[0], v[4], v[5], v[6], v[9], v[11]];
    const all = [...u.men.groups.flatMap(g => [g.leader, ...g.members]), ...u.men.singles];
    expect(all.filter(m => culled.includes(m.index)).every(m => m.doing === 10)).toBe(true); // число: призрак
    expect(all.map(full)).toEqual(orAll.map(fo));
  });
});
