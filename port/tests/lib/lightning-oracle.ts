// Молния против эталона (этап 23): бои stages/23-mechanics/src/lightning/lightning_oracle.py — копейщик с Spears of Lightning
// против врагов в провинции 25. Записи: work/23-mechanics/lightning/<L>/rep<k>/{meta.json, trace.jsonl} (формат боёв этапа 8,
// в кадре ещё ufoList: молнии {frame, x, y}, снаряды {shooter, target}), старт <L>/start.tsg; срезы в git —
// stages/23-mechanics/out/records/lightning-<L>-rep<k>.json.
//
// Две сверки:
//  1. «объект» (по срезам в git): каждая молния эталона в кадре a → шаг порта (cLightningUFO::vslot2) → её поля в кадре a+1;
//     новая молния — в точке клетки цели владельца (ctor 0x820dd80, клетка цели на конец прошлого кадра: свои (племя 0)
//     ходят первыми) и перед своим копьём в ufoList (бросок: vslot4 в ctor cMissile, до постановки снаряда);
//  2. «бой» (по трассе в work): старт → вход → враги в кадр и на клетки эталона → кадры порта; каждый кадр — люди (как бои
//     этапа 8) и молнии в ufoList (кадр, точка, порядок среди снарядов) до первого расхождения людей.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellPx, isLightningUfo, isMissile, lightningStep, provLive, type LightningUfo, type Ufo } from '../../src/combat/index.ts';
import { cloneSim, diff, frameOf, hasAnim, recordPhases, fitPhases, setPhase, simToSpawn, step, HOME, type Meta, type Rec, type Row, type Sim } from './battles.ts';
import { workDir } from './data.ts';

export const LIGHTNING_WORK = join(workDir(), '23-mechanics/lightning');
const RECORDS = join(import.meta.dirname, '../../../stages/23-mechanics/out/records');
const FIT = 60; // число: окно подбора фаз (как бои этапа 8)

/** ufoList эталона: молния, снаряд, прочее. */
export type OUfo = { k: 'L'; frame: number; x: number; y: number } | { k: 'spear' | 'arrow'; shooter: number; target: number } | { k: 'other'; vt: number };
export interface LRow extends Row { ufos: OUfo[] | null }
export interface LMeta extends Meta { specialHits: number; lightnings: number; born: [number, [number, number, number][]][] }
export interface LRec extends Rec { meta: LMeta; trace: LRow[] }

/** Записи боёв из work (нет каталога — пусто: тест пропускается). */
export function lightningRecords(): LRec[] {
  if (!existsSync(LIGHTNING_WORK)) return [];
  const out: LRec[] = [];
  for (const b of readdirSync(LIGHTNING_WORK).filter(d => /^L\d+$/.test(d)).sort())
    for (const rep of readdirSync(join(LIGHTNING_WORK, b)).filter(d => /^rep\d+$/.test(d)).sort()) {
      const d = join(LIGHTNING_WORK, b, rep);
      if (!existsSync(join(d, 'meta.json')) || !existsSync(join(d, 'trace.jsonl'))) continue;
      const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as LMeta;
      if (!meta.ok || meta.frameOrder == null) continue;
      out.push({ meta, trace: readFileSync(join(d, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as LRow), start: join(LIGHTNING_WORK, b, 'start.tsg') });
    }
  return out;
}

/** Срез в git (records): кадры с молнией или снарядом (и соседние); люди — [номер, племя, x, y, HP, doing, цель, ATT]. */
export interface Slice { id: string; desc: string; own: number[]; foe: number[]; specialHits: number; lightnings: number; missing: number;
  frames: { f: number; ufos: OUfo[]; men: [number, number, number, number, number, number, number, number][] }[] }
export function lightningSlices(): Slice[] {
  if (!existsSync(RECORDS)) return [];
  return readdirSync(RECORDS).filter(f => /^lightning-.*\.json$/.test(f)).sort().map(f => JSON.parse(readFileSync(join(RECORDS, f), 'utf8')) as Slice);
}

const lightOf = (u: OUfo[] | null) => (u ?? []).filter((x): x is Extract<OUfo, { k: 'L' }> => x.k === 'L').map(x => ({ lightning: x.frame, x: x.x, y: x.y }));

/** Сверка 1 («объект»): шаги и появления. */
export interface ObjReport { steps: number; stepDiffs: string[]; born: number; bornDiffs: string[]; beforeSpear: number }
export function checkSlice(sl: Slice): ObjReport {
  const r: ObjReport = { steps: 0, stepDiffs: [], born: 0, bornDiffs: [], beforeSpear: 0 };
  const byF = new Map(sl.frames.map(x => [x.f, x]));
  for (const cur of sl.frames) {
    const prev = byF.get(cur.f - 1);
    if (!prev) continue;
    // шаг: молнии прошлого кадра (по порядку) → шаг порта → оставшиеся = первые молнии этого кадра
    const mine: LightningUfo[] = lightOf(prev.ufos).map(u => ({ ...u }));
    const left = mine.filter(u => !lightningStep(u));
    const now = lightOf(cur.ufos);
    r.steps += mine.length;
    const head = now.slice(0, left.length);
    if (JSON.stringify(head) !== JSON.stringify(left)) r.stepDiffs.push(`${cur.f}: порт ${JSON.stringify(left)} ≠ эталон ${JSON.stringify(head)}`);
    // новые: в хвосте; точка — клетка цели владельца (атакующий — свой, племя 0, с целью) на конец прошлого кадра
    for (const u of now.slice(left.length)) {
      r.born++;
      if (u.lightning !== 1) r.bornDiffs.push(`${cur.f}: новая молния в кадре ${u.lightning} (порт: 1 — родилась в шаге 9, шагнула в шаге 11)`);
      const owners = cur.men.filter(m => sl.own.includes(m[0]) && m[6]);
      const cells = owners.map(o => prev.men.find(m => m[0] === o[6])).filter(Boolean).map(t => cellPx(t![2], t![3]));
      if (!cells.some(([x, y]) => x === u.x && y === u.y)) r.bornDiffs.push(`${cur.f}: молния (${u.x},${u.y}) не в клетке цели [${JSON.stringify(cells)}]`);
      const all = cur.ufos ?? [], i = all.findIndex(x => x.k === 'L' && x.x === u.x && x.y === u.y && x.frame === u.lightning);
      if (all[i + 1] && all[i + 1].k === 'spear') r.beforeSpear++;
    }
  }
  return r;
}

/** Сверка 2 («бой»): кадры порта против трассы. first — первый кадр расхождения людей (last — нет), lightFirst — молний. */
export interface BattleReport { last: number; first: number; firstWho: string; lightFirst: number; lightWho: string; lightFrames: number; portBorn: number; oracleBorn: number }
const portLights = (sim: Sim): { lightning: number; x: number; y: number }[] =>
  (provLive(sim.s.save.game.realm.provinces.items[HOME]).ufos ?? []).filter(isLightningUfo).map(u => ({ lightning: u.lightning, x: u.x, y: u.y }));
/** Порядок вида объектов ufoList: L — молния, M — снаряд. */
const order = (u: readonly (Ufo | OUfo)[]): string => u.map(x => ('k' in x && typeof x.k === 'string' ? (x.k === 'L' ? 'L' : x.k === 'other' ? '' : 'M') : isLightningUfo(x as Ufo) ? 'L' : isMissile(x as Ufo) ? 'M' : '')).join('');

export async function replay(rec: LRec): Promise<BattleReport> {
  const base = await simToSpawn(rec);
  const ids = [...rec.meta.own, ...rec.meta.foe];
  const last = rec.trace.at(-1)!.f - 1; // число: последний кадр записи — во время выхода в Realm (как бои этапа 8)
  const { ids: fids, ph } = hasAnim(rec) ? recordPhases(base, rec, ids) : fitPhases(base, rec, ids, Math.min(last, rec.meta.frameOrder! + FIT));
  const sim = cloneSim(base);
  sim.late = new Map(base.late);
  fids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
  const byF = new Map(rec.trace.map(r => [r.f, r]));
  const r: BattleReport = { last, first: last, firstWho: '', lightFirst: last, lightWho: '', lightFrames: 0, portBorn: 0, oracleBorn: 0 };
  while (frameOf(sim) < last) {
    step(sim);
    const f = frameOf(sim), row = byF.get(f);
    if (!row) continue;
    const pl = portLights(sim), ol = lightOf(row.ufos);
    r.portBorn += pl.filter(u => u.lightning === 1).length; // число: новая — кадр 1 на конец кадра
    r.oracleBorn += ol.filter(u => u.lightning === 1).length;
    if (f < r.first) for (const id of ids) {
      const m = sim.men.get(id), t = row.men[String(id)];
      if (!m || !t) continue;
      const d = diff(m, t);
      if (d.length && f < r.first) { r.first = f; r.firstWho = `${id}:${d.join(',')}`; }
    }
    if (f >= r.first) continue;
    if (pl.length || ol.length) r.lightFrames++;
    const po = order(provLive(sim.s.save.game.realm.provinces.items[HOME]).ufos ?? []), oo = order(row.ufos ?? []);
    if (r.lightFirst === last && (JSON.stringify(pl) !== JSON.stringify(ol) || po !== oo)) { r.lightFirst = f; r.lightWho = `порт ${po} ${JSON.stringify(pl)} ≠ эталон ${oo} ${JSON.stringify(ol)}`; }
  }
  return r;
}
