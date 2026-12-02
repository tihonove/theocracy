// Этап 27, критерий 4: заклинание порта против покадровой записи эталона. Чистый код (браузер и node), общий для лаборатории
// (вид `magic-exact`, src/app/magic-exact-lab.ts) и строгого теста (tests/lib/magic-exact.ts).
// Запись — срез stages/27-verify-magic/src/lab-slice.ts (work/27-verify-magic/lab/<сцена>.json; описание состояния —
// port/states/battles/magic-<сцена>.json, раздаёт дев-сервер из work/). Формат кадров — как у боя этапа 26 (BattleRecord:
// ГСЧ порта после кадра f, люди [x, y, hp]) плюс то, что делал человек у эталона и что видно в ufoList:
//  • spawns — люди, поставленные консолью эталона (`man <каста> <племя> n`, cProvince::CreateMan после тела кадра): клетка,
//    поля и живое состояние из первого снимка с этим человеком;
//  • inputs — приказы и выделение (команды cast / manSelect) после тела кадра f (кадр выбран сверкой из окна ввода);
//  • spells — заклинания ufoList эталона по кадрам (только смены): «номер, фаза, кадр фазы, totalDamage, отмена, жрец, цель,
//    пиксель цели x/y, позиция x/y, цена».
// Консоль — инструмент разработчика оригинала, не правило игры: порт ставит её людей прямо в состояние (как spawnConsole этапа 26).

import { menOf, type Command, type GameState, type Man, type SimContext } from '../core/index.ts';
import { isSpellUfo, liveOf, provLive } from '../combat/index.ts';
import { createMan } from '../economy/index.ts';
import { parseBattleRecord, recordFrame, type BattleRecord } from './battle-exact.ts';

/** Человек консоли: номер (у эталона номера раздаёт его распределитель — берутся из записи) и поля первого снимка. */
export interface SpawnMan {
  id: number; caste: number; tribe: number; x: number; y: number; dir: number; xp: number; food: number;
  /** Максимумы; −1 — нет в записи (оставить посчитанный createMan). */
  cur: number[]; max: number[]; bonus: number[]; mode: number; status: number;
  /** Кадр анимации на момент создания и длина анимации. */
  frame: number; endFrame: number;
}
export interface MagicSpawn { frame: number; men: SpawnMan[] }
export interface MagicInput { frame: number; cmd: Command }
export interface MagicRecord extends BattleRecord {
  scene: string;
  spawns: MagicSpawn[];
  inputs: MagicInput[];
  /** [кадр, заклинания ufoList эталона после него] — только смены. */
  spells: [number, string[]][];
  /** Записи в память эталона после тела кадра (этап 41: hp жреца := 0 — смерть хозяина ягуаров без врагов рядом). */
  pokes?: MagicPoke[];
}
export interface MagicPoke { frame: number; man: number; hp: number;
  /** Эталон записал после снимка кадра `frame` (сверка кадра — до записи); иначе — до снимка. */
  late?: boolean }

/** Запись в память эталона (подмостки сцены, не правило игры): hp человека := значение. */
export function applyPoke(s: GameState, prov: number, k: MagicPoke): void {
  const m = menByIndex(s, prov).get(k.man);
  if (m) m.cur[0] = k.hp;
}

export function parseMagicRecord(bytes: Uint8Array | string): MagicRecord {
  const r = parseBattleRecord(bytes) as MagicRecord;
  if (!Array.isArray(r.spawns) || !Array.isArray(r.inputs) || !Array.isArray(r.spells)) throw new Error('запись заклинания: нет spawns/inputs/spells');
  return r;
}

const CREATE_STAND = 3; // число: причина создания 3 — «стоит» (voidPosReason, cProvince::CreateMan консоли)

/** Консоль эталона после тела кадра: cProvince::CreateMan — конструктор cMan (2 Rnd: направление и сытость — порт тратит
 *  их createMan), затем клетка, поля и живое состояние из записи. */
export function applySpawn(s: GameState, prov: number, sp: MagicSpawn, ctx: Pick<SimContext, 'params' | 'rng' | 'emit'>): void {
  const p = s.save.game.realm.provinces.items[prov];
  for (const t of sp.men) {
    const m = createMan(s, p, t.caste, t.tribe, CREATE_STAND, ctx as SimContext);
    m.index = t.id;
    Object.assign(m, { x: t.x, y: t.y, dir: t.dir, xp: t.xp, food: t.food, cur: [...t.cur], bonus: [...t.bonus],
      max: t.max.map((v, k) => (v < 0 ? m.max[k] : v)) }); // −1 — нет в записи (ST max до 2026-11-26): как посчитал createMan
    const lv = liveOf(m);
    lv.rt.mode = t.mode; lv.rt.status = t.status;
    lv.mv.frame = t.frame; lv.mv.endFrame = t.endFrame;
    lv.mv.guardX = t.x; lv.mv.guardY = t.y; lv.mv.destX = -1; lv.mv.destY = -1;
  }
}

/** Заклинания ufoList порта по порядку — в формате записи (spells). */
export function portSpells(s: GameState, prov: number): string[] {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return [];
  const byId = new Map((p.magic?.spells ?? []).map(x => [x.id, x]));
  return (provLive(p).ufos ?? []).filter(isSpellUfo).map(u => byId.get(u.spell)).filter(x => !!x)
    .map(x => [x.no, x.phase, x.frame, x.totalDamage, x.cancelled ? 1 : 0, x.caster, x.target, x.targetX, x.targetY, x.posX, x.posY, x.cost].join(','));
}

/** Заклинания эталона после кадра f; кадра нет в записи (пропуск снимка) — null. */
export function recordSpells(r: MagicRecord, f: number): string[] | null {
  if (!recordFrame(r, f)) return null;
  let out: string[] = [];
  for (const [k, v] of r.spells) { if (k > f) break; out = v; }
  return out;
}

/** Люди провинции порта: номер → человек. */
export function menByIndex(s: GameState, prov: number): Map<number, Man> {
  const out = new Map<number, Man>();
  for (const l of s.save.game.realm.provinces.items[prov]?.men ?? []) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
}
