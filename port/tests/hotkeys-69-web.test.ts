// Этап 69, критерий 3 «в классике и в веб-режиме»: каждая клавиша Prophecy из stages/69-hotkeys/out/hotkeys.md — одной таблицей,
// классика (кадр 800) против веб-режима (кадр 1422, `mode: 'web'`). Путь клавиши в обоих режимах один (app/main.ts keydown →
// keyCodeOf → AppSession.input; веб-режим забирает себе только Alt+Enter — app/page-keys.ts); различаются ширина кадра (окно
// карты, место панелей) и камера (веб — плавная, каждый такт). Поэтому для каждой клавиши: (1) она что-то делает (состояние
// после ≠ до, или ушла команда / снимок); (2) в веб-режиме — то же самое: те же команды ядру, то же состояние партии (без полей
// камеры, как tests/wide-sim.test.ts) и то же состояние оболочки без вида (камера, указатель, место выезда панели); (3) клавиши
// камеры (Tab, Ctrl + Tab, Return, f, w) — скорость прокрутки FUN_081e74d0 к своей клетке по окну карты своего режима.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { cycleScroll } from '../src/app/keygroups.ts';
import { camWindow } from '../src/app/province-input.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { saveGame, type Command, type GameState } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { FAR, NEAR } from '../src/view/province/geometry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { restSide } from './lib/side-rest.ts';

const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: мкс кадра провинции
const WEB_W = 1422; // число: ширина веб-кадра (как tests/wide-sim.test.ts)
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

/** Клавиша: eKeyCode по KeyboardEvent (key, code) и квалификатор — как app/main.ts. */
interface K { name: string; key: string; code: string; mods?: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean } }
const k = (name: string, key: string, code: string, mods?: K['mods']): K => ({ name, key, code, mods });
const L = (c: string, mods?: K['mods']) => k(`${mods?.altKey ? 'Alt+' : ''}${mods?.ctrlKey ? 'Ctrl+' : ''}${mods?.shiftKey ? 'Shift+' : ''}${c}`, c, `Key${c.toUpperCase()}`, mods);
const D = (d: string, mods?: K['mods']) => k(`${mods?.altKey ? 'Alt+' : ''}${mods?.ctrlKey ? 'Ctrl+' : ''}${d}`, d, `Digit${d}`, mods);
const F = (n: number, mods?: K['mods']) => k(`${mods?.shiftKey ? 'Shift+' : ''}F${n}`, `F${n}`, `F${n}`, mods);
const SPACE = k('Space', ' ', 'Space'), TAB = k('Tab', 'Tab', 'Tab'), RET = k('Return', 'Enter', 'Enter'), ESC = k('Escape', 'Escape', 'Escape');
const BS = k('Backspace', 'Backspace', 'Backspace');
const ARROW = k('ArrowRight', 'ArrowRight', 'ArrowRight');

interface Run { app: AppSession; sent: Command[]; shots: string[] }
/** Load слота 1 с состоянием (кнопки картинки 800×600 — со сдвигом к центру кадра) → Realm; `province` — правой кнопкой в 25. */
async function open(st: GameState, web: boolean, province = true): Promise<Run> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const press = (p: Pt, button = 0) => {
    app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0);
  };
  const cx = () => centerShift(app.frameWidth());
  const at = (r: { x: number; y: number; w: number; h: number }) => { const c = center(r); press({ x: c.x + cx(), y: c.y }); };
  at(app.lay.menu.buttons.find(b => b.id === 'load')!.rect); await app.settled();
  at(app.lay.saveLoad.slots[0]!); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  if (province) {
    press({ x: OWN_PROVINCE_AT.x + cx(), y: OWN_PROVINCE_AT.y }, 2); await app.settled(); app.tick(0);
    expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
    restSide(app);
  }
  app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.tick(0); // число: мышь посреди кадра (не у края)
  const sent: Command[] = [], shots: string[] = [];
  const r = app.game!.runner, send = r.send.bind(r);
  r.send = (c: Command) => { sent.push(c); return send(c); };
  app.onScreenshot = n => shots.push(n);
  return { app, sent, shots };
}
const codeOf = (x: K) => keyCodeOf(x.key, x.code);
async function pressKey(run: Run, x: K) {
  run.app.input({ kind: 'key', code: codeOf(x), qualifier: qualifierOf(x.mods ?? {}) }); run.app.tick(0);
  run.app.input({ kind: 'keyup', code: codeOf(x) }); await run.app.settled(); run.app.tick(FRAME);
}

/** Поля вида — не сравниваются: камера и её скорость, указатель, место выезда панели, ширина кадра, анимации указателя. */
const VIEW_FIELDS = new Set(['view', 'mv', 'pointer', 'cursor', 'scroll', 'fw', 'slide', 'ptrAnim', 'provPointer', 'buttons', 'editPulse',
  'viewX', 'viewY', 'enterView', 'panelToggle', 'rect', 'x0', 'smooth', 'kv']); // kv — скорость стрелок (веб тратит её каждый такт)
const strip = (o: unknown) => JSON.stringify(o, (key, v: unknown) => VIEW_FIELDS.has(key) ? undefined : v);
const probe = (r: Run) => ({ shell: strip(r.app.shell), sim: strip(r.app.game!.state), sent: strip(r.sent), shots: r.shots.join(','),
  objectives: strip(r.app.missionWins.objectives) });
/** Что клавиша сделала — без хода времени партии (кадр провинции меняет партию и без клавиш): оболочка, команды ядру, снимки;
 *  в Realm (после Load — пауза, время стоит) — и партия. */
const effect = (p: ReturnType<typeof probe>, realm: boolean) => ({ shell: p.shell, sent: p.sent, shots: p.shots, objectives: p.objectives, ...(realm ? { sim: p.sim } : {}) });

/** Сценарий: состояние, подготовка (клавиши), проверяемые клавиши. `same` — клавиша ничего не меняет (так у оригинала). */
interface Case { id: string; state: string; realm?: boolean; prep?: K[]; minDistinct?: number; edit?: (s: GameState) => void; setup?: (r: Run) => void; keys: (K & { same?: boolean; loose?: boolean; camera?: boolean; action?: string })[] }
/** Клавиша, которой в этом месте сценария нечего менять (набор пуст, касты нет) — сверяется только классика = веб. */
const loose = (x: K) => ({ ...x, loose: true });
const CASES: Case[] = [
  { id: 'виды F2 / F3 / F1', state: 'hk69-tab', keys: [F(2), F(3), F(1)] },
  { id: 'верхняя полоса: Space, b, l, i, o, m, t (каждая — из свежей провинции)', state: 'hk69-tab', keys: [SPACE] },
  { id: 'b — постройки', state: 'hk69-tab', keys: [L('b')] },
  { id: 'l — лагерь', state: 'hk69-tab', keys: [L('l')] },
  { id: 'i — Province Info (закрыть — Escape, i, Return)', state: 'hk69-tab', keys: [L('i'), ESC, L('i'), L('i'), L('i'), RET] },
  { id: 'o — настройки (закрыть — Escape, o, Return)', state: 'hk69-tab', keys: [L('o'), ESC, L('o'), L('o'), L('o'), RET] },
  // m: действие missionObjectives уходит всегда; окно — только где есть кнопка целей (objectivesButton: в 25 без миссий её нет —
  // ничего не открывается, как у оригинала; окно целей — tests/mission-windows*.test.ts этапа 12)
  { id: 'm — цели миссии', state: 'hk69-tab', keys: [{ ...L('m'), same: true, action: 'missionObjectives' }] },
  { id: 't — окно построений (закрыть — Escape, t)', state: 'hk69-tab', keys: [L('t'), ESC, L('t'), L('t')] },
  { id: 'наборы: 1, Ctrl+3, 2, 3, 2, Alt+3, 0; Alt+Space при одном выделенном', state: 'hk69-focus',
    keys: [D('1'), D('3', { ctrlKey: true }), D('2'), D('3'), D('2'), D('3', { altKey: true }), D('0'), D('2'), k('Alt+Space', ' ', 'Space', { altKey: true })] },
  { id: 'выбор по касте: Alt+буква (после 0 — пусто), Shift+Alt+буква, Alt+Space', state: 'hk69-tab',
    keys: [...'uswyptflmdjahn'.split('').flatMap(c => [loose(D('0')), loose(L(c, { altKey: true }))]),
      L('s', { altKey: true, shiftKey: true }), L('s', { altKey: true, shiftKey: true })], minDistinct: 5 }, // число: из 14 букв касты в 25 есть не все
  // Alt+i — работники выбранной постройки (выбор постройки — прямо в оболочке, как tests/hotkeys-69-keys.test.ts hk69-focus)
  { id: 'Alt+i — работники выбранной постройки', state: 'hk69-tab', edit: st => {
    const p = st.save.game.realm.provinces.items[HOME]!, b = p.buildings.find(x => x.tribe === 0)!;
    for (const m of p.men[0]!.singles.filter(x => x.workBuilding !== undefined).slice(0, 2)) m.workBuilding = b.index; // число: двое — работники вне постройки
  }, setup: r => {
    const p = r.app.game!.state.save.game.realm.provinces.items[HOME]!;
    const out = p.men[0]!.singles.find(m => m.workBuilding && !m.building)!;
    r.app.shell = { ...r.app.shell, prov: { ...r.app.shell.prov!, selectedMen: [], selSlots: [], selectedBuilding: out.workBuilding! } };
  }, keys: [L('i', { altKey: true })] },
  // заклинания: Insert, Delete, Home, End, PgUp, PgDn — кнопки 0…5 панели жреца (скрытой); у жреца Луны их меньше шести
  { id: 'заклинания Insert…PgDn (жрец Луны выделен)', state: 't40-far-moon', minDistinct: 2, setup: r => {
    const p = r.app.game!.state.save.game.realm.provinces.items[HOME]!;
    const sel = [...p.men[0]!.singles, ...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members])].filter(m => m.unkF8 & 0x80).map(m => m.index); // число: бит «выделен» +0xf8
    r.app.shell = { ...r.app.shell, prov: { ...r.app.shell.prov!, selectedMen: sel, selSlots: sel } };
  }, keys: [
    loose(k('Insert', 'Insert', 'Insert')), loose(k('Delete', 'Delete', 'Delete')), loose(k('Home', 'Home', 'Home')), loose(k('End', 'End', 'End')),
    loose(k('PageUp', 'PageUp', 'PageUp')), loose(k('PageDown', 'PageDown', 'PageDown')), loose(k('Insert', 'Insert', 'Insert'))] },
  { id: 'приказы панели и карты: s, h, p (скрытая панель)', state: 'hk69-hold', prep: [D('2')], keys: [L('s'), L('h'), L('p')] },
  { id: 'x — рассыпаться', state: 'hk69-spread', prep: [D('1')], keys: [L('x')] },
  { id: 'Ctrl+d — убить выделенных', state: 'hk69-spread', prep: [D('1')], keys: [L('d', { ctrlKey: true })] },
  { id: 'g / u', state: 'g69-singles', keys: [D('1'), L('g'), D('2'), L('u')] },
  { id: 'строй: F9…F12, =, -, \\', state: 'hk69-formation', prep: [D('1')],
    keys: [F(10), F(11), F(12), F(9), k('=', '=', 'Equal'), k('-', '-', 'Minus'), k('\\', '\\', 'Backslash')] },
  { id: 'F5 — Scroll Type, F8 — снимок', state: 'hk69-tab', keys: [F(5), F(5), F(5), F(8)] },
  { id: 'Backspace — окно паузы', state: 'hk69-pause', keys: [BS, BS] },
  { id: 'стрелка — камера', state: 'hk69-tab', keys: [{ ...ARROW, camera: true }] },
  { id: 'Escape — в Realm', state: 'hk69-tab', keys: [ESC] },
  // этап 96 (П1): Shift+F1 — экран справки поверх провинции; Escape закрывает его (не выходит в Realm — F2 меняет вид провинции)
  { id: 'Shift+F1 — экран справки, Escape — назад в провинцию', state: 'hk69-tab', prep: [D('1')], keys: [{ ...F(1, { shiftKey: true }), loose: true, action: 'openHelp' }, { ...ESC, loose: true }, F(2)] },
  // этап 85 (П2, замечание 56): c — окно Character Info выделенного одного (кнопка-портрет панели одного, +0xbc = 0xe); закрыть —
  // Escape, пробел (окно съедает его: боковая панель не переключается); при группе — ничего (панели одного нет)
  { id: 'c — окно Character Info (один выделен; закрыть — Escape, пробел; группа — ничего)', state: 'hk69-tab', prep: [D('1')], setup: r => {
    const sel = [r.app.shell.prov!.selectedMen[0]!];
    r.app.shell = { ...r.app.shell, prov: { ...r.app.shell.prov!, selectedMen: sel, selSlots: sel } };
  }, keys: [L('c'), ESC, L('c'), { ...L('c'), same: true }, SPACE] },
  { id: 'c при группе — ничего', state: 'hk69-tab', prep: [D('1')], keys: [{ ...L('c'), same: true }] },
  // Realm: p — режим карты Storage Limit (и обратно), i / o / d — окна (Escape закрывает), n / m / b — скорость, Backspace — пауза,
  // F5 — окно Save (Escape — Cancel), Escape — окно выхода cVOExit (Escape — No)
  { id: 'Realm: p, i, o, d, F5, B / N / M, Backspace, Escape', state: 'hk69-tab', realm: true,
    keys: [L('p'), L('p'), L('i'), ESC, L('o'), ESC, L('d'), ESC, L('n'), L('m'), L('b'), BS, BS, F(5), ESC, ESC, ESC] },
];

const build = async (id: string) => BUILT_STATES.find(b => b.id === id)!.build(await initEntry.load(src), await buildEnv(files));

describe('клавиши Prophecy: классика и веб-режим — одно действие', () => {
  for (const c of CASES) {
    it(c.id, async () => {
      const st = await build(c.state);
      c.edit?.(st);
      const cls = await open(structuredClone(st), false, !c.realm), web = await open(structuredClone(st), true, !c.realm);
      const seen = new Set<string>();
      for (const p of c.prep ?? []) { await pressKey(cls, p); await pressKey(web, p); }
      if (c.setup) { c.setup(cls); c.setup(web); }
      seen.add(probe(cls).shell + probe(cls).sent);
      for (const x of c.keys) {
        if (x.camera) { // стрелка — матрица клавиш: камера, пока зажата (6 кадров), в обоих режимах; партия и оболочка без вида — те же
          const v0 = [cls, web].map(r => ({ ...r.app.shell.prov!.view }));
          for (const r of [cls, web]) { r.app.input({ kind: 'key', code: codeOf(x), qualifier: 0 }); for (let i = 0; i < 6; i++) r.app.tick(FRAME); } // число: 6 кадров
          for (const r of [cls, web]) { r.app.input({ kind: 'keyup', code: codeOf(x) }); r.app.tick(FRAME); }
          [cls, web].forEach((r, i) => expect(r.app.shell.prov!.view.x, `${r === web ? 'веб' : 'классика'}: камера вправо`).toBeGreaterThan(v0[i]!.x));
          expect(probe(web)).toEqual(probe(cls));
          continue;
        }
        const before = probe(cls), logAt = [cls.app.log.length, web.app.log.length];
        await pressKey(cls, x); await pressKey(web, x);
        if (x.action) [cls, web].forEach((r, i) => expect(r.app.log.slice(logAt[i]).some(e => typeof e === 'object' && e !== null && 'type' in e && e.type === x.action), `${x.name} → ${x.action}`).toBe(true));
        const a = probe(cls), b = probe(web);
        const ea = effect(a, !!c.realm), eb = effect(before, !!c.realm);
        if (x.loose) seen.add(a.shell + a.sent); // только классика = веб (ниже)
        else if (x.same) expect({ key: x.name, ...ea }, x.name).toEqual({ key: x.name, ...eb });
        else expect(ea, `${x.name}: ничего не изменила`).not.toEqual(eb);
        expect({ key: x.name, ...b }).toEqual({ key: x.name, ...a });
      }
      if (c.minDistinct) expect(seen.size, 'разных состояний после клавиш').toBeGreaterThanOrEqual(c.minDistinct);
    }, 120_000);
  }

  it('камера: Tab, Ctrl+Tab, Return, f — скорость FUN_081e74d0 к своей клетке по окну карты своего режима', async () => {
    const st = await build('hk69-tab');
    for (const web of [false, true]) {
      const r = await open(structuredClone(st), web);
      await pressKey(r, D('1'));
      for (const x of [TAB, TAB, k('Ctrl+Tab', 'Tab', 'Tab', { ctrlKey: true }), RET, L('f')]) {
        const c0 = r.app.shell.prov!;
        r.app.input({ kind: 'key', code: codeOf(x), qualifier: qualifierOf(x.mods ?? {}) });
        const c = r.app.shell.prov!;
        expect(c.input?.mv, `${web ? 'веб' : 'классика'} ${x.name}`).toBeTruthy();
        const sel = c.selectedMen, men = r.app.game!.state.save.game.realm.provinces.items[HOME]!.men[0]!;
        const all = [...men.singles, ...men.groups.flatMap(g => [g.leader, ...g.members])];
        const cells = sel.map(i => all.find(m => m.index === i)!).map(m => ({ x: m.x, y: m.y }));
        const cell = x.name === 'f' ? { x: Math.trunc(cells.reduce((s, p) => s + p.x, 0) / cells.length), y: Math.trunc(cells.reduce((s, p) => s + p.y, 0) / cells.length) }
          : cells[c.tabIdx === undefined || c.tabIdx < 0 ? 0 : c.tabIdx]!; // число: −1 (никто) — Return к первому
        expect(c.input!.mv).toEqual(cycleScroll(cell, c0.view, camWindow(c0), c0.viewId !== 0, NEAR, FAR));
        if (web) expect(camWindow(c0).w).toBeGreaterThan(camWindow({ ...c0, fw: undefined }).w); // окно карты шире
        r.app.tick(FRAME);
      }
    }
  }, 120_000);
});

describe('w — кнопка боя: классика и веб-режим', () => {
  it('hk69-battle: удар по своему — кнопка в дереве в обоих режимах в тот же кадр; w — скорость FUN_081e74d0 по окну своего режима', async () => {
    const st = await build('hk69-battle');
    const runs = [await open(structuredClone(st), false), await open(structuredClone(st), true)];
    const at: number[] = [];
    for (const r of runs) {
      let n = 0;
      for (; n < 2000 && !r.app.shell.prov!.battle; n++) r.app.tick(FRAME); // число: предел кадров до первого удара
      at.push(n);
      const c = r.app.shell.prov!, cell = c.battle!;
      expect(cell, 'удар по своему').toBeTruthy();
      const want = cycleScroll(cell, c.view, camWindow(c), c.viewId !== 0, NEAR, FAR);
      r.app.input({ kind: 'key', code: keyCodeOf('w', 'KeyW'), qualifier: 0 });
      expect(r.app.shell.prov!.input?.mv).toEqual(want);
    }
    expect(at[1]).toBe(at[0]);
    expect(runs[1]!.app.shell.prov!.battle).toEqual(runs[0]!.app.shell.prov!.battle);
  }, 240_000);
});
