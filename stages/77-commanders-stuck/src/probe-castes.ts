// Этап 77, критерий 3: те же приказы «особым» кастам (герои, жрецы, погонщики с ламами, всадники Lovas и их командир MainKnight)
// в сохранениях человека и в собранных (всадники — work/77-commanders-stuck/c77-riders.tsg, src/probe-77b.ts march).
// Своя провинция: вход, 5 кадров, приказ одному человеку касты (из самых зажатых своими): «идти» за ~15 клеток, «в постройку»
// (ближайшая своя постройка, не та, где стоит), в save07/35 (атака) — «атаковать» ближайшего врага. Цель «идти» — свой в 10…60 клетках. Итог: шагнул ли за 150 кадров,
// кадров в охране, отказов пути (rsState 4) подряд в конце.
//   node --import ./src/alias.ts src/probe-castes.ts [save07 | /путь/без/.tsg] [провинция]
import { CASTES, menOf, type Man } from '../../../port/src/core/index.ts';
import { liveOf, MODE } from '../../../port/src/combat/live.ts';
import { step } from '../../../port/src/combat/grid.ts';
import { open } from './probe-home.ts';
const KIND: Record<string, RegExp> = { hero: /_Hero$/, priest: /Priest/, driver: /^LamaDriver$/, rider: /^Lovas$/, knight: /^MainKnight$/ };
const [save = 'save07', prov = ''] = process.argv.slice(2);
const FRAME = 83333; // число: кадр провинции, мкс
async function scene(P: number, kind: string, order: 'move' | 'bld' | 'attack') {
  const { state, runner, world } = await open(`${save}.tsg`);
  const T = state.save.game.playerTribe;
  runner.send({ type: 'resume' }); runner.stepBy(0);
  await world.prepare(P);
  runner.send({ type: 'enterProvince', province: P }); runner.stepBy(0);
  for (let k = 0; k < 5; k++) runner.stepBy(FRAME);
  const p = state.save.game.realm.provinces.items[P], l = p.men[T];
  const all = p.men.flatMap(x => (x ? menOf(x) : []));
  const mine = menOf(l).filter(m => m.cur[0] > 0 && !m.building && m.x !== 0xffff && KIND[kind].test(CASTES[m.caste] ?? ''));
  if (!mine.length) return null;
  const busy = (m: Man) => [0, 1, 2, 3, 4, 5, 6, 7].filter(d => { const n = step(m.x, m.y, d); return all.some(o => o.x === n.x && o.y === n.y && !o.building); }).length;
  const m = mine.sort((a, b) => busy(b) - busy(a) || (l.groups.find(g => g.leader === b)?.members.length ?? 0) - (l.groups.find(g => g.leader === a)?.members.length ?? 0))[0];
  const team = l.groups.find(g => g.leader === m)?.members ?? [];
  const nb = busy(m), x0 = m.x, y0 = m.y;
  let cmd: object | null = null, what = '';
  if (order === 'move') { // цель — клетка своего человека в 10…60 клетках (проходима: он там стоит), ближе к 15
    const d = (o: Man) => Math.hypot(o.x - m.x, (o.y - m.y) / 2); // число: y людей — шаг 2
    const t = menOf(l).filter(o => !o.building && o.x !== 0xffff && d(o) >= 10 && d(o) <= 60).sort((a, b) => Math.abs(d(a) - 15) - Math.abs(d(b) - 15))[0]; // число: клеток
    if (!t) return null;
    cmd = { type: 'manMove', tribe: T, province: P, men: [m.index], x: t.x, y: t.y }; what = `(${t.x},${t.y})`;
  }
  if (order === 'bld') {
    const b = p.buildings.filter(b => b.tribe === T && b.index !== m.building).sort((a, c) => Math.hypot(a.x * 3 - m.x, a.y * 3 - m.y) - Math.hypot(c.x * 3 - m.x, c.y * 3 - m.y))[0]; // число: клетка карты = 3 клетки людей
    if (!b) return null;
    cmd = { type: 'manToBuilding', tribe: T, province: P, men: [m.index], building: b.index }; what = `здание ${b.index}`;
  }
  if (order === 'attack') {
    const e = all.filter(o => o.tribe !== T && o.tribe !== 9 && o.cur[0] > 0 && !o.building && o.x !== 0xffff).sort((a, b) => Math.hypot(a.x - m.x, (a.y - m.y) / 2) - Math.hypot(b.x - m.x, (b.y - m.y) / 2))[0]; // число: племя 9 — предметы
    if (!e) return null;
    cmd = { type: 'manAttack', tribe: T, province: P, men: [m.index], target: e.index }; what = `враг ${e.index} (${e.x},${e.y})`;
  }
  runner.send({ type: 'manSelect', tribe: T, province: P, men: [m.index] });
  runner.send(cmd as never); runner.stepBy(0);
  let moved = -1, guard = 0, rs4 = 0, teamMoved = 0;
  const t0 = team.map(x => `${x.x},${x.y}`);
  for (let k = 1; k <= 150; k++) {
    runner.stepBy(FRAME);
    const L = liveOf(m);
    if (L.rt.mode === MODE.guard) guard++;
    rs4 = L.mv.rsState === 4 ? rs4 + 1 : 0;
    if (moved < 0 && (m.x !== x0 || m.y !== y0 || m.building)) moved = k;
  }
  teamMoved = team.filter((x, i) => `${x.x},${x.y}` !== t0[i]).length;
  const L = liveOf(m);
  const ring = [0, 1, 2, 3, 4, 5, 6, 7].map(d => { const n = step(m.x, m.y, d); const o = all.find(x => x.x === n.x && x.y === n.y && !x.building); return o ? `${CASTES[o.caste]}:${liveOf(o).rt.mode}/${liveOf(o).rt.status}` : '.'; }).join(' ');
  return (moved < 0 ? `  [соседи: ${ring}]\n` : '') + `${save}/${P} ${kind} ${CASTES[m.caste]}#${m.index}${team.length ? `+${team.length}` : ''} соседей ${nb}/8, ${order} ${what}: шаг ${moved < 0 ? 'НЕТ' : `кадр ${moved}`}, охрана ${guard}, rs4 в конце ${rs4}${team.length ? `, отряд сдвинулся ${teamMoved}/${team.length}` : ''}; итог mode ${L.rt.mode} st ${L.rt.status}${m.building ? ` в здании ${m.building}` : ''}`;
}
const provs: [number, string[], ('move' | 'bld' | 'attack')[]][] = prov ? [[Number(prov), Object.keys(KIND), ['move', 'bld', 'attack']]] : [];
for (const [P, kinds, orders] of provs) for (const k of kinds) for (const o of orders) { const r = await scene(P, k, o); if (r) console.log(r); }
