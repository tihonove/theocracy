// Экран Realm (критерий 8): раскладка по коду вида (FUN_081a67a0 цикл Realm, cRealmMenu 0x8190620, cVOTime FUN_081ae4d0,
// cVOManaJug::vslot1 0x81a1380, cVOJewelAmount::vslot1 0x81afbc0, cBigMap::vslot1 0x81a8000, cMapBitmap FUN_081a7720,
// маска провинций FUN_081fb170) против кадров эталона: stages/6-shell/src/frames.py, наборы realm-<состояние>
// (сохранение каталога oracle/<состояние>@X → Load → Realm на паузе, курсор в 760,300).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, MS_PER_DAY_AT_SCALE_1, paramsFromSelap, SELAP_PATH, type GameState } from '../src/core/index.ts';
import {
  buildProvinceMask, compareRgba, createFrame, jugLevel, knobX, ownerColor, paintRealm, paintRealmPointer, provinceAtMap,
  realmButtonRects, realmProvinceAt, realmSliderAt, realmViewOf, renderShell, scaleOf, scrollStart, SLIDER, TIME_AT,
  TRIBE_RGB, type RealmView,
} from '../src/view/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { workDir } from './lib/data.ts';
import { oracleFrame, shellRes } from './lib/shell-frames.ts';

const STATES = ['s0-start', 's2-days', 's4-console', 's6-year', 's7-days'];
const POINTER = { x: 760, y: 300 }; // курсор кадров realm (frames.py REALM_PARK)

export function catalogState(st: string): GameState {
  const p = join(workDir(), '5-core/saves', st, 'X.tsg');
  try { return loadGame(new Uint8Array(readFileSync(p))); }
  catch (e) { throw new Error(`Нет сохранения каталога ${p} (этап 5: stages/5-core/out/how-to-run.md, «Каталог состояний»): ${String(e)}`); }
}
let gradient: number | undefined;
async function view(s: GameState): Promise<RealmView> {
  gradient ??= paramsFromSelap(await diskFiles().read(SELAP_PATH)).MANA_GRADIENT;
  return realmViewOf(s, { manaGradient: gradient, msAtScale1: MS_PER_DAY_AT_SCALE_1 });
}
async function realmFrame(v: RealmView) {
  const { res } = await shellRes();
  const f = createFrame();
  paintRealm(f, res, v);
  paintRealmPointer(f, res, POINTER.x, POINTER.y);
  return f;
}

describe('Realm против кадров эталона — все 480 000 пикселей', () => {
  for (const st of STATES) {
    it(`oracle/${st}@X: кадр realm (после загрузки, на паузе) совпал целиком`, async () => {
      const r = compareRgba(await realmFrame(await view(catalogState(st))), oracleFrame(`realm-${st}`, 'realm'));
      expect(r.matched, `первое расхождение ${JSON.stringify(r.firstDiff)}`).toBe(r.total);
      expect(r.total).toBe(480000);
    });
  }
  it('кадр realm-back (вернулись из списка Save) = тот же кадр', async () => {
    const r = compareRgba(await realmFrame(await view(catalogState('s0-start'))), oracleFrame('realm-s0-start', 'realm-back'));
    expect(r.matched).toBe(r.total);
  });
  it('время пущено (Pause отжата, 6.raw): кадр realm-run совпал целиком', async () => {
    const v = { ...(await view(catalogState('s0-start'))), paused: false };
    const r = compareRgba(await realmFrame(v), oracleFrame('realm-s0-start', 'realm-run'));
    expect(r.matched).toBe(r.total);
  });
  it('снова пауза через ~1 с хода: всё, кроме даты (время шло по настоящим секундам — маска на дату)', async () => {
    const { res } = await shellRes();
    const font = res.font('data/fonts/small_black.mft');
    const v = await view(catalogState('s0-start'));
    const date = { x: TIME_AT.x + 0x96, y: TIME_AT.y + 10, w: 80, h: font.mft.glyphs[0x31]!.height }; // область текста даты
    const r = compareRgba(await realmFrame(v), oracleFrame('realm-s0-start', 'realm-paused'), undefined,
      (x, y) => x >= date.x && x < date.x + date.w && y >= date.y && y < date.y + date.h);
    expect(r.matched).toBe(r.total);
    expect(r.total).toBe(480000 - date.w * date.h); // маска — только прямоугольник даты
  });
});

describe('Realm: раскладка и данные по коду', () => {
  it('кнопки верхней полосы — точки cRealmMenu 0x8190620, Pause — cVOTime (0x100+0xb, 3)', async () => {
    const { res } = await shellRes();
    expect(Object.fromEntries(realmButtonRects(res).map(b => [b.id, [b.rect.x, b.rect.y, b.rect.w, b.rect.h]]))).toEqual({
      exit: [0x53, 3, 23, 23], save: [0x6c, 3, 23, 23], settings: [0x85, 3, 23, 23], info: [0xaf, 3, 23, 23],
      storage: [0xc8, 3, 23, 23], diplomacy: [0xe1, 3, 23, 23], pause: [0x10b, 3, 23, 23],
    });
  });
  it('кувшин маны: (1 − G/(G+мана))·11 с отсечением (FUN_0815a0a0); 300 → 2 ✅, 0 → 0, 70000 → 10', () => {
    expect(jugLevel(0, 1000)).toBe(0);
    expect(jugLevel(300, 1000)).toBe(2);
    expect(jugLevel(1000, 1000)).toBe(5);
    expect(jugLevel(70000, 1000)).toBe(10);
  });
  it('цвет владельца — таблица DAT_085a1fc0; ничья (0xff) — 0', () => {
    expect(ownerColor(0)).toBe(((0x3b >> 3) << 11) | ((0x6b >> 2) << 5) | (0xeb >> 3));
    expect(ownerColor(0xff)).toBe(0);
    expect(TRIBE_RGB).toHaveLength(16);
  });
  it('ползунок: 1 — левый край, 100 — правый; клик по дорожке → значение (обратное)', async () => {
    const { res } = await shellRes();
    const track = res.image(SLIDER.img), knob = res.image(SLIDER.knob);
    expect(knobX(res, 1)).toBe(SLIDER.x);
    expect(knobX(res, 100)).toBe(SLIDER.x + track.width - knob.width);
    expect(realmSliderAt(res, SLIDER.x + (knob.width >> 1), SLIDER.y + 1)).toBe(1);
    expect(realmSliderAt(res, SLIDER.x + track.width - 1, SLIDER.y + 1)).toBe(100);
    expect(realmSliderAt(res, SLIDER.x - 1, SLIDER.y + 1)).toBeNull();
    expect(scaleOf(1000, MS_PER_DAY_AT_SCALE_1)).toBe(1);
    expect(scaleOf(10, MS_PER_DAY_AT_SCALE_1)).toBe(100);
    expect(scaleOf(1, MS_PER_DAY_AT_SCALE_1)).toBe(100);
  });
  it('провинция под курсором: своя (Halls of Freedom, №25) в точке правого клика сценария play этапа 0 (421, 352)', async () => {
    const { res } = await shellRes();
    const v = await view(catalogState('s0-start'));
    expect(realmProvinceAt(res, v, 421, 352)).toBe(25);
    expect(realmProvinceAt(res, v, 760, 300)).toBeNull(); // камень вне карты
    expect(realmProvinceAt(res, v, 400, 10)).toBeNull(); // верхняя полоса
    expect(realmProvinceAt(res, v, 400, 590)).toBeNull(); // нижняя полоса
  });
  it('маска: у каждого города — своя провинция (город стоит в своей области); строка 0 = строка 1', async () => {
    const { res } = await shellRes();
    const s = catalogState('s0-start'), r = s.save.game.realm;
    const crosses = r.crosses.items.map(c => ({ x: c.fields[0], y: c.fields[1] }));
    const m = buildProvinceMask(res.image('data/campaign/realm/realm.raw'), crosses, r.provinces.items.length);
    r.provinces.items.forEach((p, i) => expect(provinceAtMap(m, crosses[p.town].x, crosses[p.town].y)).toBe(i));
    expect(m.prov.subarray(0, m.width)).toEqual(m.prov.subarray(m.width, 2 * m.width));
    expect(provinceAtMap(m, -1, 0)).toBeNull();
    expect(m.pixels.reduce((a, l) => a + l.length, 0)).toBeGreaterThan(100000);
  });
  it('другой владелец — другой цвет провинции; подсветка (осада) — Add поверх', async () => {
    const s = catalogState('s0-start');
    const a = await realmFrame(await view(s));
    s.save.game.realm.provinces.items[25].owner = 4;
    const b = await realmFrame(await view(s));
    s.save.game.realm.provinces.items[25].underAttack = 1;
    const c = await realmFrame(await view(s));
    const at = 352 * 800 + 430;
    expect(b.px[at]).not.toBe(a.px[at]);
    expect(c.px[at]).not.toBe(b.px[at]);
  });
  it('renderShell рисует Realm по ShellView (и заглушку без партии)', async () => {
    const { res, lay } = await shellRes();
    const f = createFrame(), g = createFrame();
    const v = await view(catalogState('s0-start'));
    const ui = { screen: 'realm' as const, pointer: POINTER, cursor: { frame: 0, phase: 0 }, pressed: null, scroll: scrollStart(), game: null };
    renderShell(f, res, lay, { ...ui, realm: v });
    expect(compareRgba(f, oracleFrame('realm-s0-start', 'realm')).matched).toBe(480000);
    renderShell(g, res, lay, ui);
    expect(g.px.slice(0, 1000).every(x => x === 0)).toBe(true);
  });
});
