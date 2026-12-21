// Панель людей cVOManPanel (конструктор 0x80cfde0) — ребёнок боковой панели по умолчанию (+0x70, (0, 0, 0xa0×0x21c)).
// cVOManPanel::vslot2 0x80c18a0 считает выделенных своих по кастам (FUN_081c61f0, 0x2f каст): 0 — подпанелей нет
// (видна только подсказка под курсором); 1 — панель одного cVOSelectedMan (FUN_080c7f40, +0x914); 2 и больше — панель
// группы (FUN_080cdb10, +0x42d4). Обе — в (0, 0x89, 0xa0×0x1c2) панели людей.
// Панель группы FUN_080cdb10 (📖; всё относительно (0, 0x89)):
//   рамка data/panel/kker2.raw (0, 0x15) AMask — cVOSelectedMen::vslot1 0x80cf7b0;
//   блок значков каст cVOManBar FUN_080cbc40 (0xf, 2, 0x84×0x77; дети отсекаются им): очередь cVOManQueue (0x790×0x50)
//     в (−прокрутка·0x2c, 0x29) (FUN_080cd200), в ней значки cVOManIcon (0x2c×0x50) выделенных каст по возрастанию касты
//     в (Σ ширин, 0) (FUN_080cb910): портрет cVOManPic (0, 0) — Paint 0x80d6450: фон MAN_BG[min(племя игрока, 7)]
//     (PutBitmap_I), поверх CASTE_ICONS[каста] (AMask); сообщение 0x14 + каста (щелчок — снять касту из выделения ✅);
//     кнопка «−» epm.raw / epmb.raw (0x1c, 0x40), сообщение 0x45 + каста (снять одного человека касты); число cVOManNumber
//     — cTextBox (0, 0x40, 0x1c, 0xf) вправо, «%d». Ползунок cVOSlider (8, 0x1c) eps.raw + бегунок gomboc.raw — только
//     при каст > 3 (FUN_080cd200: иначе снят); бегунок — картинкой (размер gomboc.raw), стрелки epsj/epsb не в дереве;
//     прокрутка (этап 38) — перетаскиванием бегунка (menScroll*, ниже) ✅ эталон e38-slider;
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
//   кнопка GROUP / UNGROUP cVOTextedButton (0xd, 0x109) gug.raw / gugb.raw, подпись BLDTEXT_gGROUP / BLDTEXT_gUNGROUP
//     small_black — cTextBox (0, 7, ширина, высота − 7) по центру; сообщения 6 / 7 (cVOSelectedMen::Notify → cProvince
//     vtable+0x6c / +0x70). Видимость (cVOManPanel::vslot2 0x80c18a0): GROUP — SelectedMen_CanFormSquad 0x81c4930
//     (ровно один лидер LEADER_CASTE среди выделенных; остальных он может вести (LEADS, FUN_08099190) или они уже его;
//     у лидера подчинённых не больше LAMADRIVER_INFERIORS / MOJAGUAR_INFERIORS / 120); иначе UNGROUP — FUN_081c4bb0
//     (один выделенный — лидер с подчинёнными; или среди выделенных лидер (не 0x1d) с подчинёнными либо подчинённый
//     не-ягуар); иначе кнопки нет.

import { type Man } from '../../../core/index.ts';
import { rgb565, type Frame } from '../../frame.ts';
import { blit, fill } from '../../frame.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { menByIndex } from './building.ts';
import { CASTE_ICONS, LEADER_CASTE, LEADS, MAN_BG, MAN_BG_DOWN } from './tables.gen.ts';
import { paintTextBox } from '../realm/common.ts';
import { SIDE_RECT } from './side.ts';
import { manClass, manElements, manInfoElements, moteAndCommands, type ManParams } from './man.ts';
import { buildingInfoElements, buildPercent } from './building.ts';
const NO_DEMOTE = 0x2a; // число: '*' — нельзя (vtable+0xe0)

const FONT = 'data/fonts/small_black.mft';
export const SUM_FRAME = 'data/panel/efker.raw';
export const KKER2 = 'data/panel/kker2.raw', EPS = 'data/panel/eps.raw', GOMBOC = 'data/panel/gomboc.raw';
export const EPM = { img: 'data/panel/epm.raw', pressedImg: 'data/panel/epmb.raw' }, GUG = { img: 'data/panel/gug.raw', pressedImg: 'data/panel/gugb.raw' };
export const MEN_FILES: readonly string[] = [FONT, SUM_FRAME, KKER2, EPS, GOMBOC, EPM.img, EPM.pressedImg, GUG.img, GUG.pressedImg, ...MAN_BG_DOWN.filter((x): x is string => !!x), ...CASTE_ICONS.filter((x): x is string => !!x)];
export const GROUP_AT = { x: 0, y: 0x89 }; // число: cVOManPanel ctor — FUN_080cdb10(this + 0x42d4, {0, 0x89, 0xa0, 0x1c2})
export const SUM_LINES = [
  { key: 'BLDTEXT_gHP', tx: 10, ty: 0xae, x: 6, y: 0xbb, rgb: [0x78, 0xdc, 0x2d] }, // число: FUN_080cdb10 — подпись (10, 0xae), полоса (6, 0xbb), цвет FUN_080d4de0
  { key: 'BLDTEXT_gST', tx: 10, ty: 0xc9, x: 6, y: 0xd6, rgb: [0x78, 0xdc, 0x2d] }, // число: то же (10, 0xc9), (6, 0xd6)
  { key: 'BLDTEXT_gXP', tx: 10, ty: 0xe4, x: 6, y: 0xf1, rgb: [0xe7, 0xe7, 0xdb] }, // число: то же (10, 0xe4), (6, 0xf1)
] as const;
const SUM_LABEL_W = 100, SUM_LABEL_H = 0xf; // число: FUN_080cdb10 — cTextBox (10, ty, 100, 0xf), +0x50 = +0x73c / +0x83c / +0x93c
const SUM_HELP = ['HTLE_HealthofSelectedCharacters', 'HTLE_StaminaofSelectedCharacters', 'HTLE_ExperienceofSelectedCharacters'];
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

const HOVER_AT = { x: 0, y: 0 }; // число: cVOManPanel ctor 0x80cfde0 — cVOManInfo(+0x70, {0, 0, 0xa0, 0x89}), cVOBuildingInfo(+0x498, {0, 0})
/** Этап 84, замечание 55 (stages/84-feedback-21/out/research.md): блок сведений того, кто под курсором (cVOManPanel::vslot2
 *  0x80c18a0, LAB_080c1ff3): человек — cVOManInfo +0x70 (FUN_080c6810; призрак, действие 10, — нет); его нет — постройка под
 *  курсором, шапка cVOBuildingInfo +0x498 (FUN_080c2ea0) ✅ кадры oracle55 (A2–A5, A9–A11, B-s14). */
export function hoverElements(c: PanelCtx, params: SumLineParams): Element[] {
  const h = c.ui.hover, p = c.state.save.game.realm.provinces.items[c.province];
  if (!h || !p) return [];
  if (h.man !== null) {
    const m = menByIndex(p).get(h.man);
    return m && m.doing !== GHOST ? manInfoElements(m, params, HOVER_AT) : [];
  }
  const b = h.building === null ? null : p.buildings.find(x => x.index === h.building);
  return b ? buildingInfoElements(c, b, buildPercent(c, b)) : [];
}
const GHOST = 10; // число: cMan.doing — призрак (FUN_080c6810: действие 10 — сброс)

export function menPanel(params: SumLineParams): Panel {
  return {
    id: 'men',
    rect: { x: SIDE_RECT.x, y: SIDE_RECT.y, w: 0xa0, h: 0x21c }, // число: cVOManPanel (0, 0, 0xa0, 0x21c)
    source: 'cVOManPanel 0x80cfde0 (vslot2 0x80c18a0), FUN_080cdb10, cVOSelectedSumLine::Paint 0x80d4e00, cVOSelectedMen::vslot2',
    elements: c => {
      const hov = hoverElements(c, params); // этап 84: блок под курсором (0, 0) — над панелью одного / группы (0, 0x89)
      const men = selectedMen(c);
      if (men.length === 1) return [...hov, ...manElements(men[0], params, c)]; // cVOSelectedMan (man.ts)
      if (men.length < 2) return hov; // число: 2 и больше — группа (cVOManPanel::vslot2); 0 — только блок под курсором
      const fr = groupFractions(men);
      const bar = manBarElements(c, men);
      // повысить — недоступна всегда (как после конструктора cVOMotePanel; FUN_080cfd60 трогает только «понизить»);
      // понизить — недоступна, если ни у кого нельзя (FUN_081c4e50: vtable+0xe0 ≠ '*' хоть у одного)
      const out: Element[] = [...bar, ...moteAndCommands(men.map(m => m.index), true, men.every(m => manClass(m).demote === NO_DEMOTE), true)];
      SUM_LINES.forEach((s, i) => {
        out.push({ kind: 'text', x: GROUP_AT.x + s.tx + TEXTBOX_IN, y: GROUP_AT.y + s.ty, font: FONT, text: x => x.res.str(s.key) });
        out.push({ kind: 'custom', files: () => [SUM_FRAME], paint: (f, x, at) => paintSumLine(f, x, at.x + GROUP_AT.x + s.x, at.y + GROUP_AT.y + s.y, fr[i], s.rgb, params.LIGHT_INTENSITY, params.SHADOW_INTENSITY) });
        // этап 24, кусок В2: FUN_080cdb10 — полосы +0x73c / +0x83c / +0x93c: HTLE_HealthofSelectedCharacters, …Stamina…, …Experience…
        out.push({ kind: 'help', rect: { x: GROUP_AT.x + s.tx, y: GROUP_AT.y + s.ty, w: SUM_LABEL_W, h: SUM_LABEL_H }, text: x => x.res.str(SUM_HELP[i]!) }); // строка — у подписи cTextBox (10, ty, 100, 0xf)
      });
      const g = groupButton(c, men, params);
      if (g) out.push(...g);
      return [...hov, ...out];
    },
  };
}

// ---------------------------------------------------------------- блок значков каст (cVOManBar) и GROUP / UNGROUP

const KKER2_AT = { x: 0, y: 0x15 }; // число: cVOSelectedMen::vslot1 — kker2.raw в (x, y + 0x15)
export const MAN_BAR = { x: 0xf, y: 2, w: 0x84, h: 0x77 }; // число: FUN_080cdb10 — FUN_080cbc40(this + 0x70, {0xf, 2, 0x84, 0x77})
const QUEUE_Y = 0x29, ICON_W = 0x2c, VISIBLE = 3; // число: FUN_080cd200 — очередь в (−прокрутка·0x2c, 0x29); видно 3 значка (каст − 3 = диапазон прокрутки)
const MINUS = { x: 0x1c, y: 0x40 }, NUMBER = { x: 0, y: 0x40, w: 0x1c, h: 0xf }, SLIDER = { x: 8, y: 0x1c }; // число: cVOManIcon ctor — кнопка (0x1c, 0x40), cVOManNumber (0, 0x40, 0x1c, 0xf); FUN_080cbc40 — cVOSlider (8, 0x1c)
const MSG_ONLY = 0x14, MSG_DROP = 0x45, CASTES_N = 0x2f; // число: сообщения cVOManPic 0x14 + каста, кнопки 0x45 + каста; каст 0x2f (FUN_081c61f0)
const TRIBE_CAP = 7; // число: FUN_080d6420 — племя > 7 → 7

/** Выделенные по кастам (FUN_081c61f0 по 0x2f кастам): [каста, число] по возрастанию касты. */
export function selectedCastes(men: readonly Man[]): [number, number][] {
  const n = new Map<number, number>();
  for (const m of men) if (m.caste < CASTES_N) n.set(m.caste, (n.get(m.caste) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => a[0] - b[0]);
}

function manBarElements(c: PanelCtx, men: readonly Man[]): Element[] {
  const out: Element[] = [{ kind: 'image', x: GROUP_AT.x + KKER2_AT.x, y: GROUP_AT.y + KKER2_AT.y, img: KKER2, mode: 'key' }];
  const castes = selectedCastes(men);
  const bx = GROUP_AT.x + MAN_BAR.x, by = GROUP_AT.y + MAN_BAR.y;
  const clip = { x: bx, y: by, w: MAN_BAR.w, h: MAN_BAR.h };
  const tribe = Math.min(c.tribe, TRIBE_CAP);
  // ползунок (FUN_080cd200, каждый кадр панели группы): при каст > 3 подключается ✅ кадр grp5, при каст ≤ 3 помечается и
  // снимается в том же кадре (cScreen::EndRefresh → RemoveTree) ✅ память эталона — этап 40 (app/panels/men-slider.ts);
  // бегунок — картинкой у левого края (+0xff = 0 в FUN_080cbc40: ширина не пересчитывается — размер gomboc.raw; позиция —
  // прокрутка 0) ✅ кадр grp5; стрелки epsj/epsb (cVOAButton +0x110 / +0x200, сообщения 2 / 3) созданы, но в дерево не
  // входят (📖 FUN_080cbc40: нет CalcAbsCoordTree) — не рисуются ✅ кадр grp5
  const slider = castes.length > VISIBLE;
  if (slider) out.push({ kind: 'image', x: bx + SLIDER.x, y: by + SLIDER.y, img: EPS, mode: 'key', clip });
  // бегунок cVODragBox (gomboc.raw) — ребёнок ползунка, отсекается его прямоугольником (размер eps.raw); место прижато к
  // границам (FUN_080cd200: если низ бегунка ниже границы — y = высота границ − высота бегунка) ✅ кадры
  // этап 38: x бегунка — из состояния (перетаскивание, menScroll*), прижат к границам тем же Bound
  const sc = menScrollOf(c, castes.length);
  if (slider) out.push({ kind: 'custom', files: () => [EPS, GOMBOC], paint: (f, x2, at) => {
    const t = x2.res.image(EPS), k = x2.res.image(GOMBOC), sx = at.x + bx + SLIDER.x, sy = at.y + by + SLIDER.y;
    blit(f, k, sx + menThumbBound(sc.thumb, t.width - k.width), sy + Math.min(0, t.height - k.height), k.pal, 'key', { x: sx, y: sy, w: t.width, h: t.height });
  } });
  castes.forEach(([caste, count], i) => {
    const j = i - sc.value; // очередь сдвинута на −значение·0x2c (FUN_080cd200) ✅ эталон e38-slider
    if (j < 0 || j >= VISIBLE) return; // за пределами cVOManBar — отсечены
    const x = bx + j * ICON_W, y = by + QUEUE_Y;
    const bg = MAN_BG[tribe]!, icon = CASTE_ICONS[caste];
    // этап 24, кусок В2: cVOManIcon 0x80d5ea0 — портрет +0xc0 HTLE_PictureofMan, «−» +0x1b4 HTLE_DropMan
    out.push({ kind: 'button', id: `men-caste-${caste}`, x, y, img: bg, pressedImg: MAN_BG_DOWN[tribe]!, msg: MSG_ONLY + caste, ui: `men-off:${caste}`, help: c => c.res.str('HTLE_PictureofMan') });
    if (icon) out.push({ kind: 'image', x, y, img: icon, mode: 'key', clip });
    out.push({ kind: 'button', id: `men-drop-${caste}`, x: x + MINUS.x, y: y + MINUS.y, img: EPM.img, pressedImg: EPM.pressedImg, msg: MSG_DROP + caste, ui: `men-dec:${caste}`, repeat: 'icon', /* этап 38: cVOManIcon ctor 0x80d5ea0 — SetRepeatMode, значения конструктора cVOAButton */ help: c => c.res.str('HTLE_DropMan') });
    out.push({ kind: 'custom', files: () => [FONT], paint: (f, x2, at) => paintTextBox(f, x2.res.font(FONT), String(count), { x: at.x + x + NUMBER.x, y: at.y + y + NUMBER.y, w: NUMBER.w, h: NUMBER.h }, 1) });
  });
  // три пустых значка в хвосте очереди (FUN_080cb910, второй цикл: this + 0x12c + k·4 в (Σ ширин + k·ширина, 0)): фон
  // портрета без касты, «−» и число 0 ✅ кадры drv-grp (2 касты — третий значок пустой)
  for (let k = 0; castes.length + k < VISIBLE; k++) {
    const x = bx + (castes.length + k) * ICON_W, y = by + QUEUE_Y;
    out.push({ kind: 'image', x, y, img: MAN_BG[tribe]!, mode: 'copy', clip });
    out.push({ kind: 'image', x: x + MINUS.x, y: y + MINUS.y, img: EPM.img, mode: 'copy', clip });
    out.push({ kind: 'custom', files: () => [FONT], paint: (f, x2, at) => paintTextBox(f, x2.res.font(FONT), '0', { x: at.x + x + NUMBER.x, y: at.y + y + NUMBER.y, w: NUMBER.w, h: NUMBER.h }, 1) });
  }
  return out;
}

// ---------------------------------------------------------------- прокрутка блока значков (этап 38, строка 19)
// Ползунок cVOSlider (cVOManBar +0x70; FUN_080cbc40: горизонтальный (+0xfc = 0), страница +0xf8 = 1, бегунок не растягивается
// (+0xff = 0), Notify бегунок не ставит (+0x100 = 0); значение +0xf4 = 1 в конструкторе), бегунок cVODragBox (границы — весь
// ползунок (0, 0, ширина eps, высота eps)) 📖 readable/theocracy.real/cVOManPanel.c, cVOSlider.c, libmvos cVODragBox.c:
//   нажатие левой (sInput 4/0) на видимой части бегунка (IsInFocus — прямоугольник, отсечённый ползунком) — взят, точка взятия;
//   движение (sInput 1) взятого — x = указатель − точка взятия (y не важен), Bound: 0 … ширина eps − ширина gomboc;
//   GetXX = x·0xffff / (ширина eps − ширина gomboc) & 0xffff; cVOSlider::Notify: значение = 0 + GetXX·(диапазон − (1 − 1)) / 0xffff
//   (диапазон = каст − 3, FUN_080cd200); отпускание (sInput 4/1) — отпущен. Каждый кадр FUN_080cd200 ставит очередь в
//   (−значение·0x2c, 0x29); значение > диапазона — значение = диапазон и бегунок на место по значению (как Notify 2/3:
//   ((v·0xffff / диапазон) & 0xffff)·(ширина eps − ширина gomboc) / 0xffff; диапазон 0 — к левому краю). Подключение панели
//   группы (cVOManPanel::vslot2) ставит бегунок к левому краю, значение не трогает. Щелчок по дорожке и колесо — ничего
//   (у cVOSlider нет Process; X-кнопки 4/5 libmvos_vvc_x не берёт); стрелки epsj/epsb в дерево не входят.
const SCALE = 0xffff; // число: доля 0…0xffff (cVODragBox::GetXX, cVOSlider::Notify)

/** Ползунок на экране: боковая панель + панель группы + cVOManBar + cVOSlider (663, 197). */
export const MEN_SLIDER_AT = { x: SIDE_RECT.x + GROUP_AT.x + MAN_BAR.x + SLIDER.x, y: SIDE_RECT.y + GROUP_AT.y + MAN_BAR.y + SLIDER.y };

/** Значение ползунка и x бегунка для вида: из PanelUi.menScroll, значение — не больше диапазона (каст − 3). */
export function menScrollOf(c: PanelCtx, castes: number): { value: number; thumb: number } {
  const s = c.ui.menScroll ?? { value: 0, thumb: 0 };
  return { value: Math.max(0, Math.min(s.value, menScrollRange(castes))), thumb: s.thumb };
}
/** Диапазон прокрутки (FUN_080cd200): каст − 3, не меньше 0. */
export const menScrollRange = (castes: number): number => Math.max(0, castes - VISIBLE);
/** Ход бегунка: ширина eps.raw − ширина gomboc.raw (границы cVODragBox — весь ползунок). */
export const menThumbSpan = (c: { res: PanelCtx['res'] }): number => c.res.image(EPS).width - c.res.image(GOMBOC).width;
/** cVODragBox::Bound: x бегунка в пределах 0 … ход. */
export const menThumbBound = (x: number, span: number): number => Math.max(0, Math.min(x, span));
/** cVODragBox::GetXX + cVOSlider::Notify: x бегунка → значение ползунка (0 … диапазон). */
export function menScrollValue(thumb: number, range: number, span: number): number {
  const xx = span <= 0 ? 0 : Math.trunc((thumb * SCALE) / span) & SCALE;
  return Math.trunc((xx * range) / SCALE);
}
/** Бегунок по значению (FUN_080cd200 / cVOManBar::Notify 2, 3): диапазон 0 — левый край. */
export function menThumbOf(value: number, range: number, span: number): number {
  if (range <= 0) return 0;
  return Math.trunc(((Math.trunc((value * SCALE) / range) & SCALE) * span) / SCALE);
}
/** Видимая часть бегунка под точкой экрана (cVODragBox::Process, IsInFocus): ползунок виден (каст > 3), панель
 *  группы; null — нет. grab — x указателя относительно бегунка. Координаты — экрана (панель людей на месте SIDE_RECT). */
export function menThumbAt(c: PanelCtx, x: number, y: number): { grab: number } | null {
  const men = selectedMen(c);
  if (men.length < 2) return null; // число: панель группы — 2 и больше
  const castes = selectedCastes(men).length;
  if (!(castes > VISIBLE)) return null;
  const t = c.res.image(EPS), k = c.res.image(GOMBOC);
  const sx = MEN_SLIDER_AT.x, sy = MEN_SLIDER_AT.y;
  const kx = sx + menThumbBound(menScrollOf(c, castes).thumb, t.width - k.width);
  const inSlider = x >= sx && y >= sy && x < sx + t.width && y < sy + t.height; // бегунок отсечён ползунком
  return inSlider && x >= kx && x < kx + k.width ? { grab: x - kx } : null;
}

const DRIVER = 0x1e, MOJAGUAR = 0x1d, JAGUAR = 2, LEAD_MAX = 0x78; // число: каста LamaDriver 0x1e, MoJaguar 0x1d, Jaguar 2; 120 подчинённых (CanFormSquad)
interface GroupInfo { leaderOf: Map<number, Man>; members: Map<number, Man[]> }
function groups(c: PanelCtx): GroupInfo {
  const p = c.state.save.game.realm.provinces.items[c.province];
  const leaderOf = new Map<number, Man>(), members = new Map<number, Man[]>();
  for (const g of p?.men[c.tribe]?.groups ?? []) { members.set(g.leader.index, g.members); for (const m of g.members) leaderOf.set(m.index, g.leader); }
  return { leaderOf, members };
}
const isLeader = (m: Man): boolean => !!LEADER_CASTE[m.caste];

/** SelectedMen_CanFormSquad 0x81c4930. */
export function canFormSquad(c: PanelCtx, men: readonly Man[], params: Partial<Record<string, number>>): boolean {
  const leaders = men.filter(isLeader);
  if (leaders.length !== 1) return false;
  const L = leaders[0]!, gi = groups(c);
  for (const m of men) {
    if (m === L) continue;
    const lead = isLeader(m) ? null : gi.leaderOf.get(m.index) ?? null;
    if (lead !== L && !(LEADS[L.caste] ?? []).includes(m.caste)) return false;
  }
  const max = L.caste === DRIVER ? params.LAMADRIVER_INFERIORS : L.caste === MOJAGUAR ? params.MOJAGUAR_INFERIORS : LEAD_MAX;
  return (gi.members.get(L.index)?.length ?? 0) <= (max ?? LEAD_MAX);
}
/** FUN_081c4bb0 — можно распустить отряд. */
export function canUngroup(c: PanelCtx, men: readonly Man[]): boolean {
  const gi = groups(c);
  const hasMembers = (m: Man) => (gi.members.get(m.index)?.length ?? 0) > 0;
  if (men.length === 1 && isLeader(men[0]!) && hasMembers(men[0]!)) return true;
  return men.some(m => (isLeader(m) && m.caste !== MOJAGUAR && hasMembers(m)) || (!isLeader(m) && gi.leaderOf.has(m.index) && m.caste !== JAGUAR));
}

const GROUP_BTN = { x: 0xd, y: 0x109, labelY: 7 }; // число: FUN_080cdb10 — cVOTextedButton (0xd, 0x109), подпись cTextBox (0, 7, w, h − 7)
const MSG_GROUP = 6, MSG_UNGROUP = 7; // число: сообщения кнопок GROUP / UNGROUP
/** Этап 69 (замечание 36): горячие клавиши кнопок — поле +0xbc cVOAButton, FUN_080cdb10: `+0xac0 = 0x12` (GROUP, кнопка
 *  +0xa04) и `+0xc44 = 0x20` (UNGROUP, кнопка +0xb88); eKeyCode 0x12 — g, 0x20 — u (ReadME.txt, V. HOTKEYS: g — group,
 *  u — ungroup). Своего case в обработчике клавиш карты (FUN_081e2330) у g/u нет — только кнопки 📖. */
export const KEY_GROUP = 0x12, KEY_UNGROUP = 0x20; // число: eKeyCode g / u (FUN_080cdb10)

function groupButton(c: PanelCtx, men: readonly Man[], params: SumLineParams): Element[] | null {
  const pr = params as unknown as Partial<Record<string, number>>;
  const kind = canFormSquad(c, men, pr) ? 'group' : canUngroup(c, men) ? 'ungroup' : null;
  if (!kind) return null;
  const x = GROUP_AT.x + GROUP_BTN.x, y = GROUP_AT.y + GROUP_BTN.y, key = kind === 'group' ? 'BLDTEXT_gGROUP' : 'BLDTEXT_gUNGROUP';
  return [
    { kind: 'button', id: `men-${kind}`, x, y, img: GUG.img, pressedImg: GUG.pressedImg, msg: kind === 'group' ? MSG_GROUP : MSG_UNGROUP,
      hotkey: kind === 'group' ? KEY_GROUP : KEY_UNGROUP, // этап 69: g / u (cVOAButton +0xbc, FUN_080cdb10)
      help: x2 => x2.res.str(kind === 'group' ? 'HTLE_GT_Groupper' : 'HTLE_GT_Ungroupper'), // этап 24, кусок В2: cVOManPanel::vslot2 0x80c18a0 +0x4d28 / +0x4eac
      command: x2 => ({ type: 'menGroup', tribe: x2.tribe, province: x2.province, men: men.map(m => m.index), group: kind === 'group' }) },
    { kind: 'custom', files: () => [FONT, GUG.img], paint: (f, x2, at) => {
      const im = x2.res.image(GUG.img);
      paintTextBox(f, x2.res.font(FONT), x2.res.str(key), { x: at.x + x, y: at.y + y + GROUP_BTN.labelY, w: im.width, h: im.height - GROUP_BTN.labelY }, 0);
    } },
  ];
}

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Панель группы: GROUP (сообщение 6 → cProvince vtable+0x6c) / UNGROUP (7 → +0x70) — собрать выделенных в отряд /
     *  распустить. Заготовка — исполняет этап 8. */
    menGroup: { tribe: number; province: number; men: number[]; group: boolean };
  }
}
