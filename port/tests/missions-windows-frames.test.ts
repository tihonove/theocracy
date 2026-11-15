// Окна миссий (этап 12, кусок Г) против кадров эталона work/12-missions/scenarios/*/ (stages/12-missions/out/scenarios.md,
// «Находки»; съёмка — stages/12-missions/src/mission_oracle.py). Окно cVOMissionInfo (view/missions/info.ts): текст, фон и
// накладка — из таблицы модуля миссий (src/missions/windows.ts windowOf, как в событии missionInfo); свиток на кадре эталона —
// по настоящему времени, поэтому положение свитка подбирается (перебор, как tests/combat-gameover-frames.test.ts). Сверка —
// весь экран; всё несовпавшее должно лежать в прямоугольнике размером с указатель мыши (не больше 40×40), число — в таблице.
// Окно целей (view/missions/objectives.ts) рисуется поверх самого кадра эталона (под окном — провинция, её сверяет этап 6) —
// сверка в прямоугольнике окна.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame, frameToRgba, GAME_OVER_SCREENS, LOCALE_SDB, rgb565, SCROLL_RECT, scrollStart, type Frame } from '../src/view/index.ts';
import {
  missionImage, missionInfoFiles, missionInfoLayout, objectivesFiles, objectivesPanel, OBJECTIVES_RECT, paintMissionInfo, type ObjectivesData,
} from '../src/view/missions/index.ts';
import { paintPanel, panelUiIdle, STUB_VALUES } from '../src/view/panels/index.ts';
import { windowOf } from '../src/missions/windows.ts';
import type { GameState } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { dump } from './lib/panel-frames.ts';

const shot = (n: string) => join(workDir(), `12-missions/scenarios/${n}.png`);
const W = 800, H = 600; // число: экран

/** Кадр эталона → текст окна (ключ .sdb) и остаток (пикс., прогон 2026-11-15): весь остаток — под указателем мыши. */
export const INFO_SHOTS: readonly { shot: string; text: string; images?: readonly [string, string]; residual: number; what: string }[] = [
  { shot: 'm3-scroll/brief-518059', text: 'mission03_info', residual: 342, what: 'окно активации М3 (сразу при P(28))' }, // число: остаток — указатель
  { shot: 'm3-scroll/brief-518099', text: 'mission03_text_s0', residual: 342, what: 'брифинг М3 (Initialize)' }, // число: то же
  { shot: 'm11-m9/brief-518074', text: 'mission11_info', residual: 342, what: 'брифинг М11' }, // число: то же
  { shot: 'm11-m9/brief-518075', text: 'mission09_text_i0', residual: 342, what: 'брифинг М9' }, // число: то же
  { shot: 'm1-walk/brief-519883', text: 'mission01_info', residual: 342, what: 'брифинг М1' }, // число: то же
  { shot: 'spain-win/brief-554502', text: 'missionSpain_info_1', residual: 342, what: 'первая высадка испанцев (М10 не выиграна)' }, // число: то же
  { shot: 'enter-23/enter-info-23', text: 'mission05_text_s0', residual: 342, what: 'окно М5 при входе в 23' }, // число: то же
  { shot: 'enter-11-fail/enter-info-11', text: 'mission08_text_s0', residual: 342, what: 'окно М8 при входе в 11' }, // число: то же
  { shot: 'enter-19-win/enter-info-19', text: 'mission01_text_s1', residual: 339, what: 'окно М1 при входе раньше срока' }, // число: то же
  { shot: 'm3-scroll/outcome-0', text: 'mission03_text_f0', residual: 342, what: 'итог М3: провал (Defeat!)' }, // число: то же
  { shot: 'enter-23/outcome-0', text: 'mission05_text_f0', residual: 342, what: 'итог М5: провал (Defeat!)' }, // число: то же
  { shot: 'enter-11-fail/outcome', text: 'mission08_text_f0', residual: 342, what: 'итог М8: провал' },
  { shot: 'enter-19-win/outcome', text: 'mission01_text_e1', residual: 342, what: 'итог М1: успех' },
  { shot: 'enter-23-win/outcome', text: 'mission05_text_e0', residual: 342, what: 'итог М5: успех (Victory!)' },
  { shot: 'm3-win/outcome', text: 'mission03_text_e0', residual: 342, what: 'итог М3: успех' },
  { shot: 'defeat-aztec/end2-518069', text: GAME_OVER_SCREENS[1].text, images: GAME_OVER_SCREENS[1].images, residual: 342, what: 'GAME OVER (AZTEC)' }, // число: код 1; остаток — указатель
  { shot: 'defeat-spain/end2-518059', text: GAME_OVER_SCREENS[0].text, images: GAME_OVER_SCREENS[0].images, residual: 342, what: 'GAME OVER (SPAIN)' }, // число: код 0
  { shot: 'spain-win/end2-554728', text: GAME_OVER_SCREENS[2].text, images: GAME_OVER_SCREENS[2].images, residual: 342, what: 'YOU WIN' }, // число: код 2
];

/** Окно целей: кадр, данные (ключи .sdb — слоты 7/8 миссий), остаток в прямоугольнике окна. */
export const OBJ_SHOTS: readonly { shot: string; data: ObjectivesData; residual: number }[] = [
  { shot: 'enter-11-fail/objectives-enter', data: { name: 'mission_name_08', items: [{ text: 'mission08_obj_0', done: false }] }, residual: 0 },
  { shot: 'enter-19-win/objectives-enter', data: { name: 'mission_name_01', items: [{ text: 'mission01_obj_0', done: false }] }, residual: 0 },
  { shot: 'enter-23-win/objectives-enter', data: { name: 'mission_name_05', items: [{ text: 'mission05_obj_0', done: false }, { text: 'mission05_obj_1', done: false }] }, residual: 0 },
  { shot: 'm3-win/objectives-enter', data: { name: 'mission_name_03', items: [{ text: 'mission03_obj_0', done: false }] }, residual: 0 },
];

function refOf(name: string): { rgba: Uint8Array; px: Uint16Array } {
  const buf = readFileSync(shot(name));
  const ref = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
  const px = new Uint16Array(W * H);
  for (let i = 0; i < px.length; i++) px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  return { rgba: ref.rgba, px };
}
const POINTER_MAX = 40; // число: указатель move.spn меньше 40×40
/** Прямоугольник несовпавших пикселей (w = 0 — всё совпало). */
function bboxOf(f: Frame, rgba: Uint8Array): { x: number; y: number; w: number; h: number } {
  const a = frameToRgba(f);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < W * H; i++) if (a[i * 4] !== rgba[i * 4] || a[i * 4 + 1] !== rgba[i * 4 + 1] || a[i * 4 + 2] !== rgba[i * 4 + 2]) { // число: RGBA
    const x = i % W, y = Math.trunc(i / W);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function diff(f: Frame, rgba: Uint8Array, r = { x: 0, y: 0, w: W, h: H }): number {
  const a = frameToRgba(f);
  let bad = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const i = (y * W + x) * 4; // число: RGBA
    if (a[i] !== rgba[i] || a[i + 1] !== rgba[i + 1] || a[i + 2] !== rgba[i + 2]) bad++;
  }
  return bad;
}

describe('таблица окон: фон и накладка по ключу текста', () => {
  it('ветки *1 берут картинки ветки *0; конец игры — картинки view/gameover.ts', () => {
    expect(windowOf('mission01_text_s1')).toEqual(windowOf('mission01_text_s0'));
    for (const c of [0, 1, 2]) expect(GAME_OVER_SCREENS[c].images).toEqual(windowOf(GAME_OVER_SCREENS[c].text).map(missionImage)); // число: коды 0…2
    expect(missionImage('')).toBe('');
  });
});

const haveInfo = INFO_SHOTS.filter(s => existsSync(shot(s.shot)));
describe.skipIf(!haveInfo.length)('окно cVOMissionInfo против эталона', () => {
  it.each(haveInfo)('$shot — $what', { timeout: 300_000 }, async s => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB]);
    const images = s.images ?? windowOf(s.text).map(missionImage) as unknown as readonly [string, string];
    await res.load(missionInfoFiles(res, s.text, images));
    const layout = missionInfoLayout(res, s.text);
    expect(layout.buttons.map(b => b.id)).toEqual(['ok', 'pause', 'replay']);
    const { rgba, px: ref } = refOf(s.shot);
    const f = createFrame();
    paintMissionInfo(f, res, { images, layout, scroll: { scroll: -100000, running: false, accUs: 0 }, pressed: null }); // число: свиток за окном — фон
    const base = f.px.slice(), R = SCROLL_RECT;
    let best = { scroll: 0, bad: Infinity };
    for (let sc = scrollStart().scroll; sc <= layout.scrollEnd; sc++) {
      let bad = 0;
      for (let y = R.y; y < R.y + R.h && bad < best.bad; y++) for (let x = R.x; x < R.x + R.w; x++) {
        const ty = y - R.y + sc, t = ty >= 0 && ty < layout.text.height ? layout.text.px[ty * layout.text.width + x - R.x] : 0;
        if ((t || base[y * W + x]) !== ref[y * W + x]) bad++;
      }
      if (bad < best.bad) best = { scroll: sc, bad };
    }
    paintMissionInfo(f, res, { images, layout, scroll: { scroll: best.scroll, running: false, accUs: 0 }, pressed: null });
    // всё несовпавшее — в одном прямоугольнике не больше указателя мыши (move.spn рисует оболочка поверх окна; место — где его
    // оставил скрипт съёмки): вне него кадр совпал точно
    const box = bboxOf(f, rgba), bad = diff(f, rgba);
    expect(box.w <= POINTER_MAX && box.h <= POINTER_MAX, `несовпадение не только под указателем: ${JSON.stringify(box)}`).toBe(true);
    dump(`missions-${s.shot.replace('/', '-')}`, f);
    console.log(`${s.shot}: ${s.text}, свиток ${best.scroll}, несовпало ${bad} из ${W * H} — под указателем ${JSON.stringify(box)}`);
    expect(bad).toBeLessThanOrEqual(s.residual);
  });
});

const haveObj = OBJ_SHOTS.filter(s => existsSync(shot(s.shot)));
describe.skipIf(!haveObj.length)('окно целей cVOMissionObjective против эталона', () => {
  it.each(haveObj)('$shot', { timeout: 120_000 }, async s => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB, ...objectivesFiles()]);
    const { rgba, px } = refOf(s.shot);
    const f = createFrame();
    f.px.set(px);
    paintPanel(f, objectivesPanel(s.data), { state: null as unknown as GameState, province: 0, tribe: 0, res, values: STUB_VALUES, ui: panelUiIdle() });
    const bad = diff(f, rgba, OBJECTIVES_RECT);
    dump(`missions-obj-${s.shot.split('/')[0]}`, f);
    console.log(`${s.shot}: остаток ${bad} из ${OBJECTIVES_RECT.w * OBJECTIVES_RECT.h}`);
    expect(bad).toBeLessThanOrEqual(s.residual);
  });
});
