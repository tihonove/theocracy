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
import { diffArea, dump, infoFrame, panelCtx, panelFrame, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { menOf, type GameState } from '../src/core/index.ts';
import { infoValueRects, type PanelUi, type SideState } from '../src/view/panels/index.ts';

const targets = (): Record<string, Targets> => JSON.parse(readFileSync(join(workDir(), '14-panels/targets.json'), 'utf8'));

interface FrameCase { frame: string; side?: SideState; info?: boolean; ui: (t: Targets, st: GameState, set: string) => Partial<PanelUi>; masks: Rect[]; why: string }

/** Группа (кадр men): эталон живой — за время протяжки рамки люди ходят, и в рамку попадает не тот набор, что у порта
 *  по targets.json (недетерминированно). Набор каст снят с кадра (блок значков cVOManBar: портреты и числа); выделение
 *  порта — люди этих каст: сначала из рамки targets.json, затем остальные свои живые по номеру. */
export const MEN_SHOWN: Record<string, Record<number, number>> = { // число: каста → число на кадре men (портрет cVOManPic и cVOManNumber)
  'panels-new': { 6: 11, 26: 3, 34: 1 },
  'panels-s3-built': { 6: 3, 25: 8, 26: 3 },
  'panels-s6-year': { 6: 6, 10: 1, 26: 4, 31: 1, 34: 1 }, // за краем блока (видно 3) ещё Spy (31) и Spearman_Hero (34) ✅ кадры a5-s6-year only-*
};
/** Кого именно выделил эталон, где это важно (конец полосы HP — Σ HP / Σ max выделенных): s6-year — мечники с HP 90, 108,
 *  102 (778, 781, 1621) и Comm1 756: набор, дающий длину 138 (Σ HP ∈ [1433, 1442] при Σ max 1500; Comm1 1612 с HP 30 — нет) ✅ и кадры
 *  only-* набора a5-s6-year (снята одна каста — полоса тех же людей), tests/panels-a5-frames. */
export const MEN_PREFER: Record<string, readonly number[]> = { 'panels-s6-year': [778, 781, 1621, 756] }; // число: Man.index (s6-year)
export function frameSelection(st: GameState, inRect: readonly number[], shown: Record<number, number>, prefer: readonly number[] = []): number[] {
  const p = st.save.game.realm.provinces.items[PROVINCE]!;
  const own = menOf(p.men[0]!).filter(m => (m.cur[0] ?? 0) > 0 && m.doing !== 2 && m.doing !== 10); // число: живые (HP > 0, действие ≠ 2, 10)
  const out: number[] = [];
  for (const [k, n] of Object.entries(shown)) {
    const c = own.filter(m => m.caste === Number(k)).sort((a, b) => Number(!prefer.includes(a.index)) - Number(!prefer.includes(b.index)) || Number(!inRect.includes(a.index)) - Number(!inRect.includes(b.index)) || a.index - b.index);
    out.push(...c.slice(0, n).map(m => m.index));
  }
  return out;
}

/** Маски — то, что панель порта ещё не рисует (❓, out/assumptions.md), координаты экрана. */
const M = {
  // панель постройки (дворец): дни до выпуска — число правил School_DaysLeft (этап 7, место 'bld.daysLeft'; у эталона «----»)
  bldDays: { x: 640 + 0x12, y: 30 + 0x128, w: 0x30, h: 0x14 } as Rect, // число: cVOGadgetNumber (0x12, 0x128), фон kk1.raw
  bar: { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 } as Rect, // число: бегущая строка полосы (BAR_TEXT этапа 6)
  cursor: { x: 700 - 16, y: 590 - 16, w: 64, h: 32 } as Rect, // число: курсор на нижней полосе (PARK)
};

const CASES: FrameCase[] = [
  { frame: 'side', side: { open: true, child: 'men' }, ui: () => ({}), masks: [], why: 'пустая панель людей = фон fopanel2' },
  { frame: 'bld', side: { open: true, child: 'bld' }, ui: t => ({ selectedBuilding: t.bld!.index }), masks: [M.bldDays], why: 'шапка, счётчики, подпанель дворца cVOBldPalace; дни до выпуска — число правил (маска)' },
  { frame: 'men', side: { open: true, child: 'men' }, ui: (t, st, set) => ({ selectedMen: frameSelection(st, t.group!.men, MEN_SHOWN[set]!, MEN_PREFER[set]) }), masks: [], why: 'рамка kker2, блок значков каст cVOManBar, подписи, полосы HP/ST/XP, повысить/понизить, командная панель; GROUP/UNGROUP по SelectedMen_CanFormSquad / FUN_081c4bb0' },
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
  'panels-new/info': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
  'panels-new/info-button': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
  'panels-s3-built/side': 0,
  'panels-s3-built/bld': 0,
  'panels-s3-built/men': 0,
  'panels-s3-built/build-pyr': 0,
  'panels-s3-built/man': 0,
  'panels-s3-built/side-after': 0,
  'panels-s3-built/info': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
  'panels-s3-built/info-button': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
  'panels-s6-year/side': 0,
  'panels-s6-year/bld': 0,
  'panels-s6-year/men': 0, // было 3876: в выделении эталона ещё две касты за краем блока — Spy и Spearman_Hero (второй лидер → нет GROUP, SelectedMen_CanFormSquad) и мечники 778/781/1621 (полоса HP) ✅ кадры a5-s6-year only-*
  'panels-s6-year/build-pyr': 0,
  'panels-s6-year/man': 0,
  'panels-s6-year/side-after': 0,
  'panels-s6-year/info': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
  'panels-s6-year/info-button': 0, // фон областей — шаг плитки hatter высота − 1 (cVOScrollArea::vslot1 0x808c3a0), углы колец — укорочение линии у края отсечения (cGD::FrameAlpha)
};

describe('панели провинции против кадров эталона', () => {
  for (const set of PANEL_SETS) {
    for (const k of CASES) {
      it(`${set.id}/${k.frame}`, async () => {
        const t = targets()[set.id];
        const { state } = await setScreen(set);
        const c = await panelCtx(state, k.ui(t, state, set.id));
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
        // маски Province Info: поля расчётных чисел правил этапа 7 (места 'info.birthsPerYear', 'info.monthly.<j>',
        // 'info.food.*' — infoValueRects: у порта заглушка, поле пустое), бегущая строка полосы и курсор
        const values = infoValueRects(c).map(v => v.rect);
        const d = diffArea(f, panelFrame(set.id, frame), { x: 0, y: 0, w: 800, h: 600 }, [...values, M.bar, M.cursor]);
        const key = `${set.id}/${frame}`;
        console.log(`${key}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
        RESULTS[key] = d.residual; BOXES[key] = d.box;
        expect(d.residual, 'Province Info вне масок окон').toBe(RESIDUAL[key]);
      });
    }
  }
  it('отчёт', async () => {
    if (process.env.THEO_PANEL_REPORT) (await import('node:fs')).writeFileSync(process.env.THEO_PANEL_REPORT, JSON.stringify({ RESULTS, BOXES }, null, 1));
  });
});
const RESULTS: Record<string, number> = {};
const BOXES: Record<string, Rect | null> = {};
