// Окно построений TeamHandler (этап 32, кусок Б): FUN_08180230 — свой экран 800×600 и цикл до Exit (клавиша t —
// FUN_081e2330 case 0x1f → FUN_081e71e0; кнопка form верхней полосы — cVOProvince::Notify 0xc1). Вид только рисует данные
// окна (TeamView — собирает app/teamhandler.ts) и отвечает «что под точкой»; правил игры не знает.
// Раскладка 📖 (theocracy.real: FUN_08180230, FUN_081852e0, FUN_08187050, классы cVOTHHelpBar 0x81883d0, cVOInfWindow
// 0x8187cb0, cVOInfWindowF 0x81863a0, cVOInfWndClient 0x8186c20, cVOLdrWndClient 0x81847e0, cVOLClub 0x8184210,
// cVOADefButton::Paint 0x82d2c40, cVORadioB 0x82d0530, cVOSlider::vslot1 0x82cef60, cVODragBox::Paint 0x82cf9a0; значок
// человека FUN_08183000; картинки — статический конструктор FUN_0818a880, всё в data/teamh/):
//   корень 800×600 (cMasterVO) — дети не перекрываются:
//   • cVOBitmap ctrlbar.raw (0, 0) PutBitmap_I; на нём Exit cVOAButton (0x292, 2) exitk/exitb, надпись HTLE_THExit
//     small_black, подсказка HTLE_THExitHelp («NULL»); у командира, ведущего строй (vtable+0x98), ещё два радио cVORadioB
//     (кнопки впритык по ширине первой, все в ряд): строи (0x5b, 3) — thbutt1…4 k/b (HTLE_Formation1…4), нажата активная
//     сетка +0x1bc; шаблоны (0x19b, 3) — 6 × cVOADefButton emptyk/emptyb (+0xf0 = шаблон 0…5), подсказка радио
//     HTLE_Defaultformations, нажат шаблон активной сетки (+0xc сетки, < 0 — ни одна);
//   • полоса cVOTHHelpBar (0, 0x23c) msgbar.raw PutBitmap_I; текст +0x78 — PutText small_black в (x + 200, y + 9);
//   • sdpanel.raw (0x281, 0x1e) PutBitmapAMask; в нём cVOLClub (0x18, 0x2b) — lcsqrlk.raw (лидер окна есть) / lcsqrlb.raw,
//     AMask, HTLE_Looklonelymen; окно лидеров FUN_081852e0 (0xf, 0x89, 0x82 × 0x14c) HTLE_Choosealeaderofyours:
//     ползунок cVOSlider (0, 0) slider.raw AMask с бегунком cVODragBox dragbox.raw AMask (0, 0 — список сверху),
//     клиент cVOLdrWndClient (0xf, 0, 0x73 × max(0x14c, n·0x2e)) — Tile lwbgtile.raw, командиры (живые, vtable+0x10) в
//     (0x16, 0x28 + i·0x2e); у лидера окна под значком мигает select.raw (−0x18, −0x30) / select2.raw (−0x16, −0x2d)
//     PutBitmapAdd — по очереди на каждый Paint (DAT_084c9730);
//   • без лидера окна (или он строй не ведёт, FUN_08180090) — окно «одиноких» cVOInfWindow (0, 0x1e) iw.raw,
//     HTLE_Inferiorwindow: рамка (0x53, 0x1c, 0x1e4 × 0x1e4) с клиентом cVOInfWndClient — Tile iwbgtile.raw, люди
//     (одиночки провинции / подчинённые лидера, живые, vtable+0x10) в (0x10 + k·0x1c, 0x24 + ряд·0x30), 0x11 в ряд;
//     ползунок (0x3f, 0x17) islider.raw AMask, бегунок dragbox.raw (0, 0);
//   • с лидером, ведущим строй (FUN_08180160), — сетка cVOInfWindowF (0, 0x1e) iwgrid.raw, HTLE_Replacetheleaderand-
//     theinferiors: человек клетки (i, j) активной сетки — значок в (0x69 + 0x2c·i, 0x3c + 0x2c·j).
// Значок FUN_08183000(gd, человек, вид, точка): верховный жрец (vtable+0x8c) — highpriests.spn кадр по касте +0xb3, иначе
//   people.spn кадр vtable+0xac; PutAnimBitmap_I в точку + сдвиг кадра; полосы — длины (ш − 2)·HP / CAP_HP, (ш − 2)·опыт /
//   MAX_XP, цвет HLine: зелёный 0x8000, второй 0xff0000 (байты cColor: R — младший, cGD_LFB16::HLine — синий);
//   вид 0 (сетка, «одинокие»): energy2.raw (−7, +3), HP (−6, +4…+5), опыт (−6, +8…+9);
//   вид 1 (командир): energy2.raw (+0xf, −7), HP (+0x10, −6…−5), опыт (+0x10, −2…−1);
//   вид 2 (командир — герой/наместник/Кортес: vtable+0xb0 ∈ {2, 7, 8}, FUN_080993d0): energy1.raw (+0xf, −4), HP (+0x10,
//   −3…−2) по ширине energy1, имя vtable+0xb8 — PutText small_black (+0xe, −0x12).
// Шаблон на кнопке cVOADefButton: клетка 11 × 11 — HLineAlfa 2 пикс. в 2 строки (+1, +1 у нажатой), цвет (v·0xcd /
//   max + 0x32) в R (v > 0), 0xff00 (v < 0, командир), 0 (пусто); подчинённых больше max шаблона (FUN_081a6240) — крест
//   data/8/iksz.raw PutBitmapAlfa в (+2, +2) (нажатая — (+3, +3)).

import type { Man } from '../../../core/index.ts';
import { blendAlfa, blit, fill, intersect, rgb565, type Frame, type Rect } from '../../frame.ts';
import { putText } from '../../text.ts';
import { INFO_HIGHPRIEST_FRAME, MAN_CLASSES } from '../province/tables.gen.ts';
import { MAN_CAPS, manClass } from '../province/man.ts';
import { SMALL_BLACK } from '../realm/common.ts';
import type { ButtonElement, Element, Panel, PanelCtx } from '../panel.ts';

const D = 'data/teamh/';
export const TH_FILES = {
  ctrlbar: `${D}ctrlbar.raw`, exit: `${D}exitk.raw`, exitDown: `${D}exitb.raw`, empty: `${D}emptyk.raw`, emptyDown: `${D}emptyb.raw`,
  msgbar: `${D}msgbar.raw`, sdpanel: `${D}sdpanel.raw`, clubOn: `${D}lcsqrlk.raw`, clubOff: `${D}lcsqrlb.raw`, ldrTile: `${D}lwbgtile.raw`,
  slider: `${D}slider.raw`, dragbox: `${D}dragbox.raw`, grid: `${D}iwgrid.raw`, iw: `${D}iw.raw`, iwTile: `${D}iwbgtile.raw`,
  islider: `${D}islider.raw`, people: `${D}people.spn`, high: `${D}highpriests.spn`, energy1: `${D}energy1.raw`, energy2: `${D}energy2.raw`,
  select: `${D}select.raw`, select2: `${D}select2.raw`, cross: 'data/8/iksz.raw',
} as const;
/** Кнопки строев: thbutt1…4 k (отпущена) / b (нажата) — DAT_08646620/80 … DAT_086463e0/440. */
export const TH_FORM_IMGS = [1, 2, 3, 4].map(k => [`${D}thbutt${k}k.raw`, `${D}thbutt${k}b.raw`] as const); // число: thbutt1…4
export const TH_FONT = SMALL_BLACK; // DAT_085bfb60

export const TH_EXIT = { x: 0x292, y: 2 }; // число: cVOAButton (0x292, 2)
export const TH_FORMS = { x: 0x5b, y: 3, n: 4 }; // число: cVORadioB (0x5b, 3), 4 кнопки
export const TH_TPLS = { x: 0x19b, y: 3, n: 6 }; // число: cVORadioB (0x19b, 3), 6 cVOADefButton
export const TH_BAR = { x: 0, y: 0x23c, tx: 200, ty: 9 }; // число: (0, 0x23c); PutText (x + 200, y + 9)
export const TH_SIDE = { x: 0x281, y: 0x1e }; // число: sdpanel (0x281, 0x1e)
export const TH_CLUB = { x: 0x18, y: 0x2b }; // число: cVOLClub (0x18, 0x2b) в sdpanel
export const TH_LDR = { x: 0xf, y: 0x89, w: 0x82, h: 0x14c, cx: 0xf, cw: 0x73, ix: 0x16, iy: 0x28, dy: 0x2e }; // число: FUN_081852e0 (0xf, 0x89, 0x82, 0x14c); клиент (0xf, 0, 0x73); значки (0x16, 0x28), шаг 0x2e
export const TH_INF = { x: 0, y: 0x1e, fx: 0x53, fy: 0x1c, fw: 0x1e4, fh: 0x1e4, sx: 0x3f, sy: 0x17, ix: 0x10, iy: 0x24, dx: 0x1c, dy: 0x30, row: 0x11 }; // число: FUN_08187050 (0, 0x1e), рамка (0x53, 0x1c, 0x1e4²), ползунок (0x3f, 0x17), cVOInfWndClient::vslot1 (0x10, 0x24, 0x1c, 0x30, 0x11)
export const TH_GRID = { x: 0, y: 0x1e, cx: 0x53, cy: 0x1c, cell: 0x2c, ix: 0x69, iy: 0x3c, n: 11 }; // число: cVOInfWindowF (0, 0x1e); клетки (0x53, 0x1c) по 0x2c; значок (0x69, 0x3c); 11 × 11
const SEL = [{ dx: -0x18, dy: -0x30 }, { dx: -0x16, dy: -0x2d }] as const; // число: select.raw (−0x18, −0x30), select2.raw (−0x16, −0x2d)
const MODE2_KINDS = [2, 7, 8]; // число: FUN_080993d0 — vtable+0xb0 ∈ {2, 7, 8}
/** vtable+0xb0 (vslot42) по касте 📖 (возвраты cMan_*::vslot42; жрецы — поле, у командиров не бывает): нужен лишь FUN_080993d0. */
const KIND42: Readonly<Record<number, number>> = { 7: 2, 13: 8, 27: 7, 33: 8, 34: 8, 35: 8 }; // число: Governor 2, Cortes 8, ChPriest 7, герои 8
const GREEN = 0x8000, SECOND = 0xff0000; // число: цвета HLine FUN_08183000 (cColor)
const DEF_CELL = 2, DEF_BASE = 0x32, DEF_SPAN = 0xcd, DEF_LEADER = 0xff00, CROSS = 2; // число: cVOADefButton::Paint — 2 пикс., + 0x32, · 0xcd, командир 0xff00, крест (+2, +2)

/** Данные окна (собирает приложение из состояния партии и окна). */
export interface TeamView {
  /** Командиры племени (живые, vtable+0x10) по порядку списка. */
  leaders: readonly Man[];
  /** Лидер окна (DAT_0864684e) или null. */
  leader: Man | null;
  /** Лидер ведёт строй (vtable+0x98): показаны сетка и радио, иначе — «одинокие». */
  leads: boolean;
  /** «Одинокие» (окно cVOInfWindow): одиночки провинции или подчинённые лидера (живые, vtable+0x10). */
  lonely: readonly Man[];
  /** Активная сетка лидера (11 × 11, клетка (x, y) = [x + 11·y]) — человек или null. */
  grid: readonly (Man | null)[];
  /** +0x1bc активная сетка 0…3. */
  gridNo: number;
  /** Шаблон активной сетки (+0xc сетки, s16): < 0 — «свой», кнопки шаблонов отпущены. */
  template: number;
  /** Подчинённых у лидера (для креста FUN_081a6240). */
  inferiors: number;
  /** Шаблоны строя 0…5 (11 × 11, [x·11 + y]) — данные боя, их даёт приложение. */
  templates: readonly (readonly number[])[];
  /** Фаза мигания выделения лидера (DAT_084c9730 после Paint): true — select.raw. */
  blink: boolean;
  /** Строка полосы (GetHelpText фокуса; «NULL» — нет). */
  help: string | null;
  /** Прокрутка клиентов (пикс.; бегунки) — окно лидеров и «одиноких». */
  ldrScroll: number;
  lonelyScroll: number;
  /** y бегунков cVODragBox в ползунках (+0x2c; этап 40) — окно лидеров и «одиноких»; нет — 0 (вверху). */
  ldrThumb?: number;
  lonelyThumb?: number;
}

// ---------------------------------------------------------------- значок человека FUN_08183000

/** Вид значка: 0 — сетка и «одинокие», 1 — командир, 2 — командир-герой (FUN_080993d0). */
export type IconMode = 0 | 1 | 2; // число: виды значка FUN_08183000 (третий аргумент)
export const leaderIconMode = (m: Man): IconMode => (MODE2_KINDS.includes(KIND42[m.caste] ?? -1) ? 2 : 1); // число: вид 2 / 1

function hline(f: Frame, x: number, y: number, len: number, color: number, clip: Rect): void {
  if (len <= 0) return;
  // cColor: младший байт — R, средний — G, старший — B (cGD_LFB16::HLine)
  fill(f, rgb565(color & 0xff, (color >> 8) & 0xff, (color >> 16) & 0xff), intersect({ x, y, w: len, h: 1 }, clip)); // число: байты cColor
}

/** Кадр значка человека: [спрайт, кадр] (vtable+0x8c — верховный жрец; кадр people.spn — vtable+0xac). */
export function manIconFrame(m: Man): [string, number] {
  if (m.isHighPriest) return [TH_FILES.high, INFO_HIGHPRIEST_FRAME[m.casteField] ?? 0];
  const fr = MAN_CLASSES[m.caste]?.infoFrame;
  return [TH_FILES.people, typeof fr === 'number' ? fr : (fr?.[0] ?? 0)];
}

/** FUN_08183000: значок человека `m` в точке `p` (вид `mode`), отсечение `clip`. */
export function paintManIcon(f: Frame, c: PanelCtx, m: Man, mode: IconMode, p: { x: number; y: number }, clip: Rect): void {
  const [spr, k] = manIconFrame(m);
  const s = c.res.sprite(spr), fr = s.sprite.frames[k];
  if (fr) blit(f, fr, p.x + fr.x, p.y + fr.y, s.pal[0]!, 'key', clip);
  const e1 = c.res.image(TH_FILES.energy1), e2 = c.res.image(TH_FILES.energy2);
  const hp = Math.max(0, m.cur[0] ?? 0), xp = Math.max(0, m.xp);
  const hp1 = Math.trunc(((e1.width - 2) * hp) / MAN_CAPS.hp), hp2 = Math.trunc(((e2.width - 2) * hp) / MAN_CAPS.hp); // число: ширина − 2
  const xp2 = Math.trunc(((e2.width - 2) * xp) / MAN_CAPS.xp); // число: ширина − 2
  if (mode === 0) {
    blit(f, e2, p.x - 7, p.y + 3, e2.pal, 'copy', clip); // число: (−7, +3)
    for (const dy of [4, 5]) hline(f, p.x - 6, p.y + dy, hp2, GREEN, clip); // число: (−6, +4 / +5)
    for (const dy of [8, 9]) hline(f, p.x - 6, p.y + dy, xp2, SECOND, clip); // число: (−6, +8 / +9)
  } else if (mode === 1) {
    blit(f, e2, p.x + 0xf, p.y - 7, e2.pal, 'copy', clip); // число: (+0xf, −7)
    for (const dy of [-6, -5]) hline(f, p.x + 0x10, p.y + dy, hp2, GREEN, clip); // число: (+0x10, −6 / −5)
    for (const dy of [-2, -1]) hline(f, p.x + 0x10, p.y + dy, xp2, SECOND, clip); // число: (+0x10, −2 / −1)
  } else {
    blit(f, e1, p.x + 0xf, p.y - 4, e1.pal, 'copy', clip); // число: (+0xf, −4)
    for (const dy of [-3, -2]) hline(f, p.x + 0x10, p.y + dy, hp1, GREEN, clip); // число: (+0x10, −3 / −2)
    const key = manClass(m).name;
    if (key) putText(f, c.res.font(TH_FONT), c.res.str(key), p.x + 0xe, p.y - 0x12, clip); // число: (+0xe, −0x12)
  }
}

// ---------------------------------------------------------------- кнопка шаблона cVOADefButton

function paintDefButton(f: Frame, c: PanelCtx, v: TeamView, k: number, at: { x: number; y: number }, pressed: boolean, clip: Rect): void {
  const t = v.templates[k];
  if (!t) return;
  const max = t.reduce((a, b) => Math.max(a, b), 0); // FUN_081a6150 — +0 объекта шаблона (наибольший номер места) ❓
  if (max <= 0) return;
  const off = pressed ? 1 : 0;
  const n = TH_GRID.n;
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const val = t[x * n + y] ?? 0;
    const color = val === 0 ? 0 : val < 0 ? DEF_LEADER : (Math.trunc((val * DEF_SPAN) / max) + DEF_BASE) & 0xff; // число: байт (char)
    const rgb = rgb565(color & 0xff, (color >> 8) & 0xff, (color >> 16) & 0xff); // число: байты cColor
    for (const dy of [0, 1]) { // две строки по 2 пикс. (HLineAlfa)
      const r = intersect({ x: at.x + x * DEF_CELL + off, y: at.y + y * DEF_CELL + dy + off, w: DEF_CELL, h: 1 }, clip);
      for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
        const i = yy * f.width + xx;
        f.px[i] = blendAlfa(f.px[i]!, rgb);
      }
    }
  }
  if (v.inferiors > max) {
    const x = c.res.image(TH_FILES.cross);
    blit(f, x, at.x + CROSS + off, at.y + CROSS + off, x.pal, 'alfa', clip);
  }
}

// ---------------------------------------------------------------- окно

/** Бегунок cVODragBox в ползунке (FUN_08185e20 / FUN_08187fa0, конец; cVODragBox::Bound libmvos 0x97ce0): границы — весь
 *  ползунок (0, 0, ширина, высота); x := max(x, 0), не дальше края — шире ползунка (dragbox 13 у slider 12) — x = ширина
 *  ползунка − ширина бегунка (−1) ✅ кадры; y — так же в [0, высота ползунка − высота бегунка] (этап 40); отсечение — ползунок. */
function knob(sl: Rect, db: { width: number; height: number }, y = 0): { x: number; y: number } {
  return { x: sl.x + Math.min(0, sl.w - db.width), y: sl.y + teamThumbBound(y, sl.h - db.height) };
}
/** cVODragBox::Bound по y: [0, span] (span < 0 — бегунок выше ползунка: y = span, как x). */
export const teamThumbBound = (y: number, span: number): number => Math.min(Math.max(y, 0), span);

const SCALE = 0xffff; // число: cVODragBox::GetYY / cVOSlider::Notify — 0xffff
/** Прокрутка ползунка окна (этап 40): cVODragBox::GetYY (libmvos 0x97e30): YY = (y − 0)·0xffff / (H − h) & 0xffff (H = h — 0);
 *  cVOSlider::Notify 0x82cea60 (вертикальный, +0x8c = 1; страница +0x88 = 1, min 0): значение = YY·(max − 0)/0xffff —
 *  пикселей; родитель (cVOLdrWindow::Notify 0x8185d50 / cVOInfWindow::Notify 0x8187ed0) ставит клиент в y = −значение.
 *  Бегунок за значением не ходит (+0x90 = 0) и размера не меняет (+0x8f = 0) — конструкторы окон (cProvince.c). */
export function teamSlideValue(thumb: number, span: number, max: number): number {
  const yy = span <= 0 ? 0 : Math.trunc((thumb * SCALE) / span) & SCALE;
  return Math.trunc((yy * max) / SCALE);
}
/** Диапазон ползунка (+0x80): лидеры — max(n·0x2e − 0x14c, 0) (FUN_08185e20); «одинокие» — max(ряды·0x30 − 0x1e4, 0),
 *  ряды = (n + 0x10) / 0x11 (FUN_08187fa0). */
export function teamScrollMax(v: TeamView, which: 'ldr' | 'lonely'): number {
  if (which === 'ldr') return Math.max(v.leaders.length * TH_LDR.dy - TH_LDR.h, 0);
  return Math.max(Math.trunc((v.lonely.length + 0x10) / TH_INF.row) * TH_INF.dy - TH_INF.fh, 0); // число: FUN_08187fa0 — (n + 0x10) / 0x11
}
/** Бегунок под точкой (cVODragBox::Process: нажатие в IsInFocus — видимая часть, отсечённая ползунком): какой и точка
 *  взятия по y (+0x8e, GetRelPointerPos); span — ход бегунка (H − h). */
export function teamThumbAt(c: PanelCtx, v: TeamView, x: number, y: number): { which: 'ldr' | 'lonely'; grab: number; span: number } | null {
  const R = teamRects(c, v), db = dims(c, TH_FILES.dragbox);
  const sliders: ['ldr' | 'lonely', Rect, number][] = [['ldr', R.ldrSlider, v.ldrThumb ?? 0]];
  if (!(v.leader && v.leads)) sliders.push(['lonely', R.lonelySlider, v.lonelyThumb ?? 0]);
  for (const [which, sl, t] of sliders) {
    const k = knob(sl, { width: db.w, height: db.h }, t);
    const r = intersect({ x: k.x, y: k.y, w: db.w, h: db.h }, sl);
    if (r.w > 0 && r.h > 0 && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return { which, grab: y - k.y, span: sl.h - db.h };
  }
  return null;
}

const img = (c: PanelCtx, p: string) => c.res.image(p);
const tile = (f: Frame, c: PanelCtx, p: string, r: Rect, clip: Rect) => {
  const i = img(c, p), cl = intersect(r, clip);
  for (let y = r.y; y < r.y + r.h; y += i.height) for (let x = r.x; x < r.x + r.w; x += i.width) blit(f, i, x, y, i.pal, 'copy', cl);
};

/** Прямоугольники объектов окна (экран) — для ввода и подсказок. */
export function teamRects(c: PanelCtx, v: TeamView) {
  const side = { x: TH_SIDE.x, y: TH_SIDE.y, ...dims(c, TH_FILES.sdpanel) };
  const ldr = { x: side.x + TH_LDR.x, y: side.y + TH_LDR.y, w: TH_LDR.w, h: TH_LDR.h };
  const ldrClient = { x: ldr.x + TH_LDR.cx, y: ldr.y - v.ldrScroll, w: TH_LDR.cw, h: Math.max(TH_LDR.h, v.leaders.length * TH_LDR.dy) };
  const inf = { x: TH_INF.x, y: TH_INF.y, ...dims(c, v.leads ? TH_FILES.grid : TH_FILES.iw) };
  const frame = { x: inf.x + TH_INF.fx, y: inf.y + TH_INF.fy, w: TH_INF.fw, h: TH_INF.fh };
  const rows = Math.trunc((v.lonely.length + 0x10) / TH_INF.row); // число: FUN_08187fa0 — (n + 0x10) / 0x11
  const lonelyClient = { x: frame.x, y: frame.y - v.lonelyScroll, w: TH_INF.fw, h: Math.max(TH_INF.fh, rows * TH_INF.dy) };
  const fw = dims(c, TH_FILES.empty).w, ff = dims(c, TH_FORM_IMGS[0]![0]).w;
  return {
    ctrlbar: { x: 0, y: 0, ...dims(c, TH_FILES.ctrlbar) },
    exit: { x: TH_EXIT.x, y: TH_EXIT.y, ...dims(c, TH_FILES.exit) },
    forms: Array.from({ length: TH_FORMS.n }, (_, i) => ({ x: TH_FORMS.x + i * ff, y: TH_FORMS.y, ...dims(c, TH_FORM_IMGS[i]![0]) })),
    tpls: Array.from({ length: TH_TPLS.n }, (_, i) => ({ x: TH_TPLS.x + i * fw, y: TH_TPLS.y, ...dims(c, TH_FILES.empty) })),
    bar: { x: TH_BAR.x, y: TH_BAR.y, ...dims(c, TH_FILES.msgbar) },
    side, club: { x: side.x + TH_CLUB.x, y: side.y + TH_CLUB.y, ...dims(c, TH_FILES.clubOff) },
    ldr, ldrClient, ldrSlider: { x: ldr.x, y: ldr.y, ...dims(c, TH_FILES.slider) },
    inf, frame, lonelyClient, lonelySlider: { x: inf.x + TH_INF.sx, y: inf.y + TH_INF.sy, ...dims(c, TH_FILES.islider) },
    cells: { x: inf.x + TH_GRID.cx, y: inf.y + TH_GRID.cy, w: TH_GRID.n * TH_GRID.cell, h: TH_GRID.n * TH_GRID.cell },
  };
}
function dims(c: PanelCtx, p: string): { w: number; h: number } {
  if (!c.res.has(p)) return { w: 0, h: 0 };
  const i = c.res.image(p);
  return { w: i.width, h: i.height };
}

/** Точка значка командира i в клиенте окна лидеров (экран). */
export function leaderPoint(c: PanelCtx, v: TeamView, i: number): { x: number; y: number } {
  const r = teamRects(c, v).ldrClient;
  return { x: r.x + TH_LDR.ix, y: r.y + TH_LDR.iy + i * TH_LDR.dy };
}

/** Кнопки окна (id для ввода оболочки): Exit всегда; строи и шаблоны — у лидера, ведущего строй. */
export function teamButtons(c: PanelCtx, v: TeamView): ButtonElement[] {
  const R = teamRects(c, v);
  const out: ButtonElement[] = [{ kind: 'button', id: 'th-exit', x: R.exit.x, y: R.exit.y, img: TH_FILES.exit, pressedImg: TH_FILES.exitDown,
    label: { font: TH_FONT, text: x => x.res.str('HTLE_THExit') }, help: () => 'HTLE_THExitHelp' }];
  if (!v.leader || !v.leads) return out;
  R.forms.forEach((r, i) => out.push({ kind: 'button', id: `th-form${i}`, x: r.x, y: r.y, img: TH_FORM_IMGS[i]![0], pressedImg: TH_FORM_IMGS[i]![1],
    toggle: true, help: () => `HTLE_Formation${i + 1}` }));
  R.tpls.forEach((r, i) => out.push({ kind: 'button', id: `th-tpl${i}`, x: r.x, y: r.y, img: TH_FILES.empty, pressedImg: TH_FILES.emptyDown, toggle: true }));
  return out;
}

/** Нажатые кнопки-радио: активная сетка и шаблон активной сетки (Press в цикле FUN_08180230). */
export function teamPressed(v: TeamView): string[] {
  if (!v.leader || !v.leads) return [];
  const out = [`th-form${v.gridNo}`];
  if (v.template >= 0 && v.template < TH_TPLS.n) out.push(`th-tpl${v.template}`);
  return out;
}

/** Окно построений как панель (весь экран). PanelCtx.ui: focus/down — кнопка под курсором / под нажатой мышью;
 *  pressed — teamPressed(v). */
export function teamPanel(v: TeamView): Panel {
  return {
    id: 'teamhandler', rect: { x: 0, y: 0, w: 800, h: 600 }, source: 'FUN_08180230 (TeamHandler formation window)', // число: экран 800×600
    elements: c => {
      const R = teamRects(c, v), screen: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
      const els: Element[] = [{ kind: 'image', x: 0, y: 0, img: TH_FILES.ctrlbar, mode: 'copy' }];
      for (const b of teamButtons(c, v)) els.push(b);
      if (v.leader && v.leads) R.tpls.forEach((r, i) => els.push({ kind: 'custom', files: () => [TH_FILES.cross], paint: f =>
        paintDefButton(f, c, v, i, r, c.ui.down === `th-tpl${i}` || c.ui.pressed.includes(`th-tpl${i}`), r) }));
      els.push({ kind: 'image', x: R.bar.x, y: R.bar.y, img: TH_FILES.msgbar, mode: 'copy' });
      els.push({ kind: 'custom', files: () => [TH_FONT], paint: f => {
        if (v.help) putText(f, c.res.font(TH_FONT), v.help, R.bar.x + TH_BAR.tx, R.bar.y + TH_BAR.ty, R.bar);
      } });
      els.push({ kind: 'image', x: R.side.x, y: R.side.y, img: TH_FILES.sdpanel, mode: 'key' });
      els.push({ kind: 'image', x: R.club.x, y: R.club.y, img: v.leader ? TH_FILES.clubOn : TH_FILES.clubOff, mode: 'key' });
      els.push({ kind: 'custom', files: () => [TH_FILES.ldrTile, TH_FILES.slider, TH_FILES.dragbox, TH_FILES.select, TH_FILES.select2, TH_FILES.people, TH_FILES.high, TH_FILES.energy1, TH_FILES.energy2, TH_FONT], paint: f => {
        const clip = intersect(R.ldrClient, R.ldr);
        tile(f, c, TH_FILES.ldrTile, R.ldrClient, clip);
        v.leaders.forEach((m, i) => {
          const p = leaderPoint(c, v, i);
          if (m === v.leader) {
            const s = SEL[v.blink ? 0 : 1]!, im = img(c, v.blink ? TH_FILES.select : TH_FILES.select2);
            blit(f, im, p.x + s.dx, p.y + s.dy, im.pal, 'add', clip);
          }
          paintManIcon(f, c, m, leaderIconMode(m), p, clip);
        });
        const sl = img(c, TH_FILES.slider), db = img(c, TH_FILES.dragbox);
        blit(f, sl, R.ldrSlider.x, R.ldrSlider.y, sl.pal, 'key', screen);
        const k = knob(R.ldrSlider, db, v.ldrThumb);
        blit(f, db, k.x, k.y, db.pal, 'key', R.ldrSlider);
      } });
      if (v.leader && v.leads) {
        els.push({ kind: 'image', x: R.inf.x, y: R.inf.y, img: TH_FILES.grid, mode: 'copy' });
        els.push({ kind: 'custom', paint: f => {
          for (let i = 0; i < TH_GRID.n; i++) for (let j = 0; j < TH_GRID.n; j++) {
            const m = v.grid[i + j * TH_GRID.n];
            if (m) paintManIcon(f, c, m, 0, { x: R.inf.x + TH_GRID.ix + i * TH_GRID.cell, y: R.inf.y + TH_GRID.iy + j * TH_GRID.cell }, R.inf);
          }
        } });
      } else {
        els.push({ kind: 'image', x: R.inf.x, y: R.inf.y, img: TH_FILES.iw, mode: 'copy' });
        els.push({ kind: 'custom', files: () => [TH_FILES.iwTile, TH_FILES.islider], paint: f => {
          const clip = intersect(R.lonelyClient, R.frame);
          tile(f, c, TH_FILES.iwTile, R.lonelyClient, clip);
          v.lonely.forEach((m, k) => {
            const p = { x: R.lonelyClient.x + TH_INF.ix + (k % TH_INF.row) * TH_INF.dx, y: R.lonelyClient.y + TH_INF.iy + Math.trunc(k / TH_INF.row) * TH_INF.dy };
            paintManIcon(f, c, m, 0, p, clip);
          });
          const sl = img(c, TH_FILES.islider), db = img(c, TH_FILES.dragbox);
          blit(f, sl, R.lonelySlider.x, R.lonelySlider.y, sl.pal, 'key', screen);
          const k = knob(R.lonelySlider, db, v.lonelyThumb);
          blit(f, db, k.x, k.y, db.pal, 'key', R.lonelySlider);
        } });
      }
      return els;
    },
  };
}

// ---------------------------------------------------------------- подсказки (GetHelpText фокуса)

/** Объект окна под точкой экрана: самый глубокий; строка +0x50 своя или родителя (cVObject::GetHelpText). */
export interface TeamNode { id: string; rect: Rect; key: string | null; kids?: TeamNode[] }

export function teamTree(c: PanelCtx, v: TeamView): TeamNode {
  const R = teamRects(c, v), lead = !!v.leader && v.leads;
  const ctrl: TeamNode = { id: 'ctrlbar', rect: R.ctrlbar, key: null, kids: [{ id: 'th-exit', rect: R.exit, key: 'HTLE_THExitHelp' }] };
  if (lead) {
    ctrl.kids!.push({ id: 'forms', rect: span(R.forms), key: null, kids: R.forms.map((r, i) => ({ id: `th-form${i}`, rect: r, key: `HTLE_Formation${i + 1}` })) });
    ctrl.kids!.push({ id: 'tpls', rect: span(R.tpls), key: 'HTLE_Defaultformations', kids: R.tpls.map((r, i) => ({ id: `th-tpl${i}`, rect: r, key: null })) });
  }
  const side: TeamNode = { id: 'side', rect: R.side, key: null, kids: [
    { id: 'club', rect: R.club, key: 'HTLE_Looklonelymen' },
    { id: 'ldr', rect: R.ldr, key: 'HTLE_Choosealeaderofyours', kids: [{ id: 'ldr-client', rect: R.ldrClient, key: null }, { id: 'ldr-slider', rect: R.ldrSlider, key: null }] },
  ] };
  const inf: TeamNode = lead ? { id: 'grid', rect: R.inf, key: 'HTLE_Replacetheleaderandtheinferiors' }
    : { id: 'lonely', rect: R.inf, key: 'HTLE_Inferiorwindow', kids: [{ id: 'frame', rect: R.frame, key: null, kids: [{ id: 'lonely-client', rect: R.lonelyClient, key: null }] },
      { id: 'lonely-slider', rect: R.lonelySlider, key: null }] };
  return { id: 'root', rect: { x: 0, y: 0, w: 800, h: 600 }, key: null, kids: [ctrl, { id: 'bar', rect: R.bar, key: null }, side, inf] }; // число: экран
}
const span = (rs: Rect[]): Rect => rs.length ? { x: rs[0]!.x, y: rs[0]!.y, w: rs.reduce((a, r) => a + r.w, 0), h: rs[0]!.h } : { x: 0, y: 0, w: 0, h: 0 };
const inR = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** Путь фокуса (абсолютные прямоугольники; ребёнок отсечён родителем). */
export function teamFocusPath(t: TeamNode, x: number, y: number): TeamNode[] {
  const out: TeamNode[] = [];
  let n: TeamNode | undefined = inR(t.rect, x, y) ? t : undefined, clip = t.rect;
  while (n) {
    out.push(n);
    let next: TeamNode | undefined;
    for (const k of n.kids ?? []) { const r = intersect(k.rect, clip); if (inR(r, x, y)) { next = k; clip = r; break; } }
    n = next;
  }
  return out;
}

/** Ключ строки полосы под точкой (null — нет строки). */
export function teamHelpKeyAt(c: PanelCtx, v: TeamView, x: number, y: number): string | null {
  const p = teamFocusPath(teamTree(c, v), x, y);
  for (let i = p.length - 1; i >= 0; i--) if (p[i]!.key) return p[i]!.key;
  return null;
}

/** Файлы окна (предзагрузка). */
export function teamFiles(): string[] {
  return [...Object.values(TH_FILES), ...TH_FORM_IMGS.flat(), TH_FONT];
}

/** Указатель-человек cSprMan (DAT_08645c40): кадр people.spn человека (vtable+0xac), у верховного жреца — highpriests.spn
 *  (_DAT_08645ca0 = 100 + номер кадра); кадр — в точку курсора со своим сдвигом, как значок (cSprMan не разобран ❓). */
export function paintManPointer(f: Frame, c: PanelCtx, m: Man, x: number, y: number): void {
  const [spr, k] = manIconFrame(m);
  const s = c.res.sprite(spr), fr = s.sprite.frames[k];
  if (fr) blit(f, fr, x + fr.x, y + fr.y, s.pal[0]!, 'key');
}
