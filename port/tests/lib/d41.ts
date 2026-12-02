// Этап 41, кусок Д: стена М11 на карте — сцены эталона d-wall и d-load (work/41-verify-tails/d/scenes/<сцена>/, снимает
// stages/41-verify-tails/src/d_oracle.py), срезы в git — stages/41-verify-tails/out/records-d/<сцена>.json.
// Снимок карты эталона `dmap`: клетки карты вокруг стены (15 байт cMapItem hex), клетки людей cManMatrix (тип, человек),
// соседи prov+0x400bc, таблица маршрутов (11 байт). Приказ `order`: правый щелчок «идти» человеку `man` в клетку `cell`
// между кадрами f0 и f1, путь по кадрам `path` ([кадр, x, y] при смене клетки).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapEditsOf, withMapEdits, type Command, type GameState, type ProvinceTerrain } from '../../src/core/index.ts';
import { provinceTerrain } from '../../src/app/terrain.ts';
import { buildGrid, menIndex, passable } from '../../src/combat/grid.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import { provRes } from './province-frames.ts';
import { replayScene, type SceneRecord, type SceneRun } from './late.ts';

export const D41_RECREATE = 'python3 -I stages/41-verify-tails/src/d_oracle.py <сцена> && … slice <сцена> (живой эталон)';
export const dDir = (id: string): string => join(workDir(), '41-verify-tails/d/scenes', id);
const recPath = (id: string) => join(repoRoot, 'stages/41-verify-tails/out/records-d', `${id}.json`);
export const hasDRecord = (id: string): boolean => existsSync(recPath(id));
export const hasDScene = (id: string): boolean => existsSync(join(dDir(id), 'before.tsg'));

export interface DMap { W: number; H: number; mw: number; nb: number[]; tiles: [number, number, string][]; men: [number, number, number, number][]; route: [number, number, string][] }
export interface DEv { kind: string; frame: number; cmd?: string; tag?: string; dmap?: DMap; m12?: number; m11?: number[]; f0?: number; f1?: number; man?: number; cell?: number[]; path?: number[][]; at?: number[]; view?: number[]; near?: number[][]; file?: string; where?: string }
export type DRecord = Omit<SceneRecord, 'events'> & { events: (SceneRecord['events'][number] & DEv)[] };
export const dRecord = (id: string): DRecord => JSON.parse(readFileSync(recPath(id), 'utf8')) as DRecord;
export const dEv = (r: DRecord, kind: string, tag?: string): DEv => r.events.find(e => e.kind === kind && (tag === undefined || e.tag === tag))! as DEv;

/** Клетка карты эталона: байт [0] и номер тайла (u16 [2] & 0xfff). */
export function oracleCell(hex: string): { type: number; tile: number } {
  const b = Buffer.from(hex, 'hex');
  return { type: b[0], tile: b.readUInt16LE(2) & 0xfff }; // число: cMapItem [0], u16 [2] & 0xfff
}
/** Запись таблицы маршрутов эталона: u16 [0] (0x7fff — свободно, 0xffff — барьер). */
export const oracleRoute = (hex: string): number => Buffer.from(hex, 'hex').readUInt16LE(0);

/** Тот же снимок у порта: карта шва (файл + правки) — байт [0] и тайл; тип клеток людей (combat/grid.ts из байта карты);
 *  «маршрут» — барьер TD из байта карты (route.ts tdGraph: passable → 0x7fff, иначе 0xffff). */
export interface PortMap { tiles: Map<string, { type: number; tile: number }>; men: Map<string, number>; route: Map<string, number> }
export function portMap(t: ProvinceTerrain, o: DMap): PortMap {
  const g = buildGrid(t), out: PortMap = { tiles: new Map(), men: new Map(), route: new Map() };
  for (const [x, y] of o.tiles) {
    const i = t.w * y + x + (y >> 1);
    out.tiles.set(`${x},${y}`, { type: t.flags[i], tile: t.tiles[i] });
    out.route.set(`${x},${y}`, passable(t.flags[i]) ? 0x7fff : 0xffff); // число: 0x7fff свободно, 0xffff барьер (FUN_08154340)
  }
  for (const [x, y] of o.men) out.men.set(`${x},${y}`, g.type[menIndex(g, x, y)]);
  return out;
}
/** Расхождения порта с эталоном: [что, клетка, порт, эталон]. */
export function mapDiff(p: PortMap, o: DMap): string[] {
  const d: string[] = [];
  for (const [x, y, h] of o.tiles) {
    const a = p.tiles.get(`${x},${y}`)!, b = oracleCell(h);
    if (a.type !== b.type || a.tile !== b.tile) d.push(`tile ${x},${y}: ${a.type}/${a.tile} ≠ ${b.type}/${b.tile}`);
  }
  for (const [x, y, ty] of o.men) if (p.men.get(`${x},${y}`) !== ty) d.push(`men ${x},${y}: ${p.men.get(`${x},${y}`)} ≠ ${ty}`);
  for (const [x, y, h] of o.route) if (p.route.get(`${x},${y}`) !== oracleRoute(h)) d.push(`route ${x},${y}: ${p.route.get(`${x},${y}`)} ≠ ${oracleRoute(h)}`);
  return d;
}

/** Карта шва открытой провинции так, как её видит такт (step.ts): файл карты + правки GameState.mapEdits. */
export async function liveTerrain(s: GameState, prov: number): Promise<ProvinceTerrain | null> {
  const { res } = await provRes();
  return withMapEdits(provinceTerrain(res, s.save.game.realm.provinces.items[prov], s.edgeFramed ?? true), mapEditsOf(s, prov));
}

export interface DRun extends SceneRun {
  /** Снимки порта в кадры событий dmap эталона (тег → карта). */
  maps: Map<string, PortMap>;
  /** Путь человека приказа: [кадр, x, y] при смене клетки (с кадра f0). */
  paths: Map<number, number[][]>;
  /** M12 +0x3c в кадры событий dmap. */
  m12: Map<string, number>;
}

/** Повтор сцены: приказ эталона «идти» (правый щелчок между кадрами f0 и f1) — командой manMove в кадр f0 + 1 (как приказ
 *  куска Б b-m8 ❓ точный кадр щелчка не снят); снимки карты — в кадры событий dmap (снимок посреди кадра f — порт после f − 1). */
export async function replayD(id: string): Promise<DRun> {
  const rec = dRecord(id);
  const { res } = await provRes();
  const dmaps = rec.events.filter(e => e.kind === 'dmap'), orders = rec.events.filter(e => e.kind === 'order');
  const maps = new Map<string, PortMap>(), paths = new Map<number, number[][]>(), m12 = new Map<string, number>();
  const cons = rec.events.filter(e => e.kind === 'pconsole');
  const run = await replayScene(id, {
    dir: dDir(id), rec: rec as unknown as SceneRecord,
    onFrame: (s, prov, f, body) => {
      const p = s.save.game.realm.provinces.items[prov];
      for (const e of dmaps) if (e.frame - 1 === f && !maps.has(e.tag!)) {
        const t = withMapEdits(provinceTerrain(res, p, s.edgeFramed ?? true), mapEditsOf(s, prov))!;
        maps.set(e.tag!, portMap(t, e.dmap!));
        m12.set(e.tag!, s.save.game.missions.missions[11].extra[0] ?? 0); // число: М12 — missions[11], +0x3c
      }
      for (const o of orders) if (f >= o.f0!) {
        const m = p.men[s.save.game.playerTribe].singles.find(x => x.index === o.man) ?? p.men.flatMap(l => l ? [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])] : []).find(x => x.index === o.man);
        if (!m) continue;
        const path = paths.get(o.f0!) ?? [];
        const last = path[path.length - 1];
        const next = orders.find(q => q.f0! > o.f0!);
        if ((!next || f < next.f0!) && (!last || last[1] !== m.x || last[2] !== m.y)) path.push([f, m.x, m.y]);
        paths.set(o.f0!, path);
      }
      for (const c of cons) if (c.f0! + 1 === f && body) { // подмостки `killtribe 5` (как кусок Б)
        for (const m of p.men[Number(c.cmd!.split(' ')[1])] ? [...p.men[Number(c.cmd!.split(' ')[1])].singles] : []) if (m.cur[0] > 0) body.die(m);
      }
      const cmds: Command[] = [];
      for (const o of orders) if (o.f0 === f) cmds.push({ type: 'manMove', tribe: s.save.game.playerTribe, province: prov, men: [o.man!], x: o.cell![0], y: o.cell![1] } as Command);
      return cmds;
    },
  });
  return { ...run, maps, paths, m12 };
}

/** Клетки пути (без кадров). */
export const cellsOf = (path: number[][]): string[] => path.map(p => `${p[1]},${p[2]}`);
