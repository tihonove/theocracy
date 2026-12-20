// Этап 77: проба пути человека в Node — армия с командирами из своей провинции идёт на чужую (march → Enter), вход игрока
// (enterProvince), приказы разным выделениям (идти к врагу / атаковать врага / строй / повышение); кто получил приказ и стоит,
// пока воины идут. Состояние «армия пришла» кэшируется в work/77-commanders-stuck/arrive-*.tsg (в git нет).
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/probe-attack.ts save01.tsg 8 [to|auto] [variant] [wait]
//   variant: <выделение>-<приказ>[-f<строй>][-prom]; выделение comm | mix | sold | one (один командир); приказ move | attack | bld
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { routeDays } from '../../../port/src/realm/route.ts';
import { ROUTE } from '../../../port/src/realm/model.ts';
import { saveGame, type GameState, type Man } from '../../../port/src/core/index.ts';
import { desc, menIn, open } from './probe-home.ts';

export const WORK = `${process.env.HOME}/workspace/theocracy/work/77-commanders-stuck`;
export const COMM = new Set([10, 30, 33, 34, 35, 36, 37]); // число: касты-командиры (Comm1, …)
const FRAME = 83333; // число: кадр провинции, мкс
const V = !!process.env.V;

export function targets(s: GameState, from: number): { to: number; days: number }[] {
  const g = s.save.game, realm = g.realm, src = realm.provinces.items[from];
  const out: { to: number; days: number }[] = [];
  realm.provinces.items.forEach((p, i) => {
    if (p.owner === g.playerTribe || p.town < 0) return;
    const r = routeDays(realm, g.tribes, src.town, p.town, g.playerTribe, ROUTE.enter);
    if (r.next >= 0) out.push({ to: i, days: r.days });
  });
  return out.sort((a, b) => a.days - b.days);
}

/** Армия провинции from (командиры с отрядами и бойцы; `ids` — только эти) — отрядом на to; сутки до прихода (осады своих — войти и выйти). */
export async function arrive(save: string, from: number, to: number, ids?: readonly number[]): Promise<{ file: string; log: string[] } | null> {
  mkdirSync(WORK, { recursive: true });
  const file = `${WORK}/arrive-${save.replace(/\W/g, '')}-${from}-${to}.tsg`;
  const log: string[] = [];
  const say = (t: string) => { log.push(t); if (V) console.log(t); };
  if (from === to) return { file: save, log };
  if (existsSync(file)) return { file, log };
  const { state, runner, world } = await open(save);
  const g = state.save.game, realm = g.realm, T = g.playerTribe;
  runner.send({ type: 'resume' }); runner.stepBy(0);
  const men0 = menIn(state, from, T).filter(m => m.cur[0] > 0 && !m.building);
  const lead = new Set(state.save.game.realm.provinces.items[from].men[T].groups.flatMap(gr => [gr.leader, ...gr.members]));
  const army = ids ? men0.filter(m => ids.includes(m.index)) // заданные (лидер — с отрядом: march берёт отряд целиком)
    : men0.filter(m => COMM.has(m.caste) || lead.has(m) || [6, 1, 26, 28, 17, 18, 33, 34, 35, 2, 23, 29].includes(m.caste));
  if (!army.length) return null;
  runner.send({ type: 'march', tribe: T, from, to, count: army.length, men: army.map(m => m.index) });
  const e0 = runner.stepBy(0);
  if (e0.some(e => e.type === 'unhandled')) { say(`march: ${JSON.stringify(e0.filter(e => e.type === 'unhandled'))}`); return null; }
  say(`${save}: из ${from} в ${to} (владелец ${realm.provinces.items[to].owner}), армия ${army.length} (комм ${army.filter(m => COMM.has(m.caste)).length})`);
  let days = 0, iters = 0;
  const P = realm.provinces.items[to];
  while (days < 150 && !P.underAttack && P.owner !== T && iters++ < 400) {
    const ev = runner.stepBy(realm.msPerDay * 1000);
    for (const e of ev) if (e.type === 'days') days += (e as { count: number }).count;
    if (runner.halted || state.flow !== 'playing') { say(`стоп: ${state.flow}`); return null; }
    if (realm.unk5c0 && !P.underAttack) {
      const o = realm.provinces.items.findIndex(x => x.underAttack);
      if (o < 0) break;
      await world.prepare(o);
      runner.send({ type: 'enterProvince', province: o }); runner.stepBy(0); runner.stepBy(FRAME);
      runner.send({ type: 'leaveProvince' }); runner.stepBy(0);
      runner.send({ type: 'resume' }); runner.stepBy(0);
      say(`  осада ${o}: вошли и вышли`);
    }
  }
  say(`через ${days} суток: под атакой ${P.underAttack}, владелец ${P.owner}`);
  if (!P.underAttack) return null;
  writeFileSync(file, saveGame(state));
  return { file, log };
}

export interface Run { log: string[]; stuck: string[]; ok: boolean }

export async function attackRun(file: string, to: number, variant: string, wait = 60, frames = 400): Promise<Run> {
  const log: string[] = [], stuck: string[] = [];
  const say = (t: string) => { log.push(t); if (V) console.log(t); };
  const { state, runner, world } = await open(file);
  const g = state.save.game, T = g.playerTribe, P = g.realm.provinces.items[to];
  await world.prepare(to);
  runner.send({ type: 'enterProvince', province: to });
  const e1 = runner.stepBy(0);
  if (e1.some(e => e.type === 'unhandled')) say(`вход: ${JSON.stringify(e1.filter(e => e.type === 'unhandled'))}`);
  for (let f = 0; f < wait; f++) runner.stepBy(FRAME);
  const ours = () => menIn(state, to, T).filter(m => m.cur[0] > 0 && !m.building);
  const foes = () => P.men.flatMap((l, t) => (t !== T && l ? menIn(state, to, t) : [])).filter(m => m.cur[0] > 0 && !m.building);
  const [selK, ord, ...opts] = variant.split('-');
  if (opts.includes('prom')) { // повысить бойцов-одиночек (труба 0x23) — 3 человека
    const cand = ours().filter(m => [6, 1, 26].includes(m.caste) && !P.men[T].groups.some(gr => gr.members.includes(m))).slice(0, 3);
    if (cand.length) { runner.send({ type: 'menOrder', tribe: T, province: to, men: cand.map(m => m.index), order: 'promote', code: 0x23 }); runner.stepBy(0); runner.stepBy(FRAME); }
    say(`повышено: ${cand.map(m => m.index).join(',')}`);
  }
  const us = ours();
  const memb = new Set(P.men[T].groups.flatMap(gr => gr.members));
  say(`в провинции наших ${us.length} (комм ${us.filter(m => COMM.has(m.caste)).length}), чужих ${foes().length}; кадр ${wait}`);
  if (!us.length) return { log, stuck, ok: false };
  const comms = us.filter(m => COMM.has(m.caste));
  const fo = opts.find(o => /^f\d$/.test(o));
  if (fo) { for (const c of comms) runner.send({ type: 'formation', tribe: T, province: to, man: c.index, formation: Number(fo[1]) }); runner.stepBy(0); }
  const sel = selK === 'comm' ? comms : selK === 'one' ? comms.slice(0, 1) : selK === 'mix' ? us.filter(m => !memb.has(m)) : selK === 'all' ? us : us.filter(m => !COMM.has(m.caste) && !memb.has(m));
  if (!sel.length) { say('выделение пусто'); return { log, stuck, ok: false }; }
  const cx = sel.reduce((a, m) => a + m.x, 0) / sel.length, cy = sel.reduce((a, m) => a + m.y, 0) / sel.length;
  const fs = foes();
  const foe = fs.length ? fs.reduce((b, m) => (Math.hypot(m.x - cx, m.y - cy) < Math.hypot(b.x - cx, b.y - cy) ? m : b)) : null;
  const bld = P.buildings.filter(b => b.tribe !== T && b.w > 0).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
  const away = us.reduce((b, m) => (Math.hypot(m.x - cx, m.y - cy) > Math.hypot(b.x - cx, b.y - cy) ? m : b)); // дома врага нет — к дальнему своему
  let tx = foe?.x ?? away.x, ty = foe?.y ?? away.y;
  runner.send({ type: 'manSelect', tribe: T, province: to, men: sel.map(m => m.index) });
  if (ord === 'attack' && foe) runner.send({ type: 'manAttack', tribe: T, province: to, men: sel.map(m => m.index), target: foe.index });
  else if (ord === 'bld' && bld) { tx = bld.x * 2; ty = bld.y * 2; runner.send({ type: 'manToBuilding', tribe: T, province: to, men: sel.map(m => m.index), building: bld.index }); }
  else if (ord === 'far') { // в дальний конец провинции (клетка чужого, самого дальнего)
    const far = fs.length ? fs.reduce((b, m) => (Math.hypot(m.x - cx, m.y - cy) > Math.hypot(b.x - cx, b.y - cy) ? m : b)) : away;
    tx = far.x; ty = far.y; runner.send({ type: 'manMove', tribe: T, province: to, men: sel.map(m => m.index), x: tx, y: ty });
  } else runner.send({ type: 'manMove', tribe: T, province: to, men: sel.map(m => m.index), x: tx, y: ty });
  const e2 = runner.stepBy(0);
  if (e2.some(e => e.type === 'unhandled')) say(`приказ: ${JSON.stringify(e2.filter(e => e.type === 'unhandled'))}`);
  say(`вариант ${variant}: выделено ${sel.length} (комм ${sel.filter(m => COMM.has(m.caste)).length}), цель (${tx},${ty}) от (${cx.toFixed(0)},${cy.toFixed(0)})${foe ? ` враг #${foe.index} c${foe.caste}` : ''}`);
  const hist = new Map<number, [number, number][]>(us.map(m => [m.index, [[m.x, m.y]]]));
  for (let f = 1; f <= frames; f++) {
    runner.stepBy(FRAME);
    if (f % 25 === 0) {
      const by = new Map(ours().map(m => [m.index, m]));
      for (const m of us) { const n = by.get(m.index); hist.get(m.index)!.push(n ? [n.x, n.y] : [-1, -1]); }
    }
  }
  const by = new Map(menIn(state, to, T).map(m => [m.index, m]));
  const path = (i: number) => { const h = hist.get(i)!.filter(p => p[0] >= 0); let d = 0; for (let k = 1; k < h.length; k++) d += Math.hypot(h[k][0] - h[k - 1][0], h[k][1] - h[k - 1][1]); return d; };
  const selC = sel.filter(m => COMM.has(m.caste)), others = us.filter(m => !COMM.has(m.caste) && (sel.includes(m) || memb.has(m)));
  const med = (a: number[]) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
  const sMed = med(others.map(m => path(m.index)));
  const cPaths = selC.map(m => path(m.index));
  const dig = (ms: Man[]) => { let h = 0; for (const m of ms) { const n = by.get(m.index); h = (Math.imul(h, 31) + (n ? n.x * 1000 + n.y + n.building * 7 : 1)) | 0; } return (h >>> 0).toString(16); };
  say(`след: комм ${dig(us.filter(m => COMM.has(m.caste)))} все ${dig(us)}`);
  say(`итог: путь командиров ${cPaths.map(d => d.toFixed(0)).join(',')}; медиана пути воинов ${sMed.toFixed(0)} (${others.length})`);
  for (const m of selC) {
    const n = by.get(m.index);
    if (!n || n.cur[0] <= 0 || n.building) continue;
    const d = path(m.index), far = Math.hypot(n.x - tx, n.y - ty);
    const h = hist.get(m.index)!.slice(-6);
    const still = h.every(p => p[0] === h[0][0] && p[1] === h[0][1]);
    if ((d < 3 && sMed > 10 && far > 6) || (still && far > 12 && foes().length)) { // стоит с начала / встал далеко от цели
      const t = `${variant} w${wait}: ${desc(n)} путь ${d.toFixed(0)} до цели ${far.toFixed(0)} (воины ${sMed.toFixed(0)})`;
      stuck.push(t); say('  СТОИТ ' + t);
    }
  }
  return { log, stuck, ok: true };
}

if (import.meta.main) {
  const [save = 'save01.tsg', from = '8', to = 'auto', variant = 'comm-move', wait = '60'] = process.argv.slice(2);
  const { state } = await open(save);
  const tgt = to === 'auto' ? targets(state, Number(from))[0].to : Number(to);
  const a = await arrive(save, Number(from), tgt);
  if (!a) { console.log('не пришли'); process.exit(1); }
  for (const l of a.log) console.log(l);
  const t0 = performance.now();
  const r = await attackRun(a.file, tgt, variant, Number(wait));
  if (!V) for (const l of r.log) console.log(l);
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} с`);
}
