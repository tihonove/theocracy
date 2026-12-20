// Этап 77, заход 2 (validation-1.md, кр. 1 и 3): перебор в Node — тревога, палатка, строи 0…3 (F9–F12), всадники.
// Каждая сцена: вход, N кадров, приказ (как ввод app/combat-orders.ts: один — manMove/manAttack; рамка — групповой groupTargets),
// дальше кадры; итог — кадр первого шага командира (от кадра приказа), кадров в Guard, отказов пути (rsState 4) подряд, сколько
// подчинённых сменили клетку, тревога (hostilesPresent) в кадре приказа.
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/probe-77b.ts alarm|forms|tent|tenthuman|riders|march|save
// Итоги — work/77-commanders-stuck/probe-77b-<режим>.txt (сводка — out/research.md).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRunner, loadGame, menOf, resolveModules, saveGame, type GameState, type Man } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { labWorld } from '../../../port/src/lab/world.ts';
import { loadParams } from '../../../port/src/lab/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { liveOf, MODE, provLive } from '../../../port/src/combat/live.ts';
import { groupTargets } from '../../../port/src/app/combat-orders.ts';
import { gridFor, type MenGrid } from '../../../port/src/combat/grid.ts';
import { freePositions } from '../../../port/src/combat/route.ts';
import { c77AddFoes, c77Alarm, c77Entry, c77Riders, c77Tent, C77_LEADER } from '../../../port/states/built/commanders-77.ts';
import { HUMAN } from './probe-home.ts';
import { arrive, targets, WORK } from './probe-attack.ts';

const FRAME = 83333; // число: кадр провинции, мкс
const files = diskFiles();
const params = await loadParams({ files, async work() { return null; } });
const play = resolveModules(PLAY_MODULES, REGISTRY);
const init = async () => loadGame(await files.read('data/campaign/init.dat'));
const env = async (s: GameState) => { const w = labWorld(files, s); await w.ready; return { params, play, world: w, modules: play }; };

async function runnerOf(state: GameState) {
  const world = labWorld(files, state); await world.ready;
  return { state, world, runner: createRunner(state, play, params, undefined, world) };
}
type Order = { kind: 'move' | 'attack' | 'bld'; who: number[]; x?: number; y?: number; target?: number; building?: number };
interface Scene { name: string; state: GameState; P: number; wait: number; formation?: number; leader?: number; order: (s: GameState, g: MenGrid) => Order; frames?: number; before?: (r: ReturnType<typeof createRunner>) => void }

/** Вход в P, `wait` кадров, (строй), приказ, `frames` кадров; итог по командиру `leader` (или первому из приказа). */
async function scene(sc: Scene): Promise<string> {
  const { state, world, runner } = await runnerOf(sc.state);
  sc.before?.(runner);
  await world.prepare(sc.P);
  runner.send({ type: 'enterProvince', province: sc.P }); runner.stepBy(0);
  for (let k = 0; k < sc.wait; k++) runner.stepBy(FRAME);
  const p = state.save.game.realm.provinces.items[sc.P], T = state.save.game.playerTribe, l = p.men[T];
  const o = sc.order(state, gridFor(state, sc.P, world.terrain)!);
  const lead = menOf(l).find(m => m.index === (sc.leader ?? o.who[0]))!;
  const team = l.groups.find(g => g.leader === lead)?.members ?? [];
  if (sc.formation !== undefined) { runner.send({ type: 'formation', tribe: T, province: sc.P, man: lead.index, formation: sc.formation }); runner.stepBy(0); }
  const alarm = !!provLive(p).battle?.hostiles;
  const x0 = lead.x, y0 = lead.y, t0 = team.map(m => `${m.x},${m.y}`);
  const base = { tribe: T, province: sc.P };
  runner.send({ type: 'manSelect', ...base, men: o.who });
  if (o.kind === 'attack') runner.send({ type: 'manAttack', ...base, men: o.who, target: o.target! });
  else if (o.kind === 'bld') runner.send({ type: 'manToBuilding', ...base, men: o.who, building: o.building! });
  else if (o.who.length === 1) runner.send({ type: 'manMove', ...base, men: o.who, x: o.x!, y: o.y! });
  else { // групповой приказ — как ввод (FUN_081c0fb0): каждому своя клетка; подчинённых выделенного командира ведёт командир
    const ms = o.who.map(i => menOf(l).find(m => m.index === i)!).filter(m => !l.groups.some(g => g.members.includes(m) && o.who.includes(g.leader.index)));
    const t = groupTargets(ms, { x: o.x!, y: o.y! });
    for (const m of ms) runner.send({ type: 'manMove', ...base, men: [m.index], ...t.get(m.index)! });
  }
  const bad = runner.stepBy(0).filter(e => e.type === 'unhandled');
  let step = -1, jump = -1, guard = 0, rs4 = 0, maxRs4 = 0, others = -1;
  const rest = o.who.filter(i => i !== lead.index).map(i => menOf(l).find(m => m.index === i)!).filter(Boolean);
  const r0 = rest.map(m => `${m.x},${m.y}`);
  const N = sc.frames ?? 200;
  const tgt = o.target ? manOf(state, sc.P, o.target) : null;
  let died = -1;
  for (let k = 1; k <= N; k++) {
    runner.stepBy(FRAME);
    const L = liveOf(lead);
    if (L.rt.mode === MODE.guard && step < 0) guard++; // Guard до первого шага
    if (tgt && died < 0 && (tgt.cur[0] <= 0 || tgt.tribe === T)) died = k; // убита или сдалась (перешла к игроку)
    rs4 = L.mv.rsState === 4 ? rs4 + 1 : 0; maxRs4 = Math.max(maxRs4, rs4);
    if (step < 0 && (lead.x !== x0 || lead.y !== y0 || lead.building)) { // шаг — сдвиг на соседнюю клетку (не перенос: конец боя ставит рамку края, enter.ts)
      if (Math.abs(lead.x - x0) <= 1 && Math.abs(lead.y - y0) <= 2 || lead.building) step = k; else if (jump < 0) jump = k; // число: соседняя клетка людей
    }
    if (process.env.TRACE && k % Number(process.env.TRACE) === 0) console.log(`    +${k} #${lead.index} (${lead.x},${lead.y}) doing ${lead.doing} fr ${L.mv.frame}/${L.mv.endFrame} team ${team.map(m => `${liveOf(m).rt.mode}/${liveOf(m).rt.status}`).join(',')} mode ${L.rt.mode} st ${L.rt.status} rs ${L.mv.rsState} dest (${L.mv.destX},${L.mv.destY}) bw ${L.mv.blockWait} 17f ${L.mv.unk17f} hostiles ${provLive(p).battle?.hostiles ? 1 : 0}`);
    if (others < 0 && rest.length && rest.every((m, i) => `${m.x},${m.y}` !== r0[i] || m.building)) others = k;
  }
  const moved = team.filter((m, i) => `${m.x},${m.y}` !== t0[i]).length;
  const L = liveOf(lead);
  return `${sc.name}: тревога ${alarm ? 'да' : 'нет'}${sc.formation !== undefined ? `, строй ${sc.formation}` : ''}; ${o.kind} ${o.who.length} чел.` +
    `${o.target ? ` → враг #${o.target} (${died < 0 ? 'жив до конца' : `убит/сдался +${died}`})` : o.building ? ` → здание ${o.building}` : ` → (${o.x},${o.y})`}; командир #${lead.index} c${lead.caste}: ` +
    `шаг ${step < 0 ? 'НЕТ' : `+${step}`}${jump > 0 && step < 0 ? ` (перенос +${jump})` : ''}, Guard до шага ${guard} кадр., rs4 подряд макс ${maxRs4}; отряд сдвинулся ${moved}/${team.length}` +
    `; до цели в конце ${o.kind === 'move' ? Math.hypot(lead.x - o.x!, (lead.y - o.y!) / 2).toFixed(0) : '—'}${rest.length ? `; прочие выделенные (${rest.length}) все сдвинулись: ${others < 0 ? 'НЕТ' : `+${others}`}` : ''}; итог mode ${L.rt.mode} st ${L.rt.status}` +
    `${bad.length ? ` ОТКАЗ ${JSON.stringify(bad)}` : ''}`;
}

const near = (s: GameState, P: number, from: Man, tribe: (t: number) => boolean) => {
  const p = s.save.game.realm.provinces.items[P];
  return p.men.flatMap((l, t) => (l && tribe(t) ? menOf(l) : [])).filter(m => m.cur[0] > 0 && !m.building && m.x !== 0xffff)
    .sort((a, b) => Math.hypot(a.x - from.x, (a.y - from.y) / 2) - Math.hypot(b.x - from.x, (b.y - from.y) / 2))[0];
};
const manOf = (s: GameState, P: number, i: number) => s.save.game.realm.provinces.items[P].men.flatMap(l => (l ? menOf(l) : [])).find(m => m.index === i)!;
/** «Идти» `who` — в свободную проходимую клетку, достижимую волной от `lead` (FUN_08151160, люди не мешают — route.ts
 *  freePositions), на расстоянии ближе всего к 15 клеткам в сторону (dx, dy) (не в стену: иначе — класс 3 research.md). */
const moveBy = (dx: number, dy: number, who: () => number[], lead: number, P = 25) => (s: GameState, g: MenGrid): Order => {
  const c = manOf(s, P, lead), ids = who();
  const d = (o: { x: number; y: number }) => Math.hypot(o.x - c.x, (o.y - c.y) / 2); // число: y людей — шаг 2
  const dir = (o: { x: number; y: number }) => (o.x - c.x) * dx + (o.y - c.y) * dy / 4 > 0; // число: y людей — шаг 2 (квадрат)
  const t = freePositions(g, { x: c.x, y: c.y }, Infinity, 1, false, 40).filter(dir) // число: стоимость волны
    .sort((a, b) => Math.abs(d(a) - 15) - Math.abs(d(b) - 15))[0]; // число: клеток
  return { kind: 'move', who: ids, x: t?.x ?? c.x + dx, y: t?.y ?? c.y + dy };
};
const foeOf = (lead: number, P = 25) => (s: GameState, _g?: MenGrid): Order => {
  const c = manOf(s, P, lead), e = near(s, P, c, t => t !== 0 && t !== 9); // число: племя игрока 0, предметы 9
  return { kind: 'attack', who: [lead], target: e.index };
};

const mode = process.argv[2] ?? 'alarm';
const out: string[] = [];
const say = (t: string) => { out.push(t); console.log(t); };

if (mode === 'riders' && process.env.ONE) {
  say(await scene({ name: 'c77-riders w60 командир', state: c77Riders(await init(), await env(await init())), P: 25, wait: 60, leader: 1643, order: moveBy(6, 30, () => [1643], 1643) }));
  say(await scene({ name: 'c77-entry w60', state: c77Entry(await init()), P: 25, wait: 60, order: moveBy(6, 30, () => [C77_LEADER], C77_LEADER) }));
} else if (mode === 'alarm' && process.env.ONE) {
  say(await scene({ name: 'c77-alarm w60', state: c77Alarm(await init(), await env(await init())), P: 25, wait: 60, order: moveBy(6, 30, () => [C77_LEADER], C77_LEADER) }));
  const s = c77Riders(await init(), await env(await init())); c77AddFoes(s, await env(s));
  say(await scene({ name: 'c77-riders+враги w60 атаковать', state: s, P: 25, wait: 60, leader: 1643, frames: 300, order: foeOf(1643) }));
} else if (mode === 'alarm') {
  // своя провинция: тот же отряд в точке входа без тревоги и с тревогой (враги в 25); «идти» и «атаковать»; одиночка
  for (const wait of [5, 60]) {
    say(await scene({ name: `c77-entry w${wait}`, state: c77Entry(await init()), P: 25, wait, order: moveBy(6, 30, () => [C77_LEADER], C77_LEADER) }));
    say(await scene({ name: `c77-alarm w${wait}`, state: c77Alarm(await init(), await env(await init())), P: 25, wait, order: moveBy(6, 30, () => [C77_LEADER], C77_LEADER) }));
    say(await scene({ name: `c77-alarm w${wait} атаковать`, state: c77Alarm(await init(), await env(await init())), P: 25, wait, frames: 300, order: foeOf(C77_LEADER) }));
  }
  const s = c77Riders(await init(), await env(await init())); c77AddFoes(s, await env(s));
  say(await scene({ name: 'c77-riders + враги w5', state: s, P: 25, wait: 5, leader: 1643, order: moveBy(6, 30, () => [1643], 1643) }));
}

if (mode === 'save') {
  // save07/35 (атака игрока; у защитника враги — тревога с кадра входа): «идти» 760 на кадрах 78 и 139, «атаковать»
  const s07 = () => loadGame(new Uint8Array(readFileSync(`${HUMAN}/save07.tsg`)));
  for (const [w, k] of [[77, 'move'], [138, 'move'], [138, 'attack']] as const) {
    say(await scene({ name: `save07/35 w${w}`, state: s07(), P: 35, wait: w, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); },
      order: k === 'move' ? (() => ({ kind: 'move', who: [760], x: 21, y: 203 })) : foeOf(760, 35) }));
  }
}

if (mode === 'forms') {
  // строй 0…3 (F9…F12 — команда formation выделенному командиру) перед приказом: save07/35 — 760 (32 подчинённых), один и рамкой;
  // c77-entry, c77-riders — свои
  const s07 = () => loadGame(new Uint8Array(readFileSync(`${HUMAN}/save07.tsg`)));
  const BOX = [760, 647, 1044, 527, 1816, 331]; // число: 6 командиров войска у входа 1 (save07/35)
  for (let f = 0; f < 4; f++) {
    say(await scene({ name: `save07/35 w138 один`, state: s07(), P: 35, wait: 138, formation: f, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: () => ({ kind: 'move', who: [760], x: 21, y: 203 }) }));
    say(await scene({ name: `save07/35 w77 один`, state: s07(), P: 35, wait: 77, formation: f, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: () => ({ kind: 'move', who: [760], x: 21, y: 203 }) }));
    say(await scene({ name: `save07/35 w170 командиры рамкой`, state: s07(), P: 35, wait: 170, formation: f, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: () => ({ kind: 'move', who: BOX, x: 21, y: 203 }) }));
    say(await scene({ name: `save07/35 w138 атаковать`, state: s07(), P: 35, wait: 138, formation: f, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: foeOf(760, 35) }));
    say(await scene({ name: `c77-entry w5`, state: c77Entry(await init()), P: 25, wait: 5, formation: f, order: moveBy(6, 30, () => [C77_LEADER], C77_LEADER) }));
    say(await scene({ name: `c77-riders w5`, state: c77Riders(await init(), await env(await init())), P: 25, wait: 5, formation: f, leader: 1643, order: moveBy(6, 30, () => [1643], 1643) }));
  }
}

if (mode === 'tent') {
  // палатка: отряд Realm в городе 25 → unitTent → сутки → вход в 25 (палатка у центра, люди рядом) → приказ командиру
  for (const [wait, k] of [[5, 'move'], [60, 'move'], [5, 'box']] as const) {
    const s0 = c77Tent(await init(), await env(await init()));
    say(await scene({
      name: `c77-tent w${wait}${k === 'box' ? ' рамкой' : ''}`, state: s0, P: 25, wait, leader: C77_LEADER,
      before: r => {
        const u = s0.save.game.realm.realmUnits.items.findIndex(x => x.fields[4] === 0); // число: поле племени отряда
        r.send({ type: 'unitTent', tribe: 0, unit: u, province: 25 }); r.send({ type: 'resume' }); r.stepBy(0);
        r.stepBy(s0.save.game.realm.msPerDay * 1000 * 2); r.send({ type: 'pause' }); r.stepBy(0); // число: двое суток, мкс
        const p = s0.save.game.realm.provinces.items[25], t = p.buildings.find(b => b.type === 52); // число: тип Tent
        say(`  палатка: ${t ? `(${t.x},${t.y}) внутри ${t.menInside}` : 'нет'}; отрядов игрока ${s0.save.game.realm.realmUnits.items.filter(x => x.fields[4] === 0).length}`);
      },
      order: (s, g) => {
        const p = s.save.game.realm.provinces.items[25], t = p.buildings.find(b => b.type === 52)!; // число: тип Tent
        const c = manOf(s, 25, C77_LEADER), team = p.men[0].groups.find(g => g.leader === c)!.members;
        say(`  после входа: палатка (${t.x},${t.y}) внутри ${t.menInside}; командир (${c.x},${c.y}), отряд ${team.length}: ${team.filter(m => m.x !== 0xffff && !m.building).length} на карте`);
        return moveBy(6, 30, () => (k === 'box' ? [C77_LEADER, ...team.map(m => m.index)] : [C77_LEADER]), C77_LEADER)(s, g);
      },
    }));
  }
}

if (mode === 'riders' && !process.env.ONE) {
  // всадники в точке входа своей 25 (тихо): MainKnight с отрядом, одиночка Lovas, рамкой (командир + одиночки)
  const R = async () => c77Riders(await init(), await env(await init()));
  const singles = (s: GameState) => s.save.game.realm.provinces.items[25].men[0].singles.filter(m => m.caste === 17).map(m => m.index); // число: Lovas
  for (const wait of [5, 60]) {
    say(await scene({ name: `c77-riders w${wait} командир`, state: await R(), P: 25, wait, leader: 1643, order: moveBy(6, 30, () => [1643], 1643) }));
    const s1 = await R();
    say(await scene({ name: `c77-riders w${wait} одиночка`, state: s1, P: 25, wait, order: (s, g) => { const i = singles(s)[0]; return moveBy(6, 30, () => [i], i)(s, g); } }));
    const s2 = await R();
    say(await scene({ name: `c77-riders w${wait} рамкой`, state: s2, P: 25, wait, leader: 1643, order: (s, g) => moveBy(6, 30, () => [1643, ...singles(s)], 1643)(s, g) }));
    const s3 = await R(); c77AddFoes(s3, await env(s3));
    say(await scene({ name: `c77-riders+враги w${wait} атаковать`, state: s3, P: 25, wait, leader: 1643, frames: 300, order: foeOf(1643) }));
    const s4 = await R(); c77AddFoes(s4, await env(s4));
    say(await scene({ name: `c77-riders+враги w${wait} одиночка атаковать`, state: s4, P: 25, wait, frames: 300, order: s => foeOf(singles(s)[0])(s) }));
  }
}

if (mode === 'march') {
  // всадники идут в чужую провинцию походом (march → Enter → вход игрока, как probe-attack): приказы у точки входа
  mkdirSync(WORK, { recursive: true });
  const file = `${WORK}/c77-riders.tsg`;
  const s = c77Riders(await init(), await env(await init()));
  { const { world, runner } = await runnerOf(s); await world.prepare(25); runner.send({ type: 'enterProvince', province: 25 }); runner.stepBy(0); runner.stepBy(FRAME); runner.send({ type: 'leaveProvince' }); runner.stepBy(0); }
  writeFileSync(file, saveGame(s));
  say(`состояние: ${file}`);
  const tg = targets(s, 25).slice(0, 3);
  say(`цели из 25: ${JSON.stringify(tg)}`);
  const riders = s.save.game.realm.provinces.items[25].men[0];
  const ids = [1643, ...riders.singles.filter(m => m.caste === 17).map(m => m.index)]; // число: MainKnight, Lovas
  for (const { to } of tg) {
    const a = await arrive(file, 25, to, ids);
    if (!a) { say(`  ${to}: не пришли`); continue; }
    for (const t of a.log) say(`  ${t}`);
      const st = () => loadGame(new Uint8Array(readFileSync(a.file)));
    const sg = (x: GameState) => x.save.game.realm.provinces.items[to].men[0].singles.filter(m => m.caste === 17).map(m => m.index);
    for (const wait of [5, 60]) {
      say(await scene({ name: `всадники → ${to} w${wait} командир`, state: st(), P: to, wait, leader: 1643, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: moveBy(6, 30, () => [1643], 1643, to) }));
      say(await scene({ name: `всадники → ${to} w${wait} рамкой`, state: st(), P: to, wait, leader: 1643, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: (x, g) => moveBy(6, 30, () => [1643, ...sg(x)], 1643, to)(x, g) }));
      say(await scene({ name: `всадники → ${to} w${wait} атаковать`, state: st(), P: to, wait, leader: 1643, frames: 300, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: foeOf(1643, to) }));
      say(await scene({ name: `всадники → ${to} w${wait} одиночка`, state: st(), P: to, wait, before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: (x, g) => { const i = sg(x)[0]; return moveBy(6, 30, () => [i], i, to)(x, g); } }));
    }
    break;
  }
}
if (mode === 'tenthuman') {
  // палатки в сохранениях человека (save01: 18 — 78 человек, 25 — 46 и 48; save02: 42 — 25): вход, люди палатки встают рядом
  // (FUN_081ce810), приказ командирам из палатки — одному (щелчком) и всем сразу (рамкой)
  for (const [save, P] of [['save01', 18], ['save01', 25], ['save02', 42]] as const) {
    const s0 = loadGame(new Uint8Array(readFileSync(`${HUMAN}/${save}.tsg`)));
    const p0 = s0.save.game.realm.provinces.items[P], tents = new Set(p0.buildings.filter(b => b.type === 52).map(b => b.index)); // число: тип Tent
    const l0 = p0.men[0], inTent = (m: Man) => tents.has(m.building);
    const leaders = l0.groups.filter(g => inTent(g.leader) && g.members.length).map(g => g.leader.index);
    say(`${save}/${P}: палаток ${tents.size}, внутри ${menOf(l0).filter(inTent).length}; командиров с отрядом в палатке: ${leaders.length} (${leaders.join(',')})`);
    for (const wait of [5, 60]) for (const i of leaders.slice(0, 3)) {
      say(await scene({ name: `${save}/${P} палатка w${wait} один`, state: loadGame(new Uint8Array(readFileSync(`${HUMAN}/${save}.tsg`))), P, wait, leader: i,
        before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: moveBy(6, 30, () => [i], i, P) }));
    }
    if (leaders.length > 1) say(await scene({ name: `${save}/${P} палатка w5 рамкой`, state: loadGame(new Uint8Array(readFileSync(`${HUMAN}/${save}.tsg`))), P, wait: 5, leader: leaders[0],
      before: r => { r.send({ type: 'resume' }); r.stepBy(0); }, order: moveBy(6, 30, () => leaders, leaders[0]!, P) }));
  }
}
writeFileSync(`${process.env.HOME}/workspace/theocracy/work/77-commanders-stuck/probe-77b-${mode}.txt`, out.join('\n') + '\n');
