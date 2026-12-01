// Этап 40, кусок Г (критерий 14): заклинание правой кнопкой в дальнем виде — как у оригинала. FUN_081e0510 (событие 2, mouseState 0,
// вид < 2 — ближний и дальний одной функцией): обычный приказ (0x12 «идти» / 0x1e «атаковать» / 0x1a «в здание» / 0x19 «подобрать»)
// и за ним команда заклинания 0x21 (человек под курсором: FUN_081c23c0 CastAt — враг 2/5, свой 3; FUN_081c28e0 CastAtPoint в его
// клетку — 4/5) или 0x22 (земля/постройка: FUN_081c28e0 в клетку щелчка) — всем выделенным колдунам. Разбор —
// stages/40-shell-tails-3/out/part-d-magic.md; сверка с эталоном — прогон e40-farspell (m_farspell.py, ниже).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hasT3, T3 } from './lib/tails3.ts';
import { loadGame, menOf, type Command, type GameState, type Man } from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { AppSession } from '../src/app/session.ts';
import { farOrdersFrame, farOrdersOpts, farOrdersRun } from '../src/app/far-orders-lab.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { ordersAt, rightClickTarget, type OrderCtx } from '../src/app/combat-orders.ts';
import { spellOrderAt } from '../src/app/magic-orders.ts';
import { mapWindow, sceneMap, screenFiles, type Pt } from '../src/view/province/index.ts';
import { TAILS3_MAGIC_STATES } from '../states/built/tails3-magic.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';
import { saveGame } from '../src/core/index.ts';
import { slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { click, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const files = diskFiles();
const PROV = 25; // число: провинция 25
const MOON1 = 7, MOON3 = 9, MOON4 = 10, SUN1 = 1; // число: номера заклинаний (Anger of the Moon, White Wind, Skin of Stone, Sacred Fire)
const MOON_PRIEST = 21, SUN_PRIEST = 0; // число: касты жрецов Moon, Sun

async function scene(id: string): Promise<{ app: AppSession; st: GameState; ctx: OrderCtx; men: Man[] }> {
  const env = await buildEnv(files);
  const st = await TAILS3_MAGIC_STATES.find(b => b.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')), env);
  const app = await AppSession.open(files);
  await farOrdersRun(app, st, farOrdersOpts(new URLSearchParams(''))); // загрузить ресурсы экрана
  const p = st.save.game.realm.provinces.items[PROV]!;
  const ctx: OrderCtx = { res: app.res, province: p, index: PROV, playerTribe: 0, grid: sceneMap(app.res, p).grid, tribes: st.save.game.tribes };
  return { app, st, ctx, men: p.men.flatMap(menOf) };
}
const cam0 = (st: GameState): Pt => { const p = st.save.game.realm.provinces.items[PROV]!; return { x: p.viewX, y: p.viewY }; };
/** Точка экрана дальнего вида, где человек m — под курсором (FUN_081dd990, рамка FUN_080992d0). */
function hoverPt(ctx: OrderCtx, st: GameState, m: Man): Pt {
  const v = cam0(st), win = mapWindow(true);
  const fx = m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x + win.x, fy = m.y * 2 - v.y + win.y; // число: клетка людей дальнего вида 6 × 4 (строка — 2 пикс.)
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { // число: радиус поиска, пикс.
    const pt = { x: fx + dx, y: fy + dy };
    if (rightClickTarget(ctx, pt, v, win, true).man?.index === m.index) return pt;
  }
  throw new Error(`человек ${m.index} не под курсором`);
}
const run = (app: AppSession, st: GameState, spell: number, pt: Pt) => farOrdersRun(app, st, farOrdersOpts(new URLSearchParams(`spell=${spell}&order=${pt.x},${pt.y}`)));

describe('дальний вид: заклинание правой кнопкой (FUN_081e0510 → 0x21/0x22)', () => {
  it('лаборатория: адрес view=far-orders&state=built/<id>&spell=n&order=x,y — кадр и строка с заклинанием (оба состояния)', async () => {
    const src: StateSource = { files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null };
    const cat = buildCatalog(readOracleDescs());
    for (const id of TAILS3_MAGIC_STATES.map(b => b.id)) {
      const s = await openSession(cat, src, parseAddress(`view=far-orders&state=built/${id}`));
      const { ctx } = await scene(id);
      const foe = s.state.save.game.realm.provinces.items[PROV]!.men[1]!.singles[0]!;
      const pt = hoverPt(ctx, s.state, foe);
      const r = await farOrdersFrame(files, s.state, farOrdersOpts(new URLSearchParams(`spell=0&order=${pt.x},${pt.y}`)));
      expect(r.status).toMatch(new RegExp(`приказ: \\d+ × manMove/cast; заклинание: \\d+: \\d+ → ${foe.index}`));
      expect(r.f.px.some(v => v !== 0)).toBe(true);
    }
  }, 120_000);

  it('состояния этапа — в каталоге, дальний вид, жрецы выделены', async () => {
    for (const b of TAILS3_MAGIC_STATES) expect(BUILT_STATES).toContain(b);
    const { st, men } = await scene('t40-far-moon');
    expect(st.save.game.realm.provinces.items[PROV]!.enterView).toBe(1); // число: дальний вид
    expect(men.filter(m => m.caste === MOON_PRIEST && m.unkF8 & 0x80)).toHaveLength(1); // число: бит «выделен»
  });

  it('жрец Луны, кнопка 0 (Moon1 — по врагу): правый щелчок по врагу — «идти» к нему (жрец не бьёт), затем CastAt ✅ эталон', async () => {
    const { app, st, ctx, men } = await scene('t40-far-moon');
    const pr = men.find(m => m.caste === MOON_PRIEST)!, foe = men.find(m => m.tribe === 1)!;
    const r = await run(app, st, 0, hoverPt(ctx, st, foe));
    expect(r.selected).toEqual([pr.index]);
    expect(r.orders.map(c => c.type)).toEqual(['manMove', 'cast']); // 0x12, затем 0x21 — порядок «трубы»
    expect(r.orders[1]).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON1, target: foe.index });
  });

  it('кнопка 2 (Moon3 — в клетку): по земле — CastAtPoint в ту же клетку, что «идти» (0x22); по врагу — в его клетку', async () => {
    const { app, st, ctx, men } = await scene('t40-far-moon');
    const pr = men.find(m => m.caste === MOON_PRIEST)!, foe = men.find(m => m.tribe === 1)!;
    const g = await run(app, st, 2, { x: 300, y: 200 }); // число: точка экрана — пустая земля в окне карты
    const mv = g.orders[0] as Extract<Command, { type: 'manMove' }>;
    expect(g.orders.map(c => c.type)).toEqual(['manMove', 'cast']);
    expect(g.orders[1]).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON3, x: mv.x, y: mv.y });
    const f = await run(app, st, 2, hoverPt(ctx, st, foe));
    expect(f.orders.at(-1)).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON3, x: foe.x, y: foe.y });
  });

  it('кнопка 3 (Moon4 — по своему): по врагу — только «идти»; по себе — CastAt себе; кнопка 0 по земле — только «идти»', async () => {
    const { app, st, ctx, men } = await scene('t40-far-moon');
    const pr = men.find(m => m.caste === MOON_PRIEST)!, foe = men.find(m => m.tribe === 1)!;
    expect((await run(app, st, 3, hoverPt(ctx, st, foe))).orders.map(c => c.type)).toEqual(['manMove']);
    expect((await run(app, st, 3, hoverPt(ctx, st, pr))).orders.at(-1)).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON4, target: pr.index });
    expect((await run(app, st, 0, { x: 300, y: 200 })).orders.map(c => c.type)).toEqual(['manMove']); // число: точка — земля
  });

  it('два выделенных жреца (Sun, Moon) — колдуют оба (FUN_081c23c0 обходит весь набор); выбор сброшен (vslot31)', async () => {
    const { app, st, ctx, men } = await scene('t40-far-group');
    const sun = men.find(m => m.caste === SUN_PRIEST)!, moon = men.find(m => m.caste === MOON_PRIEST)!, foe = men.find(m => m.tribe === 1)!;
    const r = await run(app, st, 0, hoverPt(ctx, st, foe));
    expect(r.selected.sort()).toEqual([sun.index, moon.index].sort());
    expect(r.orders.filter(c => c.type === 'cast')).toEqual([sun, moon].sort((a, b) => r.selected.indexOf(a.index) - r.selected.indexOf(b.index))
      .map(m => ({ type: 'cast', tribe: 0, province: PROV, caster: m.index, spell: m === sun ? SUN1 : MOON1, target: foe.index })));
    const sel = new Map([[sun.index, 0], [moon.index, 0]]);
    spellOrderAt(ctx, [sun.index, moon.index], hoverPt(ctx, st, foe), cam0(st), mapWindow(true), sel, true);
    expect([...sel.values()]).toEqual([0, 0]);
    const sel2 = new Map([[sun.index, 2], [moon.index, 0]]); // Sun3 — в клетку, Moon1 — по врагу
    expect(spellOrderAt(ctx, [sun.index, moon.index], hoverPt(ctx, st, foe), cam0(st), mapWindow(true), sel2, true).map(c => (c as { spell: number }).spell).sort()).toEqual([3, MOON1].sort()); // число: Sun3
    expect(sel2.get(sun.index)).toBe(0); // vslot31: после приказа — 1-я кнопка
  });

  it('подчинённый выделенного командира колдует, если у него выбрана кнопка ≠ 0 (+0x1b4; FUN_081c23c0 / FUN_081c28e0, FUN_080acb10)', async () => {
    const { st, ctx, men } = await scene('t40-far-group');
    const p = st.save.game.realm.provinces.items[PROV]!, l = p.men[0]!;
    const moon = men.find(m => m.caste === MOON_PRIEST)!, g = l.groups.find(x => x.members.length)!, foe = men.find(m => m.tribe === 1)!;
    l.singles = l.singles.filter(m => m !== moon); g.members.push(moon); // жрец Луны — в отряде командира
    const pt = hoverPt(ctx, st, foe), v = cam0(st), win = mapWindow(true);
    expect(spellOrderAt(ctx, [g.leader.index], pt, v, win, new Map([[moon.index, 0]]), true)).toEqual([]); // кнопка 0 — подчинённый не колдует
    expect(spellOrderAt(ctx, [g.leader.index], pt, v, win, new Map([[moon.index, 2]]), true)).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: moon.index, spell: MOON3, x: foe.x, y: foe.y }]); // число: кнопка 2 — White Wind
  });

  it('союзник (отношение 5) — не враг: Moon1 по нему не колдуется; предмет (каста 5) — без заклинания (0x19)', async () => {
    const { app, st, ctx, men } = await scene('t40-far-moon');
    const pr = men.find(m => m.caste === MOON_PRIEST)!, foe = men.find(m => m.tribe === 1)!;
    const pt = hoverPt(ctx, st, foe), v = cam0(st), win = mapWindow(true);
    st.save.game.tribes[0]!.relation[1] = 5; // число: союз
    expect(spellOrderAt(ctx, [pr.index], pt, v, win, new Map(), true)).toEqual([]);
    expect(spellOrderAt(ctx, [pr.index], pt, v, win, new Map([[pr.index, 3]]), true)).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON4, target: foe.index }]); // число: кнопка 3 — по своему (союзник)
    st.save.game.tribes[0]!.relation[1] = 0;
    foe.caste = 5; foe.tribe = 9; // число: cMitemObj, племя предметов
    const it2 = await run(app, st, 2, hoverPt(ctx, st, foe)); // White Wind — в клетку: по предмету не колдует
    expect(it2.orders.filter(c => c.type === 'cast')).toEqual([]);
  });

  it('ближний вид — тот же код (до этапа 40: только ближний, один выделенный, цель — клетка ног)', async () => {
    const { st, ctx, men } = await scene('t40-far-moon');
    const pr = men.find(m => m.caste === MOON_PRIEST)!;
    const v = { x: pr.x * 32 - 320, y: pr.y * 10 - 273 }, win = mapWindow(true); // число: камера ближнего вида на жреце (клетка 32 × 20, строка 10)
    const foe = men.find(m => m.tribe === 1)!;
    let pt: Pt | null = null;
    for (let y = 0; y < 546 && !pt; y += 2) for (let x = 0; x < 640 && !pt; x += 2) if (rightClickTarget(ctx, { x, y: y + 30 }, v, win, false).man === foe) pt = { x, y: y + 30 }; // число: окно карты 640 × 546 с y 30
    expect(spellOrderAt(ctx, [pr.index], pt!, v, win, new Map(), false)).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON1, target: foe.index }]);
    void st;
  });

  it('страница игры (AppSession.ordersOf — тот же путь, что правый щелчок /play.html): дальний вид колдует', async () => {
    const { st, ctx } = await scene('t40-far-moon');
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), saveGame(st)]]);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
    const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход в 25
    const c = app.shell.prov!, gs = app.game!.state, gp = gs.save.game.realm.provinces.items[PROV]!;
    const pr = gp.men.flatMap(menOf).find(m => m.caste === MOON_PRIEST)!, foe = gp.men.flatMap(menOf).find(m => m.tribe === 1 && m.cur[0]! > 0)!;
    const actx: OrderCtx = { ...ctx, province: gp, tribes: gs.save.game.tribes };
    const cam = { view: cam0(st), viewId: 1 as const, selectedMen: [pr.index], panel: true }; // число: дальний вид
    app.spellSel.set(pr.index, 0);
    const pt = hoverPt(actx, st, foe);
    const got = app.ordersOf({ ...c, ...cam }, pt.x, pt.y);
    expect(got.map(x => x.type)).toEqual(['manMove', 'cast']);
    expect(got[1]).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: MOON1, target: foe.index });
    expect(app.spellSel.get(pr.index)).toBe(0); // vslot31
  });
});

// Сверка с эталоном (прогон e40-farspell, m_farspell.py; срез — tests/data/tails3-farspell.json): то же сохранение (saves/moon-start),
// жрец и камни на клетках эталона в момент щелчка, та же камера и точка правого щелчка → команды порта = тому, что сделал эталон
// (mode 11 + цель/клетка заклинания, или «идти» в клетку).
interface FarRec {
  name: string; key: string; view: number; cam: [number, number]; pt: [number, number];
  priest: { i: number; x: number; y: number }; target: { i: number; tribe: number; caste: number; x: number; y: number } | null;
  result: { mode: number; atk: number; dest: [number, number]; spell: number; userCmdXY: [number, number] };
}
const REC = JSON.parse(readFileSync(new URL('./data/tails3-farspell.json', import.meta.url), 'utf8')) as { cases: FarRec[] };
const BUTTON: Record<string, number> = { Insert: 0, Home: 2, End: 3 }; // число: горячие клавиши кнопок 0, 2, 3 (этап 3)
const MODE_CAST = 11; // число: cMan.mode — Cast

describe.runIf(hasT3('saves', 'moon-start', 'save00.tsg'))('сверка с эталоном e40-farspell: правый щелчок с заклинанием в дальнем и ближнем виде ✅', () => {
  it.each(REC.cases.map(r => [r.name, r] as const))('%s', async (_n, r) => {
    const st = loadGame(new Uint8Array(readFileSync(T3('saves', 'moon-start', 'save00.tsg'))));
    const p = st.save.game.realm.provinces.items[PROV]!;
    const pr = p.men.flatMap(menOf).find(m => m.index === r.priest.i)!;
    pr.x = r.priest.x; pr.y = r.priest.y;
    if (r.target && r.target.i !== pr.index) { // камень эталона (консоль man stone <племя> 1) — та же клетка и номер
      const t: Man = { ...structuredClone(pr), index: r.target.i, caste: r.target.caste, casteField: r.target.caste, tribe: r.target.tribe, x: r.target.x, y: r.target.y };
      (p.men[r.target.tribe] ??= { groups: [], singles: [] }).singles.push(t);
    }
    const app = await AppSession.open(files);
    await app.res.load(screenFiles(p));
    const ctx: OrderCtx = { res: app.res, province: p, index: PROV, playerTribe: 0, grid: sceneMap(app.res, p).grid, tribes: st.save.game.tribes };
    const far = r.view === 1, cam = { x: r.cam[0], y: r.cam[1] }, pt = { x: r.pt[0], y: r.pt[1] }, win = mapWindow(true);
    expect(rightClickTarget(ctx, pt, cam, win, far).man?.index ?? null).toBe(r.target?.i ?? null); // под курсором — тот же (+0x40e44 эталона)
    const sel = new Map([[pr.index, BUTTON[r.key]!]]);
    const cmds = [...ordersAt(ctx, [pr.index], pt, cam, win, far), ...spellOrderAt(ctx, [pr.index], pt, cam, win, sel, far)];
    const casts = cmds.filter(c => c.type === 'cast');
    if (r.result.mode === MODE_CAST) {
      const want = r.result.atk ? { target: r.result.atk } : { x: r.result.userCmdXY[0], y: r.result.userCmdXY[1] };
      expect(casts).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: r.result.spell, ...want }]);
      expect(cmds.at(-1)?.type).toBe('cast'); // после обычного приказа (orderAck parancs у эталона в том же кадре)
    } else {
      expect(casts).toEqual([]);
      expect(cmds).toEqual([{ type: 'manMove', tribe: 0, province: PROV, men: [pr.index], x: r.result.dest[0], y: r.result.dest[1] }]);
    }
  });
});
