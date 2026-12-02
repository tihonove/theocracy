// Этап 24, кусок Е (критерии 10, 11): выделение и приказы в дальнем виде, набор выделенных, команда manSelect.
// Источники (📖, адреса — cProvince.c / cMan.c декомпилята):
//   рамка человека дальнего вида FUN_080992d0; рамка выделения в дальнем виде FUN_081de1f0 (в ближнем — FUN_081dde10);
//   человек под курсором в дальнем виде FUN_081dd990; набор SelectedMen — tPtrSet: Add FUN_081c03f0, Remove FUN_081c0570,
//   Clear FUN_081c0840, ёмкость 0x400 (FUN_081c0100); приказ правой кнопкой FUN_081e0510 (событие 2) → «труба» 0x12/0x1a/0x1e/0x19;
//   отклики FUN_081c1c30 — по ячейкам набора; выход из провинции cProvince::vslot2 → FUN_081c0300 (Clear всех наборов);
//   охрана колдуна, выделенного одного, 0x80a4a38 (этап 27).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { ordersAt, type OrderCtx } from '../src/app/combat-orders.ts';
import { SEL_CAPACITY, selAdd, selCompact, selPrune, selRemove, selSet, selSlotsOf } from '../src/app/selection.ts';
import { manSelectOf, selPruneFrame } from '../src/app/shell.ts';
import { buildingAtMapCell } from '../src/app/combat-orders.ts';
import { farClickCell } from '../src/app/province-input.ts';
import { BUILDING_TYPES, CASTES, PROVINCE_FRAME_US, type Command, type GameEvent, type Man } from '../src/core/index.ts';
import { createMan, footprintCells } from '../src/economy/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/index.ts';
import { FAR, manAtFar, manRectFar, mapWindow, menInSelectionFar, VIEW_FAR, type Rect } from '../src/view/province/index.ts';
import { ctxOf } from './lib/economy.ts';
import { field, put, type Field } from './lib/move.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const ZERO = { x: 0, y: 0 };
const overlap = (a: Rect, b: Rect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) >= 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) >= 1;
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];

describe('рамка человека в дальнем виде (FUN_080992d0)', () => {
  it('x = mx·6 − (my нечётная ? 3 : 0) + 3 + ⌊sx/5⌋ − 2, y = my·2 + ⌊sy/5⌋ − 3, 4×4 (деление к нулю); та же рамка — кольцо точки FUN_0809b6e0', () => {
    expect(FAR).toMatchObject({ mw: 6, mh: 4 });
    expect(manRectFar({ x: 10, y: 8 }, ZERO)).toEqual({ x: 61, y: 13, w: 4, h: 4 });
    expect(manRectFar({ x: 10, y: 7 }, ZERO)).toEqual({ x: 58, y: 11, w: 4, h: 4 });
    expect(manRectFar({ x: 10, y: 8 }, { x: 12, y: -7 })).toEqual({ x: 63, y: 12, w: 4, h: 4 }); // ⌊12/5⌋ = 2, trunc(−7/5) = −1
  });
});

describe('рамка выделения в дальнем виде (FUN_081de1f0)', () => {
  function crowd(): Field {
    const f = field(40, 40);
    let k = 0;
    for (let y = 20; y < 60; y += 1) for (let x = 10; x < 40; x += 2) if (((x * 7 + y * 3) % 5) !== 0) put(f, 'Slave', x + (k++ & 1), y, (x + y) % 7 === 0 ? 1 : 0);
    return f;
  }
  it('берёт своих, чья рамка FUN_080992d0 пересекает рамку выделения; порядок — строки, затем клетки (обход матрицы)', () => {
    const f = crowd(), p = prov(f);
    for (const r of [{ x: 70, y: 50, w: 40, h: 30 }, { x: 61, y: 41, w: 4, h: 4 }, { x: 100, y: 70, w: 77, h: 9 }, { x: 55, y: 38, w: 120, h: 80 }]) {
      const got = menInSelectionFar(r, p, 0);
      const want = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles])
        .filter(m => m.tribe === 0 && overlap(manRectFar(m, ZERO), r)).sort((a, b) => a.y - b.y || a.x - b.x);
      expect(got.map(m => m.index)).toEqual(want.map(m => m.index));
      expect(got.length).toBeGreaterThan(0);
    }
  });
  it('человек под точкой (FUN_081dd990): точка в рамке 4×4 — он, любого племени; мёртвый — нет', () => {
    const f = field(40, 40), p = prov(f);
    const a = put(f, 'Slave', 20, 30, 0), b = put(f, 'Swordsman', 24, 31, 1);
    const ra = manRectFar(a, ZERO), rb = manRectFar(b, ZERO);
    expect(manAtFar({ x: ra.x, y: ra.y }, p)?.index).toBe(a.index);
    expect(manAtFar({ x: ra.x + 3, y: ra.y + 3 }, p)?.index).toBe(a.index);
    expect(manAtFar({ x: ra.x + 4, y: ra.y }, p)).toBeNull();
    expect(manAtFar({ x: rb.x + 1, y: rb.y + 1 }, p)?.index).toBe(b.index);
    b.cur[0] = 0;
    expect(manAtFar({ x: rb.x + 1, y: rb.y + 1 }, p)).toBeNull();
  });
});

describe('набор выделенных tPtrSet SelectedMen (FUN_081c03f0 / FUN_081c0570 / FUN_081c0840)', () => {
  it('Add — в первую пустую ячейку; Remove оставляет дыру; Clear+Add (selSet) — по порядку', () => {
    const f = field(40, 40), p = prov(f);
    const [a, b, c, d] = [0, 1, 2, 3].map(i => put(f, 'Slave', 10 + 2 * i, 10));
    let s = selSet([a, b, c], p);
    expect(s).toEqual([a.index, b.index, c.index]);
    s = selRemove(s, b.index);
    expect(s).toEqual([a.index, null, c.index]);
    expect(selCompact(s)).toEqual([a.index, c.index]);
    s = selAdd(s, d, p); // дыра — раньше хвоста
    expect(selCompact(s)).toEqual([a.index, d.index, c.index]);
    expect(selAdd(s, a, p)).toEqual(s); // уже выделен
  });
  it('не выделяются: мёртвый (HP 0, действие 2 / 10), в постройке (+0xe9); ёмкость 0x400', () => {
    const f = field(40, 40), p = prov(f);
    const a = put(f, 'Slave', 10, 10), b = put(f, 'Slave', 12, 10), c = put(f, 'Slave', 14, 10), d = put(f, 'Slave', 16, 10);
    a.cur[0] = 0; b.doing = 10; c.building = 7;
    expect(selSet([a, b, c, d], p)).toEqual([d.index]);
    expect(SEL_CAPACITY).toBe(0x400);
    const full = new Array<number>(SEL_CAPACITY).fill(0).map((_, i) => 100000 + i);
    expect(selAdd(full, d, p)).toEqual(full);
  });
  it('отряд: подчинённый при выделенном командире не добавляется; командир снимает выделенных подчинённых (дыры) и встаёт в первую', () => {
    const f = field(40, 40), p = prov(f);
    const leaderCaste = CASTES.findIndex((_, i) => [10, 13, 29].includes(i));
    const L = createMan(f.s, p, leaderCaste, 0, 3, ctxOf(f.s, f.params)); L.x = 20; L.y = 20;
    const m1 = put(f, 'Swordsman', 22, 20), m2 = put(f, 'Swordsman', 24, 20), x = put(f, 'Slave', 26, 20);
    // отряд: m1, m2 — подчинённые L (списки племени: отряд {командир, члены})
    const l = p.men[0];
    l.singles = l.singles.filter(m => m !== m1 && m !== m2);
    const g = l.groups.find(g => g.leader === L)!;
    g.members.push(m1, m2);
    let s = selSet([m1, x, m2], p);
    expect(s).toEqual([m1.index, x.index, m2.index]);
    s = selAdd(s, L, p); // подчинённые сняты — L в первую дыру
    expect(s).toEqual([L.index, x.index, null]);
    expect(selAdd(s, m1, p)).toEqual(s); // командир выделен — подчинённый не добавляется
  });
  it('согласование с выделением оболочки: ячейки — пока дают тот же список; смерть — дыра (selPrune / selPruneFrame)', () => {
    expect(selSlotsOf({ selectedMen: [1, 3], selSlots: [1, null, 3] })).toEqual([1, null, 3]);
    expect(selSlotsOf({ selectedMen: [3, 1], selSlots: [1, null, 3] })).toEqual([3, 1]);
    expect(selPrune([1, 2, 3], i => i !== 2)).toEqual([1, null, 3]);
    const c = selPruneFrame({ view: ZERO, viewId: 0, panel: false, selectedMen: [1, 2, 3], selectedBuilding: null }, i => i !== 2);
    expect([c.selectedMen, c.selSlots]).toEqual([[1, 3], [1, null, 3]]);
  });
});

describe('приказ правой кнопкой в дальнем виде (FUN_081e0510 событие 2)', () => {
  const WIN = { x: 0, y: 0, w: 640, h: 600 };
  function setup() {
    const f = field(40, 40), p = prov(f);
    const a = put(f, 'Slave', 20, 30, 0), b = put(f, 'Slave', 22, 30, 0);
    const c: OrderCtx = { res: null as never, province: p, index: f.province, playerTribe: 0, tribes: f.s.save.game.tribes };
    return { f, p, a, b, c };
  }
  const at = (r: Rect) => ({ x: r.x + 1, y: r.y + 1 });
  it('пустое место — manMove каждому (групповой FUN_081c0fb0); клетка — ⌊(8Y ± 5X)/160⌋ точки ближнего вида (× 0x60/0x12, × 0x3c/0xc)', () => {
    const { a, b, c } = setup();
    const cmds = ordersAt(c, [b.index, a.index], { x: 200, y: 150 }, ZERO, WIN, true);
    expect(cmds.map(x => x.type)).toEqual(['manMove', 'manMove']);
    expect(cmds.map(x => (x as { men: number[] }).men[0])).toEqual([b.index, a.index]); // порядок — порядок набора
  });
  it('постройка в клетке карты (FUN_0813bde0) — manToBuilding', () => {
    const { p, a, c } = setup();
    const type = BUILDING_TYPES.indexOf('Hut');
    const cell = farClickCell({ x: 200, y: 150 });
    const bx = cell.x, by = cell.y;
    p.buildings.push({ type, index: 4321, tribe: 0, x: bx, y: by } as never);
    expect(footprintCells(type, bx, by)).toContainEqual(cell);
    expect(buildingAtMapCell(p, cell)?.index).toBe(4321);
    expect(ordersAt(c, [a.index], { x: 200, y: 150 }, ZERO, WIN, true)).toEqual([{ type: 'manToBuilding', tribe: 0, province: c.index, men: [a.index], building: 4321 }]);
  });
  it('чужой под курсором — manAttack; свой — manMove в его клетку; союзник (отношение 5) — как свой', () => {
    const { f, a, c } = setup();
    const e = put(f, 'Swordsman', 30, 40, 1), o = put(f, 'Slave', 34, 40, 0), w = put(f, 'Swordsman', 24, 30, 0);
    expect(ordersAt(c, [w.index], at(manRectFar(e, ZERO)), ZERO, WIN, true)).toEqual([{ type: 'manAttack', tribe: 0, province: c.index, men: [w.index], target: e.index }]);
    expect(ordersAt(c, [w.index], at(manRectFar(o, ZERO)), ZERO, WIN, true)).toEqual([{ type: 'manMove', tribe: 0, province: c.index, men: [w.index], x: o.x, y: o.y }]);
    // этап 33: атака — только если кто-то из выделенных бьёт (FUN_081c20c0: vslot18/19); раб — «идти» в клетку врага 📖
    expect(ordersAt(c, [a.index], at(manRectFar(e, ZERO)), ZERO, WIN, true)).toEqual([{ type: 'manMove', tribe: 0, province: c.index, men: [a.index], x: e.x, y: e.y }]);
    expect(ordersAt(c, [a.index, w.index], at(manRectFar(e, ZERO)), ZERO, WIN, true)[0].type).toBe('manAttack');
    f.s.save.game.tribes[0].relation[1] = 5;
    expect(ordersAt(c, [w.index], at(manRectFar(e, ZERO)), ZERO, WIN, true)[0].type).toBe('manMove');
  });
});

// ---------------------------------------------------------------- критерий 11: оболочка шлёт manSelect

const files = diskFiles();
const FRAME = PROVINCE_FRAME_US;
const F2 = 0x27, ESC = 1; // число: eKeyCode F2 (дальний вид), Escape
const commands = (app: AppSession): Command[] => app.log.flatMap(a => ('type' in a && a.type === 'command' ? [(a as { command: Command }).command] : []));
const selects = (app: AppSession) => commands(app).filter((c): c is Extract<Command, { type: 'manSelect' }> => c.type === 'manSelect');
function drag(app: AppSession, a: { x: number; y: number }, b: { x: number; y: number }) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0, qualifier: 0 }); app.tick(0);
}

describe('ввод: выделение → manSelect (критерий 11)', () => {
  it('рамка в дальнем виде — manSelect с выделенными по порядку набора; щелчок по пустому — manSelect []; без смены — без команды; Escape — manSelect [] до выхода', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    key(app, F2);
    expect(app.shell.prov!.viewId).toBe(VIEW_FAR);
    const w = mapWindow(app.shell.prov!.panel);
    drag(app, { x: w.x + 5, y: w.y + 5 }, { x: w.x + w.w - 5, y: w.y + w.h - 5 });
    const sel = app.shell.prov!.selectedMen;
    expect(sel.length).toBeGreaterThan(0);
    expect(selects(app)).toEqual([manSelectOf(0, 25, sel)]);
    app.tick(FRAME);
    const p = app.game!.state.save.game.realm.provinces.items[25];
    const flagged = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).filter(m => m.unkF8 & 0x80).map(m => m.index);
    expect(flagged.sort((x, y) => x - y)).toEqual([...sel].sort((x, y) => x - y)); // флаг 0x80 — у выделенных (combat/orders.ts)
    drag(app, { x: w.x + 5, y: w.y + 5 }, { x: w.x + w.w - 5, y: w.y + w.h - 5 }); // та же рамка — набор тот же
    expect(selects(app)).toHaveLength(1);
    click(app, { x: w.x + 3, y: w.y + 3 }); // мимо людей и построек — снять (команда 0xf)
    expect(app.shell.prov!.selectedMen).toEqual([]);
    expect(selects(app).at(-1)).toEqual(manSelectOf(0, 25, []));
    drag(app, { x: w.x + 5, y: w.y + 5 }, { x: w.x + w.w - 5, y: w.y + w.h - 5 });
    const n = app.log.length;
    key(app, ESC);
    await app.settled();
    const tail = app.log.slice(n);
    expect(tail.filter(a => 'type' in a && (a.type === 'command' || a.type === 'leaveProvince')).map(a => (a.type === 'command' ? (a as { command: Command }).command : a.type)))
      .toEqual([manSelectOf(0, 25, []), 'leaveProvince']);
    expect(app.shell.screen).toBe('realm');
  });
});

describe('ввод: смена выделения из боковой панели → manSelect (критерий 11, замечание 4 валидатора)', () => {
  it('«−» касты (men-drop, cVOManIcon +0x1b4) и правый щелчок по портрету («только каста», +0xc0) — manSelect с новым списком', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, 0x51); // число: пробел — боковая панель
    key(app, F2);
    const w = mapWindow(app.shell.prov!.panel);
    drag(app, { x: w.x + 5, y: w.y + 5 }, { x: w.x + w.w - 5, y: w.y + w.h - 5 });
    app.tick(83_334); // число: кадр провинции — // этап 50 (п. 12): выделение — трубой, панель показывает его после кадра
    const all = app.shell.prov!.selectedMen;
    const st = app.game!.state, p = st.save.game.realm.provinces.items[25];
    const casteOf = new Map(p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).map(m => [m.index, m.caste]));
    const castes = [...new Set(all.map(i => casteOf.get(i)!))];
    expect(castes.length).toBeGreaterThan(1);
    const regions = () => panelRegions(app.panels.men, app.panelCtx()!);
    const mid = (r: Rect) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
    // «−» первой касты — из набора уходит один её человек (FUN_080cb910 → «труба» 0xb), оболочка шлёт manSelect
    const n0 = selects(app).length;
    const shown = () => regions().filter(g => g.id.startsWith('men-caste-')).map(g => Number(g.id.slice('men-caste-'.length)));
    const c0 = shown()[0]!;
    const drop = regions().find(g => g.id === `men-drop-${c0}`)!;
    expect(drop, `men-drop-${c0}`).toBeTruthy();
    click(app, mid(drop.rect));
    app.tick(83_334); // число: кадр провинции — // этап 50 (п. 12): выделение — трубой, панель показывает его после кадра
    const after = app.shell.prov!.selectedMen;
    expect(after.length).toBe(all.length - 1);
    expect(selects(app)).toHaveLength(n0 + 1);
    expect(selects(app).at(-1)).toEqual(manSelectOf(0, 25, after));
    // правый щелчок по портрету второй показанной касты — остаётся только она (сообщение 0xd)
    const c1 = shown()[1]!;
    const icon = regions().find(g => g.id === `men-caste-${c1}`)!;
    app.input({ kind: 'move', ...mid(icon.rect) }); app.tick(0);
    app.input({ kind: 'down', ...mid(icon.rect), button: 2, qualifier: 0 }); app.input({ kind: 'up', ...mid(icon.rect), button: 2, qualifier: 0 }); app.tick(0); // число: правая кнопка
    const only = app.shell.prov!.selectedMen;
    expect(only.length).toBeGreaterThan(0);
    expect(only.every(i => casteOf.get(i) === c1)).toBe(true);
    expect(selects(app)).toHaveLength(n0 + 2);
    expect(selects(app).at(-1)).toEqual(manSelectOf(0, 25, only));
  });
});

describe('в игре: выделенный один жрец в охране сам не колдует (0x80a4a38), снятие выделения — колдует (критерий 11)', () => {
  it('Prophecy, провинция 25: жрец Sun и оглушённый враг рядом; щелчок по жрецу — нет заклинаний; щелчок мимо — есть', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    const s = app.game!.state, p = s.save.game.realm.provinces.items[25];
    s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000];
    const c = app.shell.prov!, w = mapWindow(c.panel);
    // жрец и враг — в середине окна ближнего вида, на свободных клетках
    const mk = (name: string, tribe: number, dx: number): Man => {
      const m = createMan(s, p, CASTES.indexOf(name), tribe, 3, ctxOf(s));
      const cx = Math.trunc((c.view.x + (w.w >> 1)) / 32) + dx, cy = Math.trunc((c.view.y + (w.h >> 1)) / 10); // число: клетка людей 32×20 (полстроки 10)
      m.x = cx; m.y = cy; m.dir = 2; m.cur[0] = Math.max(1, m.cur[0]);
      return m;
    };
    // свободные клетки рядом с центром: убрать всех, кто там стоит
    const pr = mk('JudasPriest', 0, 0); pr.sphere = 0;
    const foe = mk('Swordsman', 1, 3); foe.magicRes = [33, 33, 33, 33, 33];
    for (const l of p.men) { l.singles = l.singles.filter(m => m === pr || m === foe || Math.abs(m.x - pr.x) > 12 || Math.abs(m.y - pr.y) > 24); l.groups = l.groups.filter(g => Math.abs(g.leader.x - pr.x) > 12 || Math.abs(g.leader.y - pr.y) > 24); }
    app.tick(FRAME);
    foe.combat!.rt.stunTimer = 30000;
    const spells = (from: number) => app.log.slice(from).filter(e => (e as GameEvent).type === 'spellStarted').length;
    // щелчок по жрецу — его рамка (центр клетки, выше на 10 пикселей)
    const at = { x: w.x + pr.x * 32 - (pr.y & 1 ? 16 : 0) + 16 - c.view.x, y: w.y + pr.y * 10 + 10 - c.view.y - 10 }; // число: центр клетки людей 32×20
    click(app, at);
    expect(app.shell.prov!.selectedMen).toEqual([pr.index]);
    expect(selects(app).at(-1)).toEqual(manSelectOf(0, 25, [pr.index]));
    let from = app.log.length;
    for (let i = 0; i < 300; i++) app.tick(FRAME);
    expect(spells(from)).toBe(0);
    click(app, { x: w.x + 3, y: w.y + 3 });
    expect(selects(app).at(-1)).toEqual(manSelectOf(0, 25, []));
    from = app.log.length;
    for (let i = 0; i < 300; i++) app.tick(FRAME);
    expect(spells(from)).toBeGreaterThan(0);
  }, 120_000);
});
