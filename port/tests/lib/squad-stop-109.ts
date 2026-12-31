// Этап 109 (замечание человека 80): Stop / Hold отряду на марше — порт против записи эталона кадр в кадр.
// Сцены — stages/109-squad-stop/out/research.md; съёмка — stages/109-squad-stop/src/oracle109.py (честный ввод: щелчок по командиру 280,
// правый щелчок «идти», клавиша s / h; враги — консолью); выжимка tests/data/squad-stop-109.json — src/digest109.py. Нужен только
// big.tsg (work/109-squad-stop/oracle, командир 280 и 17 подчинённых; в git нет). Ход порта — как tests/lib/rng-battles.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROVINCE_FRAME_US, stepInPlace, type Command } from '../../src/core/index.ts';
import { liveOf } from '../../src/combat/index.ts';
import { portEnter, portFrameNo, portMen, spawnConsole, type OBattle, type PortSim } from './rng-battles.ts';
import { selapParams } from './economy-oracle.ts';
import { workDir } from './data.ts';

export const COMM = 280, PROV = 25; // число: командир и своя провинция big.tsg
export const START_109 = (): string => join(workDir(), '109-squad-stop/oracle/big.tsg');
export const SCENES_109 = (): string => join(workDir(), '109-squad-stop/oracle');

type Row = (number | null)[];
export interface Dig109 {
  prov: number; last: number; missing: number[]; keys: string[];
  /** [кадр прихода, приказ, x, y]: приказ виден у людей в снимке этого кадра — команда уходит перед его телом. */
  orders: [number, 'move' | 'stop' | 'holdpos', number?, number?][];
  spawns: { frame: number; ids: number[]; f: number; men: Record<string, Record<string, number>> }[];
  /** Кадры, где count ≠ прошлый + 1; между ними — +1 за кадр (контрольная сумма). */
  rng: [number, number][];
  men: Record<string, Row[]>;
}
export const DIG109 = JSON.parse(readFileSync(new URL('../data/squad-stop-109.json', import.meta.url), 'utf8')) as Record<string, Dig109>;

const command = ([, what, x, y]: Dig109['orders'][number]): Command => (what === 'move'
  ? { type: 'manMove', tribe: 0, province: PROV, men: [COMM], x, y }
  : { type: 'menOrder', tribe: 0, province: PROV, men: [COMM], order: what, code: what === 'stop' ? 0x14 : 0x16 }) as Command; // число: «труба» FUN_081de5d0

/** Прогон порта по выжимке; onFrame — после каждого кадра. */
export async function run109(d: Dig109, onFrame: (f: number, p: PortSim) => void): Promise<PortSim> {
  const b: OBattle = { dir: '', prov: d.prov, calls: [], start: START_109(), trace: d.spawns.map(sp => ({ f: sp.f, rng: [0, 0] as [number, number], men: sp.men as never })) };
  const p = await portEnter(b);
  for (;;) {
    const f = portFrameNo(p.s);
    for (const sp of d.spawns) if (sp.frame === f) spawnConsole(p, { ...b, spawn: sp });
    if (f < 0) break;
    onFrame(f, p);
    if (f >= d.last) break;
    p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: d.orders.filter(o => o[0] === f + 1).map(command) }, p.mods, selapParams(), p.world));
  }
  return p;
}

/** Поля человека порта в порядке Dig109.keys. */
export function row109(p: PortSim, id: number): number[] | null {
  const m = portMen(p.s, PROV).get(id);
  if (!m) return null;
  const { rt, mv, ft } = liveOf(m), at = (v: number) => (v === 0xffff ? -1 : v); // число: u16 −1 — не на карте
  const none = mv.destX === 0 && mv.destY === 0; // цели ещё не было: у порта в живых полях 0, в снимке эталона −1
  return [at(m.x), at(m.y), m.cur[0], rt.mode, rt.status, m.doing, m.dir, ft?.attackTarget ?? 0, none ? -1 : mv.destX, none ? -1 : mv.destY];
}

/** ГСЧ эталона после кадра f (с контрольной суммой f + 1) по выжимке. */
export function rngAt(d: Dig109): (f: number) => number {
  let k = 0;
  return f => {
    while (k + 1 < d.rng.length && d.rng[k + 1][0] <= f) k++;
    return d.rng[k][1] + (f - d.rng[k][0]);
  };
}
