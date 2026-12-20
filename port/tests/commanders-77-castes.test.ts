// Этап 77, заход 2 (stages/77-commanders-stuck/out/research.md «Перебор: тревога, палатка, строи, по врагу» и «Всадники»):
// те же приказы — всадникам (MainKnight с отрядом Lovas, Lovas-одиночки), при тревоге (враги в своей провинции), после входа
// палаткой и в строю 0…3 (F9–F12 — команда formation). Командир с отрядом и одиночка из точки входа идут по приказу «идти»
// (щелчком — один; рамкой — групповой, как ввод FUN_081c0fb0) и «атаковать»: первый шаг — за десятки кадров, без охраны
// до шага и без отказа пути. У cMan_Lovas / cMan_MainKnight своих vslot движения нет (cMan_Lovas.c, cMan_MainKnight.c 📖 —
// путь и шаг общие с прочими); эталоном эти сцены не сняты ❓ (out/assumptions.md).
import { describe, expect, it } from 'vitest';
import { CASTES, loadGame, menOf, PROVINCE_FRAME_US, readSave, saveGame, startNewGame, stepInPlace, writeSave, type GameState, type Man, type ModuleSet, type World } from '../src/core/index.ts';
import { freePositions, gridFor, liveOf, MODE, provLive, RS } from '../src/combat/index.ts';
import { groupTargets } from '../src/app/combat-orders.ts';
import { C77_FOES, C77_KNIGHT_TEAM, C77_LEADER, C77_MEMBERS, C77_RIDER_SINGLES, C77_STATES, c77AddFoes, c77Alarm, c77Entry, c77Riders, c77Tent } from '../states/built/commanders-77.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';
import { selap } from './lib/economy.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';

const HOME = 25; // число: своя провинция Prophecy
const KNIGHT = CASTES.indexOf('MainKnight'), LOVAS = CASTES.indexOf('Lovas');
const TENT = 52; // число: тип Tent
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const env = () => ({ params: selap(), modules: playMods() });

interface Run { s: GameState; world: World; mods: ModuleSet; st: (commands?: object[], dt?: number) => void }
async function run(s: GameState): Promise<Run> {
  const world = await playWorld(s, [HOME]), mods = playMods();
  return { s, world, mods, st: (commands = [], dt = PROVINCE_FRAME_US) => { stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world); } };
}
const own = (s: GameState) => s.save.game.realm.provinces.items[HOME].men[0];
const man = (s: GameState, i: number) => menOf(own(s)).find(m => m.index === i)!;
/** Свободная клетка, достижимая волной от человека (люди не мешают — route.ts freePositions), ближе всего к 15 клеткам вниз. */
function target(r: Run, m: Man): { x: number; y: number } {
  const g = gridFor(r.s, HOME, r.world.terrain)!;
  const d = (c: { x: number; y: number }) => Math.hypot(c.x - m.x, (c.y - m.y) / 2); // число: y людей — шаг 2
  return freePositions(g, { x: m.x, y: m.y }, Infinity, 1, false, 40).filter(c => c.y > m.y) // число: стоимость волны
    .sort((a, b) => Math.abs(d(a) - 15) - Math.abs(d(b) - 15))[0]!; // число: клеток
}
/** Ждать первого шага `m` (сдвиг на соседнюю клетку) до `limit` кадров: кадр шага, кадров в Guard до шага, rsState 4 подряд. */
function firstStep(r: Run, m: Man, limit: number): { step: number; guard: number; rs4: number } {
  const x0 = m.x, y0 = m.y;
  let guard = 0, rs4 = 0, max = 0;
  for (let k = 1; k <= limit; k++) {
    r.st();
    if (m.x !== x0 || m.y !== y0) { expect(Math.abs(m.x - x0) <= 1 && Math.abs(m.y - y0) <= 2, 'шаг на соседнюю клетку').toBe(true); return { step: k, guard, rs4: max }; } // число: соседняя клетка людей
    if (liveOf(m).rt.mode === MODE.guard) guard++;
    rs4 = liveOf(m).mv.rsState === RS.fail ? rs4 + 1 : 0; max = Math.max(max, rs4);
  }
  return { step: -1, guard, rs4: max };
}
const enter = (r: Run, frames: number) => { r.st([{ type: 'enterProvince', province: HOME }], 0); for (let k = 0; k < frames; k++) r.st(); };
const order = (r: Run, men: number[], cmd: object) => r.st([{ type: 'manSelect', tribe: 0, province: HOME, men }, { tribe: 0, province: HOME, ...cmd }], 0);
const nearestFoe = (s: GameState, m: Man): Man => menOf(s.save.game.realm.provinces.items[HOME].men[1]!).filter(e => e.cur[0] > 0 && e.x !== 0xffff)
  .sort((a, b) => Math.hypot(a.x - m.x, (a.y - m.y) / 2) - Math.hypot(b.x - m.x, (b.y - m.y) / 2))[0]!; // число: y людей — шаг 2

describe('этап 77: состояния каталога c77-alarm, c77-riders, c77-tent', () => {
  it('зарегистрированы, у всадников — касты из данных (MainKnight 36 — строевой, Lovas 17), номера людей не пересекаются', () => {
    const ids = C77_STATES.map(b => b.id);
    expect(ids).toEqual(['c77-entry', 'c77-alarm', 'c77-riders', 'c77-tent']);
    for (const id of ids) expect(BUILT_STATES.some(b => b.id === id)).toBe(true);
    expect([KNIGHT, LOVAS]).toEqual([36, 17]); // число: CASTES (castes.gen.ts: cMan_MainKnight, cMan_Lovas)
    const s = c77Riders(init(), env());
    const e = s.save.game.realm.provinces.items[HOME].enterPositions[0]!.men;
    expect(e.groups.map(g => [g.leader.caste, g.members.map(m => m.caste)])).toEqual([[KNIGHT, new Array(C77_KNIGHT_TEAM).fill(LOVAS)]]);
    expect(e.singles.map(m => m.caste)).toEqual(new Array(C77_RIDER_SINGLES).fill(LOVAS));
    c77AddFoes(s, env());
    const all = s.save.game.realm.provinces.items.flatMap(p => [...p.men.flatMap(l => (l ? menOf(l) : [])), ...p.enterPositions.flatMap(x => menOf(x.men))]).map(m => m.index);
    expect(new Set(all).size).toBe(all.length);
    const bytes = saveGame(s);
    expect(writeSave(readSave(bytes))).toEqual(bytes);
  });
});

describe('этап 77: всадники (Lovas, MainKnight) — те же приказы', () => {
  it('из точки входа своей 25: командир с отрядом «идти» щелчком и рамкой (с одиночками), одиночка «идти» — шагают ≤ 30 кадров, без Guard и отказа пути', async () => {
    for (const how of ['один', 'рамкой', 'одиночка'] as const) {
      const r = await run(c77Riders(init(), env()));
      enter(r, 5); // число: кадров после входа
      const lead = menOf(own(r.s)).find(m => m.caste === KNIGHT)!;
      const singles = own(r.s).singles.filter(m => m.caste === LOVAS);
      expect(singles.length).toBe(C77_RIDER_SINGLES);
      const who = how === 'одиночка' ? singles[0]! : lead, to = target(r, who);
      if (how === 'рамкой') {
        const ms = [lead, ...singles], t = groupTargets(ms, to);
        r.st([{ type: 'manSelect', tribe: 0, province: HOME, men: ms.map(m => m.index) }, ...ms.map(m => ({ type: 'manMove', tribe: 0, province: HOME, men: [m.index], ...t.get(m.index)! }))], 0);
      } else order(r, [who.index], { type: 'manMove', men: [who.index], ...to });
      const x = firstStep(r, who, 60); // число: кадров (в Node — 7…8)
      expect(x.step, `${how}: шагнул`).toBeGreaterThan(0);
      expect(x.step, how).toBeLessThanOrEqual(30); // число: кадров
      expect([x.guard, x.rs4], how).toEqual([0, 0]);
    }
  }, 120_000);

  it('при тревоге (враги в 25): «атаковать» ближайшего врага — командир с отрядом и одиночка шагают ≤ 30 кадров', async () => {
    for (const who of ['командир', 'одиночка'] as const) {
      const s = c77Riders(init(), env()); c77AddFoes(s, env());
      const r = await run(s);
      enter(r, 5); // число: кадров после входа
      expect(provLive(s.save.game.realm.provinces.items[HOME]).battle?.hostiles, 'тревога').toBe(true);
      const m = who === 'командир' ? menOf(own(s)).find(x => x.caste === KNIGHT)! : own(s).singles.find(x => x.caste === LOVAS)!;
      const foe = nearestFoe(s, m);
      order(r, [m.index], { type: 'manAttack', men: [m.index], target: foe.index });
      const d0 = Math.hypot(foe.x - m.x, (foe.y - m.y) / 2); // число: y людей — шаг 2
      const x = firstStep(r, m, 60); // число: кадров (в Node — 7…8)
      expect(x.step, who).toBeGreaterThan(0);
      expect(liveOf(m).rt.mode, `${who}: mode 4 — атакует`).toBe(MODE.attack);
      expect(Math.hypot(foe.x - m.x, (foe.y - m.y) / 2), `${who}: шаг к врагу`).toBeLessThan(d0 + 1); // число: клетка (враг тоже идёт)
      expect(x.step, who).toBeLessThanOrEqual(30); // число: кадров
      expect(x.guard, who).toBe(0);
    }
  }, 120_000);
});

describe('этап 77: при тревоге (своя 25, враги) командир с отрядом из точки входа идёт', () => {
  it('c77-alarm: тревога в кадре приказа; «идти» и «атаковать» 1612 — шаг ≤ 30 кадров, без Guard и отказа пути (тихо — c77-entry — так же)', async () => {
    for (const [name, mk, cmd] of [['тихо', () => c77Entry(init()), 'move'], ['тревога', () => c77Alarm(init(), env()), 'move'], ['тревога', () => c77Alarm(init(), env()), 'attack']] as const) {
      const r = await run(mk());
      enter(r, 5); // число: кадров после входа
      const p = r.s.save.game.realm.provinces.items[HOME];
      expect(!!provLive(p).battle?.hostiles, name).toBe(name === 'тревога');
      if (name === 'тревога') expect(menOf(p.men[1]!).length).toBeGreaterThanOrEqual(C77_FOES);
      const c = man(r.s, C77_LEADER);
      expect(own(r.s).groups.find(g => g.leader === c)!.members.length).toBe(C77_MEMBERS);
      if (cmd === 'attack') order(r, [C77_LEADER], { type: 'manAttack', men: [C77_LEADER], target: nearestFoe(r.s, c).index });
      else order(r, [C77_LEADER], { type: 'manMove', men: [C77_LEADER], ...target(r, c) });
      const x = firstStep(r, c, 60); // число: кадров (в Node — 5…7)
      expect(x.step, `${name} ${cmd}`).toBeGreaterThan(0);
      expect(x.step, `${name} ${cmd}`).toBeLessThanOrEqual(30); // число: кадров
      expect([x.guard, x.rs4], `${name} ${cmd}`).toEqual([0, 0]);
    }
  }, 120_000);
});

describe('этап 77: после входа палаткой командир с отрядом идёт', () => {
  it('c77-tent: Tent → сутки → палатка (0, 0) с 13 внутри → вход: палатка у центра, все на карте → «идти» 1612 — шаг ≤ 30 кадров, отряд идёт', async () => {
    const s0 = init(), s = c77Tent(s0, { ...env(), play: playMods(), world: await playWorld(s0, [HOME]) });
    const realm = s.save.game.realm, unit = realm.realmUnits.items.findIndex(u => u.fields[4] === 0); // число: поле племени отряда
    expect(unit).toBeGreaterThanOrEqual(0);
    const r = await run(s);
    r.st([{ type: 'unitTent', tribe: 0, unit, province: HOME }, { type: 'resume' }], 0);
    r.st([], realm.msPerDay * 1000 * 2); // число: двое суток, мкс
    r.st([{ type: 'pause' }], 0);
    const p = realm.provinces.items[HOME], t = () => p.buildings.find(b => b.type === TENT)!;
    expect([t().x, t().y, t().menInside]).toEqual([0, 0, 1 + C77_MEMBERS]); // Realm_EnterOwnProvince ✅ М4
    enter(r, 5); // число: кадров после входа
    expect([t().x, t().y]).not.toEqual([0, 0]); // FUN_0813c010 — у центра
    const c = man(s, C77_LEADER), team = own(s).groups.find(g => g.leader === c)!.members;
    expect([c, ...team].filter(m => m.building === 0 && m.x !== 0xffff).length).toBe(1 + C77_MEMBERS);
    const t0 = team.map(m => `${m.x},${m.y}`);
    order(r, [C77_LEADER], { type: 'manMove', men: [C77_LEADER], ...target(r, c) });
    const x = firstStep(r, c, 60); // число: кадров (в Node — 5)
    expect(x.step).toBeGreaterThan(0);
    expect(x.step).toBeLessThanOrEqual(30); // число: кадров
    expect([x.guard, x.rs4]).toEqual([0, 0]);
    for (let k = 0; k < 60; k++) r.st(); // число: кадров
    expect(team.filter((m, i) => `${m.x},${m.y}` !== t0[i]).length).toBe(C77_MEMBERS);
  }, 120_000);
});

describe('этап 77: в строю 0…3 (F9–F12) командир с отрядом из точки входа идёт', () => {
  it('c77-entry и c77-riders: formation k, затем «идти» — шаг ≤ 30 кадров у каждого строя, без Guard и отказа пути', async () => {
    for (const [name, mk] of [['Comm1', () => c77Entry(init())], ['MainKnight', () => c77Riders(init(), env())]] as const) {
      for (let k = 0; k < 4; k++) { // число: строи F9…F12
        const r = await run(mk());
        enter(r, 5); // число: кадров после входа
        const c = name === 'Comm1' ? man(r.s, C77_LEADER) : menOf(own(r.s)).find(m => m.caste === KNIGHT)!;
        r.st([{ type: 'formation', tribe: 0, province: HOME, man: c.index, formation: k }], 0);
        expect(c.unk1bc, `${name} строй`).toBe(k);
        order(r, [c.index], { type: 'manMove', men: [c.index], ...target(r, c) });
        const x = firstStep(r, c, 60); // число: кадров (в Node — 5…8)
        expect(x.step, `${name} строй ${k}`).toBeGreaterThan(0);
        expect(x.step, `${name} строй ${k}`).toBeLessThanOrEqual(30); // число: кадров
        expect([x.guard, x.rs4], `${name} строй ${k}`).toEqual([0, 0]);
      }
    }
  }, 180_000);
});

// Найдено перебором строев (этап 77, заход 2): у командира без сеток строя в .tsg (новый — повышенный кнопкой, собранный) первый
// F10…F12 давал строй 0: SetActFormation писал +0x1bc := строй, а ленивое создание сеток (squad.ts gridsOf) затем ставило
// +0x1bc := 0. У оригинала сетки делает конструктор cFormationLeader 0x80ae850 и +0x1bc не трогает 📖 — строй тот, что нажат.
describe('этап 77: строй повышенного командира (сеток ещё нет) — с первого нажатия', () => {
  it('новая партия, 25: лучник → «повысить» (труба 0x23) → Comm1 без сеток; formation 1…3 — +0x1bc = строй; поворот не теряется', async () => {
    for (const k of [1, 2, 3]) { // число: строи F10…F12
      const r = await run(startNewGame(init()));
      enter(r, 1); // число: кадр
      const a = own(r.s).singles.find(m => CASTES[m.caste] === 'Archer' && m.cur[0] > 0 && !m.building && m.x !== 0xffff)!;
      r.st([{ type: 'menOrder', tribe: 0, province: HOME, men: [a.index], order: 'promote', code: 0x23 }], 0); // число: труба «повысить»
      const c = man(r.s, a.index);
      expect(CASTES[c.caste]).toBe('Comm1');
      expect(c.grids).toBeNull();
      r.st([{ type: 'formation', tribe: 0, province: HOME, man: c.index, formation: k }], 0);
      expect(c.unk1bc, `строй ${k}`).toBe(k);
      expect(c.grids).not.toBeNull();
    }
    const r = await run(startNewGame(init()));
    enter(r, 1); // число: кадр
    const a = own(r.s).singles.find(m => CASTES[m.caste] === 'Archer' && m.cur[0] > 0 && !m.building && m.x !== 0xffff)!;
    r.st([{ type: 'menOrder', tribe: 0, province: HOME, men: [a.index], order: 'promote', code: 0x23 }], 0); // число: труба «повысить»
    const c = man(r.s, a.index);
    r.st([{ type: 'formation', tribe: 0, province: HOME, man: c.index, turn: 'j' }], 0);
    expect(c.unk1bd, 'поворот').toBe(1);
  }, 60_000);
});
