// Лаборатория боя (этап 8, критерий 4): виды `combat` и `battle-stat` (src/app/combat-lab.ts) на состояниях этапа
// (states/built/combat.ts: move-*, fight-*) на заглушках остальных модулей (`modules=combat=original`): открываются, кадр не
// пуст, числа таблицы = полям состояния; действия вида и щелчки по кадру → команды модуля боя → результат после тактов;
// адрес `cmd=` воспроизводит сценарий; окно итогов после боя; приказы правой кнопкой (app/combat-orders.ts), бой на кадре
// (app/combat-view.ts: поза, снаряды); снимки таблиц и кадров — регрессия.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { homeProvince, menOf, saveGame, type Command, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { formatAddress, formatTimedCommand, parseAddress, parseTimedCommand } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { COMBAT_STATES } from '../states/built/combat.ts';
import {
  battleStatLabData, battleStatLabFrame, combatActionCommand, combatCamera, combatControlsHtml, combatEventText, combatLabFrame, combatProvince,
  combatTablesHtml, defaultSelection, frameClick, liveSelection, sendAndStep, tableMen,
} from '../src/app/combat-lab.ts';
import { battleStatOf, statCensus } from '../src/app/combat-stat.ts';
import { combatFiles, combatPose, missileDir, missileSprite, missileSprites } from '../src/app/combat-view.ts';
import { groupTargets, ordersAt, selectedOwn, uvCell } from '../src/app/combat-orders.ts';
import { AppSession } from '../src/app/session.ts';
import { peopleOnScreen, sceneMap, WIN_PANEL, type MissileSprite } from '../src/view/province/index.ts';
import type { Missile } from '../src/combat/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea } from './lib/panel-frames.ts';
import { existsSync } from 'node:fs';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV = 25; // число: провинция состояний этапа (Halls of Freedom)
const ENTER = `cmd=enterProvince:province=${PROV}`;
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Сессия вида combat: бой оригинала, провинция открыта (вход — команда адреса), t тактов. */
const real = (id: string, t = 0, extra = '') => open(`view=combat&state=built/${id}&modules=combat=original&${ENTER}&t=${t}${extra}`);
const IDS = COMBAT_STATES.map(b => b.id);
const prov = (s: Session) => homeProvince(s.state.save);
const manOf = (s: Session, i: number): Man => menOf(prov(s).men[0]).concat(...prov(s).men.slice(1).map(l => (l ? menOf(l) : []))).find(m => m.index === i)!;
const cell = (html: string, m: number, k: string) => {
  const r = new RegExp(`<tr data-m="${m}"[^>]*>(.*?)</tr>`).exec(html)?.[1];
  if (r === undefined) throw new Error(`нет строки ${m}`);
  return new RegExp(`<td data-k="${k}">(.*?)</td>`).exec(r)![1];
};
const nonBlack = (px: Uint16Array) => px.reduce((a, v) => a + (v ? 1 : 0), 0);
const foesOf = (s: Session) => [...(prov(s).men[1] ? menOf(prov(s).men[1]) : [])];

describe('вид combat на каждом состоянии этапа (заглушки остальных модулей)', () => {
  it('состояний этапа не меньше 10, все в виде', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    // те же 16, что в адресах out/how-to-run.md §1 и в e2e tests/e2e/combat-lab.spec.ts
    expect([...IDS].sort()).toEqual(['capture-palace', 'fight-10v10', 'fight-1v1', 'fight-5v5', 'fight-archers', 'fight-cannon', 'fight-hero-item',
      'last-defender', 'move-around-building', 'move-enter-building', 'move-forest', 'move-open', 'move-squad', 'squad-march', 'squad-vs-squad', 'surrender-fight']);
    const doc = readFileSync(join(import.meta.dirname, '../../stages/8-combat/out/how-to-run.md'), 'utf8');
    expect(IDS.filter(id => !doc.includes(`state=built/${id}`))).toEqual([]);
    expect(findView('combat')?.title).toMatch(/бой/);
    expect(findView('battle-stat')?.title).toMatch(/итог/);
  });
  it.each(IDS)('%s: открывается, кадр не пуст, числа таблицы = состоянию', async id => {
    const s = await real(id, 3);
    expect(s.modules.combat.impl).toBe('original');
    for (const a of ['economy', 'magic', 'realm', 'ai', 'missions'] as const) expect(s.modules[a].impl, a).toBe('stub'); // остальные — заглушки
    expect(s.modules.sound.impl).toBe('mute');
    const pi = combatProvince(s.state);
    expect(pi).toBe(PROV);
    const sel = defaultSelection(s.state, pi);
    expect(sel.length).toBeGreaterThan(0);
    const f = await combatLabFrame(s.files, s.state, pi, sel);
    expect(nonBlack(f.px)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
    const html = combatTablesHtml(s, pi, sel);
    expect(html).toContain('<b id="cb-impl">original</b>');
    const men = tableMen(s.state, pi, sel);
    expect(men.length).toBeGreaterThan(0);
    for (const m of men) {
      expect(cell(html, m.index, 'hp')).toBe(`${m.cur[0]}/${m.max[0]}`);
      expect(cell(html, m.index, 'st')).toBe(`${m.cur[1]}/${m.max[1]}`);
      expect(cell(html, m.index, 'att')).toBe(String(m.cur[2]));
      expect(cell(html, m.index, 'def')).toBe(String(m.cur[3]));
      expect(cell(html, m.index, 'xp')).toBe(String(m.xp));
      expect(cell(html, m.index, 'cell')).toBe(`${m.x},${m.y}`);
      expect(cell(html, m.index, 'tribe')).toBe(String(m.tribe));
    }
  });
});

describe('выделение и камера', () => {
  it('бой — свои бойцы; движение — «консольный» человек (у отряда — командир)', async () => {
    const f5 = await real('fight-5v5');
    expect(defaultSelection(f5.state, PROV)).toHaveLength(5);
    const mo = await real('move-open');
    const sel = defaultSelection(mo.state, PROV);
    expect(sel).toHaveLength(1);
    expect(manOf(mo, sel[0]).caste).toBe(26); // число: Swordsman (CASTES)
    const sq = await real('move-squad');
    const lead = prov(sq).men[0].groups.at(-1)!.leader;
    expect(defaultSelection(sq.state, PROV)).toEqual([lead.index]);
    expect(liveSelection(sq.state, PROV, [lead.index, 999999])).toEqual([lead.index]);
    expect(defaultSelection(sq.state, 999)).toEqual([]);
  });
  it('камера — центр выделенных в границах карты; без выделения — на врагах', async () => {
    const s = await real('fight-1v1');
    const app = await AppSession.open(s.files);
    await app.res.load(combatFiles(prov(s)));
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const grid = sceneMap(app.res, prov(s)).grid;
    const own = defaultSelection(s.state, PROV);
    const a = combatCamera(s.state, PROV, own, grid), b = combatCamera(s.state, PROV, [], grid);
    expect(a.x).toBeLessThan(b.x); // враг правее своего (B1: 118 → 126)
    const m = manOf(s, own[0]);
    const on = peopleOnScreen(prov(s), a, WIN_PANEL).find(x => x.man === m);
    expect(on).toBeTruthy();
  });
});

describe('действия вида → команды модуля боя → результат', () => {
  it('кнопки: войти, выйти, стоять, охранять, Guard, выйти из здания', async () => {
    const s = await open(`view=combat&state=built/fight-1v1&modules=combat=original`);
    expect(combatControlsHtml(s, PROV)).toContain('data-act="enter"');
    expect(combatTablesHtml(s, PROV, [])).toContain('id="cb-closed"');
    const own = defaultSelection(s.state, PROV);
    expect(combatActionCommand(s, 'enter', PROV, own)).toEqual({ type: 'enterProvince', province: PROV });
    await sendAndStep(s, [combatActionCommand(s, 'enter', PROV, own)!]);
    expect(s.state.screen).toMatchObject({ kind: 'province', province: PROV });
    expect(combatControlsHtml(s, PROV)).toContain('data-act="leave"');
    expect(combatActionCommand(s, 'stop', PROV, own)).toEqual({ type: 'manStop', tribe: 0, province: PROV, men: own });
    expect(combatActionCommand(s, 'guard', PROV, own)).toMatchObject({ type: 'manGuard', men: own });
    expect(combatActionCommand(s, 'guardStrict', PROV, own)).toMatchObject({ type: 'manGuard', strict: true });
    expect(combatActionCommand(s, 'stop', PROV, [])).toBeNull();
    expect(combatActionCommand(s, 'guard', PROV, [])).toBeNull();
    expect(combatActionCommand(s, 'guardStrict', PROV, [])).toBeNull();
    expect(combatActionCommand(s, 'leaveBld', PROV, own)).toBeNull(); // никто не в здании
    expect(combatActionCommand(s, 'nope', PROV, own)).toBeNull();
    expect(combatActionCommand(s, 'leave', PROV, own)).toEqual({ type: 'leaveProvince' });
    const ev = await sendAndStep(s, [combatActionCommand(s, 'stop', PROV, own)!]);
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    expect(await sendAndStep(s, [])).toEqual([]);
  });

  it('move-enter-building: «в здание» правой кнопкой по складу, затем «выйти из здания»', async () => {
    const s = await real('move-enter-building', 1);
    const sel = defaultSelection(s.state, PROV), m = manOf(s, sel[0]);
    const app = await AppSession.open(s.files);
    const p = prov(s), store = p.buildings.find(b => b.index === 468)!; // число: Small Store (маршрут R8)
    expect(store).toBeTruthy();
    const { buildingFile, cellCenter } = await import('../src/view/province/index.ts');
    const { footprintCells } = await import('../src/economy/index.ts');
    await app.res.load([buildingFile(store)!, p.mapFile.replace(/[\s\0]+$/, '')]);
    const cam = combatCamera(s.state, PROV, [], sceneMap(app.res, p).grid);
    void cam;
    // точка — центр клетки следа склада (этап 36: правая кнопка ищет постройку по клетке следа, FUN_0813bde0, а не по
    // пикселю картинки — первый пиксель картинки сверху, крыша, лежит вне следа)
    const hit = cellCenter(footprintCells(store.type, store.x, store.y)[0].x, footprintCells(store.type, store.x, store.y)[0].y);
    const view = { x: hit.x - 300, y: hit.y - 200 }; // число: точка склада в (300, 230) кадра
    const r = await frameClick(s, PROV, sel, { x: 300, y: 230 }, 2, false, { x: view.x, y: view.y }); // число: правая кнопка; точка
    expect(r.cmds).toEqual([{ type: 'manToBuilding', tribe: 0, province: PROV, men: sel, building: 468 }]);
    await sendAndStep(s, r.cmds);
    for (let i = 0; i < 700 && !m.building; i++) s.step(); // число: R8 — 677 кадров у эталона
    expect(m.building).toBe(468);
    const c = combatActionCommand(s, 'leaveBld', PROV, sel)!;
    expect(c).toEqual({ type: 'manLeave', tribe: 0, province: PROV, men: sel });
    await sendAndStep(s, [c]);
    for (let i = 0; i < 30 && m.building; i++) s.step(); // число: кадров на выход
    expect(m.building).toBe(0);
  });

  it('move-open: щелчки по кадру — выделить своего, правая кнопка — идти; дошёл; адрес cmd= воспроизводит', async () => {
    const s = await real('move-open', 1);
    const sel = defaultSelection(s.state, PROV), m = manOf(s, sel[0]);
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const cam = combatCamera(s.state, PROV, sel, sceneMap(app.res, prov(s)).grid);
    await app.res.load(combatFiles(prov(s)));
    const at = peopleOnScreen(prov(s), cam, WIN_PANEL).find(x => x.man === m)!.c;
    // левая — выделить его одного; Shift — снять; мимо — снять всё
    const o = { x: cam.x, y: cam.y }; // камера кадра, по которому щёлкнули (вид держит её от выделения на момент рисования)
    expect((await frameClick(s, PROV, [], { x: at.x, y: at.y - 10 }, 0, false, o)).sel).toEqual([m.index]); // число: выше центра клетки — в рамке человека
    expect((await frameClick(s, PROV, [m.index], { x: at.x, y: at.y - 10 }, 0, true, o)).sel).toEqual([]); // число: то же
    expect((await frameClick(s, PROV, [], { x: at.x, y: at.y - 10 }, 0, true, o)).sel).toEqual([m.index]); // число: то же
    expect((await frameClick(s, PROV, [m.index], { x: 5, y: 40 }, 0, false, o)).sel).toEqual([]); // число: пустое место
    expect((await frameClick(s, PROV, [m.index], { x: 5, y: 40 }, 0, true, o)).sel).toEqual([m.index]); // число: то же, с Shift
    // правая — идти на 6 клеток людей левее (≈ 192 пикс.)
    const r = await frameClick(s, PROV, sel, { x: at.x - 192, y: at.y }, 2, false); // число: правая кнопка; 6 клеток
    expect(r.cmds).toHaveLength(1);
    const mv = r.cmds[0] as Extract<Command, { type: 'manMove' }>;
    expect(mv).toMatchObject({ type: 'manMove', tribe: 0, province: PROV, men: [m.index] });
    expect(mv.x).toBe(m.x - 6);
    const ev = await sendAndStep(s, r.cmds);
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    let t = 0;
    for (; t < 400 && (m.x !== mv.x || m.y !== mv.y); t++) s.step(); // число: предел кадров
    expect(`${m.x},${m.y}`).toBe(`${mv.x},${mv.y}`);
    // адрес: команда записана (cmd=), открытие по нему даёт то же
    const q = formatAddress({ ...s.address, t: s.ticks, cmds: s.cmds });
    expect(q).toContain(`cmd=1@manMove:tribe=0,province=${PROV},men=${m.index}.,x=${mv.x},y=${mv.y}`);
    const again = await open(q.slice(1));
    expect(`${manOf(again, m.index).x},${manOf(again, m.index).y}`).toBe(`${mv.x},${mv.y}`);
    expect(Buffer.from(saveGame(again.state)).equals(Buffer.from(saveGame(s.state)))).toBe(true);
  });

  it('fight-1v1: правая кнопка по врагу — атаковать; бой до конца — окно итогов = кадр эталона B1 с тем же исходом', async () => {
    const s = await real('fight-1v1', 1);
    const sel = defaultSelection(s.state, PROV), foe = foesOf(s)[0];
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    await app.res.load(combatFiles(prov(s)));
    const cam = combatCamera(s.state, PROV, sel, sceneMap(app.res, prov(s)).grid);
    const at = peopleOnScreen(prov(s), cam, WIN_PANEL).find(x => x.man === foe)!.c;
    // этап 33 (замечание 11): человек под курсором — рамка FUN_080991d0 (мечник: 20×30 от (−10, −26) к центру клетки), FUN_081dd510
    const above = await frameClick(s, PROV, sel, { x: at.x, y: at.y - 25 }, 2, false); // число: правая кнопка по телу — в рамке
    expect(above.cmds[0]?.type).toBe('manAttack');
    const aside = await frameClick(s, PROV, sel, { x: at.x - 16, y: at.y - 15 }, 2, false); // число: мимо рамки по x — как probe-move-not-attack этапа 8 ✅
    expect(aside.cmds[0]?.type).toBe('manMove');
    const r = await frameClick(s, PROV, sel, { x: at.x, y: at.y }, 2, false); // число: правая кнопка; клетка ног
    expect(r.cmds).toEqual([{ type: 'manAttack', tribe: 0, province: PROV, men: sel, target: foe.index }]);
    await sendAndStep(s, r.cmds);
    let ended = false;
    for (let i = 0; i < 2000 && !ended; i++) ended = s.step().some(e => e.type === 'battleEnd'); // число: предел кадров
    expect(ended).toBe(true);
    expect(s.log.some(r2 => r2.events.some(e => e.type === 'manDied'))).toBe(true);
    const html = combatTablesHtml(s, PROV, sel);
    expect(html).toMatch(/manHit/);
    expect(html).toMatch(/battleEnd/);
    const d = battleStatOf(s.state, PROV)!;
    const ownLeft = foe.cur[0] > 0 ? 0 : 1; // число: 1 на 1 — жив ровно один
    expect(d.victory).toBe(ownLeft === 1);
    expect(d.cols.map(c => c[2])).toEqual([1, ownLeft, 1, 1 - ownLeft]); // число: категория 2 — воины
    const { data, real: isReal } = battleStatLabData(s.state, PROV);
    expect(isReal).toBe(true);
    expect(data).toEqual(d);
    expect(battleStatLabData(s.state, PROV, !d.victory).data.victory).toBe(!d.victory);
    const f = await battleStatLabFrame(s.files, d, { x: 900, y: 900 }); // число: указатель за экраном
    const ref = join(workDir(), `8-combat/battles/B1/rep${d.victory ? 1 : 2}/summary.png`); // эталон B1: rep1 — свой выжил, rep2 — погиб
    if (existsSync(ref)) {
      const b = readFileSync(ref), png = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const x = diffArea(f, png, { x: 0, y: 0, w: 800, h: 600 }, [{ x: 496, y: 464, w: 40, h: 40 }]); // число: экран; указатель эталона
      expect(x.residual).toBe(0);
    }
  });

  it('группа: правая кнопка по пустому месту — каждому своя клетка (FUN_081c0fb0)', async () => {
    const s = await real('fight-5v5', 1);
    const sel = defaultSelection(s.state, PROV);
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const cam = combatCamera(s.state, PROV, sel, sceneMap(app.res, prov(s)).grid);
    const r = await frameClick(s, PROV, sel, { x: 100, y: 450 }, 2, false); // число: правая кнопка; точка левее и ниже отряда
    expect(r.cmds).toHaveLength(5);
    expect(new Set(r.cmds.map(c => JSON.stringify([(c as { x: number }).x, (c as { y: number }).y]))).size).toBe(5); // разные клетки
    void cam;
  });
});

describe('приказы (combat-orders.ts) и бой на кадре (combat-view.ts)', () => {
  it('uvCell — обратная к точке приказа; groupTargets: n ≥ 11 — рамка 64k×40k; щелчок внутри рамки — все в точку', async () => {
    for (const [x, y] of [[3, 4], [10, 7], [118, 240], [0, 1]]) {
      const u = x + (y >> 1), v = ((y + 1) >> 1) - x - 1;
      expect(uvCell((u - v) * 16, (u + v) * 10)).toEqual({ x, y }); // число: (u − v)·16, (u + v)·10
    }
    const s = await real('fight-10v10');
    const own = selectedOwn({ res: null as never, province: prov(s), index: PROV, playerTribe: 0 }, defaultSelection(s.state, PROV));
    expect(own).toHaveLength(10);
    const inside = groupTargets(own, { x: own[0].x, y: own[0].y });
    expect(new Set([...inside.values()].map(p => `${p.x},${p.y}`)).size).toBe(1);
    const far = groupTargets(own, { x: own[0].x - 20, y: own[0].y + 40 }); // число: далеко от рамки
    expect(new Set([...far.values()].map(p => `${p.x},${p.y}`)).size).toBeGreaterThan(5);
    const many = [...own, ...own.map(m => ({ ...m, index: m.index + 100000, x: m.x + 1 }))]; // число: 20 человек
    expect(groupTargets(many, { x: 50, y: 50 }).size).toBe(20);
    expect(groupTargets(own, { x: 50, y: 50 }, { w: 10, h: 10 }).get(own[0].index)).toEqual({ x: 50, y: 50 }); // число: вне карты — в точку щелчка
  });
  it('ordersAt: никого не выделено — пусто; щелчок за картой — пусто', async () => {
    const s = await real('move-open', 1);
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const c = { res: app.res, province: prov(s), index: PROV, playerTribe: 0, grid: sceneMap(app.res, prov(s)).grid };
    expect(ordersAt(c, [], { x: 100, y: 100 }, { x: 0, y: 0 }, WIN_PANEL)).toEqual([]);
    const sel = defaultSelection(s.state, PROV);
    expect(ordersAt(c, sel, { x: 5, y: 40 }, { x: -5000, y: -5000 }, WIN_PANEL)).toEqual([]); // число: камера за картой
  });
  it('ordersAt: правая кнопка по лежащему предмету (cMitemObj, племя 9) — manPickUp; модуль боя ведёт подобрать', async () => {
    const s = await real('move-open', 1);
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const grid = sceneMap(app.res, prov(s)).grid;
    const c = { res: app.res, province: prov(s), index: PROV, playerTribe: 0, grid };
    const sel = defaultSelection(s.state, PROV), m = manOf(s, sel[0]);
    const tx = m.x - 4, ty = m.y; // число: 4 клетки левее
    const obj: Man = { ...structuredClone({ ...m, combat: undefined }), index: 999990, tribe: 9, caste: 5, x: tx, y: ty, items: [], // число: номер; племя 9, каста 5 — cMitemObj
      mitem: { unk: 0, item: { type: 15, flag: 0, handle: 1 } } } as Man; // число: Axe of Nature
    const p = prov(s);
    p.men[9] ??= { groups: [], singles: [] } as never; // число: племя предметов
    p.men[9].singles.push(obj);
    const cam = combatCamera(s.state, PROV, sel, grid);
    const at = peopleOnScreen(p, cam, WIN_PANEL).find(x => x.man === obj)!.c;
    expect(ordersAt(c, sel, { x: at.x, y: at.y }, cam, WIN_PANEL)).toEqual([{ type: 'manPickUp', tribe: 0, province: PROV, men: sel, item: obj.index }]);
    obj.mitem = { unk: 0, item: null }; // пустой cMitemObj — не предмет: «идти»
    expect(ordersAt(c, sel, { x: at.x, y: at.y }, cam, WIN_PANEL)[0]?.type).toBe('manMove');
    obj.mitem = { unk: 0, item: { type: 15, flag: 0, handle: 1 } }; // число: Axe of Nature
    await sendAndStep(s, ordersAt(c, sel, { x: at.x, y: at.y }, cam, WIN_PANEL));
    for (let i = 0; i < 400 && !m.items.length; i++) s.step(); // число: предел кадров
    expect(m.items.map(x => x.type)).toEqual([15]); // число: Axe of Nature
  });
  it('поза — шаг анимации живого состояния; без него — нет позы', async () => {
    const s = await real('fight-1v1', 30);
    const m = manOf(s, defaultSelection(s.state, PROV)[0]);
    const mv = m.combat!.mv; // этап 18: и поля шага для сдвига идущего (FUN_080997e0)
    expect(combatPose(m)).toEqual({ step: mv.frame, dir: m.dir, endFrame: mv.endFrame, stepAcc: mv.stepAcc,
      hide: { hideTime: m.combat!.rt.hideTime, revealTime: m.combat!.rt.revealTime } }); // этап 33: невидимость — для Man_IsVisibleToPlayer вида
    expect(combatPose({ ...m, combat: undefined })).toBeUndefined();
  });
  it('снаряды: стрела — кадр по направлению (32), дуга, путь; файлы анимаций всех действий каст', async () => {
    expect(missileDir(0, 10, 0, 0)).toBe(0); // вверх
    expect(missileDir(0, 0, 10, 0)).toBe(8); // число: вправо — четверть оборота
    expect(missileDir(0, 0, 0, 10)).toBe(16); // число: вниз
    expect(missileDir(10, 0, 0, 0)).toBe(24); // число: влево
    expect(missileDir(0, 10, 10, 0)).toBe(4); // число: вверх-вправо
    expect(missileDir(0, 0, 10, 10)).toBe(12); // число: вниз-вправо
    expect(missileDir(10, 0, 0, 10)).toBe(20); // число: вниз-влево
    expect(missileDir(10, 10, 0, 0)).toBe(28); // число: вверх-влево
    const u: Missile = { kind: 0, shooter: 1, target: 2, caste: 6, bx: 0, by: 0, tx: 0, ty: 0, sx: 0, sy: 0, dx: 400, dy: 0, len: 2000, done: 40, speed: 40, att: -1, first: false }; // число: стрела, длина 2000, скорость 40
    const a = missileSprite(u);
    expect(a).toMatchObject({ file: 'data/bullet/arrow.spn', x: 0, y: 0 }); // первый вызов: старт
    const b = missileSprite({ ...u, done: 400 }); // число: 10 вызовов
    expect(b.x).toBe(Math.trunc((360 * 400) / 2000)); // число: пройдено 360 — у прошлого вызова
    expect(b.y).toBeLessThan(0); // дуга вверх
    expect(missileSprite({ ...u, kind: 1 }).file).toBe('data/bullet/spear.spn');
    expect(missileSprite({ ...u, kind: 2 }).file).toBe('data/8/bullet/bullet.raw');
    expect(missileSprite({ ...u, kind: 3, caste: 40 }).file).toBe('data/bullet/rocket.spn'); // число: Dragonkiller
    const s = await real('fight-archers', 40);
    const sp: MissileSprite[] = missileSprites(prov(s));
    expect(sp.length).toBe(prov(s).combat?.ufos?.length ?? 0);
    expect(combatFiles(prov(s))).toEqual(expect.arrayContaining(['data/mananim/archer_shoot.spn', 'data/mananim/swordsman_hit.spn', 'data/bullet/arrow.spn']));
  });
  it('лучники: стрелы видны на кадре в какой-то момент боя', async () => {
    const s = await real('fight-archers', 1);
    let seen = 0;
    for (let i = 0; i < 300 && !seen; i++) { s.step(); seen = prov(s).combat?.ufos?.length ?? 0; } // число: предел кадров
    expect(seen).toBeGreaterThan(0);
    const sel = defaultSelection(s.state, PROV);
    const withArrows = await combatLabFrame(s.files, s.state, PROV, sel);
    const saved = prov(s).combat!.ufos!;
    prov(s).combat!.ufos = [];
    const without = await combatLabFrame(s.files, s.state, PROV, sel);
    prov(s).combat!.ufos = saved;
    let diff = 0;
    for (let i = 0; i < withArrows.px.length; i++) if (withArrows.px[i] !== without.px[i]) diff++;
    expect(diff).toBeGreaterThan(0);
  });
});

describe('вид battle-stat', () => {
  it('боя не было: до = после = сейчас; win=0 — Defeat', async () => {
    const s = await open(`view=battle-stat&state=built/fight-5v5`);
    expect(battleStatOf(s.state, PROV)).toBeNull();
    const { data, real: r } = battleStatLabData(s.state, PROV);
    expect(r).toBe(false);
    expect(data.victory).toBe(true);
    expect(data.cols[0][2]).toBe(5); // число: пять своих воинов
    expect(data.cols[2][2]).toBe(5); // число: пять врагов
    expect(battleStatLabData(s.state, PROV, false).data.victory).toBe(false);
    expect(statCensus(prov(s), 0).player[2]).toBe(5); // число: категория воинов
    expect(battleStatLabData(s.state, 999).data.cols[0]).toEqual([]); // число: нет провинции
  });
});

describe('адрес и журнал', () => {
  it('cmd= со списком людей: разбор и запись', () => {
    const t = parseTimedCommand('5@manAttack:tribe=0,province=25,men=1643.1644.,target=1648');
    expect(t).toEqual({ tick: 5, cmd: { type: 'manAttack', tribe: 0, province: 25, men: [1643, 1644], target: 1648 } });
    expect(formatTimedCommand(t)).toBe('5@manAttack:tribe=0,province=25,men=1643.1644.,target=1648');
    expect(parseTimedCommand('manStop:tribe=0,province=25,men=7.').cmd).toMatchObject({ men: [7] });
    expect(() => parseTimedCommand('manStop:men=1.2')).toThrow(/список/);
  });
  it('текст события', () => {
    expect(combatEventText({ type: 'battleBegin', province: 25 } as never)).toBe('battleBegin province=25');
    expect(combatEventText({ type: 'warning', text: 'x', extra: { a: 1 } } as never)).toBe('warning text=x extra={"a":1}');
  });
  it('нет провинции — понятная строка', async () => {
    const s = await open(`view=combat&state=built/fight-1v1`);
    expect(combatTablesHtml(s, 999, [])).toContain('cb-error');
  });
});

describe('снимки (регрессия): таблицы и кадры состояний до входа и через 30 кадров боя', () => {
  it('таблицы', async () => {
    for (const id of IDS) {
      const s = await real(id, 30);
      await expect(combatTablesHtml(s, PROV, defaultSelection(s.state, PROV))).toMatchFileSnapshot(`./__snapshots__/combat-lab/${id}.html`);
    }
  }, 300_000); // число: предел теста, мс (16 состояний × 30 кадров; под нагрузкой полного check не укладывался в 60 с)
  it('кадры', async () => {
    const out: Record<string, string> = {};
    for (const id of IDS) {
      const s = await real(id, 30);
      const f = await combatLabFrame(s.files, s.state, PROV, defaultSelection(s.state, PROV));
      out[id] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/combat-lab/frames.json');
  }, 300_000); // число: предел теста, мс
});

// ---------------------------------------------------------------- вид в «DOM»: обработчики кнопок и щелчков по кадру (как
// economy-lab.test.ts — минимальная подделка элементов; браузер проходит tests/e2e/combat-lab.spec.ts)
import { vi } from 'vitest';
import { battleStatView, combatView } from '../src/app/combat-lab.ts';
import type { Frame } from '../src/view/index.ts';

function fakeDom() {
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  const canvas: Record<string, unknown> = { width: 800, height: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  canvas.closest = (sel: string) => (sel === 'canvas#frame' || sel === 'canvas' ? canvas : null);
  const ctx = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }; // число: RGBA
  const stat = { innerHTML: '', querySelector: (_sel: string) => (stat.innerHTML.includes('canvas') ? { getContext: () => ctx } : null) };
  const nodes: Record<string, unknown> = {
    '#cb-ctl': { innerHTML: '' }, '#cb-tables': { innerHTML: '' }, '#cb-frame': { innerHTML: '', contains: (c: unknown) => c === canvas }, '#cb-stat': stat,
  };
  const status = { textContent: '' };
  const el = {
    innerHTML: '', addEventListener: (t: string, f: (e: unknown) => void) => { (listeners[t] ??= []).push(f); }, dispatchEvent: () => true,
    querySelector: (sel: string) => (sel === '#cb-action-status' ? status : nodes[sel] ?? null),
  };
  const fire = (t: string, e: Record<string, unknown>) => { for (const f of listeners[t] ?? []) f({ preventDefault: () => undefined, ...e }); };
  const act = (a: string) => fire('click', { target: { closest: (sel: string) => (sel === '[data-act]' ? { dataset: { act: a } } : null) } });
  return { el: el as unknown as HTMLElement, nodes, status, stat, fire, act, canvas };
}

describe('вид combat в «DOM»', () => {
  it('кнопки, выделение, щелчки по кадру, окно итогов после боя; вид battle-stat', async () => {
    const s = await real('fight-1v1', 1);
    const d = fakeDom();
    const frames: string[] = [];
    const v = combatView(async (_el, fr) => { const r = await fr(); frames.push(r.status); });
    v.render(d.el, s);
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
    expect((d.nodes['#cb-tables'] as { innerHTML: string }).innerHTML).toContain('cb-men');
    d.act('guard');
    await vi.waitFor(() => expect(d.status.textContent).toBe('manGuard: исполнено'));
    d.act('selNone');
    expect((d.nodes['#cb-tables'] as { innerHTML: string }).innerHTML).not.toContain('class="sel"');
    d.act('stop'); // никто не выделен — нечего слать
    await vi.waitFor(() => expect(d.status.textContent).toMatch(/нечего слать/));
    d.act('selDefault');
    expect((d.nodes['#cb-tables'] as { innerHTML: string }).innerHTML).toContain('class="sel"');
    d.fire('click', { target: { closest: () => null } }); // не кнопка
    d.fire('contextmenu', { target: d.canvas });
    d.fire('mousedown', { button: 1, target: d.canvas, clientX: 0, clientY: 0 }); // число: средняя кнопка — ничего
    d.fire('mousedown', { button: 0, target: { closest: () => null }, clientX: 0, clientY: 0 }); // не по кадру
    // правая кнопка по клетке ног врага (камера — на выделенном своём)
    const app = await AppSession.open(s.files);
    await app.res.load([prov(s).mapFile.replace(/[\s\0]+$/, '')]);
    const sel = defaultSelection(s.state, PROV), foe = foesOf(s)[0];
    const cam = combatCamera(s.state, PROV, sel, sceneMap(app.res, prov(s)).grid);
    const at = peopleOnScreen(prov(s), cam, WIN_PANEL).find(x => x.man === foe)!.c;
    d.fire('mousedown', { button: 2, target: d.canvas, clientX: at.x, clientY: at.y, shiftKey: false }); // число: правая кнопка
    await vi.waitFor(() => expect(d.status.textContent).toBe('manAttack: исполнено'));
    d.fire('mousedown', { button: 0, target: d.canvas, clientX: 3, clientY: 40, shiftKey: false }); // число: пустое место — снять
    await vi.waitFor(() => expect((d.nodes['#cb-tables'] as { innerHTML: string }).innerHTML).not.toContain('class="sel"'));
    for (let i = 0; i < 2000 && !s.log.some(r => r.events.some(e => e.type === 'battleEnd')); i++) s.step(); // число: предел кадров
    v.render(d.el, s);
    expect(d.stat.innerHTML).toContain('cb-stat-frame');
    v.render(d.el, s); // окно уже есть — не пересоздаётся
    await new Promise(r => setTimeout(r, 200)); // число: мс — кадр окна итогов дорисован
    // battle-stat: адрес win=0 — поражение
    const g = globalThis as { location?: { search: string } };
    g.location = { search: '?win=0&prov=25' };
    try {
      let got: { f: Frame; status: string } | null = null;
      battleStatView(async (_el, fr) => { got = await fr(); }).render({} as HTMLElement, s);
      await vi.waitFor(() => expect(got).not.toBeNull());
      expect(got!.status).toMatch(/^экран: battle-stat; .*Defeat; снимки боя/);
      g.location = { search: '?men=999999' };
      const d2 = fakeDom();
      combatView(async () => undefined).render(d2.el, s);
      expect((d2.nodes['#cb-tables'] as { innerHTML: string }).innerHTML).not.toContain('class="sel"');
    } finally { delete g.location; }
  });
  it('итоги без поля summary модуля боя: снимок «до» и счёт сейчас', async () => {
    const s = await real('fight-5v5', 3);
    const b = prov(s).combat!.battle!;
    delete (b as { summary?: unknown }).summary;
    const d = battleStatOf(s.state, PROV)!;
    expect(d.cols[0][2]).toBe(5); // число: «до» — пять своих воинов
    expect(d.victory).toBe(true);
  });
});
