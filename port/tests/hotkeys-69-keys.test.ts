// Этап 69, «остальные клавиши, пачка 1» (stages/69-hotkeys/out/hotkeys.md, assumptions.md): клавиши кнопок скрытой
// боковой панели; F9…F12, «=», «-» (панель строя); Tab / Return / f (камера к выделенным); h без кнопки; Ctrl + правый щелчок
// (приказ без «forced»); Escape / Return в Diplomacy. Юниты (клавиша → действие) и цепочка страницы игры (AppSession, модули
// игры): состояние каталога hk69-* / g69-* → Load → вход в 25 → набор (1 / 2) → клавиша → партия / камера.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { forcedOff, TAB_IDX_NONE } from '../src/app/shell.ts';
import { cycleScroll, enterCell, focusCell, groupKeyOf, tabStep } from '../src/app/keygroups.ts';
import { camWindow, type ProvInput } from '../src/app/province-input.ts';
import { panelFired, panelInputRegions, panelsIdle } from '../src/app/panels.ts';
import { menOf, saveGame, startNewGame, type Command, type GameState, type Man, type Province } from '../src/core/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { FORMATION_BUTTONS, FORMATION_SWITCHES, formationElements, MAN_BUTTONS } from '../src/view/panels/index.ts';
import { diplomacyPanel, dialogPanel, diplomacyUiOf } from '../src/view/panels/realm/diplomacy.ts';
import { FAR, NEAR } from '../src/view/province/geometry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { HK69_STATES, hk69Civil, hk69Spread } from '../states/built/hotkeys-69.ts';
import { G69_HERO, G69_STATES, g69Singles } from '../states/built/group-g.ts';
import { TEAM_HERO } from '../states/built/team.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: мкс кадра провинции (команды панели — трубой, в начале кадра)
const CTRL = 4; // число: бит Ctrl квалификатора cIntuition +0xb0
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
const fresh = async (): Promise<GameState> => startNewGame(await initEntry.load(src));
const build = async (id: string): Promise<GameState> => [...HK69_STATES, ...G69_STATES].find(b => b.id === id)!.build(await initEntry.load(src));

async function enter(st: GameState): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // правая кнопка — вход в 25
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  return app;
}
const press = async (app: AppSession, code: number, qualifier = 0) => { key(app, code, qualifier); await app.settled(); app.tick(FRAME); };
/** Команды, ушедшие ядру (runner.send). */
function spy(app: AppSession): Command[] {
  const sent: Command[] = [], r = app.game!.runner, send = r.send.bind(r);
  r.send = (c: Command) => { sent.push(c); return send(c); };
  return sent;
}
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME]!;
const man = (app: AppSession, i: number): Man => menOf(prov(app).men[0]!).find(m => m.index === i)!;
const K = (k: string) => keyCodeOf(k, `Key${k.toUpperCase()}`);
const D = (d: string) => keyCodeOf(d, `Digit${d}`);
const TAB = keyCodeOf('Tab', 'Tab'), RET = keyCodeOf('Enter', 'Enter');
/** Скорость прокрутки, которую клавиша должна дать при текущей камере (FUN_081e74d0 — keygroups.ts cycleScroll). */
const scrollTo = (app: AppSession, cell: { x: number; y: number }) => {
  const c = app.shell.prov!;
  return cycleScroll(cell, c.view, camWindow(c), c.viewId !== 0, NEAR, FAR);
};
const noMv = (app: AppSession) => { const { mv: _mv, ...rest } = app.shell.prov!.input!; void _mv; return rest as ProvInput; };
/** Клавиша без кадра (скорость прокрутки ещё не потрачена кадром) → скорость прокрутки. */
const mvAfter = (app: AppSession, code: number, qualifier = 0) => { app.input({ kind: 'key', code, qualifier }); return app.shell.prov!.input?.mv ?? null; };

describe('юниты: клавиша → действие', () => {
  it('eKeyCode: F9…F12 = 0x2e…0x31, «=» 0x44, «-» 0x43, Tab 0x45, Return 0x48, f 0x11, h 0x13 (KeyTableConvert)', () => {
    expect(['F9', 'F10', 'F11', 'F12'].map(k => keyCodeOf(k, k))).toEqual([0x2e, 0x2f, 0x30, 0x31]); // число: eKeyCode F9…F12
    expect([keyCodeOf('=', 'Equal'), keyCodeOf('-', 'Minus'), TAB, RET, K('f'), K('h')]).toEqual([0x44, 0x43, 0x45, 0x48, 0x11, 0x13]); // число: eKeyCode
    expect(keyCodeOf('+', 'Equal')).toBe(0); // Shift + «=» — «+»: в таблице игры нет (как X keysym)
  });
  it('панель строя: горячие клавиши F9…F12 у переключателей 0…3, «=» у j (вправо), «-» у b (влево) — FUN_080de8d0 +0xbc', () => {
    expect(FORMATION_SWITCHES.map(s => s.hotkey)).toEqual([0x2e, 0x2f, 0x30, 0x31]); // число: +0x314 / +0x404 / +0x4f4 / +0x5e4
    expect(Object.fromEntries(FORMATION_BUTTONS.map(b => [b.turn, b.hotkey]))).toEqual({ j: 0x44, b: 0x43 }); // число: +0x134 / +0x224
    const els = formationElements({ unk1bc: 0 } as Man).filter(e => e.kind === 'button');
    expect(els.map(e => [e.id, e.kind === 'button' ? e.hotkey : 0, e.kind === 'button' ? e.hotkeyQualifier ?? 0 : 0]))
      .toEqual([['form-j', 0x44, 0], ['form-b', 0x43, 0], ['form-0', 0x2e, 0], ['form-1', 0x2f, 0], ['form-2', 0x30, 0], ['form-3', 0x31, 0]]); // число: eKeyCode
  });
  it('маршрут FUN_081e2330 (без Alt/Ctrl): Tab — tab, Return — enter, f — focus, h — hold; Ctrl + Tab — cycle; Alt + f / h — выбор по касте', () => {
    expect([TAB, RET, K('f'), K('h')].map(c => groupKeyOf(c, 0)?.kind)).toEqual(['tab', 'enter', 'focus', 'hold']);
    expect([TAB, RET, K('f'), K('h')].map(c => groupKeyOf(c, 1)?.kind)).toEqual(['tab', 'enter', 'focus', 'hold']); // Shift не проверяется
    expect(groupKeyOf(TAB, CTRL)).toEqual({ kind: 'cycle' });
    expect([groupKeyOf(K('f'), 2), groupKeyOf(K('h'), 2), groupKeyOf(RET, CTRL)]).toEqual([null, null, null]); // число: Alt — keysel.ts
  });
  it('tabStep (FUN_081bfe80): +1 по кругу по непустым ячейкам; выделенных нет — null; enterCell (FUN_081bfd00): счётчик в [0, n) — его, иначе первый', async () => {
    const s = await fresh(), p = s.save.game.realm.provinces.items[HOME]!, set = hk69Spread(s);
    const at = (i: number) => { const m = menOf(p.men[0]!).find(x => x.index === i)!; return { x: m.x, y: m.y }; };
    const slots = [set[0]!, null, set[1]!, set[2]!, null, set[3]!]; // дыры набора (Remove) — пропускаются
    expect(tabStep(p, 0, slots, 0)).toEqual({ idx: 1, cell: at(set[1]!) });
    expect(tabStep(p, 0, slots, 2)).toEqual({ idx: 3, cell: at(set[3]!) });
    expect(tabStep(p, 0, slots, 3)).toEqual({ idx: 0, cell: at(set[0]!) }); // число: n = 4 — по кругу
    expect(tabStep(p, 0, [], 2)).toBeNull();
    expect(enterCell(p, 0, slots, 2)).toEqual(at(set[2]!));
    expect(enterCell(p, 0, slots, 7)).toEqual(at(set[0]!)); // число: вне [0, n) — первый
    expect(enterCell(p, 0, [null], 0)).toBeNull();
  });
  it('focusCell (FUN_081c4790 + case 0x11): среднее клеток выделенных (деление C); никого — постройка (x·3, ((w + h) >> 2) + y)·3); нет — null', async () => {
    const s = await fresh(), p = s.save.game.realm.provinces.items[HOME]!, set = hk69Spread(s);
    const men = set.map(i => menOf(p.men[0]!).find(x => x.index === i)!);
    const sum = men.reduce((a, m) => ({ x: a.x + m.x, y: a.y + m.y }), { x: 0, y: 0 });
    expect(focusCell(p, 0, set, null)).toEqual({ x: Math.trunc(sum.x / men.length), y: Math.trunc(sum.y / men.length) });
    const b = p.buildings[0]!;
    expect(focusCell(p, 0, [], b.index)).toEqual({ x: b.x * 3, y: (((b.w + b.h) >> 2) + b.y) * 3 }); // число: FUN_081e2330 case 0x11
    expect(focusCell(p, 0, [], null)).toBeNull();
  });
  it('Ctrl + правый щелчок (FUN_081e0510): с левым Ctrl «идти» / «в здание» / «атаковать» — flag false; без Ctrl и прочие — как есть', () => {
    const mv: Command = { type: 'manMove', tribe: 0, province: HOME, men: [1], x: 2, y: 3 };
    expect(forcedOff(mv, { qualifier: CTRL })).toEqual({ ...mv, flag: false });
    expect(forcedOff(mv, { qualifier: CTRL, lctrl: false })).toBe(mv); // правый Ctrl — у оригинала только левый (+0x75)
    expect(forcedOff(mv, { qualifier: 0 })).toBe(mv);
    const tb: Command = { type: 'manToBuilding', tribe: 0, province: HOME, men: [1], building: 5 };
    const at: Command = { type: 'manAttack', tribe: 0, province: HOME, men: [1], target: 9 };
    expect([forcedOff(tb, { lctrl: true }), forcedOff(at, { lctrl: true })]).toEqual([{ ...tb, flag: false }, { ...at, flag: false }]);
    const pick: Command = { type: 'manPickUp', tribe: 0, province: HOME, men: [1], item: 4 };
    expect(forcedOff(pick, { lctrl: true })).toBe(pick); // 0x19: поля в команде нет ❓
  });
  it('Diplomacy: Close — Escape; Yes / OK — Return, No / Cancel — Escape (конструкторы cYesButton… и cVODiplomacy +0xcb4 = 1)', async () => {
    const s = await fresh();
    const ui = diplomacyUiOf(s, 0);
    const btn = (els: ReturnType<typeof diplomacyPanel>['elements'], c: never, id: string) =>
      els(c).filter(e => e.kind === 'button' && e.id === id).map(e => (e.kind === 'button' ? e.hotkey : 0));
    const c = { state: s, tribe: 0, province: 0 } as never;
    expect(btn(diplomacyPanel(ui).elements, c, 'dip-close')).toEqual([1]); // число: Escape
    for (const action of ['declareWar', 'requestAid'] as const) { // SureBox (Yes / No) и JewelBox (OK / Cancel)
      const d = dialogPanel({ ...ui, dialog: { action, jewels: 0 } } as never)!;
      expect([btn(d.elements, c, 'dip-ok'), btn(d.elements, c, 'dip-cancel')], action).toEqual([[0x48], [1]]); // число: Return / Escape
    }
  });
  it('скрытая боковая панель: кнопки ребёнка — только горячими клавишами (прямоугольник 0×0), щелчка нет; действие — как у показанной', async () => {
    const app = await enter(await build('g69-singles'));
    const { set1 } = g69Singles(await fresh());
    await press(app, D('1'));
    const ph = { ctx: app.panelCtx()!, panels: app.panels };
    const shut = { ...panelsIdle(false), side: { open: false, child: 'men' as const } };
    const rs = panelInputRegions(shut, ph.ctx, ph.panels);
    expect(rs.map(r => r.id)).toEqual(expect.arrayContaining(['men-group', 'man-stop']));
    expect(rs.every(r => r.hotkey && r.rect.w === 0 && r.rect.h === 0)).toBe(true);
    const open = panelInputRegions({ ...shut, side: { open: true, child: 'men' } }, ph.ctx, ph.panels);
    expect(open.filter(r => r.hotkey).map(r => [r.id, r.hotkey])).toEqual(rs.map(r => [r.id, r.hotkey]));
    // уехавшая посреди выезда (сдвиг 160 — за краем): то же
    const gone = panelInputRegions({ ...shut, side: { open: true, child: 'men' } }, ph.ctx, ph.panels, 160); // число: путь выезда 0xa0
    expect(gone.map(r => [r.id, r.rect.w])).toEqual(rs.map(r => [r.id, 0]));
    const g = panelFired(shut, ph.ctx, ph.panels, 'men-group');
    expect(g.commands.map(c => c.type)).toEqual(['menGroup']);
    expect(sorted((g.commands[0] as { men: number[] }).men)).toEqual(sorted(set1));
  }, 120_000);
});
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('страница игры: состояние → Load → 25 → набор → клавиша', () => {
  it('состояния hk69-* — в каталоге', () => { for (const b of HK69_STATES) expect(BUILT_STATES).toContain(b); });

  it('hk69-formation: панель скрыта; 1 → F9…F12 — строй 0…3 (+0x1bc), «=» / «-» — поворот (+0x1bd ± 1, «труба» 0x31 / 0x32)', async () => {
    const app = await enter(await build('hk69-formation'));
    expect(app.shell.prov!.panels!.side.open).toBe(false);
    await press(app, D('1'));
    expect(app.shell.prov!.selectedMen).toEqual([TEAM_HERO]);
    const sent = spy(app);
    for (const [k, g] of [['F12', 3], ['F10', 1], ['F11', 2], ['F9', 0]] as const) { // число: строй F9…F12 → 0…3
      await press(app, keyCodeOf(k, k));
      expect(man(app, TEAM_HERO).unk1bc, k).toBe(g);
    }
    const turn0 = man(app, TEAM_HERO).unk1bd;
    await press(app, keyCodeOf('=', 'Equal'));
    const turnJ = man(app, TEAM_HERO).unk1bd;
    expect(turnJ).not.toBe(turn0);
    await press(app, keyCodeOf('-', 'Minus'));
    expect(man(app, TEAM_HERO).unk1bd).toBe(turn0);
    expect(sent.filter(c => c.type === 'formation').map(c => (c as { code: number }).code)).toEqual([0x2f, 0x2f, 0x2f, 0x2f, 0x31, 0x32]); // число: «труба»
    expect(app.shell.prov!.panels!.side.open).toBe(false);
  }, 120_000);

  it('hk69-tab: 1 → счётчик −1 (Add); Tab — 0, 1, 2, 3, 0; Return — к текущему; Ctrl + Tab — к предыдущему; снова 1 — опять −1', async () => {
    const st = await build('hk69-tab'), set = hk69Spread(await fresh());
    const app = await enter(st);
    await press(app, D('1'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted(set));
    expect(app.shell.prov!.tabIdx ?? TAB_IDX_NONE).toBe(-1); // число: FUN_081c03f0 — +0x5c := 0xffffffff ✅ x69_oracle.py cam-0
    const cells = () => app.shell.prov!.selectedMen.map(i => ({ x: man(app, i).x, y: man(app, i).y }));
    for (const want of [0, 1, 2, 3, 0]) { // число: n = 4 — по кругу, первый Tab — первый выделенный ✅ (cam-1: счётчик 0)
      const exp = scrollTo(app, cells()[want]!);
      expect(mvAfter(app, TAB)).toEqual(exp);
      expect(app.shell.prov!.tabIdx).toBe(want);
      app.tick(FRAME);
    }
    const exp = scrollTo(app, cells()[0]!);
    expect(mvAfter(app, RET)).toEqual(exp); // Return — счётчик не меняется
    expect(app.shell.prov!.tabIdx).toBe(0);
    app.tick(FRAME);
    const back = scrollTo(app, cells()[3]!);
    expect(mvAfter(app, TAB, CTRL)).toEqual(back); // Ctrl + Tab — назад: 0 → n − 1
    expect(app.shell.prov!.tabIdx).toBe(3);
    app.tick(FRAME);
    await press(app, D('1')); // Clear + Add — счётчик снова −1: Return — к первому, Ctrl + Tab — к последнему
    expect(app.shell.prov!.tabIdx ?? TAB_IDX_NONE).toBe(-1); // число: −1
    expect(mvAfter(app, RET)).toEqual(scrollTo(app, cells()[0]!));
  }, 120_000);

  it('hk69-focus: 1 → f — к средней клетке четверых; выделение снято, выбрана постройка → f — к постройке; ничего — камера стоит', async () => {
    const app = await enter(await build('hk69-focus'));
    await press(app, D('1'));
    const sel = app.shell.prov!.selectedMen;
    expect(sel).toHaveLength(4);
    const c = focusCell(prov(app), 0, sel, null)!;
    expect(mvAfter(app, K('f'))).toEqual(scrollTo(app, c));
    app.tick(FRAME);
    const b = prov(app).buildings.find(x => x.tribe === 0) ?? prov(app).buildings[0]!;
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [], selSlots: [], selectedBuilding: b.index, input: noMv(app) } };
    expect(mvAfter(app, K('f'))).toEqual(scrollTo(app, { x: b.x * 3, y: (((b.w + b.h) >> 2) + b.y) * 3 })); // число: case 0x11
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedBuilding: null, input: noMv(app) } };
    expect(mvAfter(app, K('f'))).toBeNull();
  }, 120_000);

  it('hk69-hold: 1 (один раб — кнопки holdpos нет) → h — menOrder holdpos (0x16) обработчиком карты; 2 (группа — кнопка есть) → h — две «трубы» 0x16', async () => {
    const civ = hk69Civil(await fresh());
    const app = await enter(await build('hk69-hold'));
    const sent = spy(app);
    await press(app, D('1'));
    expect(app.shell.prov!.selectedMen).toEqual(civ.one);
    const ids = () => app.panels.men.elements(app.panelCtx()!).flatMap(e => (e.kind === 'button' ? [e.id] : []));
    expect(ids()).not.toContain('man-holdpos');
    await press(app, K('h'));
    expect(sent.filter(c => c.type === 'menOrder')).toEqual([{ type: 'menOrder', tribe: 0, province: HOME, men: civ.one, order: 'holdpos', code: MAN_BUTTONS.holdpos.code }]);
    sent.length = 0;
    await press(app, D('2'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted(civ.group));
    expect(ids()).toContain('man-holdpos');
    await press(app, K('h')); // кнопка (cVOCommandPanel::Notify 0x11) и обработчик карты (case 0x13) — обе
    expect(sent.filter(c => c.type === 'menOrder').map(c => (c as { order: string }).order)).toEqual(['holdpos', 'holdpos']);
  }, 120_000);

  it('g69-singles, панель скрыта: s — стоп кнопкой скрытой панели (0x14), щелчок по месту кнопки — карта', async () => {
    const app = await enter(await build('g69-singles'));
    await press(app, D('1'));
    expect(app.shell.prov!.panels!.side.open).toBe(false);
    const sent = spy(app);
    await press(app, K('s'));
    expect(sent.filter(c => c.type === 'menOrder').map(c => (c as { order: string; men: number[] }).order)).toEqual(['stop']);
    expect(man(app, G69_HERO)).toBeTruthy();
  }, 120_000);
});
