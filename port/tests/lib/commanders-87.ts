// Этап 87 (А): бой с приказом «атаковать врага» командиру с отрядом против записи эталона кадр в кадр.
// Записи — stages/87-commanders-battle/src/oracle87.py: work/87-commanders-battle/oracle/<сцена>/ (start.tsg — бой отряда SQ этапа 26:
// своя провинция 25, командир 280 + 5 мечников; rnd.jsonl — каждый cRandom::Rnd с кадром; trace.jsonl — люди провинции по кадрам;
// meta.json — консоль `man …` и приказ). Выжимка для теста без work/ — tests/data/commanders-87.json (stages/87-…/src/digest87.py).
// Ход порта — как tests/lib/rng-battles.ts (этап 26): Load start.tsg → вход в 25 → кадры; консоль — spawnConsole после тела кадра
// (конструкторы cMan — вызовы ГСЧ с pf = кадру); приказ — команды ввода (manSelect + manAttack, как app/combat-orders.ts при правом
// щелчке по врагу) перед телом кадра исполнения (Order: кадр ввода — на кадр раньше, чем у командира в записи mode 4).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROVINCE_FRAME_US, stepInPlace, type Command, type GameState } from '../../src/core/index.ts';
import { liveOf } from '../../src/combat/index.ts';
import { countAfter, loadBattle, portEnter, portFrameNo, portMen, spawnConsole, type OBattle, type PortSim } from './rng-battles.ts';
import { selapParams } from './economy-oracle.ts';
import { workDir } from './data.ts';

export const SCENES_DIR = (): string => join(workDir(), '87-commanders-battle/oracle');
export const PROV = 25; // число: своя провинция боя отряда SQ (stages/26-battle-exact/out/scenarios.md)

export interface Spawn { frame: number; ids: number[] }
/** frame — кадр ввода: команда перед его телом (у эталона в этом кадре подчинённые уже с новой целью, +0x10f; у командира mode 4
 *  виден со следующего — `exec`, как у порта: ✅ kill — кадр в кадр до конца); exec — первый кадр записи с mode 4 у командира. */
export interface Order { who: number; target: number; frame: number; exec: number }
export interface Scene { name: string; b: OBattle; spawns: Spawn[]; orders: Order[] }

/** Сцена из work/: консоль — группы конструкторов cMan (FUN_081beb80, не из тела кадра) по кадрам, в порядке meta.spawns; приказ —
 *  по первому кадру трассы, где у командира mode 4 и +0x10f = цель (Order). */
export function loadScene(name: string): Scene {
  const dir = join(SCENES_DIR(), name);
  const b = loadBattle(dir, PROV);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { spawns: { ids: number[]; frames: [number, number] }[]; orders?: OrderMeta[]; order?: OrderMeta };
  const ctor = b.calls.filter(c => c.at.some(a => a?.startsWith('FUN_081beb80')) && !c.at.some(a => a?.startsWith('FUN_081da420')));
  // кадр консоли — кадр конструкторов в окне [до, после] команды (конструкторы бывают и позже: клоны капитуляции, Man_CloneAsCaste)
  const spawns = meta.spawns.map(sp => {
    const fs = [...new Set(ctor.filter(c => c.pf >= sp.frames[0] && c.pf <= sp.frames[1]).map(c => c.pf))];
    if (fs.length !== 1) throw new Error(`${name}: консоль ${sp.ids} — кадров конструкторов ${fs.length}`);
    return { frame: fs[0], ids: [...sp.ids].sort((x, y) => x - y) };
  });
  const orders = (meta.orders ?? (meta.order ? [meta.order] : [])).map(o => {
    const r = b.trace.find(r => { const m = r.men[String(o.who)] as unknown as { mode: number; atkTarget: number } | undefined; return !!m && m.mode === 4 && m.atkTarget === o.target; });
    if (!r) throw new Error(`${name}: приказ ${o.who} → ${o.target} не исполнен в записи`);
    return { who: o.who, target: o.target, frame: arrival(b, o.who, o.target, o.sentAt ?? r.f - 1, r.f), exec: r.f };
  });
  return { name, b, spawns, orders };
}

/** Команды приказа «атаковать»: выделение и правый щелчок по врагу (app/combat-orders.ts manOrder). */
export const attackCmds = (o: Pick<Order, 'who' | 'target'>): Command[] => [
  { type: 'manSelect', tribe: 0, province: PROV, men: [o.who] } as Command,
  { type: 'manAttack', tribe: 0, province: PROV, men: [o.who], target: o.target } as Command,
];

interface OrderMeta { who: number; target: number; sentAt?: number }
type TRow = { leader?: number; mode: number; atkTarget: number };
/** Кадр прихода приказа (команда — перед его телом): щелчок уходит между кадрами, sentAt — кадр, прочитанный после щелчка, а
 *  командир показывает mode 4 не сразу (идущий — по гейту анимации, (index + frame) & 3). Приход — первый кадр после sentAt, где
 *  у отряда видно приказ: у командира mode 4, или у подчинённого (+0x... leader = командир) цель сменилась на нашу, или mode стал
 *  10 (ждать командира) ✅ kill (281: 308 → 298 @223, командир mode 4 @224), leave-surr (280 и 281 @364). */
function arrival(b: OBattle, who: number, target: number, sentAt: number, exec: number): number {
  let prev: Record<string, TRow> | null = null;
  for (const r of b.trace) {
    const men = r.men as unknown as Record<string, TRow>;
    if (r.f > sentAt && prev) {
      for (const [id, m] of Object.entries(men)) {
        if (Number(id) !== who && m.leader !== who) continue;
        const o = prev[id];
        if (!o) continue;
        if ((m.atkTarget === target && o.atkTarget !== target) || (m.mode !== o.mode && (m.mode === 4 || m.mode === 10))) return r.f;
      }
    }
    if (r.f >= exec) return exec;
    prev = men;
  }
  return exec;
}

export interface Step { f: number; p: PortSim }
/** Ход порта по сцене: вход, кадры до `last` (по умолчанию — конец записи); `onFrame` — после каждого кадра. */
export async function runScene(sc: Scene, onFrame: (st: Step) => void | boolean, last = sc.b.trace.at(-1)!.f - 1): Promise<PortSim> {
  const p = await portEnter(sc.b);
  for (;;) {
    const f = portFrameNo(p.s);
    for (const sp of sc.spawns) if (sp.frame === f) spawnConsole(p, { ...sc.b, spawn: sp });
    if (f < 0 || onFrame({ f, p }) === false || f >= last) break; // f < 0 — вышли из провинции
    const cmds = sc.orders.filter(o => o.frame === f + 1).flatMap(attackCmds);
    p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
  }
  return p;
}

/** Поля человека для выжимки: x, y, hp, mode, status, doing, +0x10f (цель атаки), dir. */
export const DIGEST_KEYS = ['x', 'y', 'hp', 'mode', 'status', 'doing', 'atkTarget', 'dir'] as const;
export function portRow(s: GameState, id: number): number[] | null {
  const m = portMen(s, PROV).get(id);
  if (!m) return null;
  const lv = m.combat ? liveOf(m) : null;
  return [m.x === 0xffff ? -1 : m.x, m.y === 0xffff ? -1 : m.y, m.cur[0], lv?.rt.mode ?? 6, lv?.rt.status ?? 0xd, m.doing,
    lv ? (lv.ft?.attackTarget ?? 0) : 0, m.dir];
}
export { countAfter };
