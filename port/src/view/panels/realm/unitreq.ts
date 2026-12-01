// Список отрядов в точке — cUnitReq (этап 16, кусок Б). Чистый код.
//
// Открывается: левый клик по карте Realm (режим 0 или 3), под которым НЕСКОЛЬКО своих отрядов (FUN_081a8f60: попадание по
// каждому отряду игрока; больше одного — снять выделение и FUN_081aa540(точка, найденные, DAT_085becd8)).
// FUN_081aa540: фон data/realm/lenyilo/le3.raw (cVOBitmap, AMask), MoveToCenter; ребёнок — вертикальный cVOSlider
// (0xf6, 0x17, 0xb, 0x83), фактура le3a.raw, бегунок cVODragBox (2, 2, w − 4, h − 4) slitext.raw, видно 5 строк (+0x88 = 5),
// диапазон 0 … n − 1 (FUN_082cf1b0). Время: запирает построитель (FUN_081f93f0), отпирает ~cUnitReq 0x82d92b0.
// Paint 0x82d9710: фон, затем строки k = 0…4 (отряд прокрутка + k < n): отряд FUN_0812d370 в (0x19, 0x14 + 0x1b·k) —
// кадр спрайта отряда (nepeseg.spn, палитра племени) со смещением кадра, у своего — значки по кастам людей (+0xcc…+0xd0:
// nepesegp/h/l/s/t, FUN_0812bfd0 / FUN_0812bf60) в той же точке; текст «Caravan» (FUN_0812db00) в (0x30, 0x1a + 0x1b·k).
// Process 0x82d9480: нажатие (кнопка ≠ 1, 3, 5) в окне, x ∈ (0x13, 0xe5), y ∈ (0x14, 0xfb): строка = прокрутка + (y − 0x15)/0x1b;
// левая — переключить выделение отряда и закрыть окно; другая (правая) — Transportation Panel отряда (FUN_08196c70(…, 0)).
// Клавиша Escape (событие 8, код 1) — закрыть. ~cUnitReq: выделение отрядов списка = их флагам +0x4d.

import type { GameState, Man, RealmUnit } from '../../../core/index.ts';
import { blit, intersect, type Frame, type Rect } from '../../frame.ts';
import { putText } from '../../text.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { centered, SMALL_BLACK } from './common.ts';
import { frameAlpha } from './trade.ts';

export const UNITREQ_BG = 'data/realm/lenyilo/le3.raw'; // DAT_085bf7a0
const TRACK = 'data/realm/lenyilo/le3a.raw'; // DAT_085be9a0
const KNOB = 'data/realm/umenu/slitext.raw'; // DAT_085bea00
export const UNITREQ_SPRITE = 'data/realm/caravanbabu/nepeseg.spn'; // DAT_085bd3a0 (FUN_0812e010)
/** Значки отряда по кастам (+0xcc…+0xd0; FUN_0812e010: DAT_085bd200 + 0x4c·i). */
export const UNIT_FLAGS = ['p', 'h', 'l', 's', 't'].map(k => `data/realm/caravanbabu/nepeseg${k}.raw`);
export const UNITREQ_SIZE = { w: 290, h: 179 }; // число: размер le3.raw
export const UNITREQ_AT = centered(UNITREQ_SIZE.w, UNITREQ_SIZE.h);
const SLIDER = { x: 0xf6, y: 0x17, w: 0xb, h: 0x83 }; // число: FUN_081aa540 (local_54…local_48)
const KNOB_IN = 2; // число: cVODragBox (2, 2, w − 4, h − 4); рамка +0x84 = 2
const BEVEL = 0x40; // число: +0x104…+0x106 и cVODragBox +0x86…+0x88 = 0x40
export const UNITREQ_ROWS = 5; // число: строк в окне (+0x88 = 5; цикл Paint uVar8 < 5)
const ROW = { x: 0x19, y: 0x14, step: 0x1b, textX: 0x30, textY: 0x1a }; // число: Paint 0x82d9710
/** Область строк (Process 0x82d9480): x ∈ (0x13, 0xe5), y ∈ (0x14, 0xfb); строка — (y − 0x15) / 0x1b. */
const HIT = { x0: 0x13, y0: 0x14, x1: 0xe5, y1: 0xfb, top: 0x15 }; // число: Process 0x82d9480
const CARAVAN = 'Caravan'; // литерал FUN_0812db00

/** Каста (+0xb3) → значок (FUN_0812bf60): 0 p — жрецы; 1 h — воины; 2 l — ламы; 3 s — рабочие; 4 t — торговец. */
const FLAG_OF: Readonly<Record<number, number>> = {
  0: 0, 0x15: 0, 0x16: 0, 0x17: 0, 0x18: 0, // число: касты FUN_0812bf60 (case 0, 0x15…0x18)
  1: 1, 2: 1, 6: 1, 10: 1, 0x1a: 1, 0x21: 1, 0x22: 1, 0x23: 1, 0x28: 1, // число: то же (case 1, 2, 6, 10, 0x1a, 0x21…0x23, 0x28)
  0x1c: 2, // число: то же (case 0x1c — лама)
  7: 3, 8: 3, 0xe: 3, 0x13: 3, 0x14: 3, 0x19: 3, // число: то же (case 7, 8, 0xe, 0x13, 0x14, 0x19)
  0x20: 4, // число: то же (case 0x20 — торговец)
};
const DEAD = [2, 10]; // число: +0x11c = 2 и 10 — не считаются (FUN_0812bfd0)
const F_TRIBE = 4; // число: поле записи cRealmUnit +0x20 (племя)

/** Значки отряда (FUN_0812bfd0): живые люди отряда (HP > 0, +0x11c ∉ {2, 10}): вожаки, их подчинённые (если вожак жив), одиночки. */
export function unitFlags(u: RealmUnit): boolean[] {
  const on = new Array<boolean>(UNIT_FLAGS.length).fill(false);
  const alive = (m: Man) => m.cur[0] > 0 && !DEAD.includes(m.doing);
  const mark = (m: Man) => { const k = FLAG_OF[m.casteField]; if (k !== undefined) on[k] = true; };
  for (const g of u.men.groups) if (alive(g.leader)) { mark(g.leader); for (const m of g.members) if (alive(m)) mark(m); }
  for (const m of u.men.singles) if (alive(m)) mark(m);
  return on;
}

export interface UnitReqUi {
  /** Отряды в точке (индексы realm.realmUnits) — в порядке обхода коллекции. */
  units: number[];
  /** Прокрутка (+0x130, сообщение ползунка). */
  scroll: number;
  /** y бегунка cVODragBox в ползунке (+0x2c; от 2 — границы (2, 2, w − 4, h − 4)); нет — по прокрутке (этап 40). */
  thumb?: number;
  /** Бегунок взят: точка взятия по y (+0x8e, GetRelPointerPos); null / нет — не взят (этап 40). */
  drag?: number | null;
}

/** Строка под точкой экрана (null — мимо строк). */
export function unitReqRowAt(u: UnitReqUi, x: number, y: number): number | null {
  const rx = x - UNITREQ_AT.x, ry = y - UNITREQ_AT.y;
  if (rx < 0 || ry < 0 || rx >= UNITREQ_SIZE.w || ry >= UNITREQ_SIZE.h) return null;
  if (!(rx > HIT.x0 && ry > HIT.y0 && rx < HIT.x1 && ry < HIT.y1)) return null;
  const k = u.scroll + Math.trunc((ry - HIT.top) / ROW.step);
  return k < u.units.length ? k : null;
}
/** Точка — в окне списка. */
export const inUnitReq = (x: number, y: number): boolean =>
  x >= UNITREQ_AT.x && y >= UNITREQ_AT.y && x < UNITREQ_AT.x + UNITREQ_SIZE.w && y < UNITREQ_AT.y + UNITREQ_SIZE.h;

/** Отряд в точке (FUN_0812d370): кадр 0 спрайта отряда (палитра племени) со смещением кадра; у своего — значки. */
export function paintUnitIcon(f: Frame, c: PanelCtx, s: GameState, unit: number, x: number, y: number, clip: Rect): void {
  const u = s.save.game.realm.realmUnits.items[unit];
  if (!u) return;
  const sp = c.res.sprite(UNITREQ_SPRITE), fr = sp.sprite.frames[0], tribe = u.fields[F_TRIBE];
  if (fr) blit(f, fr, x + fr.x, y + fr.y, sp.pal[tribe] ?? sp.pal[0], 'key', clip);
  if (tribe !== c.tribe) return;
  unitFlags(u).forEach((on, k) => { if (on) { const i = c.res.image(UNIT_FLAGS[k]); blit(f, i, x, y, i.pal, 'key', clip); } });
}

export function unitReqPanel(u: UnitReqUi): Panel {
  const rect = { ...UNITREQ_AT, ...UNITREQ_SIZE };
  return {
    id: 'unitreq',
    rect,
    source: 'cUnitReq: FUN_081aa540 (построитель), Paint 0x82d9710, Process 0x82d9480, ~cUnitReq 0x82d92b0; FUN_0812d370; cVOSlider 0x82cef60',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: UNITREQ_BG, mode: 'key' }];
      out.push({ kind: 'custom', files: () => [UNITREQ_SPRITE, ...UNIT_FLAGS, SMALL_BLACK], paint: (f, c, o) => {
        const clip = { x: o.x, y: o.y, w: rect.w, h: rect.h }, font = c.res.font(SMALL_BLACK);
        for (let k = 0; k < UNITREQ_ROWS; k++) {
          const i = u.scroll + k;
          if (i >= u.units.length) continue;
          paintUnitIcon(f, c, c.state, u.units[i], o.x + ROW.x, o.y + ROW.y + ROW.step * k, clip);
          putText(f, font, CARAVAN, o.x + ROW.textX, o.y + ROW.textY + ROW.step * k, clip);
        }
      } });
      out.push({ kind: 'custom', files: () => [TRACK, KNOB], paint: (f, c, o) => paintVSlider(f, c, u, o, rect) });
      return out;
    },
  };
}

/** Вертикальный cVOSlider (vslot1 0x82cef60, +0x8d = 0): Box(rect, фактура, 1) + FrameAlpha(rect − 1, inv); бегунок —
 *  Box(slitext, 2) в точке unitReqThumb (этап 40 ✅ эталон e40-unitreq). */
function paintVSlider(f: Frame, c: PanelCtx, u: UnitReqUi, o: { x: number; y: number }, win: Rect): void {
  const r = { x: o.x + SLIDER.x, y: o.y + SLIDER.y, w: SLIDER.w, h: SLIDER.h }, clip = intersect(r, { ...win, x: o.x, y: o.y });
  box(f, c, TRACK, r, 1, clip);
  frameAlpha(f, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, 1, BEVEL, true, clip); // число: rect − 1 с каждой стороны
  const t = unitReqThumb(u);
  const k = { x: r.x + KNOB_IN, y: r.y + t.y, w: t.w, h: t.h };
  box(f, c, KNOB, k, KNOB_IN, intersect(k, clip));
}

// ---------------------------------------------------------------- ползунок (этап 40)
// cVOSlider списка (FUN_081aa540): min 0, max n − 1 (FUN_082cf1b0), страница +0x88 = 5, вертикальный (+0x8c = 1), бегунок по
// числу строк (+0x8f = 1), бегунок за значением (+0x90 = 1). Бегунок cVODragBox: границы (2, 2, w − 4, h − 4).
//   Высота (FUN_082cf1b0): n ≤ 1 — вся (h − 4), иначе (h − 4)·5 / n, не меньше w − 4 и не больше h − 4.
//   Перетаскивание (cVODragBox::Process libmvos 0x97ed0): нажатие в бегунке — взят, точка взятия; движение — y = указатель −
//     ползунок − точка взятия, Bound — [2, 2 + (h − 4) − высота]; GetYY = (y − 2)·0xffff / ((h − 4) − высота) & 0xffff (равны — 0);
//     сообщение ползунку на каждое движение взятого. cVOSlider::Notify 0x82cea60: значение = YY·((n − 1) − (5 − 1)) / 0xffff
//     (без знака; n ≤ 5 — бегунок во всю высоту, YY = 0); изменилось — cUnitReq::Notify 0x82d9440: прокрутка +0x130 = значение
//     («UNIT CMD NOTIFY %d» в журнале ✅ эталон); затем (+0x90) бегунок по значению: n − 1 = 4 — вверху, иначе
//     y = ((значение·0xffff / (n − 5)) & 0xffff)·((h − 4) − высота) / 0xffff + 2. Отпускание — не взят.
//   ✅ эталон e40-unitreq (7 отрядов): y указателя 250…268 — 0, 270…286 — 1, 290 и ниже — 2; назад 270 — 1, 230 — 0.
const SCALE = 0xffff; // число: GetYY / cVOSlider::Notify — 0xffff
const PAGE = UNITREQ_ROWS; // число: +0x88 = 5

/** Бегунок: y (+0x2c, от верха ползунка) и размер. */
export function unitReqThumb(u: UnitReqUi): { y: number; w: number; h: number } {
  const w = SLIDER.w - 2 * KNOB_IN, full = SLIDER.h - 2 * KNOB_IN, n = u.units.length; // число: отступ бегунка с двух сторон
  const h = n <= 1 ? full : Math.min(full, Math.max(w, Math.floor((full * UNITREQ_ROWS) / n)));
  return { y: u.thumb ?? thumbOfValue(u.scroll, n, full - h), w, h };
}
/** Бегунок по значению (cVOSlider::Notify, ветка +0x90; построитель FUN_081aa540 — значение 0). */
function thumbOfValue(v: number, n: number, span: number): number {
  const range = n - 1 - (PAGE - 1);
  if (range <= 0) return KNOB_IN; // число: n − 1 = 4 (и меньше) — вверху
  return Math.trunc(((Math.trunc((v * SCALE) / range) & SCALE) * span) / SCALE) + KNOB_IN;
}
/** Нажатие в бегунке (cVODragBox::Process: IsInFocus — бегунок в окне): точка взятия по y или null. */
export function unitReqThumbAt(u: UnitReqUi, x: number, y: number): number | null {
  const t = unitReqThumb(u), kx = UNITREQ_AT.x + SLIDER.x + KNOB_IN, ky = UNITREQ_AT.y + SLIDER.y + t.y;
  return x >= kx && y >= ky && x < kx + t.w && y < ky + t.h ? y - ky : null;
}
/** Движение взятого бегунка: новое состояние (прокрутка и бегунок). */
export function unitReqDragTo(u: UnitReqUi, y: number): UnitReqUi {
  if (u.drag === undefined || u.drag === null) return u;
  const t = unitReqThumb(u), full = SLIDER.h - 2 * KNOB_IN, span = full - t.h, n = u.units.length; // число: отступ бегунка с двух сторон
  const ty = Math.min(Math.max(y - UNITREQ_AT.y - SLIDER.y - u.drag, KNOB_IN), KNOB_IN + span); // Bound
  const yy = span === 0 ? 0 : Math.trunc(((ty - KNOB_IN) * SCALE) / span) & SCALE;
  const range = n - 1 - (PAGE - 1);
  const v = range > 0 ? Math.trunc((yy * range) / SCALE) : 0;
  const scroll = v; // Notify: значение (изменилось — cUnitReq +0x130)
  return { ...u, scroll, thumb: thumbOfValue(scroll, n, span) };
}

function box(f: Frame, c: PanelCtx, img: string, r: Rect, n: number, clip: Rect): void {
  const i = c.res.image(img), cl = intersect(r, clip);
  for (let y = r.y; y < r.y + r.h; y += i.height) for (let x = r.x; x < r.x + r.w; x += i.width) blit(f, i, x, y, i.pal, 'copy', cl);
  frameAlpha(f, r, n, BEVEL, false, clip);
}

export const unitReqFiles = (): string[] => [UNITREQ_BG, TRACK, KNOB, UNITREQ_SPRITE, ...UNIT_FLAGS, SMALL_BLACK];
