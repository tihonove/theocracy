// Панели провинции против кадров эталона (этап 14, критерии 3 и 10). Кадры — stages/14-panels/src/frames_province.py
// (наборы panels-new, panels-s3-built, panels-s6-year): боковая панель пустая (side), выделенная постройка (bld; храм —
// targets.json), группа (men), одиночка (man), Province Info (info — клавиша i; info-button — кнопка 5.raw), сетка после
// переключения страницы (build-pyr). Сверяется область панели (боковая — (640, 30, 160×546); Province Info — весь экран
// без курсора); всё, что в ней не сделано, — маски с причиной (out/scenarios.md), остаток — записанное число.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { PANEL_SETS, setScreen, type Targets } from './lib/panel-cases.ts';
import { diffArea, dump, infoFrame, panelCtx, panelFrame, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import type { PanelUi, SideState } from '../src/view/panels/index.ts';

const targets = (): Record<string, Targets> => JSON.parse(readFileSync(join(workDir(), '14-panels/targets.json'), 'utf8'));

interface FrameCase { frame: string; side?: SideState; info?: boolean; ui: (t: Targets) => Partial<PanelUi>; masks: Rect[]; why: string }

/** Маски — то, что панель порта ещё не рисует (❓, out/assumptions.md), координаты экрана. */
const M = {
  // панель постройки (дворец): дни до выпуска — число правил School_DaysLeft (этап 7, место 'bld.daysLeft'; у эталона «----»)
  bldDays: { x: 640 + 0x12, y: 30 + 0x128, w: 0x30, h: 0x14 } as Rect, // число: cVOGadgetNumber (0x12, 0x128), фон kk1.raw
  // группа: блок значков каст FUN_080cbc40 и кнопки GROUP, командная панель
  // группа: блок значков каст cVOManBar FUN_080cbc40 (0xf, 2, 0x84×0x77; фон и бегунок шире прямоугольника) — не сделан (❓):
  // всё от верха группы до cVOMotePanel (0x85)
  menIcons: { x: 640, y: 30 + 0x89, w: 0xa0, h: 0x85 } as Rect, // число: (0, 0x89) … (0, 0x89 + 0x85)
  // кнопка GROUP/UNGROUP (0xd, 0x109; gug.raw) — видимость по cProvince vtable+100/+0x68 (можно ли строить отряд) не разобрана ❓
  menGroup: { x: 640 + 0xd, y: 30 + 0x89 + 0x109, w: 0x88, h: 0x1e } as Rect, // число: FUN_080cdb10 (0xd, 0x109); размер gug.raw с запасом
  // Province Info: окна не сделаны (здоровье, рождаемость — над списками; JobWindow, Statistic, Education, Food, Store — ниже)
  infoTop: { x: 0, y: 0x2d, w: 800, h: 0x64 - 0x2d } as Rect, // число: от заголовка (0x2d) до списков FUN_0808c640 (y 100)
  infoBody: { x: 0, y: 0x68 + 0x87, w: 800, h: 0x240 - 0x68 - 0x87 } as Rect, // число: ниже областей списков (0x68 + 0x87) до полосы
  bar: { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 } as Rect, // число: бегущая строка полосы (BAR_TEXT этапа 6)
  cursor: { x: 700 - 16, y: 590 - 16, w: 64, h: 32 } as Rect, // число: курсор на нижней полосе (PARK)
};

const CASES: FrameCase[] = [
  { frame: 'side', side: { open: true, child: 'men' }, ui: () => ({}), masks: [], why: 'пустая панель людей = фон fopanel2' },
  { frame: 'bld', side: { open: true, child: 'bld' }, ui: t => ({ selectedBuilding: t.bld!.index }), masks: [M.bldDays], why: 'шапка, счётчики, подпанель дворца cVOBldPalace; дни до выпуска — число правил (маска)' },
  { frame: 'men', side: { open: true, child: 'men' }, ui: t => ({ selectedMen: t.group!.men }), masks: [M.menIcons, M.menGroup], why: 'подписи, полосы HP/ST/XP, повысить/понизить, командная панель; блок значков каст — маска' },
  { frame: 'build-pyr', side: { open: true, child: 'build' }, ui: () => ({ buildPage: 1 }), masks: [], why: 'страница пирамид' },
  { frame: 'man', side: { open: true, child: 'men' }, ui: t => ({ selectedMen: t.man ? [t.man.index] : [] }), masks: [], why: 'один человек cVOSelectedMan' },
  { frame: 'side-after', side: { open: true, child: 'men' }, ui: t => ({ selectedMen: t.man ? [t.man.index] : [] }), masks: [], why: 'после сетки — панель людей с одиночкой (cVOSelectedMan)' },
];

/** Остатки (пикс.) — прогон 2026-11-12, кадры work/14-panels/frames (manifest-frames-province.sha256). */
export const RESIDUAL: Readonly<Record<string, number>> = { // число: записанные остатки (out/scenarios.md)
  'panels-new/side': 0,
  'panels-new/bld': 0,
  'panels-new/men': 0,
  'panels-new/build-pyr': 0,
  'panels-new/man': 0,
  'panels-new/side-after': 0,
  'panels-new/info': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
  'panels-new/info-button': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
  'panels-s3-built/side': 0,
  'panels-s3-built/bld': 0,
  'panels-s3-built/men': 0,
  'panels-s3-built/build-pyr': 0,
  'panels-s3-built/man': 0,
  'panels-s3-built/side-after': 0,
  'panels-s3-built/info': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
  'panels-s3-built/info-button': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
  'panels-s6-year/side': 0,
  'panels-s6-year/bld': 0,
  'panels-s6-year/men': 6, // конец полосы HP у порта на 2 пикс. длиннее: знаменатель FUN_081c4190 = Σ +0x70 (Man.max), но в живом оригинале +0x70 после загрузки, видимо, пересчитан (balance/combat.md §2 — правило этапа 8) ❓
  'panels-s6-year/build-pyr': 0,
  'panels-s6-year/man': 0,
  'panels-s6-year/side-after': 0,
  'panels-s6-year/info': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
  'panels-s6-year/info-button': 3218, // нижние 6 строк обеих областей списков (y 233…238): у эталона фон alap, у порта — плитка hatter ❓; + 2 угловых пикс. кольца FrameAlpha дорожки
};

describe('панели провинции против кадров эталона', () => {
  for (const set of PANEL_SETS) {
    for (const k of CASES) {
      it(`${set.id}/${k.frame}`, async () => {
        const t = targets()[set.id];
        const { state } = await setScreen(set);
        const c = await panelCtx(state, k.ui(t));
        const f = await sideFrame(c, k.side!);
        dump(`${set.id}-${k.frame}`, f);
        const d = diffArea(f, panelFrame(set.id, k.frame), SIDE_AREA, k.masks);
        const key = `${set.id}/${k.frame}`;
        console.log(`${key}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)} — ${k.why}`);
        RESULTS[key] = d.residual; BOXES[key] = d.box;
        expect(d.residual, k.why).toBe(RESIDUAL[key]);
      });
    }
    for (const frame of ['info', 'info-button']) {
      it(`${set.id}/${frame}`, async () => {
        const { state } = await setScreen(set);
        const c = await panelCtx(state);
        const f = infoFrame(c);
        dump(`${set.id}-${frame}`, f);
        const d = diffArea(f, panelFrame(set.id, frame), { x: 0, y: 0, w: 800, h: 600 }, [M.infoTop, M.infoBody, M.bar, M.cursor]);
        const key = `${set.id}/${frame}`;
        console.log(`${key}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
        RESULTS[key] = d.residual; BOXES[key] = d.box;
        expect(d.residual, 'нижние строки областей списков (отсечение cVOScrollArea не разобрано) — ❓').toBe(RESIDUAL[key]);
      });
    }
  }
  it('отчёт', async () => {
    if (process.env.THEO_PANEL_REPORT) (await import('node:fs')).writeFileSync(process.env.THEO_PANEL_REPORT, JSON.stringify({ RESULTS, BOXES }, null, 1));
  });
});
const RESULTS: Record<string, number> = {};
const BOXES: Record<string, Rect | null> = {};
