// Полосы экрана провинции (критерии 1 и 4: «панели ресурсов и даты») — раскладка по коду и сверка с кадрами эталона по
// отдельности: верхняя полоса cVOProvince FUN_080bc060 (кнопки, дата cVODate/cTextBox, драгоценности cVOJewel::vslot1
// 0x80beb10, кувшины маны cVOManaJug::vslot1 0x81a1380), состояние кнопок cVOProvince::vslot2 0x80bed00, нижняя полоса
// cVOProvMsgBar FUN_0818c8f0, украшения рамки cVOProvinceMap::vslot1 0x80bf8b0, боковая панель cVOSidePanel. Кадры —
// stages/6-shell/src/frames.py (province-*), курсор — frames.py PARK.
import { describe, expect, it } from 'vitest';
import { compareRgba, createFrame } from '../src/view/index.ts';
import {
  BAR_TEXT, BOTTOM_AT, CORNERS, DATE_BOX, JEWEL_AT, JUG_DX, JUG_X0, JUG_Y, paintBottomBar, paintCorners, paintSidePanel, paintTopBar,
  PROVINCE_POINTER, SIDE_AT, TOP_BUTTONS, topButtonsState, WIN_FULL,
} from '../src/view/province/index.ts';
import { paintRealmPointer } from '../src/view/realm/realm.ts';
import { cases } from './lib/province-cases.ts';
import { PARK, provRes } from './lib/province-frames.ts';
import { oracleFrame } from './lib/shell-frames.ts';

describe('раскладка полос провинции по коду (FUN_080bc060)', () => {
  it('кнопки верхней полосы: точки конструктора cVOProvince; у «sp» нет затемнения (+0xb4 = 0)', () => {
    expect(TOP_BUTTONS.map(b => [b.id, b.x, b.y])).toEqual([
      ['exit', 83, 3], ['sound', 108, 3], ['near', 150, 3], ['far', 175, 3], ['provmap', 200, 3], ['info', 242, 3],
      ['form', 267, 3], ['mo', 292, 3], ['sator', 335, 3], ['build', 360, 3], ['sp', 623, 0],
    ]);
    expect(TOP_BUTTONS.find(b => b.id === 'sp')!.dim).toBe(false);
  });
  it('дата cVODate (413, 7, 72×20), драгоценности cVOJewel (525, 5) + (0x19, 2), кувшины (666 + 24·сфера, 3)', () => {
    expect(DATE_BOX).toEqual({ x: 413, y: 7, w: 72, h: 20 });
    expect(JEWEL_AT).toEqual({ x: 525 + 0x19, y: 7 });
    expect([JUG_X0, JUG_DX, JUG_Y]).toEqual([666, 24, 3]);
  });
  it('нижняя полоса (0, 576), бегущая строка (0x9a, 0x241); боковая панель (640, 30); украшения рамки cVOProvinceMap::vslot1', () => {
    expect(BOTTOM_AT).toEqual({ x: 0, y: 576 });
    expect(BAR_TEXT).toEqual({ x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 });
    expect(SIDE_AT).toEqual({ x: 640, y: 30 });
    expect(CORNERS.map(c => [c.img.split('/').pop(), c.x, c.y])).toEqual([['f1.raw', 0, 30], ['dd2.raw', 0, 571], ['d1.raw', 0, 521], ['d2.raw', 768, 521]]);
    expect(WIN_FULL).toEqual({ x: 0, y: 30, w: 800, h: 546 });
  });
  it('состояние кнопок (cVOProvince::vslot2 0x80bed00): вид 2 — build недоступна, sp нажата и недоступна; build ↔ sator; mo недоступна', () => {
    const near = topButtonsState({ day: 0, jewel: 0, mana: [], view: 0 });
    expect([...near.disabled]).toEqual(['mo']);
    const map = topButtonsState({ day: 0, jewel: 0, mana: [], view: 2 });
    expect(map.disabled.has('build') && map.disabled.has('sp') && map.pressed.has('sp')).toBe(true);
    expect(topButtonsState({ day: 0, jewel: 0, mana: [], view: 0, pressed: new Set(['build']) }).disabled.has('sator')).toBe(true);
    expect(topButtonsState({ day: 0, jewel: 0, mana: [], view: 0, pressed: new Set(['sator']) }).disabled.has('build')).toBe(true);
  });
});

describe('полосы против кадров эталона — по отдельности, 100 %', () => {
  // экраны — те же, что у сверки кадров (tests/lib/province-cases.ts: камера и вид — по коду): новая партия (казна 450,
  // мана 0; без панели), s4-console (мана 300 — кувшины), s6-year (другая дата и казна), s1-orders/enter — дальний вид
  // (как открыл оригинал); у сохранений боковая панель открыта (Province.panelToggle)
  const CASES: [string, string, boolean][] = [
    ['province-new', 'near-a', false], ['province-s4-console', 'near-a', true], ['province-s6-year', 'near-a', true],
    ['province-s1-orders', 'enter', true], ['province-s6-year', 'far', true],
  ];
  for (const [set, frame, panel] of CASES) {
    it(`${set}/${frame}: верхняя полоса (дата, драгоценности, кувшины, кнопки), нижняя вне бегущей строки${panel ? ', боковая панель' : ''}, курсор`, async () => {
      const { res, params } = await provRes();
      const sc = await cases.find(c => c.set === set && c.frame === frame)!.screen();
      await res.load([PROVINCE_POINTER]);
      expect(sc.panel).toBe(panel);
      const f = createFrame(), ref = oracleFrame(set, frame);
      if (panel) paintSidePanel(f, res);
      paintCorners(f, res); paintTopBar(f, res, sc.top, params); paintBottomBar(f, res);
      paintRealmPointer(f, res, PARK.x, PARK.y, 0);
      const top = compareRgba(f, ref, { x: 0, y: 0, w: 800, h: 30 });
      expect(top.matched, `верхняя полоса: ${JSON.stringify(top.firstDiff)}`).toBe(800 * 30);
      const inBar = (x: number, y: number) => x >= BAR_TEXT.x && y >= BAR_TEXT.y && x < BAR_TEXT.x + BAR_TEXT.w && y < BAR_TEXT.y + BAR_TEXT.h;
      const bottom = compareRgba(f, ref, { x: 0, y: 576, w: 800, h: 24 }, inBar);
      expect(bottom.matched, `нижняя полоса: ${JSON.stringify(bottom.firstDiff)}`).toBe(bottom.total);
      expect(bottom.total).toBe(800 * 24 - BAR_TEXT.w * BAR_TEXT.h);
      if (panel) {
        const side = compareRgba(f, ref, { x: SIDE_AT.x, y: SIDE_AT.y, w: 800 - SIDE_AT.x, h: 546 });
        expect(side.matched, `боковая панель: ${JSON.stringify(side.firstDiff)}`).toBe(side.total);
      }
    });
  }
});
