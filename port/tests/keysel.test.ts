// Этап 31, кусок Г1 (критерий 9): выбор людей по касте клавишами — Alt + клавиша (cVOProvinceMap::Notify, событие 8 →
// FUN_081e1aa0 → «труба» 0xe, FUN_081de5d0 case 0xe), warning_nomantype. Источник 📖 — cProvince.c (адреса в src/app/keysel.ts).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { KEY_SELECT, KEY_SETS, keySelect, keySelectOf, keySelectTokens, provKeyRoute, WARNING_NOMANTYPE } from '../src/app/keysel.ts';
import { msgBarLabOpts, msgBarLabRender, withKeysel } from '../src/app/msgbar-lab.ts';
import { KEYSEL_PRIESTS, KEYSEL_RARE, KEYSEL_SPIES, KEYSEL_WOUNDED } from '../states/built/keysel.ts';
import { gameFile } from './lib/data.ts';
import { manSelectOf } from '../src/app/shell.ts';
import { CASTES, loadGame, menOf, type Command, type GameState, type Man } from '../src/core/index.ts';
import { KEY_TABLE } from '../src/input/keys.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { field, put, type Field } from './lib/move.ts';
import { key, newGame } from './lib/port-saves.ts';

const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора (cIntuition::SetQualifierState 0x8d590)
const code = (ch: string) => KEY_TABLE.indexOf(ch.charCodeAt(0));
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province]!;
function group(f: Field, leader: Man, members: Man[]): void {
  const l = prov(f).men[leader.tribe]!;
  l.singles = l.singles.filter(m => m !== leader && !members.includes(m));
  const g = l.groups.find(x => x.leader === leader); // createMan кладёт командирскую касту отрядом без подчинённых
  if (g) g.members.push(...members); else l.groups.push({ leader, members });
}

describe('FUN_081e1aa0: клавиши → набор «трубы» 0xe', () => {
  it('буквы (eKeyCode по KeyTableConvert): a 0 (без Shift), d 5, f 7, h 8, j 4, l 1, m 0xc, n 0xd, p 10, s 0xb, t 9, u 2, w 3, y 6', () => {
    const got = Object.fromEntries(Object.entries(KEY_SELECT).map(([k, v]) => [String.fromCharCode(KEY_TABLE[Number(k)]!), [v.set, v.shift]]));
    expect(got).toEqual({ a: [0, false], d: [5, true], f: [7, true], h: [8, true], j: [4, true], l: [1, true], m: [0xc, true], n: [0xd, true],
      p: [10, true], s: [0xb, true], t: [9, true], u: [2, true], w: [3, true], y: [6, true] });
    expect(Object.keys(KEY_SETS).map(Number).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
  it('событие 8 cVOProvinceMap: Ctrl — FUN_081e2120, иначе Alt — FUN_081e1aa0, иначе FUN_081e2330; Shift — «переключить» (не у a)', () => {
    expect([0, SHIFT, ALT, ALT | SHIFT, CTRL, CTRL | ALT].map(provKeyRoute)).toEqual(['plain', 'plain', 'alt', 'alt', 'ctrl', 'ctrl']);
    expect(keySelectOf(code('y'), ALT)).toEqual({ set: 6, toggle: false });
    expect(keySelectOf(code('y'), ALT | SHIFT)).toEqual({ set: 6, toggle: true });
    expect(keySelectOf(code('a'), ALT | SHIFT)).toEqual({ set: 0, toggle: false });
    expect(keySelectOf(code('y'), 0)).toBeNull();
    expect(keySelectOf(code('y'), CTRL | ALT)).toBeNull();
    expect(keySelectOf(code('b'), ALT)).toBeNull(); // консоль (Hide) — не выбор
  });
});

describe('FUN_081de5d0 case 0xe: наборы', () => {
  function crowd() {
    const f = field(40, 40);
    const m = (n: string, tribe = 0) => put(f, n, 5, 5, tribe);
    const slave = m('Slave'), slaveWork = m('Slave'), farmer = m('Farmer'), builder = m('Builder'), priest = m('JudasPriest2'),
      spy = m('Spy'), sword = m('Swordsman'), archer = m('Archer'), dragon = m('Dragonkiller'), trader = m('Trader'),
      hero = m('Spearman_Hero'), comm = m('Comm1'), inf1 = m('Swordsman'), inf2 = m('Archer'), mojag = m('MoJaguar'), driver = m('LamaDriver'),
      enemySpy = m('Spy', 1);
    slaveWork.workBuilding = 7; // число: хэндл места работы (vslot58 ≠ 0)
    group(f, comm, [inf1, inf2]); group(f, hero, []); group(f, mojag, []); group(f, driver, []);
    return { f, slave, slaveWork, farmer, builder, priest, spy, sword, archer, dragon, trader, hero, comm, inf1, inf2, mojag, driver, enemySpy };
  }
  const pick = (f: Field, set: number, toggle = false, slots: (number | null)[] = []) => keySelect(prov(f), 0, set, toggle, slots);
  it('каждый набор берёт своих (одиночки / командиры / подчинённые), чужие и мёртвые — нет', () => {
    const c = crowd(), ix = (...m: Man[]) => m.map(x => x.index);
    const sorted = (a: (number | null)[]) => a.filter((x): x is number => x !== null).sort((x, y) => x - y);
    const want = (...m: Man[]) => sorted(ix(...m));
    expect(sorted(pick(c.f, 1).slots)).toEqual(want(c.comm, c.hero, c.mojag, c.driver));
    expect(sorted(pick(c.f, 2).slots)).toEqual(want(c.slave)); // раб без места работы
    expect(sorted(pick(c.f, 3).slots)).toEqual(want(c.farmer, c.builder)); // работники, не рабы, не жрецы
    expect(sorted(pick(c.f, 4).slots)).toEqual(want(c.mojag));
    expect(sorted(pick(c.f, 5).slots)).toEqual(want(c.dragon));
    expect(sorted(pick(c.f, 6).slots)).toEqual(want(c.spy));
    expect(sorted(pick(c.f, 7).slots)).toEqual(want(c.sword, c.archer));
    expect(sorted(pick(c.f, 8).slots)).toEqual(want(c.hero));
    expect(sorted(pick(c.f, 9).slots)).toEqual(want(c.driver, c.trader));
    expect(sorted(pick(c.f, 10).slots)).toEqual(want(c.priest));
    expect(sorted(pick(c.f, 0xb).slots)).toEqual(want(c.slave, c.slaveWork));
    // бойцы (vslot2): командиры Comm1, герой, MoJaguar — да, LamaDriver — нет; одиночки-бойцы
    expect(sorted(pick(c.f, 0xc).slots)).toEqual(want(c.comm, c.hero, c.mojag, c.priest, c.spy, c.sword, c.archer, c.dragon));
    // все: одиночки и командиры (подчинённых представляет командир)
    const l0 = prov(c.f).men[0]!;
    expect(sorted(pick(c.f, 0).slots)).toEqual(want(...l0.singles, ...l0.groups.map(g => g.leader)));
    c.spy.cur[0] = 0;
    expect(pick(c.f, 6)).toEqual({ slots: [], count: 0 });
  });
  it('0xd — раненые бойцы (HP ≤ max/2): подчинённые живого командира и одиночки; Add подчинённого при выделенном командире не берёт, но считает', () => {
    const c = crowd();
    c.inf1.cur[0] = c.inf1.max[0]! >> 1; c.sword.cur[0] = (c.sword.max[0]! >> 1) + 1; c.archer.cur[0] = 1; c.slave.cur[0] = 1;
    const r = pick(c.f, 0xd);
    expect(r.slots).toEqual([c.inf1.index, c.archer.index]);
    expect(r.count).toBe(2);
    const r2 = pick(c.f, 0xd, true, [c.comm.index]); // Shift: командир уже выделен — подчинённый не добавляется (FUN_081c03f0)
    expect(r2.slots).toEqual([c.comm.index, c.archer.index]);
    expect(r2.count).toBe(2);
  });
  it('Shift — переключить: выделенный снимается (Remove — дыра), невыделенный добавляется; без Shift — Clear', () => {
    const c = crowd();
    const r = pick(c.f, 7, true, [c.spy.index, c.sword.index]);
    expect(r.slots).toEqual([c.spy.index, c.archer.index]); // дыра от снятого мечника — первая пустая ячейка для Add (FUN_081c03f0)
    expect(r.count).toBe(2);
    expect(pick(c.f, 7, false, [c.spy.index]).slots).toEqual([c.sword.index, c.archer.index]);
  });
  it('порядок: case 9 и 0xc — командиры, затем одиночки; case 0 — одиночки, затем командиры', () => {
    const c = crowd();
    expect(pick(c.f, 9).slots).toEqual([c.driver.index, c.trader.index]);
    const all = pick(c.f, 0).slots;
    expect(all.indexOf(c.comm.index)).toBeGreaterThan(all.indexOf(c.slave.index));
  });
});

const files = diskFiles();
const commands = (app: AppSession): Command[] => app.log.flatMap(a => ('type' in a && a.type === 'command' ? [(a as { command: Command }).command] : []));

describe('ввод: Alt + клавиша в провинции (новая партия, провинция 25)', () => {
  it('Alt+y — шпионы (2): набор, панель людей, manSelect; Shift+Alt+h — добавить героя; Alt+p — жрецов нет: warning_nomantype, выделение снято', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    const p = app.game!.state.save.game.realm.provinces.items[25]!;
    const byCaste = (n: string) => menOf(p.men[0]!).filter(m => m.casteField === CASTES.indexOf(n)).map(m => m.index);
    key(app, code('y'), ALT);
    expect(app.shell.prov!.selectedMen).toEqual(byCaste('Spy'));
    expect(app.shell.prov!.selectedMen.length).toBe(2);
    expect(app.shell.prov!.panels?.side.child).toBe('men');
    expect(commands(app).at(-1)).toEqual(manSelectOf(0, 25, byCaste('Spy')));
    key(app, code('h'), ALT | SHIFT);
    expect(app.shell.prov!.selectedMen).toEqual([...byCaste('Spy'), ...byCaste('Spearman_Hero')]);
    key(app, code('y'), ALT | SHIFT);
    expect(app.shell.prov!.selectedMen).toEqual(byCaste('Spearman_Hero'));
    expect(app.msgBar.msgs).toEqual([]);
    key(app, code('p'), ALT);
    expect(app.shell.prov!.selectedMen).toEqual([]);
    expect(app.msgBar.msgs.map(m => m.key)).toEqual([WARNING_NOMANTYPE]);
    expect(commands(app).at(-1)).toEqual(manSelectOf(0, 25, []));
    key(app, code('p'), ALT | SHIFT); // снова никого — второе предупреждение
    expect(app.msgBar.msgs.map(m => m.key)).toEqual([WARNING_NOMANTYPE, WARNING_NOMANTYPE]);
  });
  it('Alt + m (бойцы) — не окно целей (m без квалификатора); Alt + F2 — вид не меняется; Alt + стрелка — прокрутка', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    const n = app.log.length, view = app.shell.prov!.viewId;
    key(app, code('m'), ALT);
    expect(app.log.slice(n).some(a => 'type' in a && a.type === 'missionObjectives')).toBe(false);
    expect(app.shell.prov!.selectedMen.length).toBeGreaterThan(0);
    key(app, 0x27, ALT); // число: eKeyCode F2
    expect(app.shell.prov!.viewId).toBe(view);
    app.input({ kind: 'key', code: 0x33, qualifier: ALT }); // число: eKeyCode «вправо»
    expect(app.shell.prov!.input?.arrows[1]).toBe(true);
  });
});

describe('каталог built/keysel-* и лаборатория (вид msgbar, keysel=)', () => {
  const init = () => loadGame(gameFile('data/campaign/init.dat'));
  const st = async (id: string) => { const { KEYSEL_STATES } = await import('../states/built/keysel.ts'); return KEYSEL_STATES.find(x => x.id === id)!.build(init()); };
  const sel = (s: GameState, keys: string[]) => keySelectTokens(s.save.game.realm.provinces.items[25]!, 0, keys);
  it('keysel-nospy: Alt+y — никого, warning_nomantype; в init — два шпиона', async () => {
    expect(sel(init(), ['y'])).toEqual({ men: KEYSEL_SPIES, warnings: [] });
    expect(sel(await st('keysel-nospy'), ['y'])).toEqual({ men: [], warnings: [WARNING_NOMANTYPE] });
  });
  it('keysel-priests: Alt+p — три жреца (набор 10); Alt+w — никого (жрецы не «работники» набора 3)', async () => {
    const s = await st('keysel-priests');
    expect(sel(s, ['p']).men).toEqual(KEYSEL_PRIESTS.map(x => x[0]));
    expect(sel(s, ['w'])).toEqual({ men: [], warnings: [WARNING_NOMANTYPE] });
  });
  it('keysel-wounded: Alt+n — раненый подчинённый Comm1 и раненый одиночка (набор 0xd)', async () => {
    expect(sel(await st('keysel-wounded'), ['n']).men).toEqual(KEYSEL_WOUNDED);
    expect(sel(init(), ['n'])).toEqual({ men: [], warnings: [WARNING_NOMANTYPE] });
  });
  it('keysel-rare: Alt+j — ягуар-командир (4), Alt+t — погонщик, затем торговец (9), Alt+d — Wonderbow (5); Shift+Alt+d — снять', async () => {
    const s = await st('keysel-rare');
    expect(sel(s, ['j']).men).toEqual([KEYSEL_RARE.mojaguar]);
    expect(sel(s, ['t']).men).toEqual([KEYSEL_RARE.driver, KEYSEL_RARE.trader]);
    expect(sel(s, ['d']).men).toEqual([KEYSEL_RARE.dragon]);
    expect(sel(s, ['d', 'shift+j', 'shift+d']).men).toEqual([KEYSEL_RARE.mojaguar]);
    for (const k of ['j', 't', 'd']) expect(sel(init(), [k]).warnings).toEqual([WARNING_NOMANTYPE]);
  });
  it('вид msgbar: keysel=y на keysel-nospy — warning_nomantype в полосе, выделения нет; keysel=p на keysel-priests — панель трёх жрецов', async () => {
    const files = diskFiles();
    const a = await msgBarLabRender(files, await st('keysel-nospy'), msgBarLabOpts(new URLSearchParams('keysel=y'), {}));
    expect(a.bar.msgs.map(m => m.key)).toEqual([WARNING_NOMANTYPE]);
    const b = await msgBarLabRender(files, await st('keysel-priests'), msgBarLabOpts(new URLSearchParams('keysel=p'), {}));
    expect(b.bar.msgs).toEqual([]);
    expect(Buffer.from(a.f.px.buffer).equals(Buffer.from(b.f.px.buffer))).toBe(false);
    expect(withKeysel(await st('keysel-priests'), { keysel: ['p'] }).men).toEqual(KEYSEL_PRIESTS.map(x => x[0]));
  }, 60_000);
});
