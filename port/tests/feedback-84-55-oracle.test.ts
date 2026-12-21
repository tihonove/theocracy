// Этап 84, замечание 55: рамка человека под курсором и блок сведений в правой панели против записи эталона
// (stages/84-feedback-21/src/oracle55.py; кадры — work/84-feedback-21/oracle55, не в git, хеши —
// stages/84-feedback-21/out/manifest-55.sha256; где стоял курсор — cursor.txt записи). Нет записи — тесты пропускаются.
// Состояние: новая партия → вход в 25 (init.dat + placeVoidMen, как province-new этапа 6) — у эталона кадры A* сняты сразу после
// входа, люди стоят на местах старта. Сверка:
//   рамка — пиксели цвета (49, 48, 255) в окне карты эталона = периметр рамки порта (hoverRect) вне маски курсора (рамка
//   спрайта указателя в его точке); у порта эти пиксели — тот же цвет;
//   блок — боковая панель (0x280, 0x1e, 0xa0×0x222) порта (paintSide с PanelUi.hover и выделением кадра) = эталону до пикселя.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, placeVoidMen, type GameState } from '../src/core/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { hoverTarget, hoverUi } from '../src/app/hover-target.ts';
import { POINTER_FILE, pointerFiles, provincePointerOf } from '../src/app/panels/cursors.ts';
import { createFrame, frameToRgba, type Rect } from '../src/view/index.ts';
import {
  hoverRect, manRect, mapWindow, paintProvinceScreen, screenFiles, screenFromState, switchView, VIEW_FAR, type ProvinceScreen,
} from '../src/view/province/index.ts';
import { panelUiIdle, paintSide, provincePanelFiles, sidePanels, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile, workDir } from './lib/data.ts';

const DIR = join(workDir(), '84-feedback-21/oracle55');
const has = existsSync(join(DIR, 'A2-scout.png')) && existsSync(join(DIR, 'cursor.txt'));
const HOME = 25, TRIBE = 0; // число: провинция и племя игрока
const COMMANDER = 1612; // число: Comm1 — выделен в кадрах A8–A12 (щелчок по (291, 290))
const SWORDSMAN = 26; // число: каста cMan_Swordsman (враги сеанса B)
const BLUE = [49, 48, 255] as const; // число: 0xff3030 в кадре эталона
const SIDE: Rect = { x: 0x280, y: 0x1e, w: 0xa0, h: 0x222 }; // число: cVOSidePanel
const WIN_Y = 30, WIN_B = 576; // число: окно карты по вертикали

const cursorAt = (): Map<string, { x: number; y: number }> => {
  const m = new Map<string, { x: number; y: number }>();
  for (const l of readFileSync(join(DIR, 'cursor.txt'), 'utf8').trim().split('\n').slice(1)) { const [, n, x, y] = l.split('\t'); m.set(n!, { x: Number(x), y: Number(y) }); }
  return m;
};
const ref = (name: string) => { const b = readFileSync(join(DIR, `${name}.png`)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

async function start(): Promise<GameState> {
  const s = loadGame(gameFile('data/campaign/init.dat'));
  const { res } = await provRes();
  await res.load([...screenFiles(screenFromState(s, HOME).province), ...pointerFiles()]);
  placeVoidMen(s.save, HOME, provinceTerrain(res, s.save.game.realm.provinces.items[HOME]));
  return s;
}

interface Shot { name: string; sel: number[]; far?: boolean; panel?: boolean; hoverAt?: { x: number; y: number } }
/** Кадр порта и что под курсором. */
async function portShot(s: GameState, shot: Shot, p: { x: number; y: number }) {
  const { res, params } = await provRes();
  let sc: ProvinceScreen = screenFromState(s, HOME);
  sc = { ...sc, panel: shot.panel ?? true, people: { ...sc.people, selected: new Set(shot.sel) } };
  if (shot.far) sc = switchView(res, sc, VIEW_FAR);
  const hs = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: sc.panel, people: sc.people, mana: sc.top.mana };
  const h = hoverTarget(hs, p);
  const c: PanelCtx = { state: s, province: HOME, tribe: TRIBE, res, values: STUB_VALUES, params, ui: { ...panelUiIdle(), selectedMen: shot.sel, hover: hoverUi(h) } };
  await res.load(provincePanelFiles(c));
  const f = createFrame();
  paintProvinceScreen(f, res, { ...sc, hover: h.man, side: sc.panel ? fr => paintSide(fr, c, { open: true, child: 'men' }, sidePanels(params)) : undefined }, params);
  const kind = provincePointerOf(res, { screen: sc, pointer: p, selected: shot.sel, mouse: 0, drag: null, state: s }) ?? 'move';
  return { f, h, sc, kind };
}

/** Рамка указателя `kind` в точке p (объединение кадров спрайта). */
async function cursorMask(kind: keyof typeof POINTER_FILE, p: { x: number; y: number }): Promise<Rect> {
  const { res } = await provRes();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fr of res.sprite(POINTER_FILE[kind]).sprite.frames) if (fr.width) { x0 = Math.min(x0, p.x + fr.x); y0 = Math.min(y0, p.y + fr.y); x1 = Math.max(x1, p.x + fr.x + fr.width); y1 = Math.max(y1, p.y + fr.y + fr.height); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const inR = (x: number, y: number, r: Rect) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const perimeter = (r: Rect, win: Rect): Set<number> => {
  const s = new Set<number>();
  for (let x = r.x; x < r.x + r.w; x++) for (const y of [r.y, r.y + r.h - 1]) if (inR(x, y, win)) s.add(y * 800 + x);
  for (let y = r.y; y < r.y + r.h; y++) for (const x of [r.x, r.x + r.w - 1]) if (inR(x, y, win)) s.add(y * 800 + x);
  return s;
};

/** Сверка одного кадра: рамка (вне маски курсора) и боковая панель. */
async function check(s: GameState, shot: Shot, expectRect: boolean) {
  const p = cursorAt().get(shot.name)!, r = ref(shot.name);
  const { f, h, sc, kind } = await portShot(s, shot, shot.hoverAt ?? p);
  const mask = await cursorMask(kind, p), win = mapWindow(sc.panel);
  const rgba = frameToRgba(f);
  const blueAt = (a: ArrayLike<number>, i: number) => a[i * 4] === BLUE[0] && a[i * 4 + 1] === BLUE[1] && a[i * 4 + 2] === BLUE[2];
  const oracle = new Set<number>();
  for (let y = WIN_Y; y < WIN_B; y++) for (let x = 0; x < win.w; x++) { const i = y * 800 + x; if (!inR(x, y, mask) && blueAt(r.rgba, i)) oracle.add(i); }
  const rect = h.man ? hoverRect(h.man, sc.view, win, sc.viewId === VIEW_FAR, sc.people?.pose) : null;
  const port = rect ? new Set([...perimeter(rect, win)].filter(i => !inR(i % 800, Math.trunc(i / 800), mask))) : new Set<number>();
  expect(port, `${shot.name}: рамка порта вне маски курсора = синие пиксели эталона`).toEqual(oracle);
  if (expectRect) expect(port.size, `${shot.name}: рамка есть`).toBeGreaterThan(0);
  for (const i of port) expect(blueAt(rgba, i), `${shot.name}: пиксель рамки порта ${i % 800},${Math.trunc(i / 800)}`).toBe(true);
  let side = 0;
  if (sc.panel) for (let y = SIDE.y; y < SIDE.y + SIDE.h; y++) for (let x = SIDE.x; x < SIDE.x + SIDE.w; x++) {
    if (inR(x, y, mask)) continue; // курсор над панелью (U-open-*)
    const i = (y * 800 + x) * 4;
    if (rgba[i] !== r.rgba[i] || rgba[i + 1] !== r.rgba[i + 1] || rgba[i + 2] !== r.rgba[i + 2]) side++;
  }
  return { h, side, rect, frame: f };
}

describe.skipIf(!has)('замечание 55 против записи эталона oracle55 (рамка и блок под курсором)', () => {
  const near: [Shot, boolean, string | null][] = [
    // [кадр, рамка есть, кто под курсором: каста-имя / постройка / никого]
    [{ name: 'A2-scout', sel: [] }, true, 'man'], [{ name: 'A2b-scout', sel: [] }, true, 'man'],
    [{ name: 'A3-commander', sel: [] }, true, 'man'], [{ name: 'A4-slave', sel: [] }, true, 'man'],
    [{ name: 'A5-temple', sel: [] }, false, 'building'], [{ name: 'A6-statue', sel: [] }, false, null], [{ name: 'A7-away', sel: [] }, false, null],
    [{ name: 'A8-selected', sel: [COMMANDER] }, false, null],
    [{ name: 'A9-sel-scout', sel: [COMMANDER] }, true, 'man'], [{ name: 'A9b-sel-scout', sel: [COMMANDER] }, true, 'man'],
    [{ name: 'A10-sel-self', sel: [COMMANDER] }, true, 'man'], [{ name: 'A11-sel-spear', sel: [COMMANDER] }, true, 'man'],
    [{ name: 'A12-sel-away', sel: [COMMANDER] }, false, null],
    [{ name: 'A1-scout-nopanel', sel: [], panel: false }, true, 'man'],
  ];
  for (const [shot, rect, who] of near) {
    it(`${shot.name}: рамка ${rect ? 'есть' : 'нет'}, под курсором — ${who ?? 'никого'}; боковая панель до пикселя`, async () => {
      const s = await start();
      const r = await check(s, shot, rect);
      expect(r.h.man ? 'man' : r.h.building ? 'building' : null).toBe(who);
      expect(r.side, `${shot.name}: пикселей боковой панели не совпало`).toBe(0);
      if (shot.name === 'A10-sel-self') expect(r.h.man?.index).toBe(COMMANDER);
    }, 120_000);
  }
  it('U-open-*: курсор над боковой панелью — никого (нет рамки, нет блока); U-closed-* при закрытой — рамка', async () => {
    const s = await start(), at = cursorAt();
    for (const n of ['00', '01', '02', '03', '04', '05']) {
      const o = await check(s, { name: `U-open-${n}`, sel: [] }, false);
      expect(o.h.man ?? o.h.building, `U-open-${n}`).toBeNull();
      expect(o.side, `U-open-${n}: панель`).toBe(0);
      if (existsSync(join(DIR, `U-closed-${n}.png`))) await check(s, { name: `U-closed-${n}`, sel: [], panel: false }, ['01', '02', '04', '05'].includes(n));
      expect(at.has(`U-open-${n}`)).toBe(true);
    }
  }, 300_000);
  it('B-*: рамка на вражеском мечнике 20×30 — без выделения (B-n*) и при выделенном своём (B-s*, курсор-меч)', async () => {
    // Сеанс B: враги (каста 26 Swordsman, племя 1) — консолью эталона, их мест порт не знает: сверяется размер рамки по
    // крайним синим пикселям окна карты (курсор этого цвета не несёт) = manRect касты 26 порта ✅; блок — 18158 пикс. отличий от
    // пустой панели во всех кадрах с рамкой (analysis.txt) — блок сведений врага есть.
    const sw = manRect({ caste: SWORDSMAN }, { x: 0, y: 0 });
    expect([sw.w, sw.h]).toEqual([20, 30]); // число: MAN_RECTS[26]
    const at = cursorAt();
    for (const n of ['B-n00', 'B-n06', 'B-n07', 'B-n08', 'B-s14', 'B-s16']) {
      const r = ref(n);
      expect(at.has(n), n).toBe(true);
      let x0 = 800, y0 = 600, x1 = -1, y1 = -1;
      for (let y = WIN_Y; y < WIN_B; y++) for (let x = 0; x < 640; x++) {
        const i = (y * 800 + x) * 4;
        if (r.rgba[i] === BLUE[0] && r.rgba[i + 1] === BLUE[1] && r.rgba[i + 2] === BLUE[2]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      }
      expect([x1 - x0 + 1, y1 - y0 + 1], n).toEqual([sw.w, sw.h]);
    }
  }, 120_000);
  it('дальний вид: рамка 4×4 на месте человека (F-* с рамкой)', async () => {
    // Серия F снята «курсор в точку — кадр» шагом 6 пикс. через 20 мс: рамка в кадре — по одной из прошлых точек (кадр
    // нарисован до разбора нового положения мыши), люди к этому времени могли сойти с мест старта. Поэтому сверяется
    // геометрия: синие пиксели эталона вне маски курсора лежат на периметре рамки hoverRect (4×4, дальний вид) одного из
    // людей провинции порта на его месте старта; прогон 2026-12-21 — такой человек есть у всех 28 кадров.
    const s = await start(), at = cursorAt();
    const { res } = await provRes();
    const names = [...at.keys()].filter(n => /^F-\d+$/.test(n) && existsSync(join(DIR, `${n}.png`)));
    expect(names.length).toBeGreaterThan(5);
    let sc: ProvinceScreen = screenFromState(s, HOME);
    sc = switchView(res, { ...sc, panel: true }, VIEW_FAR);
    const win = mapWindow(true), p = s.save.game.realm.provinces.items[HOME]!;
    const men = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]);
    const rects = men.map(m => hoverRect(m, sc.view, win, true)).filter((r): r is Rect => !!r);
    expect(rects.every(r => r.w === 4 && r.h === 4)).toBe(true);
    let hit = 0;
    const miss: string[] = [];
    for (const n of names) {
      const r = ref(n), mask = await cursorMask('move', at.get(n)!), blue: number[] = [];
      for (let y = WIN_Y; y < WIN_B; y++) for (let x = 0; x < win.w; x++) {
        const i = y * 800 + x;
        if (!inR(x, y, mask) && r.rgba[i * 4] === BLUE[0] && r.rgba[i * 4 + 1] === BLUE[1] && r.rgba[i * 4 + 2] === BLUE[2]) blue.push(i);
      }
      if (!blue.length) continue;
      if (rects.some(q => { const per = perimeter(q, win); return blue.every(i => per.has(i)); })) hit++; else miss.push(n);
    }
    console.log(`oracle55 дальний вид: кадров с рамкой ${names.length}, рамка на месте человека порта ${hit}, нет (сошёл с места) ${miss.join(' ')}`);
    expect(miss, 'рамки дальнего вида — периметр 4×4 человека порта (прогон 2026-12-21: 28 из 28)').toEqual([]);
    expect(hit).toBe(names.length);
  }, 300_000);
});

