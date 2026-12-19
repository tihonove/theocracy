// Этап 77, бой: сторож «командир с приказом стоит N кадров без причины» и перебор приказов в бою (Node, воспроизводимо по сиду).
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/watch.ts <сохранение|arrive-*.tsg> <пров.> <сценарий> [кадров] [сид]
//   сценарий: rand (случайные приказы, сид) | список шагов через запятую «кадр:действие» (действия — ACTIONS ниже)
//   env: N — порог кадров (150), V — подробно, DUMP=man,f0,f1 — трасса человека
import { liveOf } from '../../../port/src/combat/live.ts';
import { fightOf } from '../../../port/src/combat/live.ts';
import { groupTargets } from '../../../port/src/app/combat-orders.ts';
import { canAttack } from '../../../port/src/app/panels/cursors.ts';
import type { Command, GameState, Man } from '../../../port/src/core/index.ts';
import { menIn, open } from './probe-home.ts';
import { COMM } from './probe-attack.ts';

const FRAME = 83333; // число: кадр провинции, мкс
const N = Number(process.env.N ?? 150); // число: порог «стоит»
const V = !!process.env.V;

export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export interface Report { kind: string; frame: number; man: number; text: string }

export async function battle(file: string, prov: number, scen: string, frames = 1500, seed = 1, wait = 5): Promise<{ reports: Report[]; log: string[] }> {
  const log: string[] = [], reports: Report[] = [];
  const say = (t: string) => { log.push(t); if (V) console.log(t); };
  const { state, runner, world } = await open(file);
  const g = state.save.game, T = g.playerTribe, P = g.realm.provinces.items[prov];
  await world.prepare(prov);
  runner.send({ type: 'enterProvince', province: prov });
  const ev = runner.stepBy(0);
  if (ev.some(e => e.type === 'unhandled')) say(`вход: ${JSON.stringify(ev.filter(e => e.type === 'unhandled'))}`);
  const fr = () => (state.screen as { frames: number }).frames;
  const alive = (m: Man) => m.cur[0] > 0 && !m.building;
  const ours = () => menIn(state, prov, T).filter(alive);
  const foes = () => P.men.flatMap((l, t) => (t !== T && l ? menIn(state, prov, t) : [])).filter(alive);
  const groups = () => P.men[T]?.groups ?? [];
  const leaderOf = (m: Man) => groups().find(gr => gr.members.includes(m))?.leader ?? null;
  const squad = (c: Man) => groups().find(gr => gr.leader === c)?.members ?? [];
  const isComm = (m: Man) => COMM.has(m.caste) || groups().some(gr => gr.leader === m);
  const R = rng(seed);
  const byIndex = (i: number) => (i ? P.men.flatMap((_, k) => menIn(state, prov, k)).find(x => x.index === i) ?? null : null);
  const pick = <X,>(a: X[]): X | undefined => (a.length ? a[Math.floor(R() * a.length)] : undefined);
  const near = (m: Man, a: Man[]) => a.reduce<Man | null>((b, x) => (!b || Math.hypot(x.x - m.x, x.y - m.y) < Math.hypot(b.x - m.x, b.y - m.y) ? x : b), null);
  const send = (c: Command) => { runner.send(c); const e = runner.stepBy(0); const u = e.filter(x => x.type === 'unhandled'); if (u.length) say(`  отказ: ${JSON.stringify(u)}`); };
  const base = { tribe: T, province: prov };
  const orderedAt = new Map<number, { f: number; what: string; x: number; y: number }>();
  const mark = (m: Man, what: string, x: number, y: number) => { orderedAt.set(m.index, { f: fr(), what, x, y }); for (const s of squad(m)) orderedAt.set(s.index, { f: fr(), what: `${what} (командир #${m.index})`, x, y }); };
  /** Правый щелчок по человеку t выделенным men (как app/combat-orders.ts manOrder) или по клетке (moveOrders). */
  const click = (men: Man[], t: Man | null, cell?: { x: number; y: number }) => {
    send({ type: 'manSelect', ...base, men: men.map(m => m.index) });
    if (t && t.tribe !== T && men.some(canAttack)) { send({ type: 'manAttack', ...base, men: men.map(m => m.index), target: t.index }); for (const m of men) mark(m, `атаковать #${t.index}`, t.x, t.y); return; }
    const to = cell ?? { x: t!.x, y: t!.y };
    const chosen = new Set(men.map(m => m.index));
    const free = men.filter(m => { const l = leaderOf(m); return !l || !chosen.has(l.index); });
    const tg = free.length > 1 ? groupTargets(free, to) : new Map(free.map(m => [m.index, to]));
    for (const m of free) { const p = tg.get(m.index)!; send({ type: 'manMove', ...base, men: [m.index], x: p.x, y: p.y }); mark(m, `идти (${p.x},${p.y})`, p.x, p.y); }
  };
  const commanders = () => ours().filter(isComm);
  const ACTIONS: Record<string, () => string> = {
    // командир с отрядом — атаковать ближайшего врага
    attack: () => { const c = pick(commanders().filter(x => squad(x).length)); const f = c && near(c, foes()); if (!c || !f) return '—'; click([c], f); return `атаковать: #${c.index} → #${f.index} c${f.caste}`; },
    // любой командир — атаковать случайного врага
    attackAny: () => { const c = pick(commanders()); const f = pick(foes()); if (!c || !f) return '—'; click([c], f); return `атаковать (случ.): #${c.index} → #${f.index}`; },
    // идти в клетку рядом с врагом
    moveFoe: () => { const c = pick(commanders()); const f = c && near(c, foes()); if (!c || !f) return '—'; const cell = { x: f.x + Math.floor(R() * 7) - 3, y: f.y + Math.floor(R() * 13) - 6 }; click([c], null, cell); return `идти к врагу: #${c.index} → (${cell.x},${cell.y})`; },
    // идти в случайную клетку врага (дальнего)
    moveFar: () => { const c = pick(commanders()); const f = pick(foes()); if (!c || !f) return '—'; click([c], null, { x: f.x, y: f.y }); return `идти далеко: #${c.index} → (${f.x},${f.y})`; },
    // в чужую постройку
    bld: () => { const c = pick(commanders()); const b = pick(P.buildings.filter(x => x.tribe !== T && x.w > 0)); if (!c || !b) return '—'; send({ type: 'manSelect', ...base, men: [c.index] }); send({ type: 'manToBuilding', ...base, men: [c.index], building: b.index }); mark(c, `в здание ${b.index}`, b.x * 2, b.y * 2); return `в здание: #${c.index} → ${b.index}`; },
    // рамкой: все командиры и одиночки — атаковать / идти
    boxAttack: () => { const us = ours().filter(m => !leaderOf(m)); const f = near(us[0], foes()); if (!us.length || !f) return '—'; click(us, f); return `рамкой атаковать: ${us.length} → #${f.index}`; },
    boxMove: () => { const us = ours().filter(m => !leaderOf(m)); const f = pick(foes()); if (!us.length || !f) return '—'; click(us, null, { x: f.x, y: f.y }); return `рамкой идти: ${us.length} → (${f.x},${f.y})`; },
    // повторный приказ самому застоявшемуся командиру
    again: () => { const c = commanders().filter(x => orderedAt.has(x.index)).sort((a, b) => (still.get(b.index) ?? 0) - (still.get(a.index) ?? 0))[0]; if (!c) return '—'; const o = orderedAt.get(c.index)!; const f = foes().find(x => x.x === o.x && x.y === o.y) ?? near(c, foes()); if (o.what.startsWith('атаковать') && f) click([c], f); else click([c], null, { x: o.x, y: o.y }); return `повтор: #${c.index} ${o.what}`; },
    guard: () => { const c = pick(commanders()); if (!c) return '—'; send({ type: 'manGuard', ...base, men: [c.index] }); return `охранять: #${c.index}`; },
    stop: () => { const c = pick(commanders()); if (!c) return '—'; send({ type: 'manStop', ...base, men: [c.index] }); return `стоп: #${c.index}`; },
    holdpos: () => { const c = pick(commanders()); if (!c) return '—'; send({ type: 'menOrder', ...base, men: [c.index], order: 'holdpos', code: 0 }); return `держать место: #${c.index}`; },
    form: () => { const c = pick(commanders().filter(x => squad(x).length)); if (!c) return '—'; const k = Math.floor(R() * 4); send({ type: 'formation', ...base, man: c.index, formation: k, code: 0x2f }); return `строй ${k}: #${c.index}`; },
    // одному из отряда (часть дерётся) — атаковать
    member: () => { const c = pick(commanders().filter(x => squad(x).length)); const m = c && pick(squad(c).filter(alive)); const f = m && near(m, foes()); if (!m || !f) return '—'; click([m], f); return `подчинённому: #${m.index} (#${c!.index}) → #${f.index}`; },
    // рамкой, потом одному командиру
    boxThenOne: () => { const r = ACTIONS.boxMove(); const c = pick(commanders()); const f = c && near(c, foes()); if (c && f) click([c], f); return `${r}; затем #${c?.index} атаковать`; },
    eachMove: () => { const cs = commanders(); for (const c of cs) { const f = near(c, foes()); if (f) click([c], null, { x: f.x, y: f.y }); } return `каждому командиру идти к ближайшему врагу: ${cs.length}`; },
    eachAttack: () => { const cs = commanders(); for (const c of cs) { const f = near(c, foes()); if (f) click([c], f); } return `каждому командиру атаковать ближайшего: ${cs.length}`; },
    spread: () => { const c = pick(commanders()); if (!c) return '—'; send({ type: 'menSpread', ...base, men: [c.index] }); return `рассыпаться: #${c.index}`; },
  };
  /** Прямой приказ: atk.<кто>.<цель> | mv.<кто>.<x>.<y> | bld.<кто>.<здание> (кто — номер или номера через +). */
  const direct = (a: string): string => {
    const [k, w, ...r] = a.split('.'); const all = menIn(state, prov, T); const men = w.split('+').map(i => all.find(m => m.index === Number(i))!).filter(Boolean);
    if (!men.length) return `нет людей ${w}`;
    if (k === 'atk') { const t = byIndex(Number(r[0])); if (!t) return `нет цели ${r[0]}`; click(men, t); return `атаковать ${w} → #${t.index} (${t.x},${t.y})`; }
    if (k === 'mv') { click(men, null, { x: Number(r[0]), y: Number(r[1]) }); return `идти ${w} → (${r[0]},${r[1]})`; }
    if (k === 'bld') { send({ type: 'manSelect', ...base, men: men.map(m => m.index) }); send({ type: 'manToBuilding', ...base, men: men.map(m => m.index), building: Number(r[0]) }); for (const m of men) mark(m, `в здание ${r[0]}`, m.x, m.y); return `в здание ${w} → ${r[0]}`; }
    return `нет действия ${a}`;
  };
  const RAND = ['attack', 'attack', 'attackAny', 'moveFoe', 'moveFoe', 'moveFar', 'bld', 'boxAttack', 'boxMove', 'again', 'again', 'guard', 'stop', 'form', 'member', 'boxThenOne', 'holdpos', 'spread'];
  for (let f = 0; f < wait; f++) runner.stepBy(FRAME);
  say(`${file.split('/').pop()} пр. ${prov}: наших ${ours().length} (командиров ${commanders().length}, отрядов ${groups().length}), чужих ${foes().length}`);
  // сторож
  const last = new Map<number, { x: number; y: number; f: number }>();
  const busy = new Map<number, number>(); // последний кадр «законного дела» (удар, выстрел, заклинание, ход)
  const still = new Map<number, number>();
  const told = new Set<string>();
  const plan = scen === 'rand' ? [] : scen.split(',').map(s => { const [f, a] = s.split(':'); return { f: Number(f), a }; });
  let nextRand = scen === 'rand' ? 20 + Math.floor(R() * 60) : Infinity;
  const probes = new Map<number, { f: number; x: number; y: number; what: string }>();
  let probeN = 0;
  const PROBE = Number(process.env.PROBE ?? 80); // число: кадров на ответ на проверочный приказ
  /** Проверочный приказ застоявшемуся командиру: по очереди «идти на 8 клеток к врагу» и «атаковать ближайшего врага». */
  const probe = (m: Man) => {
    if (probes.has(m.index) || process.env.NOPROBE) return;
    const f = near(m, foes()); if (!f) return;
    const k = Math.hypot(f.x - m.x, (f.y - m.y) / 2) || 1;
    const what = probeN++ % 2 ? 'атаковать' : 'идти';
    if (what === 'атаковать') click([m], f); else click([m], null, { x: m.x + Math.round(((f.x - m.x) * 8) / k), y: m.y + Math.round(((f.y - m.y) * 8) / k) });
    probes.set(m.index, { f: fr(), x: m.x, y: m.y, what: `${what} → #${f.index} (${f.x},${f.y})` });
    say(`${fr()}: проверка #${m.index}: ${what}`);
  };
  const tell = (kind: string, m: Man, text: string) => { const k = `${kind}:${m.index}:${Math.floor(fr() / 300)}`; if (told.has(k)) return; told.add(k); reports.push({ kind, frame: fr(), man: m.index, text }); say(`!! ${kind} кадр ${fr()}: ${text}`); };
  const st = (m: Man) => { const L = liveOf(m), ft = fightOf(m); return `#${m.index} c${m.caste} (${m.x},${m.y}) d${m.doing} m${L.rt.mode} s${L.rt.status} rs${L.mv.rsState} bw${L.mv.blockWait} 17f${L.mv.unk17f} dest(${L.mv.destX},${L.mv.destY}) uc${L.mv.userCmd ? L.mv.userCmd.cmd : '-'} at${ft.attackTarget} tg${ft.target} fa${L.mv.formAttack ?? 0}${L.mv.formBusy ? 'B' : ''}`; };
  const nb = (m: Man) => { const all = [...ours(), ...foes()]; const o: string[] = []; for (const x of all) if (x !== m && Math.abs(x.x - m.x) <= 1 && Math.abs(x.y - m.y) <= 2) o.push(`${x.tribe === T ? (leaderOf(x) === m ? 's' : 'o') : 'E'}${x.index}m${liveOf(x).rt.mode}/${liveOf(x).rt.status}`); return o.join(' '); };
  const sqSum = (c: Man) => { const h = new Map<string, number>(); for (const s of squad(c).filter(alive)) { const k = `m${liveOf(s).rt.mode}/${liveOf(s).rt.status}`; h.set(k, (h.get(k) ?? 0) + 1); } return [...h].map(([k, v]) => `${k}×${v}`).join(' '); };
  const [dm, d0, d1] = (process.env.DUMP ?? '-1,0,0').split(',').map(Number);
  let pend: Man[] = [];
  const prevMode = new Map<number, number>(), prevAt = new Map<number, number>(), prevDest = new Map<number, number[]>();
  while (fr() < frames) {
    for (const m of pend) probe(m); pend = [];
    for (const p of plan) if (p.f === fr()) say(`${fr()}: ${ACTIONS[p.a]?.() ?? direct(p.a)}`);
    if (fr() >= nextRand) { const a = pick(RAND)!; say(`${fr()}: ${ACTIONS[a]()}`); nextRand = fr() + 30 + Math.floor(R() * 150); }
    runner.stepBy(FRAME);
    const f = fr();
    if (!foes().length) { say(`${f}: врагов нет`); break; }
    if (f >= d0 && f <= d1) for (const t of P.men.flatMap((_, k) => menIn(state, prov, k))) if (t.index === dm || t.index === Number(process.env.DUMP2)) console.log(`${f} ${st(t)} hp${t.cur[0]} b${t.building} t${t.tribe} | ${nb(t)}`);
    for (const [i, pr] of probes) {
      const m = menIn(state, prov, T).find(x => x.index === i);
      if (!m || !alive(m) || m.x !== pr.x || m.y !== pr.y || [4, 5].includes(m.doing)) { if (!m || m.x !== pr.x || m.y !== pr.y || [4, 5].includes(m.doing)) probes.delete(i); continue; }
      if (f - pr.f === PROBE) tell('не-слушается', m, `${st(m)} проверочный приказ «${pr.what}» на ${pr.f}; соседи: ${nb(m)}; отряд: ${sqSum(m)}`);
    }
    for (const m of menIn(state, prov, T)) {
      if (!alive(m)) continue;
      const L = liveOf(m), l = last.get(m.index);
      { // смена режима: атака/ход сброшены — почему
        const pm = prevMode.get(m.index), pa = prevAt.get(m.index) ?? 0, pd = prevDest.get(m.index);
        if (pm === 4 && L.rt.mode !== 4 && isComm(m)) {
          const t = byIndex(pa);
          if (t && t.cur[0] > 0 && !t.building && ![2, 10].includes(t.doing)) tell('атака-сброшена-цель-жива', m, `${st(m)} цель ${st(t)} hp${t.cur[0]}; соседи: ${nb(m)}; отряд: ${sqSum(m)}`);
        }
        if (pm === 0 && L.rt.mode === 7 && isComm(m) && pd && Math.hypot(m.x - pd[0], (m.y - pd[1]) / 2) > 3) tell('ход-сброшен', m, `${st(m)} шёл в (${pd}); соседи: ${nb(m)}; отряд: ${sqSum(m)}`);
        prevMode.set(m.index, L.rt.mode); prevAt.set(m.index, fightOf(m).attackTarget); prevDest.set(m.index, [L.mv.destX, L.mv.destY]);
      }
      if (!l || l.x !== m.x || l.y !== m.y) { last.set(m.index, { x: m.x, y: m.y, f }); still.set(m.index, 0); continue; }
      if ([4, 5, 7].includes(m.doing) || (L.mv.formAttack ?? 0) >= 2) busy.set(m.index, f);
      still.set(m.index, f - l.f);
      const o = orderedAt.get(m.index);
      if (!o || o.f < l.f - 0) { /* приказ до последнего шага — смотрим только по режиму */ }
      const idle = f - Math.max(l.f, busy.get(m.index) ?? -1, o?.f ?? -1);
      const lead = leaderOf(m);
      const comm = isComm(m);
      if (!o) continue;
      const far = Math.hypot(m.x - o.x, (m.y - o.y) / 2) > 3;
      const active = L.rt.mode === 0 || L.rt.mode === 1 || L.rt.mode === 4 || L.rt.mode === 10 || !!L.mv.userCmd;
      if (comm && idle === N && far) { tell(active ? 'стоит-с-приказом' : 'стоит-приказ-сброшен', m, `${st(m)} приказ «${o.what}» на ${o.f}; соседи: ${nb(m)}; отряд: ${sqSum(m)}`); pend.push(m); }
      if (comm && f - o.f === 40 && l.f <= o.f && !active && far) tell('сброшен', m, `${st(m)} приказ «${o.what}» на ${o.f}; соседи: ${nb(m)}; отряд: ${sqSum(m)}`);
      if (lead && idle === N && far && active) tell('подчинённый-стоит', m, `${st(m)} командир ${st(lead)}; приказ «${o.what}» на ${o.f}; соседи: ${nb(m)}`);
    }
  }
  say(`конец на кадре ${fr()}: наших ${ours().length}, чужих ${foes().length}`);
  return { reports, log };
}

if (import.meta.main) {
  const [file = 'save07.tsg', prov = '35', scen = 'rand', frames = '1500', seed = '1'] = process.argv.slice(2);
  const t0 = performance.now();
  const r = await battle(file, Number(prov), scen, Number(frames), Number(seed));
  if (!V) { for (const l of r.log) if (!l.startsWith('!!')) console.log(l); for (const x of r.reports) console.log(`!! ${x.kind} ${x.frame}: ${x.text}`); }
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} с, находок ${r.reports.length}`);
}
