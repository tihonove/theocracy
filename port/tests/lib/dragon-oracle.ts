// Сверка дракона порта с записями эталона (этап 23): stages/23-mechanics/out/records/dragon-<id>.json — покадровые снимки
// памяти игры (stages/23-mechanics/src/dragon/dragon_oracle.py): поля cDragon / cDragonBall / cDragonSplash из ufoList, ГСЧ
// RandomServer после кадра, люди провинции в кадрах решений и взрывов, печать дракона (game.log).
//
// Способ — «шаг из состояния эталона»: для каждой пары соседних кадров (a, a+1) объект порта собирается из полей эталона в
// кадре a, делает один шаг (dragonStep / ballStep / splashStep) и сравнивается с эталоном в кадре a+1 по всем полям. ГСЧ:
// до шага дракона в том же кадре игра тратит неизвестно сколько вызовов (сеть, люди) — поэтому для кадров с Rnd ищется
// k ∈ [0, K] вызовов после состояния ГСЧ кадра a, при котором шаг порта даёт ровно кадр a+1 эталона (направление,
// задержка, случайный сдвиг — все сразу); k пишется в отчёт. Выбор цели (FUN_08176cd0) — по людям эталона в кадре a+1.
// Гибель от взрыва — люди, живые в кадре a, умершие в a+1, против burnAround-правила (радиус 11) по людям кадра a.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Man, RngState } from '../../src/core/index.ts';
import { rngNext, RNG_A, RNG_C } from '../../src/core/index.ts';
import {
  ballStep, chooseTarget, dragonStep, newDragon, DSTATE, pxToCell, splashStep, tileCounts, type Dragon, type DragonBall, type DragonEnv, type DragonSplash, type DragonUfo,
} from '../../src/combat/index.ts';

const RECORDS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../stages/23-mechanics/out/records');
const K_MAX = 400; // число: поиск вызовов ГСЧ до шага дракона в кадре (сеть 1 + люди; с запасом)
const BURN_R2 = 121; // число: ⌊√d²⌋ < 11 ⇔ d² < 121 (FUN_08179310)
const ITEMS = 9, DYING = 2, GHOST = 10; // число: племя предметов; doing

export type ODragon = Record<string, number> & { kind: 'dragon' };
export type OUfo = (Record<string, number> & { kind: 'ball' | 'splash' }) | ODragon;
export interface OFrame { f: number; rng: [number, number]; ufos: OUfo[]; others: number; men?: number[][];
  /** cMission_Dragon (m6-kill): complete, active, endDelay, finished, есть ли дракон, +0x44, флаг кольца пещеры +0x178. */
  m6?: { complete: number; active: number; endDelay: number; finished: number; dragon: boolean; ringOut: number; ring: number | null } }
export interface ORecord { id: string; how: string; err: string | null; missed: number[] | null; menFields: string[]; log: string[]; frames: OFrame[] }

export function dragonRecords(): ORecord[] {
  if (!existsSync(RECORDS)) return [];
  return readdirSync(RECORDS).filter(f => /^dragon-.*\.json$/.test(f)).sort().map(f => JSON.parse(readFileSync(resolve(RECORDS, f), 'utf8')) as ORecord);
}

const FIELDS = ['state', 'dir', 'dieDir', 'x', 'y', 'dieX', 'dieY', 'showX', 'showY', 'flyX', 'flyY', 'atkX', 'atkY', 'tgtX', 'tgtY',
  'awayX', 'awayY', 'hideX', 'hideY', 'vx', 'vy', 'frame', 'delay', 'wait', 'goalX', 'goalY', 'steps'] as const;
const FLAGS = ['found', 'live', 'dieReq', 'dying'] as const;

/** Дракон порта из полей эталона. */
export function portDragon(o: ODragon): Dragon {
  const d = { kind: 'dragon', prev: o.prev } as unknown as Dragon & Record<string, unknown>;
  for (const k of FIELDS) d[k] = o[k];
  for (const k of FLAGS) d[k] = o[k] !== 0;
  return d;
}
/** Отличия порта от эталона по полям (prev — только если эталон уже был в show/attack: до первого захода +0x14 не задан;
 *  dieDir +0x1c ctor тоже не задаёт — сравнивается, только когда смерть велена). */
export function dragonDiff(p: Dragon, o: ODragon, prevKnown: boolean): string[] {
  const out: string[] = [];
  for (const k of FIELDS) if (!(k === 'dieDir' && !o.dieReq) && (p as unknown as Record<string, number>)[k] !== o[k]) out.push(`${k}: порт ${(p as unknown as Record<string, number>)[k]}, эталон ${o[k]}`);
  for (const k of FLAGS) if (p[k] !== (o[k] !== 0)) out.push(`${k}: порт ${p[k]}, эталон ${o[k]}`);
  if (prevKnown && p.prev !== o.prev) out.push(`prev: порт ${p.prev}, эталон ${o.prev}`);
  return out;
}

/** Люди кадра как Man (поля, что читают счётчики клеток и взрыв). */
export function menOfFrame(r: ORecord, fr: OFrame): Man[] {
  const ix = (k: string) => r.menFields.indexOf(k);
  return (fr.men ?? []).map(v => ({ index: v[ix('index')], tribe: v[ix('tribe')], x: v[ix('x')] & 0xffff, y: v[ix('y')] & 0xffff, // число: short → u16 (0xffff — нет места)
    cur: [v[ix('hp')], 0, 0, 0], doing: v[ix('doing')], building: v[ix('building')], leader: v[ix('leader')] } as unknown as Man));
}

export interface StepCheck { f: number; kind: string; diff: string[]; k?: number; note?: string }
export interface DecisionCheck { f: number; td: [number, number]; total: number; C: number; logTD: [number, number] | null; logTotal: number | null; random: boolean; k: number | null }
export interface BurnCheck { f: number; oracle: number[]; port: number[] }
export interface Report { id: string; steps: StepCheck[]; decisions: DecisionCheck[]; burns: BurnCheck[]; draws: { f: number; what: string; k: number | null }[];
  compared: { dragon: number; ball: number; splash: number }; dieAt: { f: number; x: number; y: number; dir: number } | null }

const rngAt = (rng: [number, number], k: number): RngState => { const r: RngState = { count: rng[0], x: rng[1] }; for (let i = 0; i < k; i++) rngNext(r); return r; };
const envFor = (W: number, H: number, men: Man[], rng: RngState): DragonEnv & { pushed: DragonUfo[] } => {
  const pushed: DragonUfo[] = [];
  return { W, H, men: () => men, rng, province: 0, push: u => { pushed.push(u); }, pushed };
};

/** Печать FUN_08176cd0 по порядку: «Found %d man on Province. -- [ C(%d) D(%d) A(%d) ] on TD(%d,%d)». */
function logDecisions(r: ORecord): { total: number; td: [number, number] }[] {
  const out: { total: number; td: [number, number] }[] = [];
  for (const l of r.log) {
    const m = /^Found (\d+) man on Province\. -- \[ C\((-?\d+)\) D\((-?\d+)\) A\((-?\d+)\) \] on TD\((-?\d+),(-?\d+)\)/.exec(l);
    if (m) out.push({ total: +m[1], td: [+m[5], +m[6]] });
  }
  return out;
}

/** ГСЧ на k шагов назад (LCG обратим: A нечётно) — для кадра появления, где состояния «до» в записи нет. */
const A_INV = (() => { let v = RNG_A; for (let i = 0; i < 5; i++) v = Math.imul(v, (2 - Math.imul(RNG_A, v)) | 0); return v >>> 0; })(); // число: итерации Ньютона для обратного по модулю 2^32
const rngBack = (rng: [number, number], k: number): RngState => { let x = rng[1]; for (let i = 0; i < k; i++) x = Math.imul((x - RNG_C) | 0, A_INV) >>> 0; return { count: rng[0] - k, x }; };

/** Сверка записи: W, H — размер карты провинции (клеток карты); spawn — клетка карты, где миссия ставит дракона (кадр
 *  появления сверяется от newDragon: «до» в записи нет — вход в провинцию и первый кадр в одном шаге эталона). */
export function checkRecord(r: ORecord, W: number, H: number, spawn?: { x: number; y: number }): Report {
  const rep: Report = { id: r.id, steps: [], decisions: [], burns: [], draws: [], compared: { dragon: 0, ball: 0, splash: 0 }, dieAt: null };
  const logs = logDecisions(r);
  let shown = false;
  const first = r.frames.find(f => f.ufos.some(u => u.kind === 'dragon'));
  const fd = first?.ufos.find((u): u is ODragon => u.kind === 'dragon');
  if (spawn && first && fd && fd.state === DSTATE.show && fd.frame === 0) {
    const men = menOfFrame(r, first);
    let best: { k: number; diff: string[]; d: Dragon } | null = null;
    for (let k = 1; k <= K_MAX; k++) { // Rnd дракона — где-то в первом кадре: от ГСЧ после кадра назад
      const d = newDragon(spawn.x, spawn.y), e = envFor(W, H, men, rngBack(first.rng, k));
      dragonStep(d, e);
      const diff = dragonDiff(d, fd, false);
      if (!best || diff.length < best.diff.length) best = { k, diff, d };
      if (!diff.length) break;
    }
    rep.steps.push({ f: first.f, kind: 'dragon', diff: best!.diff, k: best!.k, note: 'появление' });
    rep.draws.push({ f: first.f, what: 'заход (появление)', k: best!.diff.length ? null : best!.k });
    const d = newDragon(spawn.x, spawn.y); d.dir = fd.dir;
    const ch = chooseTarget(d, tileCounts(men, W, H), W, H, rngBack(first.rng, 0));
    const lg = logs[0] ?? null;
    rep.decisions.push({ f: first.f, td: [ch.tdX, ch.tdY], total: ch.total, C: ch.C, logTD: lg?.td ?? null, logTotal: lg?.total ?? null, random: ch.random, k: best!.diff.length ? null : best!.k });
    rep.compared.dragon++;
    shown = true;
  }
  for (let i = 0; i + 1 < r.frames.length; i++) {
    const a = r.frames[i], b = r.frames[i + 1];
    if (b.f !== a.f + 1) continue;
    const ad = a.ufos.find((u): u is ODragon => u.kind === 'dragon'), bd = b.ufos.find((u): u is ODragon => u.kind === 'dragon');
    if (ad && bd) {
      if (ad.state !== DSTATE.none) shown = true;
      const draws = (ad.state === DSTATE.none && ad.delay === 0) || (ad.state === DSTATE.hide && bd.state === DSTATE.none);
      const decide = ad.state === DSTATE.none && ad.delay === 0;
      const men = decide ? menOfFrame(r, b) : [];
      let best: { k: number | null; d: Dragon; pushed: DragonUfo[]; diff: string[] } | null = null;
      for (let k = 0; k <= (draws ? K_MAX : 0); k++) {
        const d = portDragon(ad), e = envFor(W, H, men, rngAt(a.rng, k));
        dragonStep(d, e);
        // шаг 13 того же кадра: Check миссии велит умереть (dragonDie: +0x2c, +0x30, +0x1c, +0x22) — после шага дракона
        if (bd.dieReq && !ad.dieReq) { d.dieX = bd.dieX; d.dieY = bd.dieY; d.dieDir = bd.dieDir; d.dieReq = true; }
        const diff = dragonDiff(d, bd, shown);
        if (!best || diff.length < best.diff.length) best = { k: draws ? k : null, d, pushed: e.pushed, diff };
        if (!diff.length) break;
      }
      rep.steps.push({ f: b.f, kind: 'dragon', diff: best!.diff, ...(best!.k !== null ? { k: best!.k } : {}) });
      rep.compared.dragon++;
      if (draws) rep.draws.push({ f: b.f, what: decide ? 'заход' : 'задержка', k: best!.diff.length ? null : best!.k });
      if (decide) {
        const d = portDragon(ad);
        d.dir = bd.dir;
        const ch = chooseTarget(d, tileCounts(men, W, H), W, H, rngAt(a.rng, (best!.k ?? 0) + 1));
        const lg = logs[rep.decisions.length] ?? null; // печать — по порядку заходов (появление — первым)
        rep.decisions.push({ f: b.f, td: [ch.tdX, ch.tdY], total: ch.total, C: ch.C, logTD: lg?.td ?? null, logTotal: lg?.total ?? null, random: ch.random, k: best!.diff.length ? null : best!.k });
      }
      const fired = best!.pushed.find((u): u is DragonBall => u.kind === 'ball');
      if (fired) { // новый шар: старт, цель, шагов; если вставлен не последним — у эталона он уже шагнул в этом кадре
        const o = [...b.ufos].reverse().find(u => u.kind === 'ball');
        const p = { ...fired };
        if (o && o.frame === 1) ballStep(p, envFor(W, H, [], rngAt(a.rng, 0)));
        const diff = !o ? ['шар не появился у эталона'] : (['sx', 'sy', 'tx', 'ty', 'x', 'y', 'frame', 'steps'] as const).filter(k => p[k] !== o[k]).map(k => `${k}: порт ${p[k]}, эталон ${o[k]}`);
        rep.steps.push({ f: b.f, kind: 'fire', diff, note: o?.frame === 1 ? 'шагнул в кадре выстрела' : 'ждёт кадра' });
      }
      if (bd.state === DSTATE.die && ad.state !== DSTATE.die) rep.dieAt = { f: b.f, x: bd.x, y: bd.y, dir: bd.dir };
    }
    // шар и взрыв: по порядку в списке (новые — в хвост)
    const ao = a.ufos.filter(u => u.kind !== 'dragon'), bo = b.ufos.filter(u => u.kind !== 'dragon');
    let j = 0;
    for (const u of ao) {
      const e = envFor(W, H, [], rngAt(a.rng, 0));
      if (u.kind === 'ball') {
        const p: DragonBall = { kind: 'ball', sx: u.sx, sy: u.sy, tx: u.tx, ty: u.ty, x: u.x, y: u.y, frame: u.frame, wait: u.wait, steps: u.steps };
        const gone = ballStep(p, e);
        if (gone) { const s = e.pushed[0] as DragonSplash; if (!bo.some(x => x.kind === 'splash' && x.x === s.x && x.y === s.y && x.frame <= 1)) rep.steps.push({ f: b.f, kind: 'ball', diff: ['взрыв порта не найден у эталона'] }); rep.compared.ball++; continue; }
        const o = bo[j++];
        const diff = !o || o.kind !== 'ball' ? ['шар пропал у эталона'] : (['x', 'y', 'frame', 'wait', 'steps'] as const).filter(k => p[k] !== o[k]).map(k => `${k}: порт ${p[k]}, эталон ${o[k]}`);
        rep.steps.push({ f: b.f, kind: 'ball', diff }); rep.compared.ball++;
      } else if (u.kind === 'splash') {
        const p: DragonSplash = { kind: 'splash', x: u.x, y: u.y, frame: u.frame, wait: u.wait };
        let burnAt: { x: number; y: number } | null = null;
        const gone = splashStep(p, e, (x, y) => { burnAt = { x, y }; return 0; });
        if (burnAt) {
          const c = burnAt as { x: number; y: number }, men0 = a.men ? menOfFrame(r, a) : [], men1 = b.men ? menOfFrame(r, b) : [];
          const alive = (m: Man) => m.cur[0] > 0 && m.doing !== DYING && m.doing !== GHOST;
          const sx = (v: number) => (v << 16) >> 16; // число: short
          const port = men0.filter(m => alive(m) && m.tribe !== ITEMS && (sx(m.x) - c.x) ** 2 + (sx(m.y) - c.y) ** 2 < BURN_R2).map(m => m.index).sort((x, y) => x - y); // число: квадрат
          const now = new Map(men1.map(m => [m.index, m]));
          const oracle = men0.filter(m => alive(m) && now.has(m.index) && !alive(now.get(m.index)!)).map(m => m.index).sort((x, y) => x - y);
          rep.burns.push({ f: b.f, oracle, port });
        }
        if (gone) { rep.compared.splash++; continue; }
        const o = bo[j++];
        const diff = !o || o.kind !== 'splash' ? ['взрыв пропал у эталона'] : (['frame', 'wait'] as const).filter(k => p[k] !== o[k]).map(k => `${k}: порт ${p[k]}, эталон ${o[k]}`);
        rep.steps.push({ f: b.f, kind: 'splash', diff }); rep.compared.splash++;
      }
    }
  }
  return rep;
}

/** Клетка людей центра взрыва (для отчёта). */
export const burnCenter = (x: number, y: number) => pxToCell(x, y);
