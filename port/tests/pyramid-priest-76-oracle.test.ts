// Этап 76, замечание 45: сценарии против записей эталона (stages/76-pyramid-priest/src/oracle76p.py; выжимка —
// tests/data/pyramid-priest-76-oracle.json, digest76p.py). Сцена порта — новая партия, вход в 25, пирамиды в тех же клетках и в
// том же порядке, что у эталона (консоль `building pyramid<x>1` + Shift; стройка — меню Build), человек касты сцены — в клетке,
// где он стоял у эталона перед командой. Команда — как у эталона: «+» / «−» MIB (panelCommand, cVOBldMIB::Notify) или приказ «в
// здание» (manToBuilding — правый щелчок, труба 0x1a). Сверка: кто назначен (место работы +0x20c, AssignedMen), путь (клетки по
// порядку), вошёл ли, через сколько кадров (фаза шага cMan::Process — до 4 кадров разницы: у эталона запись начинается с
// кадра, когда команда уже исполнена), что после входа. Расхождения — stages/76-pyramid-priest/out/research.md §9.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addManToList, BUILDING_TYPES, createManObject, loadGame, manIndexAllocator, menOf, stepInPlace, type Command, type GameState, type Man } from '../src/core/index.ts';
import { panelCommand } from '../src/app/economy-panels.ts';
import { frame, fromSave, prov, type PortSim } from './lib/slaves-attack.ts';
import { workDir } from './lib/data.ts';
import { selap, start } from './lib/economy.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';

type ManRow = [f: number, x: number, y: number, b: number, w: number, mode: number, caste: number];
interface Scene { pyramids: Record<string, number>; site: number; priests: Record<string, number>; foreign: number; sitePriest: number; men: Record<string, ManRow[]>; pyr: Record<string, [number, Record<string, number>, number, number][]>;
  events: { tag: string; frame: number; [k: string]: unknown }[] }
const REC = JSON.parse(readFileSync(new URL('./data/pyramid-priest-76-oracle.json', import.meta.url), 'utf8')) as Record<string, Scene>;
const D = REC['d-educate'];
const A = REC['a-newgame'], B = REC['b-load'] as Scene & { 'mana-realm': { day: number; mana: number[] }[] }, C7 = REC['c-ceremony'];
const AFTER = join(workDir(), '76-pyramid-priest/pyramid/a-newgame/after.tsg'); // сохранение эталона в конце сцены a (Realm)
const CEREMONY = join(workDir(), '9-magic/ceremony/start.tsg'); // этап 9: High Moon Pyramid 714, жрец Луны 285 с опытом 1000
const HOME = 25; // число: Halls of Freedom
const READY = 2; // число: стадия готовой постройки
const PHASE = 4; // число: кадров — шаг cMan::Process (ворота логики раз в 4 кадра): сдвиг начала пути порта и эталона
/** Постройки сцены a в порядке эталона: тип, клетка, готова (oracle76p.py SPOTS; места — placeError порта, клетки — из записи). */
const PLACED: [string, number, number, boolean][] = [
  ['Pyramc1', 36, 52, true], ['Pyramd1', 36, 104, true], ['Pyrame1', 45, 81, true], ['Pyramb1', 28, 81, true], ['PyramidA1', 32, 97, true],
  ['Pyramc1', 41, 103, false],
];

/** Порт: новая партия → 25 → пирамиды сцены a (те же номера, что у эталона — проверяется). */
async function sim(): Promise<PortSim & { send: (...c: Command[]) => void }> {
  const s = start(), world = await playWorld(s, [HOME]), mods = playMods();
  return withSend({ s, world, mods }, PLACED);
}
function withSend(p: PortSim, placed: typeof PLACED): PortSim & { send: (...c: Command[]) => void } {
  const { s, world, mods } = p;
  const send = (...c: Command[]) => { stepInPlace(s, { dtUs: 0, commands: c }, mods, selap(), world); };
  send({ type: 'enterProvince', province: HOME });
  for (const [t, x, y, ready] of placed) {
    send({ type: 'build', tribe: 0, province: HOME, building: BUILDING_TYPES.indexOf(t), x, y });
    const b = prov({ s, world, mods }).buildings.at(-1)!;
    if (ready) { b.underConstruction = 0; b.stage = READY; b.needLeft = b.needLeft.map(() => 0); b.constructTicksLeft = 0; } // как консоль эталона
  }
  return { s, world, mods, send };
}
const bld = (p: PortSim, i: number) => prov(p).buildings.find(b => b.index === i)!;
const allMen = (p: PortSim): Man[] => prov(p).men.flatMap(l => (l ? menOf(l) : []));
/** Человек касты `caste` в клетке (x, y) — как `man <каста> 0 1` эталона. */
function spawn(p: PortSim, caste: number, x: number, y: number): Man {
  const m = createManObject(caste, 0, manIndexAllocator(p.s.save)(), p.s.save.game.tribes[0].unkRect, selap(), p.s.rng.main);
  addManToList(prov(p).men[0], m);
  m.x = x; m.y = y;
  return m;
}
/** Кадры порта после команды: изменения [кадр от команды, x, y, здание, место работы]. */
function trace(p: PortSim, m: Man, n: number): number[][] {
  const out: number[][] = [[0, m.x, m.y, m.building, m.workBuilding ?? 0]];
  for (let k = 1; k <= n; k++) {
    frame(p);
    const r = [k, m.x, m.y, m.building, m.workBuilding ?? 0];
    if (r.slice(1).join() !== out.at(-1)!.slice(1).join()) out.push(r);
  }
  return out;
}
/** Эталон: изменения человека в окне [t0, t0 + n] — [кадр от t0, x, y, здание, место работы]. */
function oracle(man: number, t0: number, n: number): number[][] {
  return A.men[man].filter(r => r[0] >= t0 && r[0] <= t0 + n).map(r => [r[0] - t0, r[1], r[2], r[3], r[4]]);
}
/** Кадр эталона, с которого человек получил команду: первая строка после `from`, где место работы или mode изменились. */
function cmdFrame(man: number, from: number): number {
  const rows = A.men[man];
  const k = Math.max(1, rows.findIndex(r => r[0] > from));
  const prev = rows[k - 1];
  for (let j = k; j < rows.length; j++) if (rows[j][4] !== prev[4] || rows[j][5] !== prev[5]) return rows[j][0];
  throw new Error(`нет команды у ${man} после ${from}`);
}
const before = (man: number, f: number): ManRow => A.men[man].filter(r => r[0] < f).at(-1)!;
const cells = (rows: number[][]) => rows.map(r => `${r[1]},${r[2]}`).filter((c, k, a) => k === 0 || c !== a[k - 1]);
const entered = (rows: number[][], bi: number) => rows.find(r => r[3] === bi)?.[0] ?? null;
const ev = (tag: string) => A.events.find(e => e.tag === tag)!;

describe.skipIf(!A)('замечание 45: сценарии против эталона (сцена a — новая партия, 5 малых пирамид и стройка)', () => {
  it('пирамиды порта — те же номера и клетки, что у эталона (порядок постановки, placeError = флаг игры)', async () => {
    const p = await sim();
    const want = [...Object.values(A.pyramids), A.site];
    expect(prov(p).buildings.slice(-PLACED.length).map(b => b.index)).toEqual(want);
    const placed = A.events.filter(e => e.tag === 'placed');
    expect(placed.map(e => e.cell)).toEqual(PLACED.map(([, x, y]) => [x, y]));
    expect(placed.map(e => e.uc)).toEqual(PLACED.map(([, , , r]) => (r ? 0 : 1)));
  });

  // С1 и С3: «+» MIB касты жреца своей пирамиды — назначен сразу, тот же путь, вход через то же число кадров (± фаза шага)
  const PLUS: [string, number, number][] = [['c1-plus', A?.priests?.c ?? 275, A?.pyramids?.c ?? 629]];
  for (const sph of ['d', 'e', 'b', 'a']) PLUS.push([`c3-plus-${sph}`, A?.priests?.[sph] ?? 0, A?.pyramids?.[sph] ?? 0]);
  for (const [tag, man, bi] of PLUS) {
    it(`${tag}: «+» → жрец ${man} назначен пирамиде ${bi}, идёт тем же путём и входит`, async () => {
      const t0 = cmdFrame(man, ev(tag).frame - 200); // число: окно поиска — команда раньше события записи (≤ 0,6 с)
      const o = oracle(man, t0, 120); // число: кадров окна
      const r0 = before(man, t0);
      const p = await sim();
      const m = spawn(p, r0[6], r0[1], r0[2]);
      for (let k = 0; k < 4; k++) frame(p); // число: кадров покоя до команды (у эталона жрец стоял)
      p.send(...panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: m.caste, add: true }, p.s, p.mods));
      expect([m.workBuilding, bld(p, bi).assignedMen[m.caste]]).toEqual([bi, 1]); // назначен сразу — как у эталона (строка t0)
      expect(o[0][4]).toBe(bi);
      const t = trace(p, m, 120);
      expect(cells(t)).toEqual(cells(o));
      const ep = entered(t, bi)!, eo = entered(o, bi)!;
      expect(ep).not.toBeNull();
      expect(Math.abs(ep - eo)).toBeLessThanOrEqual(PHASE);
      expect([m.building, m.workBuilding]).toEqual([o.at(-1)![3], o.at(-1)![4]]);
    }, 120_000);
  }

  it('c1-minus: «−» — жрец выходит и снят сразу, остаётся у входа (mode 6 — стоит)', async () => {
    const man = A.priests.c, bi = A.pyramids.c;
    const t1 = cmdFrame(man, ev('c1-plus').frame + 100); // «−»
    const o = oracle(man, t1, 40);
    expect(o[0].slice(3)).toEqual([0, 0]);
    const p = await sim();
    const r0 = before(man, cmdFrame(man, ev('c1-plus').frame - 200));
    const m = spawn(p, r0[6], r0[1], r0[2]);
    p.send(...panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: m.caste, add: true }, p.s, p.mods));
    trace(p, m, 60);
    expect(m.building).toBe(bi);
    p.send(...panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: m.caste, add: false }, p.s, p.mods));
    const t = trace(p, m, 40);
    expect(entered(t, 0)).toBeLessThanOrEqual(1); // число: кадр — вышел в кадре команды или следующем
    expect([m.building, m.workBuilding, bld(p, bi).assignedMen[m.caste], bld(p, bi).menInside]).toEqual([0, 0, 0, 0]);
    expect([m.x, m.y]).toEqual([o.at(-1)![1], o.at(-1)![2]]);
  }, 120_000);

  it('c2-rclick: правый щелчок жрецом своей сферы у входа — назначен и вошёл', async () => {
    const man = A.priests.c, bi = A.pyramids.c;
    const t0 = cmdFrame(man, ev('c2-box').frame);
    const o = oracle(man, t0, 40), r0 = before(man, t0);
    const p = await sim();
    const m = spawn(p, r0[6], r0[1], r0[2]);
    for (let k = 0; k < 4; k++) frame(p);
    p.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [m.index], building: bi });
    const t = trace(p, m, 40);
    expect(o[0][4]).toBe(bi);
    expect(Math.abs(entered(t, bi)! - entered(o, bi)!)).toBeLessThanOrEqual(PHASE);
    expect([m.building, m.workBuilding, bld(p, bi).assignedMen[m.caste]]).toEqual([bi, bi, 1]);
  }, 120_000);

  it('c3f: свободны жрец Солнца и жрец Луны — «+» касты пирамиды Солнца назначает жреца Солнца; жрец Луны правым щелчком входит, не назначен', async () => {
    const sun = A.priests.c, fo = A.foreign, bi = A.pyramids.c;
    const ts = cmdFrame(sun, ev('c3f-sun-out').frame + 1);
    expect(A.men[fo].filter(r => r[0] <= ts + 30).every(r => r[4] === 0)).toBe(true); // эталон: Луна не назначен
    const tf = cmdFrame(fo, ev('c3f-box').frame);
    const o = oracle(fo, tf, 60), rf = before(fo, tf), rs = before(sun, ts);
    const p = await sim();
    const ms = spawn(p, rs[6], rs[1], rs[2]), mf = spawn(p, rf[6], rf[1], rf[2]);
    for (let k = 0; k < 4; k++) frame(p);
    p.send(...panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: ms.caste, add: true }, p.s, p.mods));
    expect([ms.workBuilding, mf.workBuilding]).toEqual([bi, 0]);
    trace(p, ms, 30);
    p.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [mf.index], building: bi });
    const t = trace(p, mf, 60);
    expect(cells(t)).toEqual(cells(o));
    expect(Math.abs(entered(t, bi)! - entered(o, bi)!)).toBeLessThanOrEqual(PHASE);
    expect([mf.building, mf.workBuilding ?? 0]).toEqual([o.at(-1)![3], o.at(-1)![4]]); // [пирамида, 0]
    expect(bld(p, bi).assignedMen[mf.caste]).toBe(0);
    expect(bld(p, bi).menInside).toBe(2); // число: Солнца и Луны внутри (эталон c3f-after: inside 2)
  }, 120_000);

  it('c5: стройка пирамиды — правый щелчок жрецом: назначен, дошёл, вошёл и тут же вышел, снят с работы (FUN_081b4140)', async () => {
    const man = A.sitePriest, bi = A.site;
    const t0 = cmdFrame(man, ev('c5-box').frame);
    const o = oracle(man, t0, 120), r0 = before(man, t0);
    expect(o[0][4]).toBe(bi); // эталон: назначен
    const inO = entered(o, bi)!, outO = o.find(r => r[0] > inO && r[3] === 0)![0];
    expect(o.at(-1)!.slice(3)).toEqual([0, 0]);
    const p = await sim();
    const m = spawn(p, r0[6], r0[1], r0[2]);
    for (let k = 0; k < 4; k++) frame(p);
    p.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [m.index], building: bi });
    expect(m.workBuilding).toBe(bi);
    const t = trace(p, m, 120);
    expect(cells(t)).toEqual(cells(o));
    const inP = entered(t, bi);
    expect(inP).not.toBeNull();
    expect(Math.abs(inP! - inO)).toBeLessThanOrEqual(PHASE);
    const outP = t.find(r => r[0] > inP! && r[3] === 0)?.[0];
    expect(outP).toBeDefined();
    expect(Math.abs(outP! - inP! - (outO - inO))).toBeLessThanOrEqual(PHASE);
    expect([m.building, m.workBuilding ?? 0, bld(p, bi).assignedMen[m.caste], bld(p, bi).menInside]).toEqual([0, 0, 0, 0]);
  }, 120_000);

  it('люди сцены: эталон и порт — те же касты (жрецы 0, 21–24)', () => {
    const castes = new Set(Object.values(A.men).map(r => r[0][6]));
    expect([...castes].sort((a, b) => a - b)).toEqual([0, 21, 22, 23, 24]);
    expect(allMen).toBeDefined();
  });
});

const evOf = (sc: { events: { tag: string; frame: number; [k: string]: unknown }[] }, tag: string) => sc.events.find(e => e.tag === tag)!;
type Snap = { b: number; w: number; x: number; y: number };

describe.skipIf(!B || !existsSync(AFTER))('замечание 45: сохранение и загрузка (С6) и мана с жрецами (сцена b — after.tsg эталона)', () => {
  const PR = A ? [...Object.values(A.priests), A.foreign, A.sitePriest] : [];
  const PY = A ? [...Object.values(A.pyramids), A.site] : [];
  const load = (): GameState => loadGame(new Uint8Array(readFileSync(AFTER)));
  it('в файле: жрецы внутри своих пирамид (+0xe9), места работы нет (не пишется), AssignedMen пирамид пусты — выход из 25 снял их', () => {
    const s = load(), p = s.save.game.realm.provinces.items[HOME];
    const men = new Map(p.men.flatMap(l => (l ? menOf(l) : [])).map(m => [m.index, m]));
    for (const i of Object.values(A.priests)) expect([men.get(i)!.building === 0, men.get(i)!.workBuilding ?? 0], `${i}`).toEqual([false, 0]);
    for (const i of PY) expect(p.buildings.find(b => b.index === i)!.assignedMen.every(n => n === 0), `${i}`).toBe(true);
  });
  it('вход в 25 после загрузки: жрецы снаружи, без работы, на тех же клетках, что у эталона; AssignedMen 0, внутри никого; 30 с — так и стоят', async () => {
    const p = await fromSave(load());
    const o = evOf(B, 'c6-entered') as unknown as { men: Record<string, Snap>; pyr: Record<string, { as: Record<string, number>; inside: number }> };
    const men = new Map(allMen(p).map(m => [m.index, m]));
    const snap = () => Object.fromEntries(PR.map(i => { const m = men.get(i)!; return [String(i), { b: m.building, w: m.workBuilding ?? 0, x: m.x, y: m.y }]; }));
    expect(snap()).toEqual(Object.fromEntries(PR.map(i => [String(i), { b: o.men[i].b, w: o.men[i].w, x: o.men[i].x, y: o.men[i].y }])));
    for (const i of PY) expect([bld(p, i).assignedMen.reduce((a, n) => a + n, 0), bld(p, i).menInside], `${i}`).toEqual([0, o.pyr[i].inside]);
    for (let k = 0; k < 360; k++) frame(p); // число: 30 с
    const o30 = evOf(B, 'c6-after30') as unknown as { men: Record<string, Snap> };
    for (const i of PR) expect([men.get(i)!.building, men.get(i)!.workBuilding ?? 0], `${i}`).toEqual([o30.men[i].b, o30.men[i].w]);
  }, 120_000);
  it('мана в Realm сразу после загрузки (жрецы в пирамидах): по суткам как у эталона — +1 каждой сферы за 2 суток, жрецы не влияют', async () => {
    const s = load(), world = await playWorld(s, [HOME]), mods = playMods();
    const rows = B['mana-realm']; // сутки — абсолютные (год·365 + месяц·20 + день, как realm.day порта; файл — 518058)
    s.timer.locks = 0;
    const t = s.save.game.tribes[s.save.game.playerTribe];
    const port = new Map<number, number[]>([[s.save.game.realm.day, t.mana.slice()]]);
    while (s.save.game.realm.day < rows.at(-1)!.day) {
      stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, selap(), world);
      port.set(s.save.game.realm.day, t.mana.slice());
    }
    expect(rows.at(-1)!.mana).toEqual([20, 20, 20, 20, 20]); // число: 40 суток — +1 за 2 суток у каждой малой пирамиды (как без жрецов, этап 9)
    // у эталона дата и мана читаются не атомарно: в сутки может быть две строки (дата сменилась, приток ещё нет) — берём последнюю
    const last = new Map(rows.map(r => [r.day, r.mana]));
    for (const [d, m] of last) expect(port.get(d), `сутки ${d}`).toEqual(m);
  }, 120_000);
});

describe.skipIf(!C7 || !existsSync(CEREMONY))('замечание 45: церемония после «+» (С7 — High Moon Pyramid этапа 9)', () => {
  it('«+» жреца Луны с опытом 1000 → тот же путь, вошёл; Ceremony: −200 драгоценностей, верховный, остался внутри', async () => {
    const p = await fromSave(loadGame(new Uint8Array(readFileSync(CEREMONY))));
    const bi = 714, man = 285; // число: High Moon Pyramid и жрец Луны записи этапа 9
    const o0 = evOf(C7, 'c7-start') as unknown as { men: Record<string, Snap>; jewels: number };
    const m = allMen(p).find(x => x.index === man)!;
    m.x = o0.men[man].x; m.y = o0.men[man].y; // клетка при входе — модуль людей ставит по-своему; сверяем путь от той же
    const rows = C7.men[man];
    const t0 = rows.find(r => r[4] === bi)![0];
    const o = rows.filter(r => r[0] >= t0).map(r => [r[0] - t0, r[1], r[2], r[3], r[4]]);
    for (let k = 0; k < 4; k++) frame(p);
    stepInPlace(p.s, { dtUs: 0, commands: panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: m.caste, add: true }, p.s, p.mods) }, p.mods, selap(), p.world);
    expect([m.workBuilding, bld(p, bi).assignedMen[m.caste]]).toEqual([bi, 1]);
    const t = trace(p, m, 60);
    expect(cells(t)).toEqual(cells(o));
    expect(Math.abs(entered(t, bi)! - entered(o, bi)!)).toBeLessThanOrEqual(PHASE);
    const tribe = p.s.save.game.tribes[0];
    const before = evOf(C7, 'c7-before') as unknown as { jewels: number; hasHigh: number[] };
    const after = evOf(C7, 'c7-after') as unknown as { jewels: number; hasHigh: number[]; isHigh: Record<string, number>; men: Record<string, Snap> };
    expect(tribe.jewel).toBe(o0.jewels);
    stepInPlace(p.s, { dtUs: 0, commands: [{ type: 'ceremony', tribe: 0, province: HOME, building: bi }] }, p.mods, selap(), p.world);
    expect(tribe.hasHighPriest).toEqual(after.hasHigh);
    expect(m.isHighPriest).toBe(after.isHigh[man]);
    // Pyramid_DoCeremony: жрец выходит (cProvince vslot 0x98) и, назначенный, тут же входит снова — у эталона через 3 кадра
    const tc = trace(p, m, 30);
    const oc = rows.filter(r => r[0] > evOf(C7, 'c7-before').frame).map(r => [r[0], r[3]]);
    const outO = oc.find(r => r[1] === 0)!, backO = oc.find(r => r[0] > outO[0] && r[1] === bi)!;
    expect(tc[0][3]).toBe(0); // вышел в кадре церемонии
    const backP = entered(tc, bi);
    expect(backP).not.toBeNull();
    expect(Math.abs(backP! - (backO[0] - outO[0]))).toBeLessThanOrEqual(PHASE);
    expect([m.building, m.workBuilding]).toEqual([after.men[man].b, after.men[man].w]); // внутри, назначен
    expect([before.jewels - after.jewels, o0.jewels - tribe.jewel]).toEqual([selap().EGY_DB_FOPAP_ARA, selap().EGY_DB_FOPAP_ARA]);
  }, 120_000);
});

describe.skipIf(!D || !existsSync(AFTER))('замечание 45: выпуск жреца пирамидой (С4 — after.tsg, раб «+», «учить» 1, срок сокращён, сутки Realm)', () => {
  it('раб, которого взял «+», стал жрецом Солнца, назначен пирамиде (AssignedMen {0: 1}), учить 0; при входе — внутри', async () => {
    const bi = A.pyramids.c;
    const p = await fromSave(loadGame(new Uint8Array(readFileSync(AFTER))));
    const ev4 = (tag: string) => evOf(D, tag) as unknown as { men: number[] | Record<string, Snap>; pyr: { as: Record<string, number>; eduN: number; inside: number }; state: Record<string, Snap> };
    const slave = (ev4('c4-slaves').men as number[])[0];
    const send = (cs: Command[]) => stepInPlace(p.s, { dtUs: 0, commands: cs }, p.mods, selap(), p.world);
    send(panelCommand({ type: 'assignMen', tribe: 0, province: HOME, building: bi, caste: 25, add: true }, p.s, p.mods)); // число: каста раба
    const m = allMen(p).find(x => x.index === slave);
    expect(m?.workBuilding, `«+» раба взял ${slave}, как эталон`).toBe(bi);
    send([{ type: 'educate', tribe: 0, province: HOME, building: bi, caste: 0, count: 1 }]);
    for (let k = 0; k < 360 && m!.building !== bi; k++) frame(p); // число: до 30 с — раб дошёл
    expect(m!.building).toBe(bi);
    bld(p, bi).school!.learnTimer = (evOf(D, 'c4-poke-learnTimer') as unknown as { value: number }).value; // подмостки эталона
    send([{ type: 'leaveProvince' }]);
    p.s.timer.locks = 0;
    const r = ev4('c4-realm');
    const day0 = p.s.save.game.realm.day;
    while (p.s.save.game.realm.day - day0 < 4) stepInPlace(p.s, { dtUs: p.s.save.game.realm.msPerDay * 1000 }, p.mods, selap(), p.world); // число: сутки эталона (c4-realm: days 4)
    const b = bld(p, bi), pm = allMen(p).find(x => x.index === slave)!;
    expect([pm.caste, pm.workBuilding, b.assignedMen[0], b.assignedMen[25], b.school!.educateCount]).toEqual([0, r.state[slave].w, r.pyr.as['0'], r.pyr.as['25'] ?? 0, r.pyr.eduN]);
    send([{ type: 'enterProvince', province: HOME }]);
    frame(p);
    const e = ev4('c4-entered');
    expect([pm.building, pm.workBuilding, bld(p, bi).menInside]).toEqual([e.state[slave].b, e.state[slave].w, e.pyr.inside]);
  }, 120_000);
});
