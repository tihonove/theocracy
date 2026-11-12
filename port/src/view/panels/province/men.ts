// Панель людей cVOManPanel (конструктор 0x80cfde0) — ребёнок боковой панели по умолчанию (+0x70, (0, 0, 0xa0×0x21c)).
// cVOManPanel::vslot2 0x80c18a0 считает выделенных своих по кастам (FUN_081c61f0, 0x2f каст): 0 — подпанелей нет
// (видна только подсказка под курсором); 1 — панель одного cVOSelectedMan (FUN_080c7f40, +0x914); 2 и больше — панель
// группы (FUN_080cdb10, +0x42d4). Обе — в (0, 0x89, 0xa0×0x1c2) панели людей.
// Панель группы FUN_080cdb10 (📖; всё относительно (0, 0x89)):
//   блок значков каст cVOManBar FUN_080cbc40 (0xf, 2, 0x84×0x77) — ❓ не сделан (ползунок eps.raw, кнопки epsj/epsb,
//     очередь cVOManQueue);
//   подписи cTextBox small_black.mft: BLDTEXT_gHP (10, 0xae), BLDTEXT_gST (10, 0xc9), BLDTEXT_gXP (10, 0xe4);
//   полосы cVOSelectedSumLine (Paint 0x80d4e00) в (6, 0xbb), (6, 0xd6), (6, 0xf1): рамка data/panel/efker.raw
//     (PutBitmap_I), три строки по 1 пикс. длиной round(доля·144) с (3, 3): цвет·LIGHT_INTENSITY, цвет,
//     цвет·SHADOW_INTENSITY (каждый канал ≤ 255; параметры selap [OtherValues]); цвета (FUN_080d4de0 после
//     конструктора): HP и ST (0x78, 0xdc, 0x2d), XP (0xe7, 0xe7, 0xdb);
//   доли (cVOSelectedMen::vslot2): HP — Σ текущих HP / Σ максимумов (FUN_081c3e60 / FUN_081c4190), ST — то же по ST
//     (FUN_081c3f70 / FUN_081c42a0), XP — Σ опыта / FUN_081c43b0 ❓ (знаменатель не разобран — берём n·1000, предел
//     опыта 0..1000 — structs.md); максимум — поле Man.max (= FUN_08093c50, +0x70 ✅ код; у s6-year конец HP на 2 пикс.
//     длиннее эталона — +0x70 в живом оригинале, видимо, пересчитан после загрузки ❓);
//   cVOMotePanel (0, 0x85) и командная панель FUN_080c6dc0 (8, 0x172) — man.ts moteAndCommands ✅ кадры men;
//   кнопка GROUP/UNGROUP (gug.raw, (0xd, 0x109)) — видимость по cProvince vtable+100/+0x68 не разобрана ❓ не рисуется.

import { type Man } from '../../../core/index.ts';
import { rgb565, type Frame } from '../../frame.ts';
import { blit, fill } from '../../frame.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { menByIndex } from './building.ts';
import { SIDE_RECT } from './side.ts';
import { manClass, manElements, moteAndCommands, type ManParams } from './man.ts';
const NO_DEMOTE = 0x2a; // число: '*' — нельзя (vtable+0xe0)

const FONT = 'data/fonts/small_black.mft';
export const SUM_FRAME = 'data/panel/efker.raw';
export const MEN_FILES: readonly string[] = [FONT, SUM_FRAME];
export const GROUP_AT = { x: 0, y: 0x89 }; // число: cVOManPanel ctor — FUN_080cdb10(this + 0x42d4, {0, 0x89, 0xa0, 0x1c2})
export const SUM_LINES = [
  { key: 'BLDTEXT_gHP', tx: 10, ty: 0xae, x: 6, y: 0xbb, rgb: [0x78, 0xdc, 0x2d] }, // число: FUN_080cdb10 — подпись (10, 0xae), полоса (6, 0xbb), цвет FUN_080d4de0
  { key: 'BLDTEXT_gST', tx: 10, ty: 0xc9, x: 6, y: 0xd6, rgb: [0x78, 0xdc, 0x2d] }, // число: то же (10, 0xc9), (6, 0xd6)
  { key: 'BLDTEXT_gXP', tx: 10, ty: 0xe4, x: 6, y: 0xf1, rgb: [0xe7, 0xe7, 0xdb] }, // число: то же (10, 0xe4), (6, 0xf1)
] as const;
const TEXTBOX_IN = 1; // число: cTextBox::vslot1 — текст на 1 пикс. правее левого края (как у cVODate этапа 6: … + 1) ✅ кадры men
const SUM_LEN = 144, SUM_IN = 3; // число: FUN_080d4d90 — round(доля · 144); Paint — строки с (x + 3, y + 3…5)
const XP_MAX = 1000; // число: предел опыта Man.xp 0..1000 (stages/4-balance/out/structs.md) — знаменатель XP ❓
const HP = 0, ST = 1; // число: Man.cur / Man.max — индексы HP, ST

/** Выделенные свои живые люди (как cVOManPanel::vslot2: только племя игрока). */
export function selectedMen(c: PanelCtx): Man[] {
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (!p) return [];
  const by = menByIndex(p);
  return c.ui.selectedMen.map(i => by.get(i)).filter((m): m is Man => !!m && m.tribe === c.tribe);
}

/** Доли полос HP, ST, XP группы (cVOSelectedMen::vslot2). */
export function groupFractions(men: readonly Man[]): [number, number, number] {
  const sum = (f: (m: Man) => number) => men.reduce((a, m) => a + f(m), 0);
  const frac = (num: number, den: number) => (den === 0 ? 0 : Math.min(1, num / den));
  return [
    frac(sum(m => m.cur[HP] ?? 0), sum(m => m.max[HP] ?? 0)),
    frac(sum(m => m.cur[ST] ?? 0), sum(m => m.max[ST] ?? 0)),
    frac(sum(m => m.xp), men.length * XP_MAX),
  ];
}

const clamp255 = (v: number) => (v >= 255 ? 255 : v <= 0 ? 0 : Math.round(v)); // число: канал цвета 0…255 (Paint 0x80d4e00)

/** Полоса cVOSelectedSumLine::Paint 0x80d4e00: рамка efker.raw и три строки. */
export function paintSumLine(f: Frame, c: PanelCtx, x: number, y: number, frac: number, rgb: readonly number[], light: number, shadow: number): void {
  const img = c.res.image(SUM_FRAME);
  blit(f, img, x, y, img.pal, 'copy');
  const len = Math.round(Math.min(1, frac) * SUM_LEN);
  if (!len) return;
  const row = (k: number, dy: number) => fill(f, rgb565(clamp255(rgb[0] * k), clamp255(rgb[1] * k), clamp255(rgb[2] * k)), { x: x + SUM_IN, y: y + SUM_IN + dy, w: len, h: 1 });
  row(light, 0); row(1, 1); row(shadow, 2); // число: строки y + 3, y + 4, y + 5
}

/** Параметры полос (selap [OtherValues]); вид получает их через PanelCtx.values (имена 'param.*') ❓ — по умолчанию из selap. */
export type SumLineParams = ManParams;

export function menPanel(params: SumLineParams): Panel {
  return {
    id: 'men',
    rect: { x: SIDE_RECT.x, y: SIDE_RECT.y, w: 0xa0, h: 0x21c }, // число: cVOManPanel (0, 0, 0xa0, 0x21c)
    source: 'cVOManPanel 0x80cfde0 (vslot2 0x80c18a0), FUN_080cdb10, cVOSelectedSumLine::Paint 0x80d4e00, cVOSelectedMen::vslot2',
    elements: c => {
      const men = selectedMen(c);
      if (men.length === 1) return manElements(men[0], params); // cVOSelectedMan (man.ts)
      if (men.length < 2) return []; // число: 2 и больше — группа (cVOManPanel::vslot2); 0 — пусто
      const fr = groupFractions(men);
      // повысить — недоступна всегда (как после конструктора cVOMotePanel; FUN_080cfd60 трогает только «понизить»);
      // понизить — недоступна, если ни у кого нельзя (FUN_081c4e50: vtable+0xe0 ≠ '*' хоть у одного)
      const out: Element[] = [...moteAndCommands(men.map(m => m.index), true, men.every(m => manClass(m).demote === NO_DEMOTE), true)];
      SUM_LINES.forEach((s, i) => {
        out.push({ kind: 'text', x: GROUP_AT.x + s.tx + TEXTBOX_IN, y: GROUP_AT.y + s.ty, font: FONT, text: x => x.res.str(s.key) });
        out.push({ kind: 'custom', files: () => [SUM_FRAME], paint: (f, x, at) => paintSumLine(f, x, at.x + GROUP_AT.x + s.x, at.y + GROUP_AT.y + s.y, fr[i], s.rgb, params.LIGHT_INTENSITY, params.SHADOW_INTENSITY) });
      });
      return out;
    },
  };
}
