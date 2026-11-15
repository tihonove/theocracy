// Раскладка окон миссий по коду (этап 12, кусок Г; stages/12-missions/out/layout.md): окно cVOMissionInfo миссий (без Back),
// окно целей cVOMissionObjective (formulas.md §7.2), картинки таблицы windowOf есть в файлах игры.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createFrame, LOCALE_SDB, scrollStart } from '../src/view/index.ts';
import {
  MAX_OBJECTIVES, missionImage, missionInfoFiles, missionInfoLayout, objectiveLines, objectivesFiles, objectivesPanel, objectiveTop, OBJECTIVES_RECT,
  OBJ_DONE, OBJ_OPEN, paintMissionInfo,
} from '../src/view/missions/index.ts';
import { panelFiles, panelRegions, panelUiIdle, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { infoKey, textKey, windowOf } from '../src/missions/windows.ts';
import { GAME_END_TEXT } from '../src/missions/gameend.ts';
import { requireGameDir } from '../src/platform/node/gamedir.ts';
import { provRes } from './lib/province-frames.ts';
import type { GameState } from '../src/core/index.ts';

const ctx = (res: PanelCtx['res']): PanelCtx => ({ state: null as unknown as GameState, province: 0, tribe: 0, res, values: STUB_VALUES, ui: panelUiIdle() });

describe('окно миссии cVOMissionInfo (MissionInfo_Show(…, 0) / FUN_0820f500)', () => {
  it('кнопки Ok (426,515), Pause (500,515), Replay (580,515); Back нет; горячие клавиши Return / BackSpace / Space', async () => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB]);
    await res.load(missionInfoFiles(res, 'mission01_info', ['data/mission/n1.raw', 'data/mission/lib.raw']));
    const lay = missionInfoLayout(res, 'mission01_info');
    expect(lay.buttons.map(b => [b.id, b.rect.x, b.rect.y, b.rect.w, b.rect.h, b.hotkey])).toEqual([
      ['ok', 426, 515, 76, 45, 0x48], ['pause', 500, 515, 76, 45, 0x36], ['replay', 580, 515, 84, 45, 0x51], // число: formulas.md §7.1
    ]);
    expect(missionInfoFiles(res, 'mission01_info', ['data/mission/n1.raw', ''])).not.toContain('');
  });

  it('нет картинки (\'\' ❓) — чёрный фон, кнопки и свиток рисуются', async () => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB]);
    await res.load(missionInfoFiles(res, 'mission01_info', ['', 'data/mission/lib.raw']));
    const lay = missionInfoLayout(res, 'mission01_info'), f = createFrame();
    f.px.fill(0xffff); // число: белый — проверка заливки
    paintMissionInfo(f, res, { images: ['', ''], layout: lay, scroll: scrollStart(), pressed: null });
    expect(f.px[0]).toBe(0);
    paintMissionInfo(f, res, { images: ['', 'data/mission/lib.raw'], layout: lay, scroll: scrollStart(), pressed: 'ok' });
    expect(f.px.some(p => p !== 0)).toBe(true);
  });

  it('таблица windowOf: каждая картинка есть в data/mission/', () => {
    const keys = [
      ...[1, 2, 3, 6, 7, 11].map(infoKey), // число: миссии с окном missionNN_info (§7.1)
      ...Array.from({ length: 11 }, (_, i) => i + 1).flatMap(n => ['text_s', 'text_e', 'text_f'].flatMap(k => [textKey(n, k, false), textKey(n, k, true)])), // число: 11 миссий
      textKey(9, 'text_i', false), 'missionSpain_info_0', 'missionSpain_info_1', ...Object.values(GAME_END_TEXT), // число: М9
    ];
    const dir = requireGameDir();
    let named = 0;
    for (const k of keys) for (const n of windowOf(k)) if (n) { named++; expect(existsSync(join(dir, missionImage(n))), `${k}: ${n}`).toBe(true); }
    expect(named).toBeGreaterThan(50); // число: почти у всех ключей — 2 картинки
  });
});

describe('окно целей cVOMissionObjective 0x82101b0', () => {
  it('место (199,171) 405×258; кнопка (181,226) окна — Return и Esc', async () => {
    const { res } = await provRes();
    await res.load([LOCALE_SDB, ...objectivesFiles()]);
    const p = objectivesPanel({ name: 'mission_name_08', items: [{ text: 'mission08_obj_0', done: true }] });
    expect(p.rect).toEqual(OBJECTIVES_RECT);
    expect(OBJECTIVES_RECT).toEqual({ x: 199, y: 171, w: 405, h: 258 }); // число: §7.2
    const r = panelRegions(p, ctx(res));
    expect(r[0]).toMatchObject({ id: 'mobj-close', rect: { x: 199 + 181, y: 171 + 226, w: 55, h: 25 }, hotkey: 0x48 }); // число: §7.2, gomb.raw 55×25
    expect(r[1]).toMatchObject({ id: 'mobj-close', hotkey: 1 }); // число: Esc
    expect(panelFiles(p, ctx(res))).toEqual(expect.arrayContaining([OBJ_DONE]));
    expect(panelFiles(objectivesPanel({ name: 'x', items: [{ text: 'mission08_obj_0', done: false }] }), ctx(res))).toEqual(expect.arrayContaining([OBJ_OPEN]));
  });

  it('до 3 целей; строки по «\\n»; первая строка по центру поля 40', () => {
    expect(MAX_OBJECTIVES).toBe(3);
    const many = objectivesPanel({ name: 'x', items: Array.from({ length: 5 }, () => ({ text: 'a', done: false })) }); // число: 5 > 3
    expect(many.elements(null as unknown as PanelCtx).filter(e => e.kind === 'image').length).toBe(1 + 3); // число: фон + 3 галки
    expect(objectiveLines('a\\nb')).toEqual(['a', 'b']);
    expect(objectiveLines('a\nb')).toEqual(['a', 'b']);
    expect(objectiveTop(1, 10)).toBe(15); // число: (40 − 10)·0.5
    expect(objectiveTop(2, 10)).toBe(8); // число: trunc((40 − 24)·0.5)
  });
});
