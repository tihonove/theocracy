// Этап 41, кусок Б (критерий 11): сцены эталона успеха миссий и стены М11 — work/41-verify-tails/b/scenes/<сцена>/ (снимает
// stages/41-verify-tails/src/b_oracle.py поверх съёмщика этапа 28), срезы в git — stages/41-verify-tails/out/records-b/<сцена>.json.
// Повтор портом — replayScene этапа 28 (tests/lib/late.ts) с другим каталогом и подмостками консоли провинции в кадр эталона.
// Снимок наград `bx` (b_oracle.py bx): таблица построек 0x865a760, поля М11/М12, люди с предметами, герои, предметы на земле.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { menOf, type Command, type GameState, type Man, type SpellBody } from '../../src/core/index.ts';
import { liveMission, M } from '../../src/missions/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import { menBy, replayScene, type SceneRecord, type SceneRun } from './late.ts';
import { selap } from './realm.ts';

export const B41_RECREATE = 'python3 -I stages/41-verify-tails/src/b_oracle.py <сцена> && … slice <сцена> (живой эталон)';
export const bDir = (id: string): string => join(workDir(), '41-verify-tails/b/scenes', id);
const recPath = (id: string) => join(repoRoot, 'stages/41-verify-tails/out/records-b', `${id}.json`);
export const hasBRecord = (id: string): boolean => existsSync(recPath(id));
export const hasBScene = (id: string): boolean => existsSync(join(bDir(id), 'before.tsg'));

/** Человек снимка: [номер, племя, каста, x, y, hp, bonus[4], типы предметов, doing]. */
export type BxMan = [number, number, number, number, number, number, number[], number[], number];
export interface Bx { unlock: number[]; m11: number[]; m12: number; men?: BxMan[]; tiles?: number[][] }
export interface BEv { kind: string; frame: number; n?: number; men?: number[]; building?: number; ringFrame?: number | null; bx?: Bx; f0?: number; f1?: number; cmd?: string; flagFrame?: number | null; tileFrame?: number | null; where?: string }
export type BRecord = Omit<SceneRecord, 'events'> & { events: (SceneRecord['events'][number] & BEv)[] };
export const bRecord = (id: string): BRecord => JSON.parse(readFileSync(recPath(id), 'utf8')) as BRecord;

const UNLOCKS = 16; // число: байт таблицы построек в снимке (0x865a760…)
const HEROES = new Set([33, 34, 35]); // число: касты героев
const ITEMS_TRIBE = 9; // число: племя предметов на земле

/** Тот же снимок у порта (провинция prov — люди; без prov — только таблица и поля миссий). */
export function portBx(s: GameState, prov?: number): Bx {
  const P = selap(), w = liveMission(s, P, M.theWall).sub;
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  const out: Bx = {
    unlock: s.save.game.realm.provinces.items[0].globalTable.slice(0, UNLOCKS),
    m11: [num(w.targetsLeft), num(w.marked), num(w.wallDown)],
    m12: s.save.game.missions.missions[M.wallChecker - 1].extra[0] ?? 0,
  };
  if (prov !== undefined) {
    const men: BxMan[] = [];
    for (const l of s.save.game.realm.provinces.items[prov].men) for (const m of l ? menOf(l) : []) {
      const items = m.tribe === ITEMS_TRIBE ? (m.mitem?.item ? [m.mitem.item.type] : []) : m.items.map(i => i.type);
      if (items.length || HEROES.has(m.caste) || m.tribe === ITEMS_TRIBE) men.push([m.index, m.tribe, m.caste, m.x, m.y, m.cur[0], [...m.bonus], items, m.doing]);
    }
    out.men = men.sort((a, b) => a[0] - b[0]);
  }
  return out;
}

/** Награды без номеров людей и клеток (номера/клетки сверяются отдельно): живые [племя, каста, bonus, предметы]. */
export const rewardsOf = (men: BxMan[] = []): string[] =>
  men.filter(m => m[5] > 0 && m[8] !== 2 && m[8] !== 10).map(m => `${m[1]}:${m[2]}:${m[6].join(',')}:${m[7].join(',')}`).sort(); // число: doing 2/10 — мёртв
/** Предметы на земле: [x, y, тип] живых cMitemObj. */
export const groundOf = (men: BxMan[] = []): number[][] =>
  men.filter(m => m[1] === ITEMS_TRIBE && m[5] > 0).map(m => [m[3], m[4], m[7][0] ?? 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
/** Герои игрока: [каста, x, y, bonus, предметы]. */
export const heroesOf = (men: BxMan[] = []): (number | number[])[][] =>
  men.filter(m => HEROES.has(m[2]) && m[1] !== ITEMS_TRIBE).map(m => [m[2], m[3], m[4], m[6], m[7]]);

/** Подмостки `killtribe N|all` консоли провинции (ManList_KillAll — Man_Die каждому живому): all — все племена, кроме игрока
 *  и 9. Есть тело модуля боя — его Man_Die (предметы падают и т. п.), нет — HP 0. */
export function killtribe(s: GameState, prov: number, n: number | 'all', body: SpellBody | null = null): Man[] {
  const pl = s.save.game.playerTribe, out: Man[] = [];
  s.save.game.realm.provinces.items[prov].men.forEach((l, t) => {
    if (!l || (n === 'all' ? t === pl || t === ITEMS_TRIBE : t !== n)) return;
    for (const m of menOf(l)) if (m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10) { if (body) body.die(m); else m.cur[0] = 0; out.push(m); } // число: doing 2/10 — мёртв
  });
  return out;
}

export interface BSnap { bx: Bx; by: Record<string, number>; rng: number }
export interface BRun extends SceneRun { snaps: Map<string, BSnap> }

/** Кадр, в котором эталон исполнил консольную команду / щелчок: съёмка знает лишь окно f0…f1. Перебор окна
 *  (stages/88-enemy-tactics/src/probe-b41.ts): сходится до конца — счёт и состояние ГСЧ — ровно один кадр (b-m4 — 151 и 152;
 *  из них 152 — этап 95: сытость героя 1074 и мясо 548 в after.tsg совпадают только при нём). */
export const CONSOLE_FRAME: Record<string, number> = { 'b-m4': 152, 'b-m10': 158, 'b-m11w': 85, 'b-m8': 677 }; // число: кадры ввода при съёмке

/** Повтор сцены: консоль провинции эталона (событие pconsole) и приказ — в кадр CONSOLE_FRAME (нет — f0 + 1); снимки порта в кадры
 *  событий inside1/wall эталона (снимок посреди кадра f — порт после f − 1; ring — кадр, где кольцо уже собрано). */
export async function replayB(id: string, rec: BRecord = bRecord(id)): Promise<BRun> {
  const cons = rec.events.filter(e => e.kind === 'pconsole');
  const marks = rec.events.filter(e => e.kind === 'inside1' || e.kind === 'wall' || e.kind === 'ring');
  const orders = rec.events.filter(e => e.kind === 'order');
  const snaps = new Map<string, BSnap>();
  const run = await replayScene(id, {
    dir: bDir(id), rec,
    onFrame: (s, prov, f, body) => {
      for (const c of cons) if ((CONSOLE_FRAME[id] ?? c.f0! + 1) === f) {
        const a = c.cmd!.split(' ')[1];
        killtribe(s, prov, a === 'all' ? 'all' : Number(a), body);
      }
      for (const e of marks) if ((e.kind === 'ring' ? e.frame : e.frame - 1) === f && !snaps.has(e.kind)) snaps.set(e.kind, { bx: portBx(s, prov), by: menBy(s, prov), rng: s.rng.main.count });
      // приказ эталона (рамка + правый щелчок по постройке: MoveToBuilding) — щелчок между кадрами f0 и f1: порт отдаёт его
      // командой в кадр f0 + 1 ❓ (точный кадр щелчка не снят)
      const cmds: Command[] = [];
      for (const o of orders) if ((CONSOLE_FRAME[id] ?? o.f0!) === f) cmds.push({ type: 'manToBuilding', tribe: s.save.game.playerTribe, province: prov, men: o.men!, building: o.building! } as Command);
      return cmds;
    },
  });
  return { ...run, snaps };
}
