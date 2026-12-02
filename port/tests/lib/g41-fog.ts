// Этап 41, кусок Г: снимки тумана из памяти эталона (stages/41-verify-tails/src/g_oracle.py → out/records-g/*.json) и
// сравнение с туманом порта (view/province/fog.ts computeVisibility) на тех же местах людей.
import { existsSync, readFileSync } from 'node:fs';
import { menOf, type GameState, type Man, type Province } from '../../src/core/index.ts';

export interface OMan { index: number; tribe: number; caste: number; hp: number; building: number; x: number; y: number; doing: number;
  visionBase: number; vision: number; hideTime: number; revealTime: number; inForest: number; mode: number }
export interface OBld { index: number; tribe: number; x: number; y: number; w: number; h: number; stage: number; uc: number; seen: number;
  lit: number; placed: number; name: string | null }
export interface FogDump { tag: string; frame: number[]; prov: { viewX: number; viewY: number; selMan: number; selBld: number };
  W: number; H: number; count: string; sides: string; tribeMen: Record<string, number>; men: Record<string, OMan>; blds: Record<string, OBld> }
/** Как лежит в записи: люди — строками по menKeys. */
type RawDump = Omit<FogDump, 'men'> & { menKeys: (keyof OMan)[]; men: number[][] };

/** Снимок записи: люди — словарь по номеру. */
export function expand(r: RawDump): FogDump {
  const men: Record<string, OMan> = {};
  for (const row of r.men) { const o = Object.fromEntries(r.menKeys.map((k, i) => [k, row[i]])) as unknown as OMan; men[o.index] = o; }
  return { ...r, men };
}
/** Все снимки файла записи (fog-25.json: тег → снимок). */
export const readDumps = (f: string): Record<string, FogDump> =>
  Object.fromEntries(Object.entries(readRec<Record<string, RawDump>>(f)).map(([k, v]) => [k, expand(v)]));

export const recPath = (f: string): URL => new URL(`../../../stages/41-verify-tails/out/records-g/${f}`, import.meta.url);
export const hasRec = (f: string): boolean => existsSync(recPath(f));
export const readRec = <T>(f: string): T => JSON.parse(readFileSync(recPath(f), 'utf8')) as T;

/** 'v*3,w' → [v, v, v, w]. */
export function unrle(s: string): number[] {
  const out: number[] = [];
  for (const p of s.split(',')) { const [v, n] = p.split('*'); for (let k = 0; k < (n ? Number(n) : 1); k++) out.push(Number(v)); }
  return out;
}

const NO_POS = -1; // число: x = y = 0xffff (short −1) — места нет

/** Места людей провинции — как в снимке эталона (по номеру): клетка, постройка, hp, doing. Возврат — номера людей снимка, которых
 *  в порте нет, и людей порта, которых нет в снимке. */
export function applyMen(p: Province, d: FogDump): { missingPort: number[]; missingOracle: number[] } {
  const seen = new Set<number>(), missingPort: number[] = [];
  const all = new Map<number, Man>();
  for (const l of p.men) for (const m of menOf(l)) all.set(m.index, m);
  for (const o of Object.values(d.men)) {
    const m = all.get(o.index);
    if (!m) { missingPort.push(o.index); continue; }
    seen.add(o.index);
    m.x = o.x === NO_POS ? 0xffff : o.x; m.y = o.y === NO_POS ? 0xffff : o.y; // число: 0xffff — нет места (как в сохранении)
    m.building = o.building; m.doing = o.doing;
  }
  return { missingPort, missingOracle: [...all.keys()].filter(i => !seen.has(i)) };
}

export const provOf = (s: GameState, i: number): Province => s.save.game.realm.provinces.items[i];
